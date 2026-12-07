/**
 * Products / Stock Management routes
 * GET    /api/products              - list products (search, category, lowStock filters)
 * POST   /api/products              - create product
 * PUT    /api/products/:id          - update product
 * DELETE /api/products/:id          - delete product
 * POST   /api/products/:id/adjust   - adjust stock quantity
 */
import { Router } from 'express';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { requireAuth } from '../middleware/auth.ts';
import { withTransaction } from '../db.ts';
import {
  validateRequired,
  validateLength,
  validatePositiveNumber,
  validateNonNegativeNumber,
} from '../lib/validate.ts';

function now(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

export function productsRoutes(db: DatabaseSync): Router {
  const router = Router();
  router.use(requireAuth(db));

  /* ── GET /api/products ───────────────────────────────────────────── */
  router.get('/', (req, res): void => {
    const { search, category, lowStock } = req.query as Record<string, string>;
    const shopId = req.shopId!;

    try {
      let sql = 'SELECT * FROM products WHERE shop_id = ?';
      const params: SQLInputValue[] = [shopId];

      if (search) {
        sql += ' AND (name LIKE ? OR telugu_name LIKE ?)';
        params.push(`%${search}%`, `%${search}%`);
      }
      if (category) {
        sql += ' AND category = ?';
        params.push(category);
      }
      if (lowStock === 'true') {
        sql += ' AND stock_qty <= reorder_level';
      }

      sql += ' ORDER BY name ASC';
      const rows = db.prepare(sql).all(...params);
      res.json({ products: rows });
    } catch (err) {
      console.error('[products GET]', err);
      res.status(500).json({ error: 'Failed to fetch products.' });
    }
  });

  /* ── GET /api/products/movements ─────────────────────────────────── */
  router.get('/movements', (req, res): void => {
    const shopId = req.shopId!;
    const limit = Math.min(Math.max(Number(req.query.limit ?? 100), 1), 500);

    try {
      const movements = db.prepare(`
        SELECT * FROM stock_movements
        WHERE shop_id = ?
        ORDER BY created_at DESC, id DESC
        LIMIT ?
      `).all(shopId, limit);
      res.json({ movements });
    } catch (err) {
      console.error('[products movements GET]', err);
      res.status(500).json({ error: 'Failed to fetch stock movements.' });
    }
  });

  /* ── POST /api/products ──────────────────────────────────────────── */
  router.post('/', (req, res): void => {
    const body = req.body as Record<string, unknown>;
    const shopId = req.shopId!;

    const missing = validateRequired(body, ['name', 'category', 'unit', 'sellingPrice']);
    if (missing) { res.status(400).json({ error: missing }); return; }

    const name = String(body.name).trim();
    const teluguName = String(body.teluguName ?? '').trim();
    const category = String(body.category).trim();
    const unit = String(body.unit).trim();
    const sellingPrice = Number(body.sellingPrice);
    const purchasePrice = Number(body.purchasePrice ?? 0);
    const stockQty = Number(body.stockQty ?? 0);
    const reorderLevel = Number(body.reorderLevel ?? 15);

    const nameErr = validateLength(name, 'Product name', 1, 100);
    if (nameErr) { res.status(400).json({ error: nameErr }); return; }

    const priceErr = validatePositiveNumber(sellingPrice, 'Selling price');
    if (priceErr) { res.status(400).json({ error: priceErr }); return; }

    const qtyErr = validateNonNegativeNumber(stockQty, 'Stock quantity');
    if (qtyErr) { res.status(400).json({ error: qtyErr }); return; }

    try {
      const result = withTransaction(db, () => {
        const r = db.prepare(`
          INSERT INTO products (shop_id, name, telugu_name, category, unit, purchase_price, selling_price, stock_qty, reorder_level)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(shopId, name, teluguName, category, unit, purchasePrice, sellingPrice, stockQty, reorderLevel);

        const productId = Number(r.lastInsertRowid);

        // Log initial stock movement if stock > 0
        if (stockQty > 0) {
          db.prepare(`
            INSERT INTO stock_movements (shop_id, product_id, product_name, change_qty, reason, source)
            VALUES (?, ?, ?, ?, ?, ?)
          `).run(shopId, productId, name, stockQty, 'Initial stock', 'Manual');
        }

        return productId;
      });

      const product = db.prepare('SELECT * FROM products WHERE id = ?').get(result);
      res.status(201).json({ product });
    } catch (err) {
      console.error('[products POST]', err);
      res.status(500).json({ error: 'Failed to create product.' });
    }
  });

  /* ── PUT /api/products/:id ───────────────────────────────────────── */
  router.put('/:id', (req, res): void => {
    const { id } = req.params;
    const shopId = req.shopId!;
    const body = req.body as Record<string, unknown>;

    try {
      // Verify ownership
      const existing = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?').get(id, shopId);
      if (!existing) { res.status(404).json({ error: 'Product not found.' }); return; }

      const name = body.name !== undefined ? String(body.name).trim() : undefined;
      const teluguName = body.teluguName !== undefined ? String(body.teluguName).trim() : undefined;
      const category = body.category !== undefined ? String(body.category).trim() : undefined;
      const unit = body.unit !== undefined ? String(body.unit).trim() : undefined;
      const sellingPrice = body.sellingPrice !== undefined ? Number(body.sellingPrice) : undefined;
      const purchasePrice = body.purchasePrice !== undefined ? Number(body.purchasePrice) : undefined;
      const reorderLevel = body.reorderLevel !== undefined ? Number(body.reorderLevel) : undefined;

      if (name !== undefined) {
        const err = validateLength(name, 'Product name', 1, 100);
        if (err) { res.status(400).json({ error: err }); return; }
      }
      if (sellingPrice !== undefined) {
        const err = validatePositiveNumber(sellingPrice, 'Selling price');
        if (err) { res.status(400).json({ error: err }); return; }
      }

      const fields: string[] = [];
      const vals: SQLInputValue[] = [];
      if (name !== undefined) { fields.push('name = ?'); vals.push(name); }
      if (teluguName !== undefined) { fields.push('telugu_name = ?'); vals.push(teluguName); }
      if (category !== undefined) { fields.push('category = ?'); vals.push(category); }
      if (unit !== undefined) { fields.push('unit = ?'); vals.push(unit); }
      if (sellingPrice !== undefined) { fields.push('selling_price = ?'); vals.push(sellingPrice); }
      if (purchasePrice !== undefined) { fields.push('purchase_price = ?'); vals.push(purchasePrice); }
      if (reorderLevel !== undefined) { fields.push('reorder_level = ?'); vals.push(reorderLevel); }

      if (fields.length === 0) { res.status(400).json({ error: 'No fields to update.' }); return; }

      fields.push(`updated_at = '${now()}'`);
      vals.push(id, shopId);

      db.prepare(`UPDATE products SET ${fields.join(', ')} WHERE id = ? AND shop_id = ?`).run(...vals);

      const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
      res.json({ product: updated });
    } catch (err) {
      console.error('[products PUT]', err);
      res.status(500).json({ error: 'Failed to update product.' });
    }
  });

  /* ── DELETE /api/products/:id ────────────────────────────────────── */
  router.delete('/:id', (req, res): void => {
    const { id } = req.params;
    const shopId = req.shopId!;

    try {
      const existing = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?').get(id, shopId) as { name: string } | undefined;
      if (!existing) { res.status(404).json({ error: 'Product not found.' }); return; }

      db.prepare('DELETE FROM products WHERE id = ? AND shop_id = ?').run(id, shopId);
      res.json({ message: `Product "${existing.name}" deleted.` });
    } catch (err) {
      console.error('[products DELETE]', err);
      res.status(500).json({ error: 'Failed to delete product.' });
    }
  });

  /* ── POST /api/products/:id/adjust ──────────────────────────────── */
  router.post('/:id/adjust', (req, res): void => {
    const { id } = req.params;
    const shopId = req.shopId!;
    const body = req.body as Record<string, unknown>;

    const missing = validateRequired(body, ['delta', 'reason']);
    if (missing) { res.status(400).json({ error: missing }); return; }

    const delta = Number(body.delta);
    const reason = String(body.reason).trim();
    const source = String(body.source ?? 'Manual') as 'Manual' | 'Sale' | 'Voice';

    if (isNaN(delta) || delta === 0) { res.status(400).json({ error: 'delta must be a non-zero number.' }); return; }

    try {
      const product = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?').get(id, shopId) as { name: string; stock_qty: number } | undefined;
      if (!product) { res.status(404).json({ error: 'Product not found.' }); return; }

      const newQty = product.stock_qty + delta;
      if (newQty < 0) {
        res.status(400).json({ error: `Insufficient stock. Available: ${product.stock_qty}, requested reduction: ${Math.abs(delta)}.` });
        return;
      }

      withTransaction(db, () => {
        db.prepare(`UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ? AND shop_id = ?`)
          .run(newQty, now(), id, shopId);
        db.prepare(`INSERT INTO stock_movements (shop_id, product_id, product_name, change_qty, reason, source) VALUES (?, ?, ?, ?, ?, ?)`)
          .run(shopId, id, product.name, delta, reason, source);
      });

      const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
      res.json({ product: updated, newQty });
    } catch (err) {
      console.error('[products adjust]', err);
      res.status(500).json({ error: 'Failed to adjust stock.' });
    }
  });

  return router;
}
