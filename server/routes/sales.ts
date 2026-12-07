/**
 * Sales & Billing routes
 * GET  /api/sales          - list sales (date, from, to, paymentMode)
 * POST /api/sales          - create bill (validates stock, deducts, records all in transaction)
 * GET  /api/sales/:id      - get single sale with items
 */
import { Router } from 'express';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { requireAuth } from '../middleware/auth.ts';
import { withTransaction } from '../db.ts';
import { validateRequired, validatePositiveNumber } from '../lib/validate.ts';

function todayDate(): string { return new Date().toISOString().slice(0, 10); }
function todayTime(): string { return new Date().toISOString().slice(11, 19); }
function nowTs(): string { return new Date().toISOString().replace('T', ' ').slice(0, 19); }

function generateBillNumber(db: DatabaseSync, shopId: number): string {
  const count = (db.prepare('SELECT COUNT(*) as c FROM sales WHERE shop_id = ?').get(shopId) as { c: number }).c;
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `BILL-${date}-${String(count + 1).padStart(4, '0')}`;
}

interface SaleItemInput {
  productId: number;
  productName?: string;
  qty: number;
  unitPrice?: number;
}

interface ProductRow {
  id: number;
  name: string;
  unit: string;
  stock_qty: number;
  selling_price: number;
}

export function salesRoutes(db: DatabaseSync): Router {
  const router = Router();
  router.use(requireAuth(db));

  /* ── GET /api/sales ──────────────────────────────────────────────── */
  router.get('/', (req, res): void => {
    const { date, from, to, paymentMode } = req.query as Record<string, string>;
    const shopId = req.shopId!;

    try {
      let sql = 'SELECT * FROM sales WHERE shop_id = ?';
      const params: SQLInputValue[] = [shopId];

      if (date) { sql += ' AND date = ?'; params.push(date); }
      if (from) { sql += ' AND date >= ?'; params.push(from); }
      if (to) { sql += ' AND date <= ?'; params.push(to); }
      if (paymentMode) { sql += ' AND payment_mode = ?'; params.push(paymentMode); }

      sql += ' ORDER BY date DESC, time DESC';
      const sales = db.prepare(sql).all(...params) as Array<{ id: number }>;

      // Attach items to each sale
      const result = sales.map((sale) => ({
        ...sale,
        items: db.prepare('SELECT * FROM sale_items WHERE sale_id = ?').all(sale.id),
      }));

      // Summary totals
      const totalSql = sql.replace('SELECT *', 'SELECT COALESCE(SUM(total_amount),0) as total, COUNT(*) as count');
      const { total, count } = db.prepare(totalSql).get(...params) as { total: number; count: number };

      res.json({ sales: result, totalAmount: total, billCount: count });
    } catch (err) {
      console.error('[sales GET]', err);
      res.status(500).json({ error: 'Failed to fetch sales.' });
    }
  });

  /* ── GET /api/sales/:id ──────────────────────────────────────────── */
  router.get('/:id', (req, res): void => {
    const { id } = req.params;
    const shopId = req.shopId!;

    try {
      const sale = db.prepare('SELECT * FROM sales WHERE id = ? AND shop_id = ?').get(id, shopId);
      if (!sale) { res.status(404).json({ error: 'Sale not found.' }); return; }

      const items = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?').all(id);
      res.json({ sale: { ...sale, items } });
    } catch (err) {
      console.error('[sales GET/:id]', err);
      res.status(500).json({ error: 'Failed to fetch sale.' });
    }
  });

  /* ── POST /api/sales ─────────────────────────────────────────────── */
  router.post('/', (req, res): void => {
    const body = req.body as Record<string, unknown>;
    const shopId = req.shopId!;

    const missing = validateRequired(body, ['items', 'paymentMode']);
    if (missing) { res.status(400).json({ error: missing }); return; }

    const items = body.items as SaleItemInput[];
    const paymentMode = String(body.paymentMode).trim() as 'Cash' | 'UPI' | 'Udhar';
    const customerId = body.customerId ? Number(body.customerId) : null;
    const customerName = String(body.customerName ?? '').trim();
    const source = String(body.source ?? 'Manual') as 'Manual' | 'Voice';

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'items must be a non-empty array.' }); return;
    }
    if (!['Cash', 'UPI', 'Udhar'].includes(paymentMode)) {
      res.status(400).json({ error: 'paymentMode must be Cash, UPI, or Udhar.' }); return;
    }
    if (paymentMode === 'Udhar' && !customerId) {
      res.status(400).json({ error: 'customerId is required for Udhar sales.' }); return;
    }

    // Validate item quantities
    for (const item of items) {
      if (!item.productId) { res.status(400).json({ error: 'Each item must have productId.' }); return; }
      const qtyErr = validatePositiveNumber(item.qty, 'Quantity');
      if (qtyErr) { res.status(400).json({ error: qtyErr }); return; }
    }

    try {
      // Pre-validate stock for all items
      const enrichedItems: Array<{ product: ProductRow; qty: number; unitPrice: number; total: number }> = [];

      for (const item of items) {
        const product = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?').get(item.productId, shopId) as ProductRow | undefined;
        if (!product) {
          res.status(404).json({ error: `Product id ${item.productId} not found.` }); return;
        }
        if (product.stock_qty < item.qty) {
          res.status(400).json({
            error: `Insufficient stock for "${product.name}". Available: ${product.stock_qty}, requested: ${item.qty}.`,
          }); return;
        }
        const unitPrice = item.unitPrice ?? product.selling_price;
        enrichedItems.push({ product, qty: item.qty, unitPrice, total: unitPrice * item.qty });
      }

      const totalAmount = enrichedItems.reduce((sum, i) => sum + i.total, 0);
      const billNumber = generateBillNumber(db, shopId);
      const date = todayDate();
      const time = todayTime();

      // Resolve customer name
      let resolvedCustomerName = customerName;
      if (customerId && !resolvedCustomerName) {
        const cust = db.prepare('SELECT name FROM customers WHERE id = ? AND shop_id = ?').get(customerId, shopId) as { name: string } | undefined;
        if (!cust) { res.status(404).json({ error: 'Customer not found.' }); return; }
        resolvedCustomerName = cust.name;
      }

      const saleId = withTransaction(db, () => {
        // Insert sale
        const saleRes = db.prepare(`
          INSERT INTO sales (shop_id, bill_number, date, time, customer_id, customer_name, total_amount, payment_mode, source)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(shopId, billNumber, date, time, customerId, resolvedCustomerName, totalAmount, paymentMode, source);
        const saleId = Number(saleRes.lastInsertRowid);

        for (const { product, qty, unitPrice, total } of enrichedItems) {
          // Insert sale item
          db.prepare(`
            INSERT INTO sale_items (sale_id, product_id, product_name, qty, unit, unit_price, total)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).run(saleId, product.id, product.name, qty, product.unit, unitPrice, total);

          // Deduct stock
          db.prepare(`UPDATE products SET stock_qty = stock_qty - ?, updated_at = ? WHERE id = ? AND shop_id = ?`)
            .run(qty, nowTs(), product.id, shopId);

          // Log stock movement
          db.prepare(`
            INSERT INTO stock_movements (shop_id, product_id, product_name, change_qty, reason, source)
            VALUES (?, ?, ?, ?, ?, ?)
          `).run(shopId, product.id, product.name, -qty, `Sale ${billNumber}`, 'Sale');
        }

        // If Udhar, update customer balance + add transaction
        if (paymentMode === 'Udhar' && customerId) {
          db.prepare(`
            INSERT INTO customer_transactions (shop_id, customer_id, date, type, amount, note)
            VALUES (?, ?, ?, 'credit', ?, ?)
          `).run(shopId, customerId, date, totalAmount, `Bill ${billNumber}`);

          db.prepare(`UPDATE customers SET balance = balance + ?, last_updated = ? WHERE id = ? AND shop_id = ?`)
            .run(totalAmount, nowTs(), customerId, shopId);
        }

        return saleId;
      });

      const sale = db.prepare('SELECT * FROM sales WHERE id = ?').get(saleId);
      const saleItems = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?').all(saleId);
      res.status(201).json({ sale: { ...sale, items: saleItems }, billNumber, totalAmount });
    } catch (err) {
      console.error('[sales POST]', err);
      res.status(500).json({ error: 'Failed to create sale.' });
    }
  });

  return router;
}
