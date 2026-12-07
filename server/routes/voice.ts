/**
 * Voice Command System routes
 * POST /api/voice/parse    - parse Telugu/English/mixed command into structured proposal
 * GET  /api/voice/query    - read-only voice queries (today's sales, low stock, reports, udhar)
 * POST /api/voice/execute  - execute confirmed voice action inside a SQLite transaction
 */
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { requireAuth } from '../middleware/auth.ts';
import { withTransaction } from '../db.ts';
import {
  type ExpenseCategory,
  type ShopCustomerRef,
  type ShopProductRef,
  type VoiceLang,
} from '../lib/voiceParser.ts';
import { getPublicAiStatus, interpretVoiceCommand } from '../lib/ai.ts';

function todayDate(): string { return new Date().toISOString().slice(0, 10); }
function todayTime(): string { return new Date().toISOString().slice(11, 19); }
function nowTs(): string { return new Date().toISOString().replace('T', ' ').slice(0, 19); }

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Electricity',
  'Transport',
  'Rent',
  'Supplier payments',
  'Maintenance',
  'Others',
];

function generateBillNumber(db: DatabaseSync, shopId: number): string {
  const count = (db.prepare('SELECT COUNT(*) as c FROM sales WHERE shop_id = ?').get(shopId) as { c: number }).c;
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `BILL-${date}-${String(count + 1).padStart(4, '0')}`;
}

export function voiceRoutes(db: DatabaseSync): Router {
  const router = Router();
  router.use(requireAuth(db));

  /* ── GET /api/voice/status ───────────────────────────────────────── */
  router.get('/status', (_req, res): void => {
    res.json(getPublicAiStatus());
  });

  /* ── POST /api/voice/parse ───────────────────────────────────────── */
  router.post('/parse', async (req, res): Promise<void> => {
    const shopId = req.shopId!;
    const body = req.body as Record<string, unknown>;
    const text = String(body.text ?? '').trim();
    const lang = (body.lang === 'en' ? 'en' : 'te') as VoiceLang;

    if (!text) {
      res.status(400).json({ error: 'Voice command text is required.' });
      return;
    }

    try {
      const products = db.prepare(
        'SELECT id, name, telugu_name, unit, selling_price, stock_qty FROM products WHERE shop_id = ?'
      ).all(shopId) as unknown as ShopProductRef[];

      const customers = db.prepare(
        'SELECT id, name, telugu_name, phone, balance FROM customers WHERE shop_id = ?'
      ).all(shopId) as unknown as ShopCustomerRef[];

      const result = await interpretVoiceCommand(text, lang, products, customers);
      res.json(result);
    } catch (err) {
      console.error('[voice/parse]', err);
      res.status(500).json({ error: 'Failed to parse voice command.' });
    }
  });

  /* ── Helper to execute read-only query ───────────────────────────── */
  function runVoiceQuery(
    shopId: number,
    queryType: string,
    opts: { range?: string; itemName?: string; productId?: number | null } = {}
  ) {
    const today = todayDate();

    if (queryType === 'query_sales' || queryType === 'sales') {
      const row = db.prepare(
        'SELECT COALESCE(SUM(total_amount),0) as totalSales, COUNT(*) as billCount FROM sales WHERE shop_id=? AND date=?'
      ).get(shopId, today) as { totalSales: number; billCount: number };

      return {
        type: 'query_sales',
        title: "Today's Sales Summary",
        answerEn: `Today's total sales: ₹${row.totalSales.toLocaleString('en-IN')} across ${row.billCount} bill(s).`,
        answerTe: `ఈరోజు మొత్తం అమ్మకాలు ₹${row.totalSales.toLocaleString('en-IN')} (${row.billCount} బిల్లులు).`,
        navigateTo: 'sales',
        data: row,
      };
    }

    if (queryType === 'query_low_stock' || queryType === 'low_stock') {
      const items = db.prepare(
        'SELECT id, name, telugu_name, stock_qty, reorder_level, unit FROM products WHERE shop_id=? AND stock_qty <= reorder_level ORDER BY stock_qty ASC'
      ).all(shopId) as Array<{ id: number; name: string; stock_qty: number; reorder_level: number; unit: string }>;

      const names = items.slice(0, 5).map((i) => `${i.name} (${i.stock_qty} ${i.unit})`).join(', ');
      return {
        type: 'query_low_stock',
        title: `Low Stock Products (${items.length})`,
        answerEn:
          items.length === 0
            ? 'All products are well stocked! No low stock alerts.'
            : `${items.length} low stock item(s): ${names}`,
        answerTe:
          items.length === 0
            ? 'అన్ని ఉత్పత్తుల స్టాక్ సరిపోనుంది!'
            : `${items.length} తక్కువ స్టాక్ ఉత్పత్తులు: ${names}`,
        navigateTo: 'stock',
        data: { items },
      };
    }

    if (queryType === 'query_report' || queryType === 'report') {
      const range = opts.range === 'daily' || opts.range === 'weekly' ? opts.range : 'monthly';
      const now = new Date();
      const to = today;
      let from = today;
      if (range === 'weekly') {
        const d = new Date(now);
        d.setDate(d.getDate() - 6);
        from = d.toISOString().slice(0, 10);
      } else if (range === 'monthly') {
        from = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      }

      const { totalSales, billCount } = db.prepare(
        'SELECT COALESCE(SUM(total_amount),0) as totalSales, COUNT(*) as billCount FROM sales WHERE shop_id=? AND date>=? AND date<=?'
      ).get(shopId, from, to) as { totalSales: number; billCount: number };

      const { totalExpenses } = db.prepare(
        'SELECT COALESCE(SUM(amount),0) as totalExpenses FROM expenses WHERE shop_id=? AND date>=? AND date<=?'
      ).get(shopId, from, to) as { totalExpenses: number };

      const netProfit = totalSales - totalExpenses;
      return {
        type: 'query_report',
        title: `${range.charAt(0).toUpperCase() + range.slice(1)} Report`,
        answerEn: `${range.toUpperCase()} Report (${from} to ${to}): Sales ₹${totalSales.toLocaleString('en-IN')} (${billCount} bills), Expenses ₹${totalExpenses.toLocaleString('en-IN')}, Net Profit ₹${netProfit.toLocaleString('en-IN')}.`,
        answerTe: `${range === 'monthly' ? 'ఈ నెల' : range === 'weekly' ? 'ఈ వారం' : 'ఈరోజు'} రిపోర్ట్: అమ్మకాలు ₹${totalSales.toLocaleString('en-IN')}, ఖర్చులు ₹${totalExpenses.toLocaleString('en-IN')}, నికర లాభం ₹${netProfit.toLocaleString('en-IN')}.`,
        navigateTo: 'reports',
        reportRange: range,
        data: { range, from, to, totalSales, totalExpenses, netProfit, billCount },
      };
    }

    if (queryType === 'query_udhar' || queryType === 'udhar') {
      const { totalUdhar, count } = db.prepare(
        'SELECT COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END),0) as totalUdhar, COUNT(CASE WHEN balance > 0 THEN 1 END) as count FROM customers WHERE shop_id=?'
      ).get(shopId) as { totalUdhar: number; count: number };

      return {
        type: 'query_udhar',
        title: 'Customer Udhar Balance',
        answerEn: `Total pending udhar: ₹${totalUdhar.toLocaleString('en-IN')} across ${count} customer(s).`,
        answerTe: `మొత్తం రావాల్సిన ఉధార్: ₹${totalUdhar.toLocaleString('en-IN')} (${count} మంది కస్టమర్లు).`,
        navigateTo: 'udhar',
        data: { totalUdhar, count },
      };
    }

    // query_stock_item
    const product = opts.productId
      ? (db.prepare('SELECT id, name, stock_qty, unit FROM products WHERE id=? AND shop_id=?').get(opts.productId, shopId) as
          | { id: number; name: string; stock_qty: number; unit: string }
          | undefined)
      : (db.prepare('SELECT id, name, stock_qty, unit FROM products WHERE shop_id=? AND LOWER(name) LIKE ? LIMIT 1').get(
          shopId,
          `%${(opts.itemName ?? '').toLowerCase()}%`
        ) as { id: number; name: string; stock_qty: number; unit: string } | undefined);

    if (!product) {
      return {
        type: 'query_stock_item',
        title: 'Stock Check',
        answerEn: `No matching product "${opts.itemName ?? ''}" found in stock.`,
        answerTe: `"${opts.itemName ?? ''}" ఉత్పత్తి స్టాక్ లో కనుగొనబడలేదు.`,
        navigateTo: 'stock',
        data: { product: null },
      };
    }

    return {
      type: 'query_stock_item',
      title: `${product.name} Stock`,
      answerEn: `${product.name}: ${product.stock_qty} ${product.unit} available in stock.`,
      answerTe: `${product.name}: ప్రస్తుతం ${product.stock_qty} ${product.unit} స్టాక్ అందుబాటులో ఉంది.`,
      navigateTo: 'stock',
      data: { product },
    };
  }

  /* ── GET /api/voice/query ────────────────────────────────────────── */
  router.get('/query', (req, res): void => {
    const shopId = req.shopId!;
    const type = String(req.query.type ?? 'sales');
    const range = req.query.range ? String(req.query.range) : undefined;
    const itemName = req.query.itemName ? String(req.query.itemName) : undefined;

    try {
      const queryResult = runVoiceQuery(shopId, type, { range, itemName });
      res.json({ queryResult });
    } catch (err) {
      console.error('[voice/query]', err);
      res.status(500).json({ error: 'Failed to execute voice query.' });
    }
  });

  /* ── POST /api/voice/execute ─────────────────────────────────────── */
  router.post('/execute', (req, res): void => {
    const shopId = req.shopId!;
    const body = req.body as Record<string, unknown>;
    const actionType = String(body.actionType ?? '');
    const lang: VoiceLang = body.detectedLang === 'en' ? 'en' : 'te';
    const rawText = String(body.rawText ?? '').trim();

    if (!actionType) {
      res.status(400).json({ error: 'actionType is required.' });
      return;
    }

    try {
      // Read-only queries
      if (actionType.startsWith('query_')) {
        const queryResult = runVoiceQuery(shopId, actionType, {
          range: body.reportRange ? String(body.reportRange) : undefined,
          itemName: body.itemName ? String(body.itemName) : undefined,
          productId: body.productId ? Number(body.productId) : null,
        });
        res.json({
          kind: 'query',
          queryResult,
          message: lang === 'te' ? queryResult.answerTe : queryResult.answerEn,
        });
        return;
      }

      // ── 1. SALE ─────────────────────────────────────────────────────
      if (actionType === 'sale') {
        const qty = Number(body.qty);
        const amount = Number(body.amount);
        const itemName = String(body.itemName ?? '').trim();
        const paymentMode = (['Cash', 'UPI', 'Udhar'].includes(String(body.paymentMethod))
          ? String(body.paymentMethod)
          : 'Cash') as 'Cash' | 'UPI' | 'Udhar';
        const customerName = String(body.customerName ?? 'Walk-in Customer').trim() || 'Walk-in Customer';
        const productId = body.productId ? Number(body.productId) : null;

        if (!itemName || isNaN(qty) || qty <= 0 || isNaN(amount) || amount <= 0) {
          res.status(400).json({ error: 'Product name, positive quantity, and positive amount are required.' });
          return;
        }

        const matchedProduct = (productId
          ? db.prepare('SELECT id, name, unit, stock_qty, selling_price FROM products WHERE id=? AND shop_id=?').get(productId, shopId)
          : db.prepare('SELECT id, name, unit, stock_qty, selling_price FROM products WHERE shop_id=? AND LOWER(name) LIKE ? LIMIT 1').get(
              shopId,
              `%${itemName.toLowerCase()}%`
            )) as ShopProductRef | undefined;

        if (matchedProduct && matchedProduct.stock_qty < qty) {
          res.status(400).json({
            error: `Insufficient stock for "${matchedProduct.name}". Available: ${matchedProduct.stock_qty} ${matchedProduct.unit}, requested: ${qty}.`,
          });
          return;
        }

        let customerId: number | null = body.customerId ? Number(body.customerId) : null;
        if (paymentMode === 'Udhar' && !customerId) {
          const cust = db
            .prepare('SELECT id FROM customers WHERE shop_id=? AND LOWER(name) LIKE ? LIMIT 1')
            .get(shopId, `%${customerName.toLowerCase()}%`) as { id: number } | undefined;
          if (!cust) {
            res.status(400).json({ error: `Customer "${customerName}" not found for Udhar sale.` });
            return;
          }
          customerId = cust.id;
        }

        const billNumber = generateBillNumber(db, shopId);
        const date = todayDate();
        const time = todayTime();
        const unit = matchedProduct?.unit ?? String(body.unit ?? 'kg');
        const resolvedName = matchedProduct?.name ?? itemName;
        const unitPrice = Number((amount / qty).toFixed(2));

        const saleId = withTransaction(db, () => {
          const r = db.prepare(`
            INSERT INTO sales (shop_id, bill_number, date, time, customer_id, customer_name, total_amount, payment_mode, source)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Voice')
          `).run(shopId, billNumber, date, time, customerId, customerName, amount, paymentMode);
          const id = Number(r.lastInsertRowid);

          db.prepare(`
            INSERT INTO sale_items (sale_id, product_id, product_name, qty, unit, unit_price, total)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).run(id, matchedProduct?.id ?? null, resolvedName, qty, unit, unitPrice, amount);

          if (matchedProduct) {
            db.prepare('UPDATE products SET stock_qty = stock_qty - ?, updated_at = ? WHERE id=? AND shop_id=?')
              .run(qty, nowTs(), matchedProduct.id, shopId);

            db.prepare(`
              INSERT INTO stock_movements (shop_id, product_id, product_name, change_qty, reason, source)
              VALUES (?, ?, ?, ?, ?, 'Voice')
            `).run(shopId, matchedProduct.id, resolvedName, -qty, `Voice Sale ${billNumber}`);
          }

          if (paymentMode === 'Udhar' && customerId) {
            db.prepare(`
              INSERT INTO customer_transactions (shop_id, customer_id, date, type, amount, note)
              VALUES (?, ?, ?, 'credit', ?, ?)
            `).run(shopId, customerId, date, amount, `Voice Bill ${billNumber}`);

            db.prepare('UPDATE customers SET balance = balance + ?, last_updated = ? WHERE id=? AND shop_id=?')
              .run(amount, nowTs(), customerId, shopId);
          }

          return id;
        });

        const message =
          lang === 'te'
            ? `బిల్ #${billNumber} (₹${amount.toLocaleString('en-IN')}) సేవ్ అయింది!`
            : `Saved! Bill #${billNumber} for ₹${amount.toLocaleString('en-IN')}`;
        res.status(201).json({ kind: 'sale', saleId, billNumber, message });
        return;
      }

      // ── 2. STOCK RESTOCK ────────────────────────────────────────────
      if (actionType === 'stock') {
        const qty = Number(body.qty);
        const itemName = String(body.itemName ?? '').trim();
        const unit = String(body.unit ?? 'kg').trim() || 'kg';
        const productId = body.productId ? Number(body.productId) : null;

        if (!itemName || isNaN(qty) || qty <= 0) {
          res.status(400).json({ error: 'Product name and positive quantity are required.' });
          return;
        }

        const matchedProduct = (productId
          ? db.prepare('SELECT id, name, unit, stock_qty, selling_price FROM products WHERE id=? AND shop_id=?').get(productId, shopId)
          : db.prepare('SELECT id, name, unit, stock_qty, selling_price FROM products WHERE shop_id=? AND LOWER(name) LIKE ? LIMIT 1').get(
              shopId,
              `%${itemName.toLowerCase()}%`
            )) as ShopProductRef | undefined;

        const resolvedId = withTransaction(db, () => {
          if (matchedProduct) {
            db.prepare('UPDATE products SET stock_qty = stock_qty + ?, updated_at = ? WHERE id=? AND shop_id=?')
              .run(qty, nowTs(), matchedProduct.id, shopId);
            db.prepare(`
              INSERT INTO stock_movements (shop_id, product_id, product_name, change_qty, reason, source)
              VALUES (?, ?, ?, ?, ?, 'Voice')
            `).run(shopId, matchedProduct.id, matchedProduct.name, qty, `Voice restock: ${rawText || itemName}`);
            return matchedProduct.id;
          }

          const created = db.prepare(`
            INSERT INTO products (shop_id, name, telugu_name, category, unit, purchase_price, selling_price, stock_qty, reorder_level)
            VALUES (?, ?, '', 'Snacks & Household', ?, 0, 20, ?, 15)
          `).run(shopId, itemName, unit, qty);
          const newId = Number(created.lastInsertRowid);
          db.prepare(`
            INSERT INTO stock_movements (shop_id, product_id, product_name, change_qty, reason, source)
            VALUES (?, ?, ?, ?, ?, 'Voice')
          `).run(shopId, newId, itemName, qty, 'Voice stock added (new item)');
          return newId;
        });

        const updated = db.prepare('SELECT * FROM products WHERE id=?').get(resolvedId) as { name: string; stock_qty: number; unit: string };
        const message =
          lang === 'te'
            ? `${updated.name} స్టాక్ లో +${qty} ${updated.unit} చేర్చబడింది (మొత్తం: ${updated.stock_qty})`
            : `Restocked +${qty} ${updated.unit} of ${updated.name} (Now: ${updated.stock_qty})`;
        res.status(201).json({ kind: 'stock', product: updated, message });
        return;
      }

      // ── 3. CUSTOMER UDHAR ───────────────────────────────────────────
      if (actionType === 'udhar') {
        const amount = Number(body.amount);
        const customerName = String(body.customerName ?? '').trim();
        const customerId = body.customerId ? Number(body.customerId) : null;

        if (!customerName || isNaN(amount) || amount <= 0) {
          res.status(400).json({ error: 'Customer name and positive amount are required.' });
          return;
        }

        let cust = (customerId
          ? db.prepare('SELECT id, name, balance FROM customers WHERE id=? AND shop_id=?').get(customerId, shopId)
          : db.prepare('SELECT id, name, balance FROM customers WHERE shop_id=? AND LOWER(name) LIKE ? LIMIT 1').get(
              shopId,
              `%${customerName.toLowerCase()}%`
            )) as { id: number; name: string; balance: number } | undefined;

        const finalCustomerId = withTransaction(db, () => {
          let cId = cust?.id;
          if (!cId) {
            const created = db.prepare(`
              INSERT INTO customers (shop_id, name, phone, village_or_area, balance)
              VALUES (?, ?, '0000000000', '', 0)
            `).run(shopId, customerName);
            cId = Number(created.lastInsertRowid);
          }

          db.prepare(`
            INSERT INTO customer_transactions (shop_id, customer_id, date, type, amount, note)
            VALUES (?, ?, ?, 'credit', ?, ?)
          `).run(shopId, cId, todayDate(), amount, rawText ? `Voice: ${rawText}` : 'Voice udhar entry');

          db.prepare('UPDATE customers SET balance = balance + ?, last_updated = ? WHERE id=? AND shop_id=?')
            .run(amount, nowTs(), cId, shopId);

          return cId;
        });

        const updatedCust = db.prepare('SELECT * FROM customers WHERE id=?').get(finalCustomerId) as { name: string; balance: number };
        const message =
          lang === 'te'
            ? `${updatedCust.name} ఖాతాలో ₹${amount.toLocaleString('en-IN')} ఉధార్ నమోదైంది.`
            : `Added ₹${amount.toLocaleString('en-IN')} udhar for ${updatedCust.name}.`;
        res.status(201).json({ kind: 'udhar', customer: updatedCust, message });
        return;
      }

      // ── 4. CUSTOMER REPAYMENT ───────────────────────────────────────
      if (actionType === 'payment') {
        const amount = Number(body.amount);
        const customerName = String(body.customerName ?? '').trim();
        const customerId = body.customerId ? Number(body.customerId) : null;
        const method = (body.paymentMethod === 'UPI' ? 'UPI' : body.paymentMethod === 'Bank' ? 'Bank' : 'Cash') as
          | 'Cash'
          | 'UPI'
          | 'Bank';

        if (!customerName || isNaN(amount) || amount <= 0) {
          res.status(400).json({ error: 'Customer name and positive repayment amount are required.' });
          return;
        }

        const cust = (customerId
          ? db.prepare('SELECT id, name, balance FROM customers WHERE id=? AND shop_id=?').get(customerId, shopId)
          : db.prepare('SELECT id, name, balance FROM customers WHERE shop_id=? AND LOWER(name) LIKE ? LIMIT 1').get(
              shopId,
              `%${customerName.toLowerCase()}%`
            )) as { id: number; name: string; balance: number } | undefined;

        if (!cust) {
          res.status(404).json({ error: `Customer "${customerName}" not found.` });
          return;
        }
        if (amount > cust.balance) {
          res.status(400).json({
            error: `Payment ₹${amount} exceeds ${cust.name}'s pending balance ₹${cust.balance}.`,
          });
          return;
        }

        withTransaction(db, () => {
          db.prepare(`
            INSERT INTO customer_transactions (shop_id, customer_id, date, type, amount, note, payment_method)
            VALUES (?, ?, ?, 'repayment', ?, ?, ?)
          `).run(shopId, cust.id, todayDate(), amount, rawText ? `Voice: ${rawText}` : 'Voice repayment', method);

          db.prepare(`
            INSERT INTO payments (shop_id, customer_id, customer_name, date, time, amount, method, note, source)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Voice')
          `).run(shopId, cust.id, cust.name, todayDate(), todayTime(), amount, method, rawText || 'Voice repayment');

          db.prepare('UPDATE customers SET balance = balance - ?, last_updated = ? WHERE id=? AND shop_id=?')
            .run(amount, nowTs(), cust.id, shopId);
        });

        const updatedCust = db.prepare('SELECT * FROM customers WHERE id=?').get(cust.id) as { name: string; balance: number };
        const message =
          lang === 'te'
            ? `${updatedCust.name} నుండి ₹${amount.toLocaleString('en-IN')} చెల్లింపు సేవ్ అయింది!`
            : `Recorded ₹${amount.toLocaleString('en-IN')} payment from ${updatedCust.name} (${method}).`;
        res.status(201).json({ kind: 'payment', customer: updatedCust, message });
        return;
      }

      // ── 5. EXPENSE ──────────────────────────────────────────────────
      if (actionType === 'expense') {
        const amount = Number(body.amount);
        const category = EXPENSE_CATEGORIES.includes(body.expenseCategory as ExpenseCategory)
          ? (body.expenseCategory as ExpenseCategory)
          : 'Others';
        const description = String(body.itemName ?? rawText ?? category).trim();
        const paymentMethod = body.paymentMethod === 'UPI' ? 'UPI' : 'Cash';

        if (isNaN(amount) || amount <= 0) {
          res.status(400).json({ error: 'Positive expense amount is required.' });
          return;
        }

        const r = db.prepare(`
          INSERT INTO expenses (shop_id, date, time, category, description, amount, payment_method, source)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'Voice')
        `).run(shopId, todayDate(), todayTime(), category, description, amount, paymentMethod);

        const expense = db.prepare('SELECT * FROM expenses WHERE id=?').get(Number(r.lastInsertRowid));
        const message =
          lang === 'te'
            ? `₹${amount.toLocaleString('en-IN')} (${category}) ఖర్చు నమోదైంది!`
            : `Saved ₹${amount.toLocaleString('en-IN')} expense under ${category}.`;
        res.status(201).json({ kind: 'expense', expense, message });
        return;
      }

      res.status(400).json({ error: `Unsupported actionType "${actionType}".` });
    } catch (err) {
      console.error('[voice/execute]', err);
      res.status(500).json({ error: 'Failed to execute voice command.' });
    }
  });

  return router;
}
