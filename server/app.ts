import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { getDb, listTables } from './db.ts';
import { authRoutes } from './routes/auth.ts';
import { productsRoutes } from './routes/products.ts';
import { customersRoutes } from './routes/customers.ts';
import { salesRoutes } from './routes/sales.ts';
import { expensesRoutes } from './routes/expenses.ts';
import { reportsRoutes } from './routes/reports.ts';
import { paymentsRoutes } from './routes/payments.ts';
import { shopsRoutes } from './routes/shops.ts';
import { voiceRoutes } from './routes/voice.ts';
import { getPublicAiStatus } from './lib/ai.ts';

export interface AppOptions {
  db?: DatabaseSync;
  serveStatic?: boolean;
}

export function createApp(options: AppOptions = {}) {
  const db = options.db ?? getDb();
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // ── Auth routes ───────────────────────────────────────────────────────────
  app.use('/api/auth', authRoutes(db));

  // ── Business module routes ────────────────────────────────────────────────
  app.use('/api/products', productsRoutes(db));
  app.use('/api/customers', customersRoutes(db));
  app.use('/api/sales', salesRoutes(db));
  app.use('/api/expenses', expensesRoutes(db));
  app.use('/api/reports', reportsRoutes(db));
  app.use('/api/payments', paymentsRoutes(db));
  app.use('/api/shops', shopsRoutes(db));
  app.use('/api/voice', voiceRoutes(db));

  app.get('/api/health', (_req, res) => {
    const tables = listTables(db);
    const ai = getPublicAiStatus();

    res.json({
      ok: true,
      service: 'Kirana Voice API',
      database: 'node:sqlite',
      tablesCount: tables.length,
      tables,
      aiConfigured: ai.aiConfigured,
      aiProvider: ai.aiProvider,
      aiModel: ai.aiModel,
      aiMessage: ai.message,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  if (options.serveStatic !== false) {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}
