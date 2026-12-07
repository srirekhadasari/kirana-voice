/**
 * Full API integration test for all business modules.
 * Spins up an in-memory server, registers a user, then exercises every endpoint.
 */
import { createDatabase } from '../server/db.ts';
import { createApp } from '../server/app.ts';

const PORT = 3098;
const BASE = `http://127.0.0.1:${PORT}/api`;
let pass = 0, fail = 0;

function check(label, cond) {
  if (cond) { console.log(`  ✅ ${label}`); pass++; }
  else { console.error(`  ❌ ${label}`); fail++; }
}

async function req(method, path, body = null, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, body: json };
}

const db = createDatabase(':memory:');
const app = createApp({ db, serveStatic: false });
const server = app.listen(PORT, '127.0.0.1', async () => {
  console.log(`\nTest server on port ${PORT}\n`);
  let TOKEN;

  try {
    // ══ AUTH ══
    console.log('── AUTH ──────────────────────────────────');
    const reg = await req('POST', '/auth/register', {
      name: 'Test Owner', email: 'owner@test.com', password: 'secret123', shopName: 'Test Kirana'
    });
    check('register 201', reg.status === 201);
    TOKEN = reg.body.token;

    // ══ PRODUCTS ══
    console.log('\n── PRODUCTS ──────────────────────────────');

    // Create product
    const p1 = await req('POST', '/products', {
      name: 'Rice', teluguName: 'బియ్యం', category: 'Grains & Pulses', unit: 'kg',
      sellingPrice: 60, purchasePrice: 50, stockQty: 100, reorderLevel: 20
    }, TOKEN);
    check('create product 201', p1.status === 201);
    check('product has id', !!p1.body.product?.id);
    const productId = p1.body.product?.id;

    // Create second product (low stock)
    const p2 = await req('POST', '/products', {
      name: 'Sugar', category: 'Others', unit: 'kg',
      sellingPrice: 45, purchasePrice: 40, stockQty: 5, reorderLevel: 20
    }, TOKEN);
    check('create second product', p2.status === 201);
    const product2Id = p2.body.product?.id;

    // List products
    const pList = await req('GET', '/products', null, TOKEN);
    check('list products', pList.status === 200 && pList.body.products.length === 2);

    // List low stock
    const pLow = await req('GET', '/products?lowStock=true', null, TOKEN);
    check('low stock filter works', pLow.status === 200 && pLow.body.products.length === 1);
    check('low stock returns Sugar', pLow.body.products[0]?.name === 'Sugar');

    // Search
    const pSearch = await req('GET', '/products?search=rice', null, TOKEN);
    check('search products', pSearch.status === 200 && pSearch.body.products.length === 1);

    // Update product
    const pUpd = await req('PUT', `/products/${productId}`, { sellingPrice: 65 }, TOKEN);
    check('update product 200', pUpd.status === 200);
    check('price updated', pUpd.body.product?.selling_price === 65);

    // Adjust stock
    const pAdj = await req('POST', `/products/${productId}/adjust`, { delta: 20, reason: 'Restocked' }, TOKEN);
    check('adjust stock 200', pAdj.status === 200);
    check('new qty = 120', pAdj.body.newQty === 120);

    // Adjust stock below 0 fails
    const pBad = await req('POST', `/products/${productId}/adjust`, { delta: -999, reason: 'Bad' }, TOKEN);
    check('over-deduct rejected 400', pBad.status === 400);

    // Delete product
    const pDel = await req('DELETE', `/products/${product2Id}`, null, TOKEN);
    check('delete product 200', pDel.status === 200);
    const pAfterDel = await req('GET', '/products', null, TOKEN);
    check('only 1 product after delete', pAfterDel.body.products.length === 1);

    // ══ CUSTOMERS ══
    console.log('\n── CUSTOMERS ─────────────────────────────');

    const c1 = await req('POST', '/customers', {
      name: 'Ramesh Kumar', phone: '9876543210', teluguName: 'రమేష్', villageOrArea: 'Guntur'
    }, TOKEN);
    check('create customer 201', c1.status === 201);
    check('customer has id', !!c1.body.customer?.id);
    const customerId = c1.body.customer?.id;

    // List customers
    const cList = await req('GET', '/customers', null, TOKEN);
    check('list customers', cList.status === 200 && cList.body.customers.length === 1);

    // Update customer
    const cUpd = await req('PUT', `/customers/${customerId}`, { phone: '9999999999' }, TOKEN);
    check('update customer 200', cUpd.status === 200);
    check('phone updated', cUpd.body.customer?.phone === '9999999999');

    // Record udhar
    const udhar = await req('POST', `/customers/${customerId}/udhar`, { amount: 500, note: 'Rice purchase' }, TOKEN);
    check('record udhar 201', udhar.status === 201);

    const cAfterUdhar = await req('GET', '/customers', null, TOKEN);
    check('balance = 500 after udhar', cAfterUdhar.body.customers[0]?.balance === 500);
    check('totalOutstanding = 500', cAfterUdhar.body.totalOutstanding === 500);

    // Record repayment
    const repay = await req('POST', `/customers/${customerId}/repayment`, { amount: 200, method: 'Cash', note: 'Partial payment' }, TOKEN);
    check('repayment 201', repay.status === 201);
    check('balance = 300 after repayment', repay.body.customer?.balance === 300);

    // Excess repayment fails
    const excessRepay = await req('POST', `/customers/${customerId}/repayment`, { amount: 1000, method: 'Cash' }, TOKEN);
    check('excess repayment rejected 400', excessRepay.status === 400);

    // Customer transactions history
    const cTx = await req('GET', `/customers/${customerId}/transactions`, null, TOKEN);
    check('transactions history 200', cTx.status === 200);
    check('2 transactions (udhar + repayment)', cTx.body.transactions.length === 2);

    // Filter: due customers
    const cDue = await req('GET', '/customers?filter=due', null, TOKEN);
    check('due filter returns 1 customer', cDue.status === 200 && cDue.body.customers.length === 1);

    // ══ SALES ══
    console.log('\n── SALES ─────────────────────────────────');

    // Create sale (Cash)
    const sale1 = await req('POST', '/sales', {
      items: [{ productId, qty: 5 }],
      paymentMode: 'Cash',
    }, TOKEN);
    check('create cash sale 201', sale1.status === 201);
    check('bill number present', !!sale1.body.billNumber);
    check('total = 5 * 65 = 325', sale1.body.totalAmount === 325);
    const saleId = sale1.body.sale?.id;

    // Stock deducted (120 - 5 = 115)
    const pAfterSale = await req('GET', `/products/${productId}`, null, TOKEN);
    // GET single product — check via list
    const pAll = await req('GET', '/products', null, TOKEN);
    const riceAfter = pAll.body.products.find(p => p.id === productId);
    check('stock deducted after sale (120-5=115)', riceAfter?.stock_qty === 115);

    // Create sale (Udhar)
    const sale2 = await req('POST', '/sales', {
      items: [{ productId, qty: 2 }],
      paymentMode: 'Udhar',
      customerId,
    }, TOKEN);
    check('create udhar sale 201', sale2.status === 201);

    // Customer balance increased by sale amount (300 + 130 = 430)
    const cAfterSale = await req('GET', '/customers', null, TOKEN);
    check('udhar sale increases customer balance', cAfterSale.body.customers[0]?.balance === 430);

    // Insufficient stock sale fails
    const saleFail = await req('POST', '/sales', {
      items: [{ productId, qty: 9999 }],
      paymentMode: 'Cash',
    }, TOKEN);
    check('oversell rejected 400', saleFail.status === 400);

    // List sales
    const sList = await req('GET', '/sales', null, TOKEN);
    check('list sales returns 2', sList.status === 200 && sList.body.sales.length === 2);

    // Get sale by id
    const sGet = await req('GET', `/sales/${saleId}`, null, TOKEN);
    check('get sale by id 200', sGet.status === 200);
    check('sale has items', Array.isArray(sGet.body.sale?.items) && sGet.body.sale.items.length === 1);

    // ══ EXPENSES ══
    console.log('\n── EXPENSES ──────────────────────────────');

    const e1 = await req('POST', '/expenses', {
      category: 'Electricity', amount: 1200, paymentMethod: 'Cash', description: 'Monthly bill'
    }, TOKEN);
    check('create expense 201', e1.status === 201);
    check('expense has id', !!e1.body.expense?.id);
    const expenseId = e1.body.expense?.id;

    const e2 = await req('POST', '/expenses', {
      category: 'Transport', amount: 300, paymentMethod: 'UPI'
    }, TOKEN);
    check('create transport expense', e2.status === 201);

    // Invalid category
    const eBad = await req('POST', '/expenses', { category: 'Food', amount: 100, paymentMethod: 'Cash' }, TOKEN);
    check('invalid category rejected 400', eBad.status === 400);

    // List expenses
    const eList = await req('GET', '/expenses', null, TOKEN);
    check('list expenses returns 2', eList.status === 200 && eList.body.expenses.length === 2);
    check('expense total = 1500', eList.body.total === 1500);

    // Filter by category
    const eCat = await req('GET', '/expenses?category=Electricity', null, TOKEN);
    check('category filter returns 1', eCat.status === 200 && eCat.body.expenses.length === 1);

    // Update expense
    const eUpd = await req('PUT', `/expenses/${expenseId}`, { amount: 1100 }, TOKEN);
    check('update expense 200', eUpd.status === 200);
    check('amount updated to 1100', eUpd.body.expense?.amount === 1100);

    // Delete expense
    const eDel = await req('DELETE', `/expenses/${expenseId}`, null, TOKEN);
    check('delete expense 200', eDel.status === 200);
    const eAfter = await req('GET', '/expenses', null, TOKEN);
    check('1 expense after delete', eAfter.body.expenses.length === 1);

    // ══ REPORTS ══
    console.log('\n── REPORTS ───────────────────────────────');

    const dash = await req('GET', '/reports/dashboard', null, TOKEN);
    check('dashboard 200', dash.status === 200);
    check('dashboard has todaySales', typeof dash.body.todaySales === 'number');
    check('dashboard has stockItems=1', dash.body.stockItems === 1);
    check('dashboard has lowStockItems', Array.isArray(dash.body.lowStockItems));

    const summary = await req('GET', '/reports/summary?range=daily', null, TOKEN);
    check('daily summary 200', summary.status === 200);
    check('totalSales > 0', summary.body.totalSales > 0);
    check('netProfit calculated', typeof summary.body.netProfit === 'number');

    const monthly = await req('GET', '/reports/summary?range=monthly', null, TOKEN);
    check('monthly summary 200', monthly.status === 200);

    const topP = await req('GET', '/reports/top-products', null, TOKEN);
    check('top-products 200', topP.status === 200 && Array.isArray(topP.body.products));

    const split = await req('GET', '/reports/payment-split', null, TOKEN);
    check('payment-split 200', split.status === 200 && Array.isArray(split.body.breakdown));

    const stock = await req('GET', '/reports/stock-summary', null, TOKEN);
    check('stock-summary 200', stock.status === 200);
    check('totalSKUs = 1', stock.body.totalSKUs === 1);

    const udharOut = await req('GET', '/reports/udhar-outstanding', null, TOKEN);
    check('udhar-outstanding 200', udharOut.status === 200);
    check('totalOutstanding > 0', udharOut.body.totalOutstanding > 0);

    // ══ STOCK MOVEMENTS, PAYMENTS & SHOPS ══
    console.log('\n── MOVEMENTS, PAYMENTS & SHOPS ───────────');
    const movs = await req('GET', '/products/movements', null, TOKEN);
    check('stock movements 200', movs.status === 200 && Array.isArray(movs.body.movements) && movs.body.movements.length >= 3);

    const payCreate = await req('POST', '/payments', {
      customerId, amount: 100, method: 'UPI', note: 'PhonePe UTR123'
    }, TOKEN);
    check('record payment via /payments 201', payCreate.status === 201);
    check('customer balance reduced (430-100=330)', payCreate.body.customer?.balance === 330);

    const payList = await req('GET', '/payments', null, TOKEN);
    check('list payments 200', payList.status === 200 && payList.body.payments.length === 2);

    const shopGet = await req('GET', '/shops/me', null, TOKEN);
    check('get shop settings 200', shopGet.status === 200 && shopGet.body.shop?.shopName === 'Test Kirana');

    const shopPut = await req('PUT', '/shops/me', {
      shopName: 'Updated Kirana', defaultLang: 'en', lowStockThreshold: 25, darkMode: true
    }, TOKEN);
    check('update shop settings 200', shopPut.status === 200);
    check('shopName updated', shopPut.body.shop?.shopName === 'Updated Kirana');
    check('darkMode updated', shopPut.body.shop?.darkMode === true);

    // ══ SECURITY & SHOP ISOLATION ══
    console.log('\n── SECURITY & ISOLATION ──────────────────');
    const noAuth = await req('GET', '/products', null, null);
    check('unauthenticated products returns 401', noAuth.status === 401);

    const noAuth2 = await req('POST', '/sales', { items: [], paymentMode: 'Cash' }, null);
    check('unauthenticated sales returns 401', noAuth2.status === 401);

    const reg2 = await req('POST', '/auth/register', {
      name: 'Second Owner', email: 'owner2@test.com', password: 'secret123', shopName: 'Other Kirana'
    });
    check('second user register 201', reg2.status === 201);
    const TOKEN2 = reg2.body.token;
    const p2List = await req('GET', '/products', null, TOKEN2);
    check('shop isolation: second user sees 0 products', p2List.status === 200 && p2List.body.products.length === 0);
    const p2Put = await req('PUT', `/products/${productId}`, { sellingPrice: 1 }, TOKEN2);
    check('shop isolation: second user cannot edit shop 1 product', p2Put.status === 404);

  } catch (err) {
    console.error('\n❌ Exception:', err);
    fail++;
  } finally {
    server.close();
    console.log(`\n${'═'.repeat(50)}`);
    console.log(`Results: ${pass} passed, ${fail} failed`);
    if (fail > 0) { console.error('❌ Some tests FAILED'); process.exit(1); }
    else console.log('✅ All business module tests PASSED');
  }
});
