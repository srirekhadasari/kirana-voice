/**
 * Auth routes: register, login, logout, me
 * POST /api/auth/register
 * POST /api/auth/login
 * POST /api/auth/logout
 * GET  /api/auth/me
 */
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  hashPassword,
  verifyPassword,
  generateToken,
  hashToken,
} from '../lib/crypto.ts';
import {
  validateEmail,
  validatePassword,
  validateRequired,
  validateLength,
} from '../lib/validate.ts';
import { requireAuth } from '../middleware/auth.ts';
import { withTransaction } from '../db.ts';

const SESSION_EXPIRY_DAYS = parseInt(process.env.SESSION_EXPIRY_DAYS ?? '30', 10);

function sessionExpiresAt(): string {
  const d = new Date();
  d.setDate(d.getDate() + SESSION_EXPIRY_DAYS);
  return d.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, '');
}

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  created_at: string;
}

interface ShopRow {
  id: number;
  owner_id: number;
  shop_name: string;
  created_at: string;
}

export function authRoutes(db: DatabaseSync): Router {
  const router = Router();

  /**
   * POST /api/auth/register
   * Body: { name, email, password, shopName }
   */
  router.post('/register', (req, res): void => {
    const body = req.body as Record<string, unknown>;

    // Validate required fields
    const missing = validateRequired(body, ['name', 'email', 'password', 'shopName']);
    if (missing) { res.status(400).json({ error: missing }); return; }

    const name = String(body.name).trim();
    const email = String(body.email).trim().toLowerCase();
    const password = String(body.password);
    const shopName = String(body.shopName).trim();

    // Validate formats
    if (!validateEmail(email)) { res.status(400).json({ error: 'Invalid email address.' }); return; }

    const pwResult = validatePassword(password);
    if (!pwResult.ok) { res.status(400).json({ error: pwResult.error }); return; }

    const nameErr = validateLength(name, 'Name', 2, 100);
    if (nameErr) { res.status(400).json({ error: nameErr }); return; }

    const shopNameErr = validateLength(shopName, 'Shop name', 2, 100);
    if (shopNameErr) { res.status(400).json({ error: shopNameErr }); return; }

    try {
      // Check email uniqueness
      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existing) { res.status(409).json({ error: 'An account with this email already exists.' }); return; }

      const passwordHash = hashPassword(password);
      const token = generateToken();
      const tokenHash = hashToken(token);
      const expiresAt = sessionExpiresAt();

      const result = withTransaction(db, () => {
        // Create user
        const userRes = db.prepare(
          'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)'
        ).run(name, email, passwordHash);
        const userId = Number(userRes.lastInsertRowid);

        // Create shop
        const shopRes = db.prepare(
          'INSERT INTO shops (owner_id, shop_name) VALUES (?, ?)'
        ).run(userId, shopName);
        const shopId = Number(shopRes.lastInsertRowid);

        // Create session
        db.prepare(
          'INSERT INTO sessions (user_id, shop_id, token_hash, expires_at) VALUES (?, ?, ?, ?)'
        ).run(userId, shopId, tokenHash, expiresAt);

        return { userId, shopId };
      });

      const user = db.prepare('SELECT id, name, email, created_at FROM users WHERE id = ?').get(result.userId) as unknown as UserRow;
      const shop = db.prepare('SELECT id, shop_name, created_at FROM shops WHERE id = ?').get(result.shopId) as unknown as ShopRow;

      res.status(201).json({
        token,
        user: { id: user.id, name: user.name, email: user.email },
        shop: { id: shop.id, shopName: shop.shop_name },
      });
    } catch (err) {
      console.error('[register] error:', err);
      res.status(500).json({ error: 'Registration failed. Please try again.' });
    }
  });

  /**
   * POST /api/auth/login
   * Body: { email, password }
   */
  router.post('/login', (req, res): void => {
    const body = req.body as Record<string, unknown>;

    const missing = validateRequired(body, ['email', 'password']);
    if (missing) { res.status(400).json({ error: missing }); return; }

    const email = String(body.email).trim().toLowerCase();
    const password = String(body.password);

    try {
      const user = db.prepare(
        'SELECT id, name, email, password_hash FROM users WHERE email = ?'
      ).get(email) as UserRow | undefined;

      if (!user || !verifyPassword(password, user.password_hash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const shop = db.prepare(
        'SELECT id, shop_name FROM shops WHERE owner_id = ?'
      ).get(user.id) as ShopRow | undefined;

      if (!shop) {
        res.status(500).json({ error: 'No shop found for this user.' });
        return;
      }

      const token = generateToken();
      const tokenHash = hashToken(token);
      const expiresAt = sessionExpiresAt();

      db.prepare(
        'INSERT INTO sessions (user_id, shop_id, token_hash, expires_at) VALUES (?, ?, ?, ?)'
      ).run(user.id, shop.id, tokenHash, expiresAt);

      res.json({
        token,
        user: { id: user.id, name: user.name, email: user.email },
        shop: { id: shop.id, shopName: shop.shop_name },
      });
    } catch (err) {
      console.error('[login] error:', err);
      res.status(500).json({ error: 'Login failed. Please try again.' });
    }
  });

  /**
   * POST /api/auth/logout
   * Requires: Authorization: Bearer <token>
   */
  router.post('/logout', requireAuth(db), (req, res): void => {
    const authHeader = req.headers['authorization']!;
    const token = authHeader.slice(7).trim();
    const tokenHash = hashToken(token);

    try {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
      res.json({ message: 'Logged out successfully.' });
    } catch (err) {
      console.error('[logout] error:', err);
      res.status(500).json({ error: 'Logout failed.' });
    }
  });

  /**
   * GET /api/auth/me
   * Returns current user + shop info
   */
  router.get('/me', requireAuth(db), (req, res): void => {
    try {
      const user = db.prepare(
        'SELECT id, name, email, created_at FROM users WHERE id = ?'
      ).get(req.userId!) as UserRow | undefined;

      const shop = db.prepare(
        'SELECT id, shop_name, created_at FROM shops WHERE id = ?'
      ).get(req.shopId!) as ShopRow | undefined;

      if (!user || !shop) {
        res.status(404).json({ error: 'User or shop not found.' });
        return;
      }

      res.json({
        user: { id: user.id, name: user.name, email: user.email, createdAt: user.created_at },
        shop: { id: shop.id, shopName: shop.shop_name, createdAt: shop.created_at },
      });
    } catch (err) {
      console.error('[me] error:', err);
      res.status(500).json({ error: 'Failed to fetch user info.' });
    }
  });

  return router;
}
