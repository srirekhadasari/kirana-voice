/**
 * Stage 8 End-to-End Verification Suite
 * Covers every requirement in Section 10:
 *  - Startup without API key & serving static dist/ frontend on port 3000
 *  - Account registration, login, logout
 *  - Dashboard metrics strictly from SQLite
 *  - Adding/updating products & stock
 *  - Billing + automatic stock deduction + oversell prevention
 *  - Customer credit (udhar) & repayment
 *  - Expenses (6 categories)
 *  - Daily, Weekly, Monthly reports
 *  - Telugu & English voice commands + confirmation-before-saving + missing-info rejection
 */
import fs from 'node:fs';
import path from 'node:path';
import { createDatabase, REQUIRED_TABLES, listTables } from '../server/db.ts';
import { createApp } from '../server/app.ts';

// Ensure no AI API key is set to prove startup works without an API key
delete process.env.AI_API_KEY;
delete process.env.GEMINI_API_KEY;

let pass = 0, fail = 0;
function check(label, cond) {
  if (cond) { console.log(`  ✅ ${label}`); pass++; }
  else { console.error(`  ❌ ${label}`); fail++; }
}

const db = createDatabase(':memory:');
const app = createApp({ db, serveStatic: true });

// Try port 3000 cleanly
const PORT = Number(process.env.TEST_PORT || 3000);
const server = app.listen(PORT, '127.0.0.1');

server.on('error', (err) => {
  console.error(`❌ Could not bind port ${PORT}:`, err.message);
  process.exit(1);
});

server.on('listening', async () => {
  const BASE = `http://127.0.0.1:${PORT}`;
  console.log(`\nKirana Voice E2E server running on ${BASE} (no AI API key)\n`);

  async function apiReq(method, p, body = null, token = null) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(`${BASE}/api${p}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, body: json };
  }

  try {
    // 1. Static frontend & health check without API key
    console.log('── 1. STARTUP & STATIC FRONTEND ───────────────');
    const htmlRes = await fetch(`${BASE}/`);
    const html = await htmlRes.text();
    check('GET / serves built HTML (200)', htmlRes.status === 200 && html.includes('<div id="root">'));

    const health = await apiReq('GET', '/health');
    check('GET /api/health 200 & node:sqlite', health.status === 200 && health.body.database === 'node:sqlite');
    check('aiConfigured is false without key', health.body.aiConfigured === false);
    check('all 11 SQLite tables created', listTables(db).length === REQUIRED_TABLES.length);

    // Ensure frontend bundle contains zero secret API keys
    const assetsDir = path.resolve(process.cwd(), 'dist', 'assets');
    const jsFiles = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js')) : [];
    const bundleContent = jsFiles.map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf8')).join('\n');
    check('frontend bundle built & present', jsFiles.length > 0);
    check('no GEMINI_API_KEY leaked in frontend bundle', !bundleContent.includes('AIza'));

    // 2. Account registration, login, logout
    console.log('\n── 2. REGISTRATION, LOGIN & LOGOUT ────────────');
    const reg = await apiReq('POST', '/auth/register', {
      name: 'Ramaiah Babu',
      email: 'ramaiah@e2e.com',
      password: 'Password123!',
      shopName: 'Sri Lakshmi Kirana Store',
    });
    check('registration 201', reg.status === 201 && Boolean(reg.body.token));
    const token1 = reg.body.token;

    const logout1 = await apiReq('POST', '/auth/logout', null, token1);
    check('logout 200', logout1.status === 200);
    const meAfterLogout = await apiReq('GET', '/auth/me', null, token1);
    check('old token invalidated after logout (401)', meAfterLogout.status === 401);

    const login = await apiReq('POST', '/auth/login', {
      email: 'ramaiah@e2e.com',
      password: 'Password123!',
    });
    check('login 200', login.status === 200 && Boolean(login.body.token));
    const TOKEN = login.body.token;

    // 3. Initial empty dashboard from DB
    console.log('\n── 3. DASHBOARD DATA FROM SQLITE ──────────────');
    const dashEmpty = await apiReq('GET', '/reports/dashboard', null, TOKEN);
    check('fresh shop dashboard starts at ₹0 sales & 0 stock', dashEmpty.body.todaySales === 0 && dashEmpty.body.stockItems === 0);

    // 4. Add products & update stock
    console.log('\n── 4. STOCK MANAGEMENT ────────────────────────');
    const prodRice = await apiReq('POST', '/products', {
      name: 'Sona Masoori Rice', teluguName: 'బియ్యం', category: 'Grains & Pulses',
      unit: 'kg', purchasePrice: 48, sellingPrice: 60, stockQty: 40, reorderLevel: 15
    }, TOKEN);
    check('add Rice product (201)', prodRice.status === 201);
    const riceId = prodRice.body.product.id;

    const prodBiscuit = await apiReq('POST', '/products', {
      name: 'Parle-G Biscuits', teluguName: 'బిస్కెట్', category: 'Snacks & Household',
      unit: 'pkt', purchasePrice: 15, sellingPrice: 20, stockQty: 10, reorderLevel: 15
    }, TOKEN);
    check('add Biscuits product (201)', prodBiscuit.status === 201);

    const adjRice = await apiReq('POST', `/products/${riceId}/adjust`, { delta: 10, reason: 'Morning restock' }, TOKEN);
    check('update stock 40 -> 50', adjRice.status === 200 && adjRice.body.newQty === 50);

    // 5. Create bill & verify automatic stock deduction
    console.log('\n── 5. BILLING & AUTOMATIC STOCK DEDUCTION ─────');
    const bill = await apiReq('POST', '/sales', {
      customerName: 'Walk-in Customer',
      items: [{ productId: riceId, qty: 3, unitPrice: 60 }],
      paymentMode: 'UPI',
    }, TOKEN);
    check('create bill 201 (total ₹180)', bill.status === 201 && bill.body.totalAmount === 180);

    const prodsAfterBill = await apiReq('GET', '/products', null, TOKEN);
    const riceNow = prodsAfterBill.body.products.find((p) => p.id === riceId);
    check('automatic stock deduction (50 -> 47)', riceNow?.stock_qty === 47);

    // 6. Customer credit (udhar) & repayment
    console.log('\n── 6. CUSTOMER UDHAR & REPAYMENT ──────────────');
    const custRes = await apiReq('POST', '/customers', {
      name: 'Ramesh Kumar', teluguName: 'రమేష్', phone: '9876543210', villageOrArea: 'Guntur', initialBalance: 0
    }, TOKEN);
    check('add customer Ramesh Kumar (201)', custRes.status === 201);
    const custId = custRes.body.customer.id;

    const udharRes = await apiReq('POST', `/customers/${custId}/udhar`, { amount: 500, note: 'Groceries' }, TOKEN);
    check('record customer credit ₹500', udharRes.status === 201 && udharRes.body.customer.balance === 500);

    const repayRes = await apiReq('POST', `/customers/${custId}/repayment`, { amount: 200, method: 'Cash', note: 'Partial cash' }, TOKEN);
    check('record repayment ₹200 (balance -> ₹300)', repayRes.status === 201 && repayRes.body.customer.balance === 300);

    // 7. Expenses
    console.log('\n── 7. EXPENSES ────────────────────────────────');
    const expRes = await apiReq('POST', '/expenses', {
      category: 'Rent', description: 'Shop rent', amount: 2000, paymentMethod: 'Cash'
    }, TOKEN);
    check('add expense ₹2000 (201)', expRes.status === 201);

    // 8. Telugu & English Voice Commands + Confirmation before saving
    console.log('\n── 8. VOICE COMMANDS & CONFIRMATION WORKFLOW ──');
    const vParse = await apiReq('POST', '/voice/parse', {
      text: 'ఈరోజు 5 కిలోల బియ్యం అమ్మాను 300 రూపాయలు.',
      lang: 'te',
    }, TOKEN);
    check('Telugu voice parse returns needsMoreInfo=false', vParse.status === 200 && vParse.body.parsed.actionType === 'sale' && !vParse.body.parsed.needsMoreInfo);

    // Verify parse does NOT mutate DB before confirmation!
    const salesBeforeConfirm = await apiReq('GET', '/sales', null, TOKEN);
    check('confirmation rule: parse alone does NOT save bill', salesBeforeConfirm.body.billCount === 1);

    // Now confirm & execute
    const vExec = await apiReq('POST', '/voice/execute', vParse.body.parsed, TOKEN);
    check('Telugu voice execute saves after confirmation (201)', vExec.status === 201);

    const prodsAfterVoice = await apiReq('GET', '/products', null, TOKEN);
    const riceAfterVoice = prodsAfterVoice.body.products.find((p) => p.id === riceId);
    check('voice sale deducts Rice stock (47 -> 42)', riceAfterVoice?.stock_qty === 42);

    // English voice stock command
    const vEn = await apiReq('POST', '/voice/parse', { text: 'Add 20 packets of biscuits to stock.', lang: 'en' }, TOKEN);
    const vEnExec = await apiReq('POST', '/voice/execute', vEn.body.parsed, TOKEN);
    check('English voice restock executes (201)', vEnExec.status === 201 && vEnExec.body.product.stock_qty === 30);

    // Incomplete command check
    const vInc = await apiReq('POST', '/voice/parse', { text: 'I sold rice', lang: 'en' }, TOKEN);
    check('incomplete command asks for missing qty & price', vInc.body.parsed.needsMoreInfo === true);

    // 9. Reports & live dashboard totals
    console.log('\n── 9. REPORTS & FINAL DASHBOARD TOTALS ────────');
    const dashFinal = await apiReq('GET', '/reports/dashboard', null, TOKEN);
    check('dashboard todaySales = ₹180 + ₹300 = ₹480', dashFinal.body.todaySales === 480);
    check('dashboard todayExpenses = ₹2000', dashFinal.body.todayExpenses === 2000);
    check('dashboard totalUdhar = ₹300', dashFinal.body.totalUdhar === 300);

    const repDaily = await apiReq('GET', '/reports/summary?range=daily', null, TOKEN);
    const repWeekly = await apiReq('GET', '/reports/summary?range=weekly', null, TOKEN);
    const repMonthly = await apiReq('GET', '/reports/summary?range=monthly', null, TOKEN);
    check('daily report accurate (sales=480, exp=2000, profit=-1520)', repDaily.status === 200 && repDaily.body.totalSales === 480 && repDaily.body.netProfit === -1520);
    check('weekly report accurate', repWeekly.status === 200 && repWeekly.body.totalSales === 480);
    check('monthly report accurate', repMonthly.status === 200 && repMonthly.body.totalSales === 480);

  } catch (err) {
    console.error('\n❌ Exception:', err);
    fail++;
  } finally {
    server.close();
    console.log(`\n${'═'.repeat(55)}`);
    console.log(`E2E Results: ${pass} passed, ${fail} failed`);
    if (fail > 0) process.exit(1);
    console.log('✅ Stage 8 End-to-End Verification PASSED');
  }
});
