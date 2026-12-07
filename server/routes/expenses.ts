/**
 * Expenses routes
 * GET    /api/expenses              - list (from, to, category filters)
 * POST   /api/expenses              - create
 * PUT    /api/expenses/:id          - update
 * DELETE /api/expenses/:id          - delete
 */
import { Router } from 'express';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { requireAuth } from '../middleware/auth.ts';
import { validateRequired, validatePositiveNumber } from '../lib/validate.ts';

const EXPENSE_CATEGORIES = [
  'Electricity',
  'Transport',
  'Rent',
  'Supplier payments',
  'Maintenance',
  'Others',
] as const;

const PAYMENT_METHODS = ['Cash', 'UPI'] as const;

function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}
function todayTime(): string {
  return new Date().toISOString().slice(11, 19);
}

export function expensesRoutes(db: DatabaseSync): Router {
  const router = Router();
  router.use(requireAuth(db));

  /* ── GET /api/expenses ───────────────────────────────────────────── */
  router.get('/', (req, res): void => {
    const { from, to, category } = req.query as Record<string, string>;
    const shopId = req.shopId!;

    try {
      let sql = 'SELECT * FROM expenses WHERE shop_id = ?';
      const params: SQLInputValue[] = [shopId];

      if (from) { sql += ' AND date >= ?'; params.push(from); }
      if (to) { sql += ' AND date <= ?'; params.push(to); }
      if (category) { sql += ' AND category = ?'; params.push(category); }

      sql += ' ORDER BY date DESC, time DESC';
      const rows = db.prepare(sql).all(...params);

      // Also return total for the filtered range
      let totalSql = 'SELECT COALESCE(SUM(amount),0) as total FROM expenses WHERE shop_id = ?';
      const totalParams: SQLInputValue[] = [shopId];
      if (from) { totalSql += ' AND date >= ?'; totalParams.push(from); }
      if (to) { totalSql += ' AND date <= ?'; totalParams.push(to); }
      if (category) { totalSql += ' AND category = ?'; totalParams.push(category); }
      const { total } = db.prepare(totalSql).get(...totalParams) as { total: number };

      res.json({ expenses: rows, total });
    } catch (err) {
      console.error('[expenses GET]', err);
      res.status(500).json({ error: 'Failed to fetch expenses.' });
    }
  });

  /* ── POST /api/expenses ──────────────────────────────────────────── */
  router.post('/', (req, res): void => {
    const body = req.body as Record<string, unknown>;
    const shopId = req.shopId!;

    const missing = validateRequired(body, ['category', 'amount', 'paymentMethod']);
    if (missing) { res.status(400).json({ error: missing }); return; }

    const category = String(body.category).trim();
    const amount = Number(body.amount);
    const paymentMethod = String(body.paymentMethod).trim();
    const description = String(body.description ?? '').trim();
    const date = String(body.date ?? todayDate());
    const time = String(body.time ?? todayTime());
    const source = String(body.source ?? 'Manual') as 'Manual' | 'Voice';

    if (!EXPENSE_CATEGORIES.includes(category as typeof EXPENSE_CATEGORIES[number])) {
      res.status(400).json({ error: `Invalid category. Valid: ${EXPENSE_CATEGORIES.join(', ')}` });
      return;
    }
    if (!PAYMENT_METHODS.includes(paymentMethod as typeof PAYMENT_METHODS[number])) {
      res.status(400).json({ error: 'paymentMethod must be Cash or UPI.' });
      return;
    }
    const amtErr = validatePositiveNumber(amount, 'Amount');
    if (amtErr) { res.status(400).json({ error: amtErr }); return; }

    try {
      const r = db.prepare(`
        INSERT INTO expenses (shop_id, date, time, category, description, amount, payment_method, source)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(shopId, date, time, category, description, amount, paymentMethod, source);

      const expense = db.prepare('SELECT * FROM expenses WHERE id = ?').get(Number(r.lastInsertRowid));
      res.status(201).json({ expense });
    } catch (err) {
      console.error('[expenses POST]', err);
      res.status(500).json({ error: 'Failed to create expense.' });
    }
  });

  /* ── PUT /api/expenses/:id ───────────────────────────────────────── */
  router.put('/:id', (req, res): void => {
    const { id } = req.params;
    const shopId = req.shopId!;
    const body = req.body as Record<string, unknown>;

    try {
      const existing = db.prepare('SELECT * FROM expenses WHERE id = ? AND shop_id = ?').get(id, shopId);
      if (!existing) { res.status(404).json({ error: 'Expense not found.' }); return; }

      const category = body.category !== undefined ? String(body.category).trim() : undefined;
      const amount = body.amount !== undefined ? Number(body.amount) : undefined;
      const paymentMethod = body.paymentMethod !== undefined ? String(body.paymentMethod).trim() : undefined;
      const description = body.description !== undefined ? String(body.description).trim() : undefined;
      const date = body.date !== undefined ? String(body.date) : undefined;

      if (category && !EXPENSE_CATEGORIES.includes(category as typeof EXPENSE_CATEGORIES[number])) {
        res.status(400).json({ error: `Invalid category.` }); return;
      }
      if (paymentMethod && !PAYMENT_METHODS.includes(paymentMethod as typeof PAYMENT_METHODS[number])) {
        res.status(400).json({ error: 'paymentMethod must be Cash or UPI.' }); return;
      }
      if (amount !== undefined) {
        const err = validatePositiveNumber(amount, 'Amount');
        if (err) { res.status(400).json({ error: err }); return; }
      }

      const fields: string[] = [];
      const vals: SQLInputValue[] = [];
      if (category !== undefined) { fields.push('category = ?'); vals.push(category); }
      if (amount !== undefined) { fields.push('amount = ?'); vals.push(amount); }
      if (paymentMethod !== undefined) { fields.push('payment_method = ?'); vals.push(paymentMethod); }
      if (description !== undefined) { fields.push('description = ?'); vals.push(description); }
      if (date !== undefined) { fields.push('date = ?'); vals.push(date); }

      if (fields.length === 0) { res.status(400).json({ error: 'No fields to update.' }); return; }

      vals.push(id, shopId);
      db.prepare(`UPDATE expenses SET ${fields.join(', ')} WHERE id = ? AND shop_id = ?`).run(...vals);

      const updated = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
      res.json({ expense: updated });
    } catch (err) {
      console.error('[expenses PUT]', err);
      res.status(500).json({ error: 'Failed to update expense.' });
    }
  });

  /* ── DELETE /api/expenses/:id ────────────────────────────────────── */
  router.delete('/:id', (req, res): void => {
    const { id } = req.params;
    const shopId = req.shopId!;

    try {
      const existing = db.prepare('SELECT id, category, amount FROM expenses WHERE id = ? AND shop_id = ?').get(id, shopId) as { category: string; amount: number } | undefined;
      if (!existing) { res.status(404).json({ error: 'Expense not found.' }); return; }

      db.prepare('DELETE FROM expenses WHERE id = ? AND shop_id = ?').run(id, shopId);
      res.json({ message: `${existing.category} expense of ₹${existing.amount} deleted.` });
    } catch (err) {
      console.error('[expenses DELETE]', err);
      res.status(500).json({ error: 'Failed to delete expense.' });
    }
  });

  return router;
}
