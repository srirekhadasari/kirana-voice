/**
 * Reports routes
 * GET /api/reports/summary          - total sales, expenses, profit (daily|weekly|monthly)
 * GET /api/reports/top-products     - top-selling products by revenue
 * GET /api/reports/payment-split    - Cash/UPI/Udhar breakdown
 * GET /api/reports/stock-summary    - inventory health
 * GET /api/reports/udhar-outstanding - customer balances
 * GET /api/reports/dashboard        - all dashboard KPIs in one call
 */
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { requireAuth } from '../middleware/auth.ts';

function todayDate(): string { return new Date().toISOString().slice(0, 10); }

function dateRange(range: string): { from: string; to: string } {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  if (range === 'weekly') {
    const d = new Date(now);
    d.setDate(d.getDate() - 6);
    return { from: d.toISOString().slice(0, 10), to };
  }
  if (range === 'monthly') {
    return { from: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`, to };
  }
  // daily
  return { from: to, to };
}

export function reportsRoutes(db: DatabaseSync): Router {
  const router = Router();
  router.use(requireAuth(db));

  /* ── GET /api/reports/dashboard ─────────────────────────────────── */
  router.get('/dashboard', (req, res): void => {
    const shopId = req.shopId!;
    const today = todayDate();

    try {
      // Today's sales
      const { todaySales } = db.prepare(
        "SELECT COALESCE(SUM(total_amount),0) as todaySales FROM sales WHERE shop_id=? AND date=?"
      ).get(shopId, today) as { todaySales: number };

      // Today's bill count
      const { billCount } = db.prepare(
        "SELECT COUNT(*) as billCount FROM sales WHERE shop_id=? AND date=?"
      ).get(shopId, today) as { billCount: number };

      // Today's expenses
      const { todayExpenses } = db.prepare(
        "SELECT COALESCE(SUM(amount),0) as todayExpenses FROM expenses WHERE shop_id=? AND date=?"
      ).get(shopId, today) as { todayExpenses: number };

      // Total stock items
      const { stockItems } = db.prepare(
        "SELECT COUNT(*) as stockItems FROM products WHERE shop_id=?"
      ).get(shopId) as { stockItems: number };

      // Total udhar outstanding
      const { totalUdhar } = db.prepare(
        "SELECT COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END),0) as totalUdhar FROM customers WHERE shop_id=?"
      ).get(shopId) as { totalUdhar: number };

      // Low stock count
      const { lowStockCount } = db.prepare(
        "SELECT COUNT(*) as lowStockCount FROM products WHERE shop_id=? AND stock_qty <= reorder_level"
      ).get(shopId) as { lowStockCount: number };

      // Low stock items
      const lowStockItems = db.prepare(
        "SELECT id, name, stock_qty, reorder_level, unit, category FROM products WHERE shop_id=? AND stock_qty <= reorder_level ORDER BY stock_qty ASC LIMIT 10"
      ).all(shopId);

      // Recent transactions (last 10 sales)
      const recentSales = db.prepare(
        "SELECT id, bill_number, customer_name, total_amount, payment_mode, date, time FROM sales WHERE shop_id=? ORDER BY date DESC, time DESC LIMIT 10"
      ).all(shopId);

      // Payment mode breakdown today
      const paymentBreakdown = db.prepare(
        "SELECT payment_mode, COALESCE(SUM(total_amount),0) as total FROM sales WHERE shop_id=? AND date=? GROUP BY payment_mode"
      ).all(shopId, today);

      res.json({
        todaySales,
        billCount,
        todayExpenses,
        todayProfit: todaySales - todayExpenses,
        stockItems,
        totalUdhar,
        lowStockCount,
        lowStockItems,
        recentSales,
        paymentBreakdown,
      });
    } catch (err) {
      console.error('[reports/dashboard]', err);
      res.status(500).json({ error: 'Failed to fetch dashboard data.' });
    }
  });

  /* ── GET /api/reports/summary?range=daily|weekly|monthly ────────── */
  router.get('/summary', (req, res): void => {
    const shopId = req.shopId!;
    const range = String(req.query.range ?? 'daily');
    const { from, to } = dateRange(range);

    try {
      const { totalSales } = db.prepare(
        "SELECT COALESCE(SUM(total_amount),0) as totalSales FROM sales WHERE shop_id=? AND date>=? AND date<=?"
      ).get(shopId, from, to) as { totalSales: number };

      const { billCount } = db.prepare(
        "SELECT COUNT(*) as billCount FROM sales WHERE shop_id=? AND date>=? AND date<=?"
      ).get(shopId, from, to) as { billCount: number };

      const { totalExpenses } = db.prepare(
        "SELECT COALESCE(SUM(amount),0) as totalExpenses FROM expenses WHERE shop_id=? AND date>=? AND date<=?"
      ).get(shopId, from, to) as { totalExpenses: number };

      const { totalUdhar } = db.prepare(
        "SELECT COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END),0) as totalUdhar FROM customers WHERE shop_id=?"
      ).get(shopId) as { totalUdhar: number };

      // Daily breakdown for the range
      const dailyBreakdown = db.prepare(`
        SELECT date,
               COALESCE(SUM(total_amount),0) as sales,
               COUNT(*) as bills
        FROM sales WHERE shop_id=? AND date>=? AND date<=?
        GROUP BY date ORDER BY date ASC
      `).all(shopId, from, to);

      // Expense breakdown by category
      const expensesByCategory = db.prepare(`
        SELECT category, COALESCE(SUM(amount),0) as total
        FROM expenses WHERE shop_id=? AND date>=? AND date<=?
        GROUP BY category ORDER BY total DESC
      `).all(shopId, from, to);

      res.json({
        range,
        from,
        to,
        totalSales,
        totalExpenses,
        netProfit: totalSales - totalExpenses,
        billCount,
        totalUdhar,
        dailyBreakdown,
        expensesByCategory,
      });
    } catch (err) {
      console.error('[reports/summary]', err);
      res.status(500).json({ error: 'Failed to generate summary.' });
    }
  });

  /* ── GET /api/reports/top-products?from=&to= ─────────────────────── */
  router.get('/top-products', (req, res): void => {
    const shopId = req.shopId!;
    const from = String(req.query.from ?? dateRange('monthly').from);
    const to = String(req.query.to ?? todayDate());
    const limit = Math.min(Number(req.query.limit ?? 10), 50);

    try {
      const rows = db.prepare(`
        SELECT si.product_id, si.product_name,
               SUM(si.qty) as total_qty,
               SUM(si.total) as total_revenue,
               COUNT(DISTINCT si.sale_id) as times_sold
        FROM sale_items si
        JOIN sales s ON s.id = si.sale_id
        WHERE s.shop_id = ? AND s.date >= ? AND s.date <= ?
        GROUP BY si.product_id, si.product_name
        ORDER BY total_revenue DESC
        LIMIT ?
      `).all(shopId, from, to, limit);

      res.json({ products: rows, from, to });
    } catch (err) {
      console.error('[reports/top-products]', err);
      res.status(500).json({ error: 'Failed to fetch top products.' });
    }
  });

  /* ── GET /api/reports/payment-split?from=&to= ───────────────────── */
  router.get('/payment-split', (req, res): void => {
    const shopId = req.shopId!;
    const { from, to } = req.query.from
      ? { from: String(req.query.from), to: String(req.query.to ?? todayDate()) }
      : dateRange('monthly');

    try {
      const rows = db.prepare(`
        SELECT payment_mode,
               COALESCE(SUM(total_amount),0) as total,
               COUNT(*) as count
        FROM sales WHERE shop_id=? AND date>=? AND date<=?
        GROUP BY payment_mode
      `).all(shopId, from, to);

      res.json({ breakdown: rows, from, to });
    } catch (err) {
      console.error('[reports/payment-split]', err);
      res.status(500).json({ error: 'Failed to fetch payment split.' });
    }
  });

  /* ── GET /api/reports/stock-summary ─────────────────────────────── */
  router.get('/stock-summary', (req, res): void => {
    const shopId = req.shopId!;

    try {
      const { totalSKUs, totalUnits, totalValue } = db.prepare(`
        SELECT COUNT(*) as totalSKUs,
               COALESCE(SUM(stock_qty),0) as totalUnits,
               COALESCE(SUM(stock_qty * purchase_price),0) as totalValue
        FROM products WHERE shop_id=?
      `).get(shopId) as { totalSKUs: number; totalUnits: number; totalValue: number };

      const lowStock = db.prepare(`
        SELECT id, name, stock_qty, reorder_level, unit, category
        FROM products WHERE shop_id=? AND stock_qty <= reorder_level
        ORDER BY stock_qty ASC
      `).all(shopId);

      const byCategory = db.prepare(`
        SELECT category,
               COUNT(*) as skus,
               COALESCE(SUM(stock_qty),0) as units
        FROM products WHERE shop_id=?
        GROUP BY category ORDER BY skus DESC
      `).all(shopId);

      res.json({ totalSKUs, totalUnits, totalValue, lowStock, byCategory });
    } catch (err) {
      console.error('[reports/stock-summary]', err);
      res.status(500).json({ error: 'Failed to fetch stock summary.' });
    }
  });

  /* ── GET /api/reports/udhar-outstanding ─────────────────────────── */
  router.get('/udhar-outstanding', (req, res): void => {
    const shopId = req.shopId!;

    try {
      const customers = db.prepare(`
        SELECT id, name, telugu_name, phone, village_or_area, balance, last_updated
        FROM customers WHERE shop_id=? AND balance > 0
        ORDER BY balance DESC
      `).all(shopId);

      const { total } = db.prepare(
        "SELECT COALESCE(SUM(balance),0) as total FROM customers WHERE shop_id=? AND balance > 0"
      ).get(shopId) as { total: number };

      res.json({ customers, totalOutstanding: total });
    } catch (err) {
      console.error('[reports/udhar-outstanding]', err);
      res.status(500).json({ error: 'Failed to fetch udhar data.' });
    }
  });

  return router;
}
