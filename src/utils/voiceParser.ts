import { ExpenseCategory, ParsedVoiceCommand, VoiceLang } from '../types/shop';

export interface SampleVoicePhrase {
  id: string;
  lang: VoiceLang;
  categoryLabel: string;
  phrase: string;
  translationOrHint: string;
}

export const SAMPLE_VOICE_PHRASES: SampleVoicePhrase[] = [
  {
    id: 'sp-te-sale',
    lang: 'te',
    categoryLabel: 'Sale',
    phrase: 'ఈరోజు 5 కిలోల బియ్యం అమ్మాను 300 రూపాయలు.',
    translationOrHint: 'Sale: Rice 5 kg (₹300)',
  },
  {
    id: 'sp-te-udhar',
    lang: 'te',
    categoryLabel: 'Udhar',
    phrase: 'రమేష్ 500 రూపాయలు అప్పు తీసుకున్నాడు.',
    translationOrHint: 'Add ₹500 Udhar for Ramesh',
  },
  {
    id: 'sp-te-payment',
    lang: 'te',
    categoryLabel: 'Payment',
    phrase: 'రమేష్ 200 రూపాయలు కట్టాడు.',
    translationOrHint: 'Repayment: ₹200 from Ramesh',
  },
  {
    id: 'sp-te-expense',
    lang: 'te',
    categoryLabel: 'Expense',
    phrase: 'ఈరోజు కరెంట్ బిల్ 1000 రూపాయలు.',
    translationOrHint: 'Expense: Electricity Bill (₹1000)',
  },
  {
    id: 'sp-te-stock',
    lang: 'te',
    categoryLabel: 'Stock',
    phrase: '10 కిలోల కందిపప్పు స్టాక్ లో చేర్చు.',
    translationOrHint: 'Stock Restock: +10 kg Toor Dal',
  },
  {
    id: 'sp-en-sale',
    lang: 'en',
    categoryLabel: 'Sale',
    phrase: 'Sold 2 kg Sona Masoori Rice for 120 rupees.',
    translationOrHint: 'Sale: Sona Masoori Rice 2 kg (₹120)',
  },
  {
    id: 'sp-en-stock',
    lang: 'en',
    categoryLabel: 'Stock',
    phrase: 'Add 20 packets of biscuits to stock.',
    translationOrHint: 'Stock Restock: +20 pkt Biscuits',
  },
  {
    id: 'sp-en-query-sales',
    lang: 'en',
    categoryLabel: 'Query',
    phrase: "What are today's total sales?",
    translationOrHint: "Check today's total sales",
  },
  {
    id: 'sp-en-query-stock',
    lang: 'en',
    categoryLabel: 'Low Stock',
    phrase: 'Show low stock products.',
    translationOrHint: 'View low stock alerts',
  },
  {
    id: 'sp-en-report',
    lang: 'en',
    categoryLabel: 'Report',
    phrase: "Generate this month's report.",
    translationOrHint: 'Open monthly report',
  },
];

const TELUGU_ITEM_MAP: Array<{ keywords: string[]; name: string; unit: string }> = [
  { keywords: ['బియ్యం', 'biyyam', 'rice'], name: 'Sona Masoori Rice', unit: 'kg' },
  { keywords: ['కందిపప్పు', 'పప్పు', 'dal', 'toor'], name: 'Toor Dal', unit: 'kg' },
  { keywords: ['నూనె', 'oil', 'sunflower'], name: 'Sunflower Oil', unit: 'L' },
  { keywords: ['చక్కెర', 'sugar'], name: 'Sugar', unit: 'kg' },
  { keywords: ['పాలు', 'milk'], name: 'Milk Packet', unit: 'pkt' },
  { keywords: ['గోధుమ', 'పిండి', 'atta'], name: 'Wheat Atta', unit: 'kg' },
  { keywords: ['టీ', 'tea'], name: 'Tea Powder', unit: 'pkt' },
  { keywords: ['కారం', 'chilli'], name: 'Chilli Powder', unit: 'pkt' },
  { keywords: ['పసుపు', 'turmeric'], name: 'Turmeric Powder', unit: 'pkt' },
  { keywords: ['నెయ్యి', 'ghee'], name: 'Cow Ghee', unit: 'jar' },
  { keywords: ['ఉప్పు', 'salt'], name: 'Salt', unit: 'kg' },
  { keywords: ['బిస్కెట్', 'బిస్కెట్లు', 'biscuit', 'biscuits'], name: 'Biscuits', unit: 'pkt' },
  { keywords: ['సర్ఫ్', 'detergent', 'surf'], name: 'Detergent', unit: 'pkt' },
];

const KNOWN_CUSTOMERS: Array<{ keywords: string[]; name: string }> = [
  { keywords: ['రమేష్', 'ramesh'], name: 'Ramesh' },
  { keywords: ['సురేష్', 'suresh'], name: 'Suresh' },
  { keywords: ['లక్ష్మి', 'lakshmi'], name: 'Lakshmi' },
  { keywords: ['వెంకట', 'venkat'], name: 'Venkat' },
  { keywords: ['పద్మ', 'padma'], name: 'Padma' },
  { keywords: ['రాజు', 'raju'], name: 'Raju' },
  { keywords: ['కిరణ్', 'kiran'], name: 'Kiran' },
];

function extractNumbers(text: string): number[] {
  const matches = text.match(/\d+(?:\.\d+)?/g);
  return matches ? matches.map((m) => Number(m)) : [];
}

function detectTeluguScript(text: string): boolean {
  return /[\u0C00-\u0C7F]/.test(text);
}

/**
 * Local offline fallback parser (when backend /api/voice/parse is unreachable).
 * Never guesses missing quantities or amounts.
 */
export function parseVoiceCommand(rawText: string, preferredLang: VoiceLang): ParsedVoiceCommand {
  const clean = rawText.trim();
  const lower = clean.toLowerCase();
  const detectedLang: VoiceLang = detectTeluguScript(clean) ? 'te' : preferredLang;
  const nums = extractNumbers(clean);

  if (lower.includes('low stock') || lower.includes('తక్కువ స్టాక్')) {
    return {
      detectedLang,
      rawText: clean,
      actionType: 'query_low_stock',
      isQuery: true,
      needsMoreInfo: false,
      missingFields: [],
      amount: null,
      summary: 'Show low stock products',
    };
  }

  if (lower.includes('report') || lower.includes('రిపోర్ట్')) {
    return {
      detectedLang,
      rawText: clean,
      actionType: 'query_report',
      isQuery: true,
      needsMoreInfo: false,
      missingFields: [],
      amount: null,
      reportRange: lower.includes('week') ? 'weekly' : lower.includes('today') || lower.includes('daily') ? 'daily' : 'monthly',
      summary: "Generate this month's report",
    };
  }

  if ((lower.includes('what') || lower.includes('total') || lower.includes('ఎంత')) && (lower.includes('sales') || lower.includes('అమ్మకాలు'))) {
    return {
      detectedLang,
      rawText: clean,
      actionType: 'query_sales',
      isQuery: true,
      needsMoreInfo: false,
      missingFields: [],
      amount: null,
      summary: "Check today's total sales",
    };
  }

  const matchedItem = TELUGU_ITEM_MAP.find((item) => item.keywords.some((kw) => lower.includes(kw)));
  const matchedCustomer = KNOWN_CUSTOMERS.find((c) => c.keywords.some((kw) => lower.includes(kw)));
  const isUPI = lower.includes('upi') || lower.includes('phonepe') || lower.includes('gpay') || lower.includes('యూపీఐ');
  const paymentMethod: 'Cash' | 'UPI' = isUPI ? 'UPI' : 'Cash';

  if (lower.includes('స్టాక్') || lower.includes('stock') || lower.includes('restock') || lower.includes('inventory')) {
    const qty = nums.length >= 1 ? nums[0] : null;
    const itemName = matchedItem?.name;
    const unit = matchedItem?.unit ?? (lower.includes('packet') || lower.includes('ప్యాకెట్') ? 'pkt' : 'kg');
    const missingFields: Array<'itemName' | 'qty'> = [];
    if (!itemName) missingFields.push('itemName');
    if (!qty || qty <= 0) missingFields.push('qty');

    return {
      detectedLang,
      rawText: clean,
      actionType: 'stock',
      isQuery: false,
      needsMoreInfo: missingFields.length > 0,
      missingFields,
      followUpQuestion: missingFields.length > 0 ? 'Please provide the product name and quantity.' : undefined,
      itemName,
      qty,
      unit,
      amount: null,
      summary: itemName && qty ? `Restock: +${qty} ${unit} ${itemName}` : 'Add stock (details needed)',
    };
  }

  if (
    lower.includes('కట్టాడు') ||
    lower.includes('కట్టింది') ||
    lower.includes('ఇచ్చాడు') ||
    lower.includes('ఇచ్చింది') ||
    lower.includes('చెల్లించ') ||
    lower.includes('received') ||
    lower.includes('paid') ||
    lower.includes('repay')
  ) {
    const amount = nums.length >= 1 ? nums[nums.length - 1] : null;
    const customerName = matchedCustomer?.name;
    const missingFields: Array<'customerName' | 'amount'> = [];
    if (!customerName) missingFields.push('customerName');
    if (!amount || amount <= 0) missingFields.push('amount');

    return {
      detectedLang,
      rawText: clean,
      actionType: 'payment',
      isQuery: false,
      needsMoreInfo: missingFields.length > 0,
      missingFields,
      followUpQuestion: missingFields.length > 0 ? 'Please specify customer name and repayment amount.' : undefined,
      amount,
      customerName,
      paymentMethod,
      summary:
        customerName && amount
          ? `Payment Received: ₹${amount.toLocaleString('en-IN')} from ${customerName} (${paymentMethod})`
          : 'Record repayment (details needed)',
    };
  }

  if (lower.includes('ఉధార్') || lower.includes('అప్పు') || lower.includes('udhar') || lower.includes('credit')) {
    const amount = nums.length >= 1 ? nums[nums.length - 1] : null;
    const customerName = matchedCustomer?.name;
    const missingFields: Array<'customerName' | 'amount'> = [];
    if (!customerName) missingFields.push('customerName');
    if (!amount || amount <= 0) missingFields.push('amount');

    return {
      detectedLang,
      rawText: clean,
      actionType: 'udhar',
      isQuery: false,
      needsMoreInfo: missingFields.length > 0,
      missingFields,
      followUpQuestion: missingFields.length > 0 ? 'Please specify customer name and udhar amount.' : undefined,
      amount,
      customerName,
      summary:
        customerName && amount
          ? `Customer Udhar: ₹${amount.toLocaleString('en-IN')} added for ${customerName}`
          : 'Record udhar (details needed)',
    };
  }

  if (
    lower.includes('ఖర్చు') ||
    lower.includes('బిల్') ||
    lower.includes('expense') ||
    lower.includes('spent') ||
    lower.includes('electricity') ||
    lower.includes('rent') ||
    lower.includes('transport') ||
    lower.includes('కరెంట్') ||
    lower.includes('కరంట్')
  ) {
    const amount = nums.length >= 1 ? nums[nums.length - 1] : null;
    let expenseCategory: ExpenseCategory = 'Others';
    let desc = clean;

    if (lower.includes('కరెంట్') || lower.includes('కరంట్') || lower.includes('electricity')) {
      expenseCategory = 'Electricity';
      desc = 'Electricity Bill';
    } else if (lower.includes('rent') || lower.includes('అద్దె')) {
      expenseCategory = 'Rent';
      desc = 'Shop Rent';
    } else if (lower.includes('transport') || lower.includes('రవాణా')) {
      expenseCategory = 'Transport';
      desc = 'Transport & Delivery';
    } else if (lower.includes('supplier') || lower.includes('wholesale')) {
      expenseCategory = 'Supplier payments';
      desc = 'Supplier Payment';
    } else if (lower.includes('maintenance') || lower.includes('repair')) {
      expenseCategory = 'Maintenance';
      desc = 'Shop Maintenance';
    }

    return {
      detectedLang,
      rawText: clean,
      actionType: 'expense',
      isQuery: false,
      needsMoreInfo: !amount || amount <= 0,
      missingFields: !amount || amount <= 0 ? ['amount'] : [],
      followUpQuestion: !amount || amount <= 0 ? 'Please enter the expense amount in ₹.' : undefined,
      amount,
      expenseCategory,
      paymentMethod,
      itemName: desc,
      summary: amount ? `Expense (${expenseCategory}): ${desc} — ₹${amount.toLocaleString('en-IN')}` : 'Expense (amount needed)',
    };
  }

  // Sale
  const itemName = matchedItem?.name;
  const unit = matchedItem?.unit ?? 'kg';
  const qty = nums.length >= 1 ? nums[0] : null;
  const amount = nums.length >= 2 ? nums[1] : null;
  const missingFields: Array<'itemName' | 'qty' | 'amount'> = [];
  if (!itemName) missingFields.push('itemName');
  if (!qty || qty <= 0) missingFields.push('qty');
  if (!amount || amount <= 0) missingFields.push('amount');

  return {
    detectedLang,
    rawText: clean,
    actionType: 'sale',
    isQuery: false,
    needsMoreInfo: missingFields.length > 0,
    missingFields,
    followUpQuestion:
      missingFields.length > 0 ? `Please provide ${missingFields.join(' and ')} before saving.` : undefined,
    itemName,
    qty,
    unit,
    amount,
    paymentMethod,
    customerName: matchedCustomer?.name ?? 'Walk-in Customer',
    summary:
      itemName && qty && amount
        ? `Sale: ${itemName} ${qty} ${unit} (₹${amount.toLocaleString('en-IN')})`
        : `Sale: ${itemName ?? 'Product'} (missing ${missingFields.join(', ')})`,
  };
}
