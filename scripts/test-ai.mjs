/**
 * Stage 7 Test: Configurable AI integration + validation + fallback
 */
import { getPublicAiStatus, interpretVoiceCommand, validateAndNormalizeAiAction } from '../server/lib/ai.ts';

let pass = 0, fail = 0;
function check(label, cond) {
  if (cond) { console.log(`  ✅ ${label}`); pass++; }
  else { console.error(`  ❌ ${label}`); fail++; }
}

const sampleProducts = [
  { id: 1, name: 'Sona Masoori Rice', telugu_name: 'బియ్యం', unit: 'kg', selling_price: 60, stock_qty: 50 },
];
const sampleCustomers = [
  { id: 7, name: 'Ramesh Kumar', telugu_name: 'రమేష్', phone: '9876543210', balance: 500 },
];

// Save original env
const origKey = process.env.AI_API_KEY;
const origGem = process.env.GEMINI_API_KEY;
const origProv = process.env.AI_PROVIDER;

try {
  // 1. Test missing API key -> honest fallback
  delete process.env.AI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  const st1 = getPublicAiStatus();
  check('no key -> aiConfigured is false', st1.aiConfigured === false);
  check('no key -> clear message', st1.message.includes('not configured'));

  const res1 = await interpretVoiceCommand('ఈరోజు 5 కిలోల బియ్యం అమ్మాను 300 రూపాయలు.', 'te', sampleProducts, sampleCustomers);
  check('fallback -> aiUsed is false', res1.parsed.aiUsed === false);
  check('fallback -> fallbackNotice provided', Boolean(res1.fallbackNotice));
  check('fallback -> accurately parses sale', res1.parsed.actionType === 'sale' && res1.parsed.qty === 5 && res1.parsed.amount === 300);

  // 2. Test Gemini provider with mocked fetch
  process.env.AI_PROVIDER = 'gemini';
  process.env.AI_API_KEY = 'test-secret-key-not-exposed';
  const st2 = getPublicAiStatus();
  check('with key -> aiConfigured is true', st2.aiConfigured === true && st2.aiProvider === 'gemini');
  check('public status never leaks API key', !JSON.stringify(st2).includes('test-secret-key'));

  const mockGeminiFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify({
              detectedLang: 'te',
              actionType: 'udhar',
              customerName: 'Ramesh',
              amount: 500,
            }),
          }],
        },
      }],
    }),
  });

  const res2 = await interpretVoiceCommand('రమేష్ 500 అప్పు తీసుకున్నాడు', 'te', sampleProducts, sampleCustomers, mockGeminiFetch);
  check('gemini mock -> aiUsed is true', res2.parsed.aiUsed === true);
  check('gemini mock -> resolves customerId=7 from DB', res2.parsed.customerId === 7);
  check('gemini mock -> actionType=udhar, amount=500', res2.parsed.actionType === 'udhar' && res2.parsed.amount === 500);

  // 3. Test OpenAI provider with mocked fetch
  process.env.AI_PROVIDER = 'openai';
  process.env.AI_MODEL = 'gpt-4o-mini';
  const mockOpenAiFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      choices: [{
        message: {
          content: JSON.stringify({
            detectedLang: 'en',
            actionType: 'expense',
            expenseCategory: 'Electricity',
            amount: 1000,
            paymentMethod: 'UPI',
          }),
        },
      }],
    }),
  });

  const res3 = await interpretVoiceCommand('Paid 1000 electricity bill via UPI', 'en', sampleProducts, sampleCustomers, mockOpenAiFetch);
  check('openai mock -> aiUsed is true', res3.parsed.aiUsed === true);
  check('openai mock -> expenseCategory=Electricity, amount=1000', res3.parsed.expenseCategory === 'Electricity' && res3.parsed.amount === 1000);

  // 4. Backend validation rejects invalid/arbitrary actionType
  const rejected = validateAndNormalizeAiAction(
    { actionType: 'execute_shell_command', itemName: 'rm -rf /' },
    'test', 'en', sampleProducts, sampleCustomers
  );
  check('rejects unsafe/disallowed actionType', rejected === null);

  // 5. Backend enforces missing fields even if AI returns incomplete sale
  const incomplete = validateAndNormalizeAiAction(
    { actionType: 'sale', itemName: 'Rice', qty: null, amount: null },
    'I sold rice', 'en', sampleProducts, sampleCustomers
  );
  check('incomplete AI sale flagged needsMoreInfo=true', incomplete?.needsMoreInfo === true);
  check('incomplete AI sale lists missing qty & amount', incomplete?.missingFields.includes('qty') && incomplete?.missingFields.includes('amount'));

  // 6. AI provider HTTP 500 falls back cleanly without crashing
  const failingFetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
  const resFail = await interpretVoiceCommand('Add 20 packets of biscuits to stock.', 'en', sampleProducts, sampleCustomers, failingFetch);
  check('AI HTTP 500 -> graceful fallback', resFail.parsed.aiUsed === false && resFail.parsed.actionType === 'stock' && resFail.parsed.qty === 20);
  check('AI HTTP 500 -> fallbackNotice returned', Boolean(resFail.fallbackNotice));
} finally {
  if (origKey !== undefined) process.env.AI_API_KEY = origKey; else delete process.env.AI_API_KEY;
  if (origGem !== undefined) process.env.GEMINI_API_KEY = origGem; else delete process.env.GEMINI_API_KEY;
  if (origProv !== undefined) process.env.AI_PROVIDER = origProv; else delete process.env.AI_PROVIDER;
}

console.log(`\n${'─'.repeat(45)}`);
console.log(`Results: ${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
console.log('✅ All Stage 7 AI integration tests PASSED');
