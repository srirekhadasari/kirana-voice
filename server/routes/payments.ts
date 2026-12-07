/**
 * Payments routes
 * GET  /api/payments  - list payments (optional ?method=, ?customerId=)
 * POST /api/payments  - record customer repayment (updates balance + ledger in transaction)
 */
import { Router } from 'express';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { requireAuth } from '../middleware/auth.ts';
import { withTransaction } from '../db.ts';
import { validateRequired, validatePositiveNumber } from '../lib/validate.ts';

function todayDate(): string { return new Date().toISOString().slice(0, 10); }
function todayTime(): string { return new Date().toISOString().slice(11, 19); }
function nowTs(): string { return new Date().toISOString().replace('T', ' ').slice(0, 19); }

const PAYMENT_METHODS = ['Cash', 'UPI', 'Bank'] as const;

export function paymentsRoutes(db: DatabaseSync): Router {
  const router = Router();
  router.use(requireAuth(db));

  /* ── GET /api/payments ───────────────────────────────────────────── */
  router.get('/', (req, res): void => {
    const { method, customerId } = req.query as Record<string, string>;
    const shopId = req.shopId!;

    try {
      let sql = 'SELECT * FROM payments WHERE shop_id = ?';
      const params: SQLInputValue[] = [shopId];

      if (method) {
        sql += ' AND method = ?';
        params.push(method);
      }
      if (customerId) {
        sql += ' AND customer_id = ?';
        params.push(Number(customerId));
      }

      sql += ' ORDER BY date DESC, time DESC, id DESC';
      const payments = db.prepare(sql).all(...params);

      const { totalCollected } = db.prepare(
        'SELECT COALESCE(SUM(amount), 0) as totalCollected FROM payments WHERE shop_id = ?'
      ).get(shopId) as { totalCollected: number };

      res.json({ payments, totalCollected });
    } catch (err) {
      console.error('[payments GET]', err);
      res.status(500).json({ error: 'Failed to fetch payments.' });
    }
  });

  /* ── POST /api/payments ──────────────────────────────────────────── */
  router.post('/', (req, res): void => {
    const body = req.body as Record<string, unknown>;
    const shopId = req.shopId!;

    const missing = validateRequired(body, ['customerId', 'amount', 'method']);
    if (missing) { res.status(400).json({ error: missing }); return; }

    const customerId = Number(body.customerId);
    const amount = Number(body.amount);
    const method = String(body.method).trim() as (typeof PAYMENT_METHODS)[number];
    const note = String(body.note ?? '').trim();
    const source = String(body.source ?? 'Manual') as 'Manual' | 'Voice';

    if (!Number.isInteger(customerId) || customerId <= 0) {
      res.status(400).json({ error: 'Valid customerId is required.' });
      return;
    }
    const amtErr = validatePositiveNumber(amount, 'Amount');
    if (amtErr) { res.status(400).json({ error: amtErr }); return; }

    if (!PAYMENT_METHODS.includes(method)) {
      res.status(400).json({ error: 'method must be Cash, UPI, or Bank.' });
      return;
    }

    try {
      const customer = db.prepare('SELECT id, name, balance FROM customers WHERE id = ? AND shop_id = ?')
        .get(customerId, shopId) as { id: number; name: string; balance: number } | undefined;

      if (!customer) {
        res.status(404).json({ error: 'Customer not found.' });
        return;
      }
      if (amount > customer.balance) {
        res.status(400).json({
          error: `Payment ₹${amount} exceeds outstanding balance ₹${customer.balance}.`,
        });
        return;
      }

      const date = todayDate();
      const time = todayTime();

      const paymentId = withTransaction(db, () => {
        const payRes = db.prepare(`
          INSERT INTO payments (shop_id, customer_id, customer_name, date, time, amount, method, note, source)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(shopId, customerId, customer.name, date, time, amount, method, note, source);

        db.prepare(`
          INSERT INTO customer_transactions (shop_id, customer_id, date, type, amount, note, payment_method)
          VALUES (?, ?, ?, 'repayment', ?, ?, ?)
        `).run(shopId, customerId, date, amount, note, method);

        db.prepare(`
          UPDATE customers SET balance = balance - ?, last_updated = ? WHERE id = ? AND shop_id = ?
        `).run(amount, nowTs(), customerId, shopId);

        return Number(payRes.lastInsertRowid);
      });

      const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);
      const updatedCustomer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
      res.status(201).json({ payment, customer: updatedCustomer });
    } catch (err) {
      console.error('[payments POST]', err);
      res.status(500).json({ error: 'Failed to record payment.' });
    }
  });

  return router;
}
