/**
 * Frontend REST API Client for Kirana Voice
 * Automatically attaches Authorization: Bearer <token> and maps DB snake_case rows
 * to the frontend TypeScript types.
 */
import type {
  CustomerUdhar,
  ExpenseCategory,
  ExpenseRecord,
  InventoryItem,
  ParsedVoiceCommand,
  PaymentMode,
  PaymentRecord,
  ProductCategory,
  SaleRecord,
  ShopSettings,
  StockMovement,
  VoiceLang,
  VoiceQueryResult,
} from '../types/shop';

const TOKEN_STORAGE_KEY = 'kirana_voice_auth_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`/api${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(res.status, data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/* ── Row Mappers ─────────────────────────────────────────────────────────── */
interface RawProduct {
  id: number;
  name: string;
  telugu_name: string;
  category: string;
  unit: string;
  purchase_price: number;
  selling_price: number;
  stock_qty: number;
  reorder_level: number;
}

interface RawStockMovement {
  id: number;
  product_id: number | null;
  product_name: string;
  change_qty: number;
  reason: string;
  source: 'Manual' | 'Sale' | 'Voice';
  created_at: string;
}

interface RawSaleItem {
  product_id: number | null;
  product_name: string;
  qty: number;
  unit: string;
  unit_price: number;
  total: number;
}

interface RawSale {
  id: number;
  bill_number: string;
  date: string;
  time: string;
  customer_name: string;
  total_amount: number;
  payment_mode: PaymentMode;
  source: 'Manual' | 'Voice';
  items?: RawSaleItem[];
}

interface RawCustomerTx {
  id: number;
  date: string;
  type: 'credit' | 'repayment';
  amount: number;
  note: string;
  payment_method?: 'Cash' | 'UPI' | 'Bank' | null;
}

interface RawCustomer {
  id: number;
  name: string;
  telugu_name?: string | null;
  phone: string;
  village_or_area: string;
  balance: number;
  last_updated: string;
  transactions?: RawCustomerTx[];
}

interface RawPayment {
  id: number;
  date: string;
  time: string;
  customer_id: number | null;
  customer_name: string;
  amount: number;
  method: 'Cash' | 'UPI' | 'Bank';
  note: string;
  source: 'Manual' | 'Voice';
}

interface RawExpense {
  id: number;
  date: string;
  time: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  payment_method: 'Cash' | 'UPI';
  source: 'Manual' | 'Voice';
}

export function mapProduct(r: RawProduct, soldTodayMap?: Record<string, number>): InventoryItem {
  return {
    id: String(r.id),
    name: r.name,
    teluguName: r.telugu_name || '',
    category: (r.category || 'Grains & Pulses') as ProductCategory,
    unit: r.unit,
    purchasePrice: Number(r.purchase_price ?? 0),
    unitPrice: Number(r.selling_price ?? 0),
    stockQty: Number(r.stock_qty ?? 0),
    reorderLevel: Number(r.reorder_level ?? 15),
    soldToday: soldTodayMap?.[String(r.id)] ?? 0,
  };
}

export function mapStockMovement(r: RawStockMovement): StockMovement {
  return {
    id: String(r.id),
    productId: r.product_id ? String(r.product_id) : '',
    productName: r.product_name,
    changeQty: Number(r.change_qty),
    reason: r.reason,
    source: r.source,
    createdAt: r.created_at,
  };
}

export function mapSale(r: RawSale): SaleRecord {
  return {
    id: String(r.id),
    billNumber: r.bill_number,
    date: r.date,
    time: r.time,
    customerName: r.customer_name || 'Walk-in Customer',
    items: (r.items ?? []).map((li) => ({
      itemId: li.product_id ? String(li.product_id) : undefined,
      name: li.product_name,
      qty: Number(li.qty),
      unit: li.unit,
      unitPrice: Number(li.unit_price),
      total: Number(li.total),
    })),
    totalAmount: Number(r.total_amount),
    paymentMode: r.payment_mode,
    source: r.source,
  };
}

export function mapCustomer(r: RawCustomer): CustomerUdhar {
  return {
    id: String(r.id),
    name: r.name,
    teluguName: r.telugu_name ?? undefined,
    phone: r.phone,
    villageOrArea: r.village_or_area || '',
    balance: Number(r.balance ?? 0),
    lastUpdated: (r.last_updated || '').slice(0, 10),
    transactions: (r.transactions ?? []).map((t) => ({
      id: String(t.id),
      date: t.date,
      type: t.type,
      amount: Number(t.amount),
      note: t.note,
      paymentMethod: t.payment_method ?? undefined,
    })),
  };
}

export function mapPayment(r: RawPayment): PaymentRecord {
  return {
    id: String(r.id),
    date: r.date,
    time: r.time,
    customerId: r.customer_id ? String(r.customer_id) : '',
    customerName: r.customer_name,
    amount: Number(r.amount),
    method: r.method,
    note: r.note,
    source: r.source,
  };
}

export function mapExpense(r: RawExpense): ExpenseRecord {
  return {
    id: String(r.id),
    date: r.date,
    time: r.time,
    category: r.category,
    description: r.description,
    amount: Number(r.amount),
    paymentMethod: r.payment_method,
    source: r.source,
  };
}

/* ── API Endpoints ───────────────────────────────────────────────────────── */
export interface AuthResponse {
  token: string;
  user: { id: number; name: string; email: string };
  shop: { id: number; shopName: string };
}

export const api = {
  // Health
  health: () =>
    request<{
      ok: boolean;
      aiConfigured: boolean;
      aiProvider: string | null;
      aiModel: string | null;
      aiMessage: string;
    }>('/health'),

  // Auth
  register: (payload: { name: string; email: string; password: string; shopName: string }) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),

  login: (payload: { email: string; password: string }) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),

  logout: () => request<{ message: string }>('/auth/logout', { method: 'POST' }),

  me: () =>
    request<{
      user: { id: number; name: string; email: string };
      shop: { id: number; shopName: string };
    }>('/auth/me'),

  // Shop settings
  getShopSettings: () => request<{ shop: ShopSettings & { id: number; ownerEmail: string } }>('/shops/me'),

  updateShopSettings: (payload: Partial<ShopSettings>) =>
    request<{ shop: ShopSettings & { id: number; ownerEmail: string } }>('/shops/me', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Products
  getProducts: () => request<{ products: RawProduct[] }>('/products'),
  getStockMovements: () => request<{ movements: RawStockMovement[] }>('/products/movements'),
  createProduct: (payload: {
    name: string;
    teluguName?: string;
    category: string;
    unit: string;
    purchasePrice: number;
    sellingPrice: number;
    stockQty: number;
    reorderLevel: number;
  }) => request<{ product: RawProduct }>('/products', { method: 'POST', body: JSON.stringify(payload) }),

  updateProduct: (
    id: string,
    payload: {
      name: string;
      teluguName?: string;
      category: string;
      unit: string;
      purchasePrice: number;
      sellingPrice: number;
      reorderLevel: number;
    }
  ) => request<{ product: RawProduct }>(`/products/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  deleteProduct: (id: string) => request<{ message: string }>(`/products/${id}`, { method: 'DELETE' }),

  adjustStock: (id: string, delta: number, reason: string) =>
    request<{ product: RawProduct; newQty: number }>(`/products/${id}/adjust`, {
      method: 'POST',
      body: JSON.stringify({ delta, reason, source: 'Manual' }),
    }),

  // Sales
  getSales: () => request<{ sales: RawSale[] }>('/sales'),
  createSale: (payload: {
    customerName: string;
    customerId?: string;
    items: Array<{ productId: number; qty: number; unitPrice: number }>;
    paymentMode: PaymentMode;
    source?: 'Manual' | 'Voice';
  }) => request<{ sale: RawSale; billNumber: string; totalAmount: number }>('/sales', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      customerId: payload.customerId ? Number(payload.customerId) : undefined,
    }),
  }),

  // Customers & Udhar
  getCustomers: () => request<{ customers: RawCustomer[]; totalOutstanding: number }>('/customers'),
  createCustomer: (payload: {
    name: string;
    phone: string;
    villageOrArea: string;
    initialBalance: number;
  }) => request<{ customer: RawCustomer }>('/customers', { method: 'POST', body: JSON.stringify(payload) }),

  updateCustomer: (
    id: string,
    payload: { name: string; teluguName?: string; phone: string; villageOrArea: string }
  ) => request<{ customer: RawCustomer }>(`/customers/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  addUdhar: (customerId: string, amount: number, note: string) =>
    request<{ customer: RawCustomer; message: string }>(`/customers/${customerId}/udhar`, {
      method: 'POST',
      body: JSON.stringify({ amount, note }),
    }),

  // Payments
  getPayments: () => request<{ payments: RawPayment[]; totalCollected: number }>('/payments'),
  recordPayment: (
    customerId: string,
    amount: number,
    method: 'Cash' | 'UPI' | 'Bank',
    note: string,
    source: 'Manual' | 'Voice' = 'Manual'
  ) =>
    request<{ payment: RawPayment; customer: RawCustomer }>('/payments', {
      method: 'POST',
      body: JSON.stringify({ customerId: Number(customerId), amount, method, note, source }),
    }),

  // Expenses
  getExpenses: () => request<{ expenses: RawExpense[]; total: number }>('/expenses'),
  createExpense: (payload: {
    category: ExpenseCategory;
    description: string;
    amount: number;
    date?: string;
    paymentMethod: 'Cash' | 'UPI';
    source?: 'Manual' | 'Voice';
  }) => request<{ expense: RawExpense }>('/expenses', { method: 'POST', body: JSON.stringify(payload) }),

  updateExpense: (
    id: string,
    payload: {
      category: ExpenseCategory;
      description: string;
      amount: number;
      date: string;
      paymentMethod: 'Cash' | 'UPI';
    }
  ) => request<{ expense: RawExpense }>(`/expenses/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  deleteExpense: (id: string) => request<{ message: string }>(`/expenses/${id}`, { method: 'DELETE' }),

  // Voice
  parseVoice: (text: string, lang: VoiceLang) =>
    request<{
      parsed: ParsedVoiceCommand;
      aiStatus?: { aiConfigured: boolean; aiProvider: string | null; aiModel: string | null; message: string };
      fallbackNotice?: string;
    }>('/voice/parse', {
      method: 'POST',
      body: JSON.stringify({ text, lang }),
    }),

  executeVoice: (parsed: ParsedVoiceCommand) =>
    request<{ kind: string; message: string; queryResult?: VoiceQueryResult }>('/voice/execute', {
      method: 'POST',
      body: JSON.stringify(parsed),
    }),
};
