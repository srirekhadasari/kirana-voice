/**
 * Integration test for Stage 6 Voice Command System
 * Tests all 8 required Telugu & English commands + missing info prompt + execution + DB persistence.
 */
import { createDatabase } from '../server/db.ts';
import { createApp } from '../server/app.ts';

const PORT = 3097;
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
  console.log(`\nVoice test server on port ${PORT}\n`);

  try {
    // Setup shop + initial product (Rice 50kg) + customer (Ramesh)
    const reg = await req('POST', '/auth/register', {
      name: 'Ramaiah', email: 'ramaiah@kirana.com', password: 'password123', shopName: 'Sri Lakshmi Kirana'
    });
    const TOKEN = reg.body.token;
    check('setup user registered', reg.status === 201 && Boolean(TOKEN));

    await req('POST', '/products', {
      name: 'Sona Masoori Rice', teluguName: 'బియ్యం', category: 'Grains & Pulses',
      unit: 'kg', purchasePrice: 48, sellingPrice: 60, stockQty: 50, reorderLevel: 15
    }, TOKEN);

    await req('POST', '/products', {
      name: 'Sugar', teluguName: 'చక్కెర', category: 'Grains & Pulses',
      unit: 'kg', purchasePrice: 38, sellingPrice: 45, stockQty: 5, reorderLevel: 15
    }, TOKEN);

    await req('POST', '/customers', {
      name: 'Ramesh Kumar', teluguName: 'రమేష్', phone: '9876543210', villageOrArea: 'Guntur'
    }, TOKEN);

    // 1. Telugu Sale: "ఈరోజు 5 కిలోల బియ్యం అమ్మాను 300 రూపాయలు."
    const p1 = await req('POST', '/voice/parse', { text: 'ఈరోజు 5 కిలోల బియ్యం అమ్మాను 300 రూపాయలు.', lang: 'te' }, TOKEN);
    check('1. Telugu sale parsed', p1.status === 200 && p1.body.parsed?.actionType === 'sale');
    check('1. qty=5, amount=300, needsMoreInfo=false', p1.body.parsed?.qty === 5 && p1.body.parsed?.amount === 300 && !p1.body.parsed?.needsMoreInfo);
    const e1 = await req('POST', '/voice/execute', p1.body.parsed, TOKEN);
    check('1. Telugu sale executed (201)', e1.status === 201 && e1.body.kind === 'sale');

    const prodsAfterSale = await req('GET', '/products', null, TOKEN);
    const rice = prodsAfterSale.body.products.find(p => p.name === 'Sona Masoori Rice');
    check('1. Rice stock deducted 50 -> 45', rice?.stock_qty === 45);

    // 2. English Stock Restock: "Add 20 packets of biscuits to stock."
    const p2 = await req('POST', '/voice/parse', { text: 'Add 20 packets of biscuits to stock.', lang: 'en' }, TOKEN);
    check('2. English stock parsed', p2.status === 200 && p2.body.parsed?.actionType === 'stock' && p2.body.parsed?.qty === 20);
    const e2 = await req('POST', '/voice/execute', p2.body.parsed, TOKEN);
    check('2. Stock restock executed (201)', e2.status === 201 && e2.body.product?.stock_qty === 20);

    // 3. Telugu Udhar Credit: "రమేష్ 500 రూపాయలు అప్పు తీసుకున్నాడు."
    const p3 = await req('POST', '/voice/parse', { text: 'రమేష్ 500 రూపాయలు అప్పు తీసుకున్నాడు.', lang: 'te' }, TOKEN);
    check('3. Telugu udhar parsed', p3.status === 200 && p3.body.parsed?.actionType === 'udhar' && p3.body.parsed?.amount === 500);
    check('3. Matched customer Ramesh Kumar', p3.body.parsed?.customerName === 'Ramesh Kumar');
    const e3 = await req('POST', '/voice/execute', p3.body.parsed, TOKEN);
    check('3. Udhar executed (201), balance=500', e3.status === 201 && e3.body.customer?.balance === 500);

    // 4. Telugu Repayment: "రమేష్ 200 రూపాయలు కట్టాడు."
    const p4 = await req('POST', '/voice/parse', { text: 'రమేష్ 200 రూపాయలు కట్టాడు.', lang: 'te' }, TOKEN);
    check('4. Telugu repayment parsed as payment (not udhar)', p4.status === 200 && p4.body.parsed?.actionType === 'payment' && p4.body.parsed?.amount === 200);
    const e4 = await req('POST', '/voice/execute', p4.body.parsed, TOKEN);
    check('4. Repayment executed (201), balance=300', e4.status === 201 && e4.body.customer?.balance === 300);

    // 5. Telugu Expense: "ఈరోజు కరెంట్ బిల్ 1000 రూపాయలు."
    const p5 = await req('POST', '/voice/parse', { text: 'ఈరోజు కరెంట్ బిల్ 1000 రూపాయలు.', lang: 'te' }, TOKEN);
    check('5. Telugu expense parsed as Electricity 1000', p5.status === 200 && p5.body.parsed?.actionType === 'expense' && p5.body.parsed?.expenseCategory === 'Electricity' && p5.body.parsed?.amount === 1000);
    const e5 = await req('POST', '/voice/execute', p5.body.parsed, TOKEN);
    check('5. Expense saved (201)', e5.status === 201 && e5.body.expense?.category === 'Electricity');

    // 6. Query Today's Sales: "What are today's total sales?"
    const p6 = await req('POST', '/voice/parse', { text: "What are today's total sales?", lang: 'en' }, TOKEN);
    check('6. Query sales parsed', p6.status === 200 && p6.body.parsed?.actionType === 'query_sales' && p6.body.parsed?.isQuery === true);
    const e6 = await req('POST', '/voice/execute', p6.body.parsed, TOKEN);
    check('6. Query sales returns ₹300', e6.status === 200 && e6.body.queryResult?.data?.totalSales === 300);

    // 7. Query Low Stock: "Show low stock products."
    const p7 = await req('POST', '/voice/parse', { text: 'Show low stock products.', lang: 'en' }, TOKEN);
    check('7. Query low stock parsed', p7.status === 200 && p7.body.parsed?.actionType === 'query_low_stock');
    const e7 = await req('POST', '/voice/execute', p7.body.parsed, TOKEN);
    check('7. Low stock returns Sugar (qty 5 <= 15)', e7.status === 200 && e7.body.queryResult?.data?.items?.some(i => i.name === 'Sugar'));

    // 8. Query Monthly Report: "Generate this month's report."
    const p8 = await req('POST', '/voice/parse', { text: "Generate this month's report.", lang: 'en' }, TOKEN);
    check('8. Query report parsed (monthly)', p8.status === 200 && p8.body.parsed?.actionType === 'query_report' && p8.body.parsed?.reportRange === 'monthly');
    const e8 = await req('POST', '/voice/execute', p8.body.parsed, TOKEN);
    check('8. Monthly report returns sales=300, expenses=1000', e8.status === 200 && e8.body.queryResult?.data?.totalSales === 300 && e8.body.queryResult?.data?.totalExpenses === 1000);

    // 9. Missing Information check: "I sold rice"
    const pMissing = await req('POST', '/voice/parse', { text: 'I sold rice', lang: 'en' }, TOKEN);
    check('9. Incomplete command flagged needsMoreInfo=true', pMissing.status === 200 && pMissing.body.parsed?.needsMoreInfo === true);
    check('9. Missing fields includes qty and amount', pMissing.body.parsed?.missingFields?.includes('qty') && pMissing.body.parsed?.missingFields?.includes('amount'));
    check('9. Follow-up question generated', Boolean(pMissing.body.parsed?.followUpQuestion));

    // Reject incomplete execute
    const eMissing = await req('POST', '/voice/execute', pMissing.body.parsed, TOKEN);
    check('9. Backend rejects executing incomplete sale (400)', eMissing.status === 400);

  } catch (err) {
    console.error('\n❌ Exception:', err);
    fail++;
  } finally {
    server.close();
    console.log(`\n${'═'.repeat(50)}`);
    console.log(`Results: ${pass} passed, ${fail} failed`);
    if (fail > 0) { console.error('❌ Some voice tests FAILED'); process.exit(1); }
    else console.log('✅ All voice tests PASSED');
  }
});
