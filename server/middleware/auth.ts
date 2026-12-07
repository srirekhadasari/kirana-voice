/**
 * Auth middleware — reads Bearer token from Authorization header,
 * looks up token_hash in sessions table, checks expiry,
 * and attaches userId + shopId to req.
 */
import type { Request, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { hashToken } from '../lib/crypto.ts';

// Extend Express Request type to carry auth context
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: number;
      shopId?: number;
      userEmail?: string;
    }
  }
}

interface SessionRow {
  user_id: number;
  shop_id: number;
  expires_at: string;
  email: string;
}

export function requireAuth(db: DatabaseSync) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      res.status(401).json({ error: 'Invalid token.' });
      return;
    }

    const tokenHash = hashToken(token);

    try {
      const row = db.prepare(`
        SELECT s.user_id, s.shop_id, s.expires_at, u.email
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ?
          AND s.expires_at > datetime('now')
      `).get(tokenHash) as SessionRow | undefined;

      if (!row) {
        res.status(401).json({ error: 'Session expired or invalid. Please login again.' });
        return;
      }

      req.userId = row.user_id;
      req.shopId = row.shop_id;
      req.userEmail = row.email;
      next();
    } catch (err) {
      console.error('[auth] DB error:', err);
      res.status(500).json({ error: 'Internal server error.' });
    }
  };
}
