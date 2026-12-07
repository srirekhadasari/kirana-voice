/**
 * Customers & Udhar routes
 * GET    /api/customers                        - list (search, filter: due|settled|all)
 * POST   /api/customers                        - create
 * PUT    /api/customers/:id                    - update
 * GET    /api/customers/:id/transactions       - list transactions
 * POST   /api/customers/:id/udhar             - add credit (udhar)
 * POST   /api/customers/:id/repayment         - record repayment
 */
import { Router } from 'express';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { requireAuth } from '../middleware/auth.ts';
import { withTransaction } from '../db.ts';
import { validateRequired, validateLength, validatePositiveNumber } from '../lib/validate.ts';

function todayDate(): string { return new Date().toISOString().slice(0, 10); }
function todayTime(): string { return new Date().toISOString().slice(11, 19); }
function nowTs(): string { return new Date().toISOString().replace('T', ' ').slice(0, 19); }

export function customersRoutes(db: DatabaseSync): Router {
  const router = Router();
  router.use(requireAuth(db));

  /* ── GET /api/customers ──────────────────────────────────────────── */
  router.get('/', (req, res): void => {
    const { search, filter } = req.query as Record<string, string>;
    const shopId = req.shopId!;

    try {
      let sql = 'SELECT * FROM customers WHERE shop_id = ?';
      const params: SQLInputValue[] = [shopId];

      if (search) {
        sql += ' AND (name LIKE ? OR phone LIKE ? OR telugu_name LIKE ?)';
        params.push(`%${search}%`, `%${search}%`, `%${search}%`);
      }
      if (filter === 'due') {
        sql += ' AND balance > 0';
      } else if (filter === 'settled') {
        sql += ' AND balance <= 0';
      }

      sql += ' ORDER BY name ASC';
      const rows = db.prepare(sql).all(...params) as Array<{ id: number }>;

      const txStmt = db.prepare(
        'SELECT id, date, type, amount, note, payment_method FROM customer_transactions WHERE customer_id = ? AND shop_id = ? ORDER BY created_at DESC, id DESC'
      );
      const customersWithTx = rows.map((c) => ({
        ...c,
        transactions: txStmt.all(c.id, shopId),
      }));

      const { total_outstanding } = db.prepare(
        'SELECT COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END), 0) as total_outstanding FROM customers WHERE shop_id = ?'
      ).get(shopId) as { total_outstanding: number };

      res.json({ customers: customersWithTx, totalOutstanding: total_outstanding });
    } catch (err) {
      console.error('[customers GET]', err);
      res.status(500).json({ error: 'Failed to fetch customers.' });
    }
  });

  /* ── POST /api/customers ─────────────────────────────────────────── */
  router.post('/', (req, res): void => {
    const body = req.body as Record<string, unknown>;
    const shopId = req.shopId!;

    const missing = validateRequired(body, ['name', 'phone']);
    if (missing) { res.status(400).json({ error: missing }); return; }

    const name = String(body.name).trim();
    const phone = String(body.phone).trim();
    const teluguName = String(body.teluguName ?? '').trim();
    const villageOrArea = String(body.villageOrArea ?? '').trim();
    const initialBalance = Math.max(0, Number(body.initialBalance ?? 0) || 0);

    const nameErr = validateLength(name, 'Customer name', 2, 100);
    if (nameErr) { res.status(400).json({ error: nameErr }); return; }

    const phoneErr = validateLength(phone, 'Phone number', 6, 15);
    if (phoneErr) { res.status(400).json({ error: phoneErr }); return; }

    try {
      const custId = withTransaction(db, () => {
        const r = db.prepare(`
          INSERT INTO customers (shop_id, name, telugu_name, phone, village_or_area, balance)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(shopId, name, teluguName, phone, villageOrArea, initialBalance);
        const newId = Number(r.lastInsertRowid);

        if (initialBalance > 0) {
          db.prepare(`
            INSERT INTO customer_transactions (shop_id, customer_id, date, type, amount, note)
            VALUES (?, ?, ?, 'credit', ?, 'Opening udhar balance')
          `).run(shopId, newId, todayDate(), initialBalance);
        }
        return newId;
      });

      const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(custId);
      const transactions = db.prepare('SELECT * FROM customer_transactions WHERE customer_id = ? ORDER BY id DESC').all(custId);
      res.status(201).json({ customer: { ...customer, transactions } });
    } catch (err) {
      console.error('[customers POST]', err);
      res.status(500).json({ error: 'Failed to create customer.' });
    }
  });

  /* ── PUT /api/customers/:id ──────────────────────────────────────── */
  router.put('/:id', (req, res): void => {
    const { id } = req.params;
    const shopId = req.shopId!;
    const body = req.body as Record<string, unknown>;

    try {
      const existing = db.prepare('SELECT * FROM customers WHERE id = ? AND shop_id = ?').get(id, shopId);
      if (!existing) { res.status(404).json({ error: 'Customer not found.' }); return; }

      const name = body.name !== undefined ? String(body.name).trim() : undefined;
      const phone = body.phone !== undefined ? String(body.phone).trim() : undefined;
      const teluguName = body.teluguName !== undefined ? String(body.teluguName).trim() : undefined;
      const villageOrArea = body.villageOrArea !== undefined ? String(body.villageOrArea).trim() : undefined;

      if (name !== undefined) {
        const err = validateLength(name, 'Customer name', 2, 100);
        if (err) { res.status(400).json({ error: err }); return; }
      }

      const fields: string[] = [];
      const vals: SQLInputValue[] = [];
      if (name !== undefined) { fields.push('name = ?'); vals.push(name); }
      if (phone !== undefined) { fields.push('phone = ?'); vals.push(phone); }
      if (teluguName !== undefined) { fields.push('telugu_name = ?'); vals.push(teluguName); }
      if (villageOrArea !== undefined) { fields.push('village_or_area = ?'); vals.push(villageOrArea); }

      if (fields.length === 0) { res.status(400).json({ error: 'No fields to update.' }); return; }

      vals.push(id, shopId);
      db.prepare(`UPDATE customers SET ${fields.join(', ')} WHERE id = ? AND shop_id = ?`).run(...vals);

      const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
      res.json({ customer: updated });
    } catch (err) {
      console.error('[customers PUT]', err);
      res.status(500).json({ error: 'Failed to update customer.' });
    }
  });

  /* ── GET /api/customers/:id/transactions ─────────────────────────── */
  router.get('/:id/transactions', (req, res): void => {
    const { id } = req.params;
    const shopId = req.shopId!;

    try {
      const customer = db.prepare('SELECT * FROM customers WHERE id = ? AND shop_id = ?').get(id, shopId);
      if (!customer) { res.status(404).json({ error: 'Customer not found.' }); return; }

      const transactions = db.prepare(`
        SELECT * FROM customer_transactions
        WHERE customer_id = ? AND shop_id = ?
        ORDER BY created_at DESC
      `).all(id, shopId);

      res.json({ customer, transactions });
    } catch (err) {
      console.error('[customers transactions GET]', err);
      res.status(500).json({ error: 'Failed to fetch transactions.' });
    }
  });

  /* ── POST /api/customers/:id/udhar ──────────────────────────────── */
  router.post('/:id/udhar', (req, res): void => {
    const { id } = req.params;
    const shopId = req.shopId!;
    const body = req.body as Record<string, unknown>;

    const missing = validateRequired(body, ['amount']);
    if (missing) { res.status(400).json({ error: missing }); return; }

    const amount = Number(body.amount);
    const note = String(body.note ?? '').trim();
    const amtErr = validatePositiveNumber(amount, 'Amount');
    if (amtErr) { res.status(400).json({ error: amtErr }); return; }

    try {
      const customer = db.prepare('SELECT * FROM customers WHERE id = ? AND shop_id = ?').get(id, shopId) as { name: string; balance: number } | undefined;
      if (!customer) { res.status(404).json({ error: 'Customer not found.' }); return; }

      withTransaction(db, () => {
        // Add credit transaction
        db.prepare(`
          INSERT INTO customer_transactions (shop_id, customer_id, date, type, amount, note)
          VALUES (?, ?, ?, 'credit', ?, ?)
        `).run(shopId, id, todayDate(), amount, note);

        // Update customer balance
        db.prepare(`UPDATE customers SET balance = balance + ?, last_updated = ? WHERE id = ? AND shop_id = ?`)
          .run(amount, nowTs(), id, shopId);
      });

      const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
      res.status(201).json({ customer: updated, message: `Udhar of ₹${amount} recorded for ${customer.name}.` });
    } catch (err) {
      console.error('[customers udhar]', err);
      res.status(500).json({ error: 'Failed to record udhar.' });
    }
  });

  /* ── POST /api/customers/:id/repayment ───────────────────────────── */
  router.post('/:id/repayment', (req, res): void => {
    const { id } = req.params;
    const shopId = req.shopId!;
    const body = req.body as Record<string, unknown>;

    const missing = validateRequired(body, ['amount', 'method']);
    if (missing) { res.status(400).json({ error: missing }); return; }

    const amount = Number(body.amount);
    const method = String(body.method).trim() as 'Cash' | 'UPI' | 'Bank';
    const note = String(body.note ?? '').trim();

    const amtErr = validatePositiveNumber(amount, 'Amount');
    if (amtErr) { res.status(400).json({ error: amtErr }); return; }

    if (!['Cash', 'UPI', 'Bank'].includes(method)) {
      res.status(400).json({ error: 'method must be Cash, UPI, or Bank.' }); return;
    }

    try {
      const customer = db.prepare('SELECT * FROM customers WHERE id = ? AND shop_id = ?').get(id, shopId) as { name: string; balance: number } | undefined;
      if (!customer) { res.status(404).json({ error: 'Customer not found.' }); return; }

      if (amount > customer.balance) {
        res.status(400).json({ error: `Payment ₹${amount} exceeds outstanding balance ₹${customer.balance}.` });
        return;
      }

      withTransaction(db, () => {
        // Record repayment transaction
        db.prepare(`
          INSERT INTO customer_transactions (shop_id, customer_id, date, type, amount, note, payment_method)
          VALUES (?, ?, ?, 'repayment', ?, ?, ?)
        `).run(shopId, id, todayDate(), amount, note, method);

        // Record payment entry
        db.prepare(`
          INSERT INTO payments (shop_id, customer_id, customer_name, date, time, amount, method, note)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(shopId, id, customer.name, todayDate(), todayTime(), amount, method, note);

        // Update customer balance
        db.prepare(`UPDATE customers SET balance = balance - ?, last_updated = ? WHERE id = ? AND shop_id = ?`)
          .run(amount, nowTs(), id, shopId);
      });

      const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
      res.status(201).json({ customer: updated, message: `Payment of ₹${amount} recorded from ${customer.name}.` });
    } catch (err) {
      console.error('[customers repayment]', err);
      res.status(500).json({ error: 'Failed to record repayment.' });
    }
  });

  return router;
}
