/**
 * Configurable AI Service for Telugu/English Voice Command Understanding
 *
 * - Reads AI_PROVIDER, AI_MODEL, AI_API_KEY / GEMINI_API_KEY from backend env vars ONLY.
 * - Optional: app runs normally without an API key using local rule-based fallback.
 * - Strictly validates AI JSON output against allowlisted actions & DB records.
 * - Never executes arbitrary AI-generated code or exposes API keys to the frontend.
 */
import {
  detectTeluguScript,
  parseVoiceCommandServer,
  type ExpenseCategory,
  type ParsedVoiceResult,
  type ShopCustomerRef,
  type ShopProductRef,
  type VoiceActionType,
  type VoiceLang,
} from './voiceParser.ts';

const ALLOWED_ACTIONS: VoiceActionType[] = [
  'sale',
  'udhar',
  'payment',
  'expense',
  'stock',
  'query_sales',
  'query_low_stock',
  'query_report',
  'query_udhar',
  'query_stock_item',
];

const ALLOWED_EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Electricity',
  'Transport',
  'Rent',
  'Supplier payments',
  'Maintenance',
  'Others',
];

export interface PublicAiStatus {
  aiConfigured: boolean;
  aiProvider: string | null;
  aiModel: string | null;
  message: string;
}

export function getAiConfig() {
  const provider = (process.env.AI_PROVIDER || 'gemini').toLowerCase().trim();
  const apiKey = (process.env.AI_API_KEY || process.env.GEMINI_API_KEY || '').trim();
  const defaultModel = provider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.0-flash';
  const model = (process.env.AI_MODEL || defaultModel).trim();
  const baseUrl = (process.env.AI_BASE_URL || '').trim();

  const isPlaceholder =
    !apiKey ||
    apiKey.startsWith('MY_') ||
    apiKey.startsWith('YOUR_') ||
    apiKey.toLowerCase() === 'changeme';

  return {
    configured: !isPlaceholder,
    provider,
    model,
    baseUrl,
    apiKey,
  };
}

export function getPublicAiStatus(): PublicAiStatus {
  const cfg = getAiConfig();
  if (!cfg.configured) {
    return {
      aiConfigured: false,
      aiProvider: null,
      aiModel: null,
      message:
        'AI API key is not configured. Using local Telugu/English voice fallback. Set AI_API_KEY or GEMINI_API_KEY in .env to enable AI parsing.',
    };
  }
  return {
    aiConfigured: true,
    aiProvider: cfg.provider,
    aiModel: cfg.model,
    message: `AI parsing active (${cfg.provider} / ${cfg.model}).`,
  };
}

function stripJsonCodeFence(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function buildPrompt(
  rawText: string,
  preferredLang: VoiceLang,
  products: ShopProductRef[],
  customers: ShopCustomerRef[]
): string {
  const productList = products
    .slice(0, 60)
    .map((p) => `${p.name} (${p.unit}, ₹${p.selling_price})`)
    .join('; ');
  const customerList = customers
    .slice(0, 60)
    .map((c) => c.name)
    .join(', ');

  return `You are an AI assistant for an Indian Kirana shop owner speaking Telugu, English, or Telugu-English mixed speech.
Convert the user's command into STRICT JSON ONLY (no markdown, no explanation).

Allowed "actionType" values:
- "sale": recording a sale
- "stock": adding/restocking inventory
- "udhar": customer taking credit
- "payment": customer repaying udhar
- "expense": shop expense (expenseCategory must be one of: "Electricity", "Transport", "Rent", "Supplier payments", "Maintenance", "Others")
- "query_sales": asking for today's sales total
- "query_low_stock": asking to show low stock items
- "query_report": asking to generate daily/weekly/monthly report
- "query_udhar": asking for total customer udhar balance
- "query_stock_item": asking stock level of one product

Shop products: ${productList || 'None registered yet'}
Shop customers: ${customerList || 'None registered yet'}
Preferred language: ${preferredLang}

Return a JSON object with fields:
{
  "detectedLang": "te" | "en",
  "actionType": "<one of allowed actionType>",
  "itemName": string | null,
  "qty": number | null,
  "unit": string | null,
  "amount": number | null,
  "customerName": string | null,
  "expenseCategory": "Electricity" | "Transport" | "Rent" | "Supplier payments" | "Maintenance" | "Others" | null,
  "paymentMethod": "Cash" | "UPI" | "Udhar" | null,
  "reportRange": "daily" | "weekly" | "monthly" | null
}

Important rules:
- NEVER invent or guess missing quantity, amount, or price! If the user said "I sold rice" without quantity or price, set qty: null and amount: null.
- User command: ${JSON.stringify(rawText)}`;
}

/**
 * Validate raw JSON from AI and resolve matched shop product/customer IDs safely.
 */
export function validateAndNormalizeAiAction(
  candidate: Record<string, unknown>,
  rawText: string,
  preferredLang: VoiceLang,
  products: ShopProductRef[],
  customers: ShopCustomerRef[]
): ParsedVoiceResult | null {
  const actionType = String(candidate.actionType ?? '') as VoiceActionType;
  if (!ALLOWED_ACTIONS.includes(actionType)) {
    return null;
  }

  const detectedLang: VoiceLang =
    candidate.detectedLang === 'te' || candidate.detectedLang === 'en'
      ? candidate.detectedLang
      : detectTeluguScript(rawText)
      ? 'te'
      : preferredLang;

  const isQuery = actionType.startsWith('query_');

  const rawItemName =
    typeof candidate.itemName === 'string' && candidate.itemName.trim()
      ? candidate.itemName.trim()
      : undefined;
  const rawCustomerName =
    typeof candidate.customerName === 'string' && candidate.customerName.trim()
      ? candidate.customerName.trim()
      : undefined;

  const qtyNum = candidate.qty !== null && candidate.qty !== undefined ? Number(candidate.qty) : null;
  const qty = qtyNum !== null && !isNaN(qtyNum) && qtyNum > 0 ? qtyNum : null;

  const amtNum = candidate.amount !== null && candidate.amount !== undefined ? Number(candidate.amount) : null;
  const amount = amtNum !== null && !isNaN(amtNum) && amtNum > 0 ? amtNum : null;

  // Match against actual shop products (never trust AI IDs)
  const matchedProduct = rawItemName
    ? products.find(
        (p) =>
          p.name.toLowerCase() === rawItemName.toLowerCase() ||
          p.name.toLowerCase().includes(rawItemName.toLowerCase()) ||
          rawItemName.toLowerCase().includes(p.name.toLowerCase())
      ) ?? null
    : null;

  // Match against actual shop customers
  const matchedCustomer = rawCustomerName
    ? customers.find(
        (c) =>
          c.name.toLowerCase() === rawCustomerName.toLowerCase() ||
          c.name.toLowerCase().includes(rawCustomerName.toLowerCase()) ||
          rawCustomerName.toLowerCase().includes(c.name.toLowerCase().split(/\s+/)[0])
      ) ?? null
    : null;

  const itemName = matchedProduct?.name ?? rawItemName;
  const unit =
    matchedProduct?.unit ??
    (typeof candidate.unit === 'string' && candidate.unit.trim() ? candidate.unit.trim() : 'kg');
  const customerName = matchedCustomer?.name ?? rawCustomerName;

  const paymentMethod: 'Cash' | 'UPI' | 'Udhar' =
    candidate.paymentMethod === 'UPI'
      ? 'UPI'
      : candidate.paymentMethod === 'Udhar'
      ? 'Udhar'
      : 'Cash';

  const expenseCategory: ExpenseCategory = ALLOWED_EXPENSE_CATEGORIES.includes(
    candidate.expenseCategory as ExpenseCategory
  )
    ? (candidate.expenseCategory as ExpenseCategory)
    : 'Others';

  const reportRange: 'daily' | 'weekly' | 'monthly' =
    candidate.reportRange === 'daily' || candidate.reportRange === 'weekly'
      ? candidate.reportRange
      : 'monthly';

  // Enforce strict missing-field completeness check on the backend
  const missingFields: ParsedVoiceResult['missingFields'] = [];
  if (actionType === 'sale') {
    if (!itemName) missingFields.push('itemName');
    if (!qty) missingFields.push('qty');
    if (!amount) missingFields.push('amount');
  } else if (actionType === 'stock') {
    if (!itemName) missingFields.push('itemName');
    if (!qty) missingFields.push('qty');
  } else if (actionType === 'udhar' || actionType === 'payment') {
    if (!customerName) missingFields.push('customerName');
    if (!amount) missingFields.push('amount');
  } else if (actionType === 'expense') {
    if (!amount) missingFields.push('amount');
  }

  const needsMoreInfo = missingFields.length > 0;
  let followUpQuestion: string | undefined;
  if (needsMoreInfo) {
    followUpQuestion =
      detectedLang === 'te'
        ? `దయచేసి అవసరమైన వివరాలు (${missingFields.join(', ')}) నమోదు చేయండి.`
        : `Please provide the missing ${missingFields.join(' and ')}${itemName ? ` for ${itemName}` : ''}.`;
  }

  let summary = rawText;
  if (actionType === 'sale') {
    summary = !needsMoreInfo
      ? `Sale: ${itemName} ${qty} ${unit} (₹${amount!.toLocaleString('en-IN')})`
      : `Sale: ${itemName ?? 'Product'} (missing ${missingFields.join(', ')})`;
  } else if (actionType === 'stock') {
    summary = !needsMoreInfo
      ? `Restock: +${qty} ${unit} ${itemName}`
      : 'Add items to stock (details needed)';
  } else if (actionType === 'udhar') {
    summary = !needsMoreInfo
      ? `Customer Udhar: ₹${amount!.toLocaleString('en-IN')} added for ${customerName}`
      : 'Record customer udhar (details needed)';
  } else if (actionType === 'payment') {
    summary = !needsMoreInfo
      ? `Payment Received: ₹${amount!.toLocaleString('en-IN')} from ${customerName} (${paymentMethod})`
      : 'Record customer repayment (details needed)';
  } else if (actionType === 'expense') {
    summary = !needsMoreInfo
      ? `Expense (${expenseCategory}): ${itemName ?? expenseCategory} — ₹${amount!.toLocaleString('en-IN')}`
      : `Expense (${expenseCategory}): amount needed`;
  } else if (actionType === 'query_sales') {
    summary = "Check today's total sales";
  } else if (actionType === 'query_low_stock') {
    summary = 'Show low stock products';
  } else if (actionType === 'query_report') {
    summary = `Generate ${reportRange} business report`;
  } else if (actionType === 'query_udhar') {
    summary = 'Check total customer udhar balance';
  } else if (actionType === 'query_stock_item') {
    summary = `Check available stock for ${itemName ?? 'product'}`;
  }

  return {
    detectedLang,
    rawText,
    actionType,
    isQuery,
    summary,
    needsMoreInfo,
    missingFields,
    followUpQuestion,
    productId: matchedProduct?.id ?? null,
    itemName,
    qty,
    unit,
    amount,
    customerId: matchedCustomer?.id ?? null,
    customerName: customerName ?? (actionType === 'sale' ? 'Walk-in Customer' : undefined),
    expenseCategory: actionType === 'expense' ? expenseCategory : undefined,
    paymentMethod,
    reportRange: actionType === 'query_report' ? reportRange : undefined,
    aiUsed: true,
  };
}

export async function interpretVoiceCommand(
  rawText: string,
  preferredLang: VoiceLang,
  products: ShopProductRef[],
  customers: ShopCustomerRef[],
  fetchImpl: typeof fetch = fetch
): Promise<{ parsed: ParsedVoiceResult; aiStatus: PublicAiStatus; fallbackNotice?: string }> {
  const aiStatus = getPublicAiStatus();
  const cfg = getAiConfig();

  if (!cfg.configured) {
    const parsed = parseVoiceCommandServer(rawText, preferredLang, products, customers);
    return {
      parsed,
      aiStatus,
      fallbackNotice: aiStatus.message,
    };
  }

  const prompt = buildPrompt(rawText, preferredLang, products, customers);

  try {
    let rawContent = '';

    if (cfg.provider === 'openai') {
      const endpoint = cfg.baseUrl || 'https://api.openai.com/v1/chat/completions';
      const resp = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model,
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: 'Return valid JSON only.' },
            { role: 'user', content: prompt },
          ],
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!resp.ok) {
        throw new Error(`OpenAI provider error (${resp.status})`);
      }
      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawContent = data.choices?.[0]?.message?.content ?? '';
    } else {
      // Default: Google Gemini REST API
      const base = cfg.baseUrl || 'https://generativelanguage.googleapis.com/v1beta';
      const url = `${base}/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const resp = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!resp.ok) {
        throw new Error(`Gemini provider error (${resp.status})`);
      }
      const data = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      rawContent = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    }

    const cleaned = stripJsonCodeFence(rawContent);
    const json = JSON.parse(cleaned) as Record<string, unknown>;
    const validated = validateAndNormalizeAiAction(json, rawText, preferredLang, products, customers);

    if (!validated) {
      throw new Error('AI response failed backend action validation.');
    }

    return { parsed: validated, aiStatus };
  } catch (err) {
    console.warn('[ai] Falling back to local voice parser:', err instanceof Error ? err.message : err);
    const parsed = parseVoiceCommandServer(rawText, preferredLang, products, customers);
    return {
      parsed,
      aiStatus,
      fallbackNotice: `AI provider unavailable (${err instanceof Error ? err.message : 'error'}). Used local voice fallback.`,
    };
  }
}
