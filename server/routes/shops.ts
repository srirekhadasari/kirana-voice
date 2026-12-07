/**
 * Shops / Settings routes
 * GET /api/shops/me - get current shop settings and owner info
 * PUT /api/shops/me - update shop settings (shopName, ownerName, defaultLang, lowStockThreshold, speakConfirmations, darkMode)
 */
import { Router } from 'express';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { requireAuth } from '../middleware/auth.ts';
import { withTransaction } from '../db.ts';
import { validateLength, validatePositiveNumber } from '../lib/validate.ts';

interface ShopDetailsRow {
  id: number;
  owner_id: number;
  shop_name: string;
  default_lang: 'te' | 'en';
  low_stock_threshold: number;
  speak_confirmations: number;
  dark_mode: number;
  owner_name: string;
  owner_email: string;
}

export function shopsRoutes(db: DatabaseSync): Router {
  const router = Router();
  router.use(requireAuth(db));

  function loadShop(shopId: number): ShopDetailsRow | undefined {
    return db.prepare(`
      SELECT s.id, s.owner_id, s.shop_name, s.default_lang, s.low_stock_threshold,
             s.speak_confirmations, s.dark_mode, u.name as owner_name, u.email as owner_email
      FROM shops s
      JOIN users u ON u.id = s.owner_id
      WHERE s.id = ?
    `).get(shopId) as ShopDetailsRow | undefined;
  }

  function formatShop(row: ShopDetailsRow) {
    const initials =
      row.owner_name
        .trim()
        .split(/\s+/)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .slice(0, 2)
        .join('') || 'KV';

    return {
      id: row.id,
      shopName: row.shop_name,
      ownerName: row.owner_name,
      ownerEmail: row.owner_email,
      ownerInitials: initials,
      defaultLang: row.default_lang,
      lowStockThreshold: row.low_stock_threshold,
      speakConfirmations: Boolean(row.speak_confirmations),
      darkMode: Boolean(row.dark_mode),
    };
  }

  /* ── GET /api/shops/me ───────────────────────────────────────────── */
  router.get('/me', (req, res): void => {
    try {
      const row = loadShop(req.shopId!);
      if (!row) { res.status(404).json({ error: 'Shop not found.' }); return; }
      res.json({ shop: formatShop(row) });
    } catch (err) {
      console.error('[shops GET /me]', err);
      res.status(500).json({ error: 'Failed to load shop settings.' });
    }
  });

  /* ── PUT /api/shops/me ───────────────────────────────────────────── */
  router.put('/me', (req, res): void => {
    const shopId = req.shopId!;
    const userId = req.userId!;
    const body = req.body as Record<string, unknown>;

    const shopName = body.shopName !== undefined ? String(body.shopName).trim() : undefined;
    const ownerName = body.ownerName !== undefined ? String(body.ownerName).trim() : undefined;
    const defaultLang = body.defaultLang !== undefined ? String(body.defaultLang).trim() : undefined;
    const lowStockThreshold = body.lowStockThreshold !== undefined ? Number(body.lowStockThreshold) : undefined;
    const speakConfirmations = body.speakConfirmations !== undefined ? Boolean(body.speakConfirmations) : undefined;
    const darkMode = body.darkMode !== undefined ? Boolean(body.darkMode) : undefined;

    if (shopName !== undefined) {
      const err = validateLength(shopName, 'Shop name', 2, 100);
      if (err) { res.status(400).json({ error: err }); return; }
    }
    if (ownerName !== undefined) {
      const err = validateLength(ownerName, 'Owner name', 2, 100);
      if (err) { res.status(400).json({ error: err }); return; }
    }
    if (defaultLang !== undefined && defaultLang !== 'te' && defaultLang !== 'en') {
      res.status(400).json({ error: 'defaultLang must be "te" or "en".' });
      return;
    }
    if (lowStockThreshold !== undefined) {
      const err = validatePositiveNumber(lowStockThreshold, 'Low stock threshold');
      if (err) { res.status(400).json({ error: err }); return; }
    }

    try {
      withTransaction(db, () => {
        if (ownerName !== undefined) {
          db.prepare('UPDATE users SET name = ? WHERE id = ?').run(ownerName, userId);
        }

        const fields: string[] = [];
        const vals: SQLInputValue[] = [];
        if (shopName !== undefined) { fields.push('shop_name = ?'); vals.push(shopName); }
        if (defaultLang !== undefined) { fields.push('default_lang = ?'); vals.push(defaultLang); }
        if (lowStockThreshold !== undefined) { fields.push('low_stock_threshold = ?'); vals.push(lowStockThreshold); }
        if (speakConfirmations !== undefined) { fields.push('speak_confirmations = ?'); vals.push(speakConfirmations ? 1 : 0); }
        if (darkMode !== undefined) { fields.push('dark_mode = ?'); vals.push(darkMode ? 1 : 0); }

        if (fields.length > 0) {
          vals.push(shopId);
          db.prepare(`UPDATE shops SET ${fields.join(', ')} WHERE id = ?`).run(...vals);
        }
      });

      const updated = loadShop(shopId);
      if (!updated) { res.status(404).json({ error: 'Shop not found.' }); return; }
      res.json({ shop: formatShop(updated) });
    } catch (err) {
      console.error('[shops PUT /me]', err);
      res.status(500).json({ error: 'Failed to update shop settings.' });
    }
  });

  return router;
}
