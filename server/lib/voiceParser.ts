/**
 * Bilingual (Telugu + English + Mixed) Voice Command Parser
 * Shared pure TypeScript parser used by /api/voice/parse and fallback when AI API is not configured.
 */

export type VoiceLang = 'te' | 'en';

export type ExpenseCategory =
  | 'Electricity'
  | 'Transport'
  | 'Rent'
  | 'Supplier payments'
  | 'Maintenance'
  | 'Others';

export type VoiceActionType =
  | 'sale'
  | 'udhar'
  | 'payment'
  | 'expense'
  | 'stock'
  | 'query_sales'
  | 'query_low_stock'
  | 'query_report'
  | 'query_udhar'
  | 'query_stock_item';

export interface ShopProductRef {
  id: number;
  name: string;
  telugu_name: string;
  unit: string;
  selling_price: number;
  stock_qty: number;
}

export interface ShopCustomerRef {
  id: number;
  name: string;
  telugu_name: string | null;
  phone: string;
  balance: number;
}

export interface ParsedVoiceResult {
  detectedLang: VoiceLang;
  rawText: string;
  actionType: VoiceActionType;
  isQuery: boolean;
  summary: string;
  needsMoreInfo: boolean;
  missingFields: Array<'itemName' | 'qty' | 'amount' | 'customerName'>;
  followUpQuestion?: string;
  productId?: number | null;
  itemName?: string;
  qty?: number | null;
  unit?: string;
  amount: number | null;
  customerId?: number | null;
  customerName?: string;
  expenseCategory?: ExpenseCategory;
  paymentMethod?: 'Cash' | 'UPI' | 'Udhar';
  reportRange?: 'daily' | 'weekly' | 'monthly';
  aiUsed: boolean;
}

const PRODUCT_SYNONYMS: Array<{ keywords: string[]; canonicalName: string; unit: string }> = [
  { keywords: ['బియ్యం', 'biyyam', 'rice', 'sona masoori'], canonicalName: 'Sona Masoori Rice', unit: 'kg' },
  { keywords: ['కందిపప్పు', 'పప్పు', 'kandi', 'pappu', 'toor', 'dal'], canonicalName: 'Toor Dal', unit: 'kg' },
  { keywords: ['నూనె', 'noone', 'oil', 'sunflower'], canonicalName: 'Sunflower Oil', unit: 'L' },
  { keywords: ['చక్కెర', 'పంచదార', 'chekkera', 'sugar'], canonicalName: 'Sugar', unit: 'kg' },
  { keywords: ['పాలు', 'paalu', 'milk'], canonicalName: 'Milk Packet', unit: 'pkt' },
  { keywords: ['గోధుమ', 'పిండి', 'pindi', 'atta', 'wheat'], canonicalName: 'Wheat Atta', unit: 'kg' },
  { keywords: ['టీ', 'tea', 'chai'], canonicalName: 'Tea Powder', unit: 'pkt' },
  { keywords: ['కారం', 'karam', 'chilli', 'mirchi'], canonicalName: 'Chilli Powder', unit: 'pkt' },
  { keywords: ['పసుపు', 'pasupu', 'turmeric'], canonicalName: 'Turmeric Powder', unit: 'pkt' },
  { keywords: ['నెయ్యి', 'neyyi', 'ghee'], canonicalName: 'Cow Ghee', unit: 'jar' },
  { keywords: ['ఉప్పు', 'uppu', 'salt'], canonicalName: 'Salt', unit: 'kg' },
  { keywords: ['బిస్కెట్', 'బిస్కెట్లు', 'biscuit', 'biscuits', 'parle'], canonicalName: 'Biscuits', unit: 'pkt' },
  { keywords: ['సర్ఫ్', 'సబ్బు', 'detergent', 'surf', 'soap'], canonicalName: 'Detergent', unit: 'pkt' },
  { keywords: ['కాఫీ', 'coffee'], canonicalName: 'Coffee', unit: 'pkt' },
  { keywords: ['బ్రెడ్', 'bread'], canonicalName: 'Bread', unit: 'pkt' },
  { keywords: ['గుడ్లు', 'గుడ్డు', 'eggs', 'egg'], canonicalName: 'Eggs', unit: 'pcs' },
];

const TELUGU_NAME_TRANSLITERATIONS: Array<{ te: string; en: string }> = [
  { te: 'రమేష్', en: 'ramesh' },
  { te: 'సురేష్', en: 'suresh' },
  { te: 'లక్ష్మి', en: 'lakshmi' },
  { te: 'వెంకట', en: 'venkat' },
  { te: 'వెంకటేష్', en: 'venkatesh' },
  { te: 'పద్మ', en: 'padma' },
  { te: 'నరసింహ', en: 'narasimha' },
  { te: 'అనిత', en: 'anitha' },
  { te: 'కిరణ్', en: 'kiran' },
  { te: 'ప్రసాద్', en: 'prasad' },
  { te: 'మహేష్', en: 'mahesh' },
  { te: 'రాజు', en: 'raju' },
  { te: 'శ్రీనివాస్', en: 'srinivas' },
  { te: 'రవి', en: 'ravi' },
  { te: 'కృష్ణ', en: 'krishna' },
];

export function detectTeluguScript(text: string): boolean {
  return /[\u0C00-\u0C7F]/.test(text);
}

function extractNumbers(text: string): number[] {
  const matches = text.match(/\d+(?:\.\d+)?/g);
  return matches ? matches.map((m) => Number(m)) : [];
}

function detectUnit(lower: string, fallbackUnit: string): string {
  if (lower.includes('కిలో') || /\bkg\b/.test(lower) || lower.includes('kilo')) return 'kg';
  if (lower.includes('ప్యాకెట్') || lower.includes('packet') || lower.includes('pkt')) return 'pkt';
  if (lower.includes('లీటర్') || lower.includes('litre') || lower.includes('liter')) return 'L';
  if (lower.includes('jar') || lower.includes('డబ్బా')) return 'jar';
  if (lower.includes('piece') || lower.includes('pcs')) return 'pcs';
  return fallbackUnit;
}

function matchProduct(
  lower: string,
  products: ShopProductRef[]
): { product: ShopProductRef | null; synonym: (typeof PRODUCT_SYNONYMS)[number] | null } {
  const synonym = PRODUCT_SYNONYMS.find((s) => s.keywords.some((kw) => lower.includes(kw))) ?? null;

  // 1. Direct match against shop's products in SQLite (English or Telugu name)
  let product: ShopProductRef | null =
    products.find((p) => {
      const pName = p.name.toLowerCase();
      const pTe = (p.telugu_name || '').toLowerCase();
      if (lower.includes(pName)) return true;
      if (pTe && lower.includes(pTe)) return true;
      // Match significant words from product name (length >= 3)
      const words = pName.split(/\s+/).filter((w) => w.length >= 3);
      return words.some((w) => lower.includes(w));
    }) ?? null;

  // 2. If synonym matched, match DB product using synonym keywords
  if (!product && synonym) {
    product =
      products.find((p) => {
        const combined = `${p.name} ${p.telugu_name}`.toLowerCase();
        return synonym.keywords.some((kw) => combined.includes(kw));
      }) ?? null;
  }

  return { product, synonym };
}

function matchCustomer(
  clean: string,
  lower: string,
  customers: ShopCustomerRef[]
): { customer: ShopCustomerRef | null; extractedName: string | undefined } {
  // Normalize Telugu names to English transliterations for matching
  let searchText = lower;
  for (const map of TELUGU_NAME_TRANSLITERATIONS) {
    if (lower.includes(map.te)) {
      searchText += ` ${map.en}`;
    }
  }

  const matched =
    customers.find((c) => {
      const cName = c.name.toLowerCase();
      const cTe = (c.telugu_name || '').toLowerCase();
      if (searchText.includes(cName)) return true;
      if (cTe && lower.includes(cTe)) return true;
      const firstName = cName.split(/\s+/)[0];
      return firstName.length >= 3 && searchText.includes(firstName);
    }) ?? null;

  if (matched) {
    return { customer: matched, extractedName: matched.name };
  }

  // Fallback: see if a transliterated Telugu name appears
  const translit = TELUGU_NAME_TRANSLITERATIONS.find((t) => lower.includes(t.te));
  if (translit) {
    const cap = translit.en.charAt(0).toUpperCase() + translit.en.slice(1);
    return { customer: null, extractedName: cap };
  }

  // Fallback regex for English "for Ramesh" / "from Ramesh"
  const engMatch = clean.match(/\b(?:for|from|to)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
  if (engMatch?.[1]) {
    return { customer: null, extractedName: engMatch[1].trim() };
  }

  // Fallback: first Telugu word before a number if it's not a stopword
  const teStopWords = new Set(['ఈరోజు', 'నాకు', 'అతను', 'ఆమె', 'రూపాయలు', 'ఉధార్', 'అప్పు']);
  const firstToken = clean.split(/\s+/)[0]?.replace(/[.,!?]/g, '');
  if (firstToken && detectTeluguScript(firstToken) && !teStopWords.has(firstToken) && firstToken.length >= 2) {
    return { customer: null, extractedName: firstToken };
  }

  return { customer: null, extractedName: undefined };
}

export function parseVoiceCommandServer(
  rawText: string,
  preferredLang: VoiceLang,
  products: ShopProductRef[],
  customers: ShopCustomerRef[]
): ParsedVoiceResult {
  const clean = rawText.trim();
  const lower = clean.toLowerCase();
  const detectedLang: VoiceLang = detectTeluguScript(clean) ? 'te' : preferredLang;
  const nums = extractNumbers(clean);

  // ── 1. READ-ONLY QUERIES & REPORTS ──────────────────────────────────────────
  if (
    lower.includes('low stock') ||
    lower.includes('తక్కువ స్టాక్') ||
    lower.includes('స్టాక్ తక్కువ') ||
    lower.includes('reorder')
  ) {
    return {
      detectedLang,
      rawText: clean,
      actionType: 'query_low_stock',
      isQuery: true,
      needsMoreInfo: false,
      missingFields: [],
      amount: null,
      summary:
        detectedLang === 'te'
          ? 'తక్కువ స్టాక్ ఉత్పత్తులను చూపించు'
          : 'Show low stock products',
      aiUsed: false,
    };
  }

  if (
    lower.includes('report') ||
    lower.includes('రిపోర్ట్') ||
    lower.includes('నివేదిక')
  ) {
    let reportRange: 'daily' | 'weekly' | 'monthly' = 'monthly';
    if (lower.includes('today') || lower.includes('daily') || lower.includes('ఈరోజు') || lower.includes('రోజువారీ')) {
      reportRange = 'daily';
    } else if (lower.includes('week') || lower.includes('వారం')) {
      reportRange = 'weekly';
    }
    return {
      detectedLang,
      rawText: clean,
      actionType: 'query_report',
      isQuery: true,
      needsMoreInfo: false,
      missingFields: [],
      amount: null,
      reportRange,
      summary:
        detectedLang === 'te'
          ? `${reportRange === 'monthly' ? 'ఈ నెల' : reportRange === 'weekly' ? 'ఈ వారం' : 'ఈరోజు'} రిపోర్ట్ రూపొందించు`
          : `Generate ${reportRange} business report`,
      aiUsed: false,
    };
  }

  const isQuestion =
    lower.includes('what') ||
    lower.includes('how much') ||
    lower.includes('show') ||
    lower.includes('total') ||
    lower.includes('ఎంత') ||
    lower.includes('చూపించు') ||
    lower.includes('చెప్పు') ||
    clean.endsWith('?');

  if (
    isQuestion &&
    (lower.includes('sales') || lower.includes('అమ్మకాలు') || lower.includes('సేల్స్') || lower.includes('వ్యాపారం'))
  ) {
    return {
      detectedLang,
      rawText: clean,
      actionType: 'query_sales',
      isQuery: true,
      needsMoreInfo: false,
      missingFields: [],
      amount: null,
      summary:
        detectedLang === 'te'
          ? 'ఈరోజు మొత్తం అమ్మకాలు తెలుసుకోండి'
          : "Check today's total sales",
      aiUsed: false,
    };
  }

  if (
    isQuestion &&
    (lower.includes('udhar') || lower.includes('అప్పు') || lower.includes('ఉధార్') || lower.includes('balance') || lower.includes('బ్యాలెన్స్'))
  ) {
    return {
      detectedLang,
      rawText: clean,
      actionType: 'query_udhar',
      isQuery: true,
      needsMoreInfo: false,
      missingFields: [],
      amount: null,
      summary:
        detectedLang === 'te'
          ? 'మొత్తం కస్టమర్ ఉధార్ బ్యాలెన్స్ చూపించు'
          : 'Check total customer udhar balance',
      aiUsed: false,
    };
  }

  const { product: matchedProduct, synonym: matchedSynonym } = matchProduct(lower, products);

  if (
    isQuestion &&
    (lower.includes('stock') || lower.includes('స్టాక్')) &&
    (matchedProduct || matchedSynonym)
  ) {
    const itemName = matchedProduct?.name ?? matchedSynonym?.canonicalName ?? 'Product';
    return {
      detectedLang,
      rawText: clean,
      actionType: 'query_stock_item',
      isQuery: true,
      needsMoreInfo: false,
      missingFields: [],
      productId: matchedProduct?.id ?? null,
      itemName,
      amount: null,
      summary: `Check available stock for ${itemName}`,
      aiUsed: false,
    };
  }

  // ── 2. WRITE COMMANDS ───────────────────────────────────────────────────────
  const { customer: matchedCustomer, extractedName } = matchCustomer(clean, lower, customers);

  const isUPI =
    lower.includes('upi') ||
    lower.includes('phonepe') ||
    lower.includes('gpay') ||
    lower.includes('paytm') ||
    lower.includes('యూపీఐ');
  const isUdharPaymentMode =
    lower.includes('on credit') || lower.includes('udhar bill') || lower.includes('అప్పుగా అమ్మాను');
  const paymentMethod: 'Cash' | 'UPI' | 'Udhar' = isUdharPaymentMode
    ? 'Udhar'
    : isUPI
    ? 'UPI'
    : 'Cash';

  // 2A. Stock Restock
  if (
    lower.includes('స్టాక్') ||
    lower.includes('stock') ||
    lower.includes('restock') ||
    lower.includes('inventory')
  ) {
    const itemName = matchedProduct?.name ?? matchedSynonym?.canonicalName ?? undefined;
    const unit = detectUnit(lower, matchedProduct?.unit ?? matchedSynonym?.unit ?? 'kg');
    const qty = nums.length >= 1 ? nums[0] : null;
    const missingFields: ParsedVoiceResult['missingFields'] = [];
    if (!itemName) missingFields.push('itemName');
    if (!qty || qty <= 0) missingFields.push('qty');

    const needsMoreInfo = missingFields.length > 0;
    const followUpQuestion = needsMoreInfo
      ? detectedLang === 'te'
        ? 'స్టాక్ లో చేర్చాల్సిన ఉత్పత్తి పేరు మరియు పరిమాణం చెప్పండి.'
        : 'Please specify the product name and quantity to add to stock.'
      : undefined;

    return {
      detectedLang,
      rawText: clean,
      actionType: 'stock',
      isQuery: false,
      needsMoreInfo,
      missingFields,
      followUpQuestion,
      productId: matchedProduct?.id ?? null,
      itemName,
      qty,
      unit,
      amount: null,
      summary: itemName && qty
        ? `Restock: +${qty} ${unit} ${itemName}`
        : 'Add items to stock (details needed)',
      aiUsed: false,
    };
  }

  // 2B. Customer Repayment (check repayment verbs BEFORE udhar so "అప్పు కట్టాడు" = repayment!)
  if (
    lower.includes('కట్టాడు') ||
    lower.includes('కట్టింది') ||
    lower.includes('కట్టారు') ||
    lower.includes('ఇచ్చాడు') ||
    lower.includes('ఇచ్చింది') ||
    lower.includes('చెల్లించ') ||
    lower.includes('repay') ||
    lower.includes('repayment') ||
    lower.includes('received') ||
    lower.includes('paid') ||
    lower.includes('returned')
  ) {
    const amount = nums.length >= 1 ? nums[nums.length - 1] : null;
    const customerName = matchedCustomer?.name ?? extractedName;
    const missingFields: ParsedVoiceResult['missingFields'] = [];
    if (!customerName) missingFields.push('customerName');
    if (!amount || amount <= 0) missingFields.push('amount');

    const needsMoreInfo = missingFields.length > 0;
    const followUpQuestion = needsMoreInfo
      ? detectedLang === 'te'
        ? 'చెల్లింపు చేసిన కస్టమర్ పేరు మరియు మొత్తం రూపాయలు చెప్పండి.'
        : 'Please provide the customer name and repayment amount.'
      : undefined;

    return {
      detectedLang,
      rawText: clean,
      actionType: 'payment',
      isQuery: false,
      needsMoreInfo,
      missingFields,
      followUpQuestion,
      customerId: matchedCustomer?.id ?? null,
      customerName,
      amount,
      paymentMethod: isUPI ? 'UPI' : 'Cash',
      summary:
        customerName && amount
          ? `Payment Received: ₹${amount.toLocaleString('en-IN')} from ${customerName} (${isUPI ? 'UPI' : 'Cash'})`
          : 'Record customer repayment (details needed)',
      aiUsed: false,
    };
  }

  // 2C. Customer Udhar (Credit)
  if (
    lower.includes('ఉధార్') ||
    lower.includes('అప్పు') ||
    lower.includes('తీసుకున్నాడు') ||
    lower.includes('తీసుకుంది') ||
    lower.includes('udhar') ||
    lower.includes('credit') ||
    lower.includes('khata') ||
    lower.includes('borrowed')
  ) {
    const amount = nums.length >= 1 ? nums[nums.length - 1] : null;
    const customerName = matchedCustomer?.name ?? extractedName;
    const missingFields: ParsedVoiceResult['missingFields'] = [];
    if (!customerName) missingFields.push('customerName');
    if (!amount || amount <= 0) missingFields.push('amount');

    const needsMoreInfo = missingFields.length > 0;
    const followUpQuestion = needsMoreInfo
      ? detectedLang === 'te'
        ? 'ఉధార్ రాయాల్సిన కస్టమర్ పేరు మరియు మొత్తం రూపాయలు చెప్పండి.'
        : 'Please specify the customer name and udhar amount.'
      : undefined;

    return {
      detectedLang,
      rawText: clean,
      actionType: 'udhar',
      isQuery: false,
      needsMoreInfo,
      missingFields,
      followUpQuestion,
      customerId: matchedCustomer?.id ?? null,
      customerName,
      amount,
      summary:
        customerName && amount
          ? `Customer Udhar: ₹${amount.toLocaleString('en-IN')} added for ${customerName}`
          : 'Record customer udhar (details needed)',
      aiUsed: false,
    };
  }

  // 2D. Expense
  if (
    lower.includes('ఖర్చు') ||
    lower.includes('బిల్') ||
    lower.includes('expense') ||
    lower.includes('spent') ||
    lower.includes('electricity') ||
    lower.includes('power bill') ||
    lower.includes('rent') ||
    lower.includes('అద్దె') ||
    lower.includes('transport') ||
    lower.includes('రవాణా') ||
    lower.includes('maintenance') ||
    lower.includes('repair') ||
    lower.includes('supplier') ||
    lower.includes('కరెంట్') ||
    lower.includes('కరంట్') ||
    lower.includes('current')
  ) {
    const amount = nums.length >= 1 ? nums[nums.length - 1] : null;
    let expenseCategory: ExpenseCategory = 'Others';
    let desc = clean;

    if (
      lower.includes('కరెంట్') ||
      lower.includes('కరంట్') ||
      lower.includes('current') ||
      lower.includes('electricity') ||
      lower.includes('power')
    ) {
      expenseCategory = 'Electricity';
      desc = 'Electricity Bill';
    } else if (lower.includes('rent') || lower.includes('అద్దె')) {
      expenseCategory = 'Rent';
      desc = 'Shop Rent';
    } else if (
      lower.includes('transport') ||
      lower.includes('auto') ||
      lower.includes('రవాణా') ||
      lower.includes('delivery')
    ) {
      expenseCategory = 'Transport';
      desc = 'Transport & Delivery';
    } else if (lower.includes('supplier') || lower.includes('wholesale') || lower.includes('హోల్‌సేల్')) {
      expenseCategory = 'Supplier payments';
      desc = 'Supplier Payment';
    } else if (lower.includes('maintenance') || lower.includes('repair') || lower.includes('మరమ్మత్తు')) {
      expenseCategory = 'Maintenance';
      desc = 'Shop Maintenance';
    }

    const missingFields: ParsedVoiceResult['missingFields'] = [];
    if (!amount || amount <= 0) missingFields.push('amount');
    const needsMoreInfo = missingFields.length > 0;
    const followUpQuestion = needsMoreInfo
      ? detectedLang === 'te'
        ? `${desc} ఖర్చు మొత్తం ఎంత రూపాయలు?`
        : `How much was the ${desc} expense (in ₹)?`
      : undefined;

    return {
      detectedLang,
      rawText: clean,
      actionType: 'expense',
      isQuery: false,
      needsMoreInfo,
      missingFields,
      followUpQuestion,
      amount,
      expenseCategory,
      paymentMethod: isUPI ? 'UPI' : 'Cash',
      itemName: desc,
      summary: amount
        ? `Expense (${expenseCategory}): ${desc} — ₹${amount.toLocaleString('en-IN')}`
        : `Expense (${expenseCategory}): amount needed`,
      aiUsed: false,
    };
  }

  // 2E. Sale (explicit sale keywords OR matched item)
  const itemName = matchedProduct?.name ?? matchedSynonym?.canonicalName ?? undefined;
  const unit = detectUnit(lower, matchedProduct?.unit ?? matchedSynonym?.unit ?? 'kg');

  let qty: number | null = null;
  let amount: number | null = null;

  if (nums.length >= 2) {
    qty = nums[0];
    amount = nums[1];
  } else if (nums.length === 1) {
    const hasUnitWord =
      lower.includes('కిలో') ||
      /\bkg\b/.test(lower) ||
      lower.includes('kilo') ||
      lower.includes('ప్యాకెట్') ||
      lower.includes('packet') ||
      lower.includes('pkt') ||
      lower.includes('లీటర్') ||
      lower.includes('litre') ||
      lower.includes('liter');
    const hasCurrencyWord =
      lower.includes('రూపాయ') || lower.includes('rupee') || lower.includes('rs') || lower.includes('₹');

    if (hasUnitWord && !hasCurrencyWord) {
      qty = nums[0];
      if (matchedProduct && matchedProduct.selling_price > 0) {
        amount = Math.round(qty * matchedProduct.selling_price);
      }
    } else if (hasCurrencyWord && !hasUnitWord) {
      amount = nums[0];
      qty = 1;
    } else {
      // Single ambiguous number -> treat as qty if small <= 25 and unit price known, else ask
      qty = nums[0];
    }
  }

  const missingFields: ParsedVoiceResult['missingFields'] = [];
  if (!itemName) missingFields.push('itemName');
  if (!qty || qty <= 0) missingFields.push('qty');
  if (!amount || amount <= 0) missingFields.push('amount');

  const needsMoreInfo = missingFields.length > 0;
  let followUpQuestion: string | undefined;
  if (needsMoreInfo) {
    if (detectedLang === 'te') {
      const parts: string[] = [];
      if (missingFields.includes('itemName')) parts.push('వస్తువు పేరు');
      if (missingFields.includes('qty')) parts.push('పరిమాణం');
      if (missingFields.includes('amount')) parts.push('మొత్తం ధర (రూపాయలు)');
      followUpQuestion = `దయచేసి ${parts.join(', ')} చెప్పండి.`;
    } else {
      const parts: string[] = [];
      if (missingFields.includes('itemName')) parts.push('product name');
      if (missingFields.includes('qty')) parts.push('quantity');
      if (missingFields.includes('amount')) parts.push('price/amount');
      followUpQuestion = `Please provide the ${parts.join(' and ')}${itemName ? ` for ${itemName}` : ''}.`;
    }
  }

  return {
    detectedLang,
    rawText: clean,
    actionType: 'sale',
    isQuery: false,
    needsMoreInfo,
    missingFields,
    followUpQuestion,
    productId: matchedProduct?.id ?? null,
    itemName,
    qty,
    unit,
    amount,
    paymentMethod,
    customerId: matchedCustomer?.id ?? null,
    customerName: matchedCustomer?.name ?? 'Walk-in Customer',
    summary:
      itemName && qty && amount
        ? `Sale: ${itemName} ${qty} ${unit} (₹${amount.toLocaleString('en-IN')})`
        : `Sale: ${itemName ?? 'Product'} (missing ${missingFields.join(', ')})`,
    aiUsed: false,
  };
}
