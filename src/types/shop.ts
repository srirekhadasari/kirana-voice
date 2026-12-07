export type NavView =
  | 'home'
  | 'stock'
  | 'sales'
  | 'udhar'
  | 'payments'
  | 'expenses'
  | 'reports'
  | 'settings'
  | 'help';

export type VoiceLang = 'te' | 'en';

export type ProductCategory =
  | 'Grains & Pulses'
  | 'Oils & Ghee'
  | 'Spices & Masala'
  | 'Dairy & Beverages'
  | 'Snacks & Household';

export interface InventoryItem {
  id: string;
  name: string;
  teluguName: string;
  category: ProductCategory;
  unit: string;
  purchasePrice: number;
  unitPrice: number;
  stockQty: number;
  reorderLevel: number;
  soldToday: number;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  changeQty: number;
  reason: string;
  source: 'Manual' | 'Sale' | 'Voice';
  createdAt: string;
}

export interface SaleLineItem {
  itemId?: string;
  name: string;
  qty: number;
  unit: string;
  unitPrice: number;
  total: number;
}

export type PaymentMode = 'Cash' | 'UPI' | 'Udhar';

export interface SaleRecord {
  id: string;
  billNumber: string;
  date: string;
  time: string;
  customerName: string;
  items: SaleLineItem[];
  totalAmount: number;
  paymentMode: PaymentMode;
  source: 'Manual' | 'Voice';
}

export interface UdharTransaction {
  id: string;
  date: string;
  type: 'credit' | 'repayment';
  amount: number;
  note: string;
  paymentMethod?: 'Cash' | 'UPI' | 'Bank';
}

export interface CustomerUdhar {
  id: string;
  name: string;
  teluguName?: string;
  phone: string;
  villageOrArea: string;
  balance: number;
  lastUpdated: string;
  transactions: UdharTransaction[];
}

export interface PaymentRecord {
  id: string;
  date: string;
  time: string;
  customerId: string;
  customerName: string;
  amount: number;
  method: 'Cash' | 'UPI' | 'Bank';
  note: string;
  source: 'Manual' | 'Voice';
}

export type ExpenseCategory =
  | 'Electricity'
  | 'Transport'
  | 'Rent'
  | 'Supplier payments'
  | 'Maintenance'
  | 'Others';

export interface ExpenseRecord {
  id: string;
  date: string;
  time: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  paymentMethod: 'Cash' | 'UPI';
  source: 'Manual' | 'Voice';
}

export interface ShopSettings {
  shopName: string;
  ownerName: string;
  ownerInitials: string;
  defaultLang: VoiceLang;
  lowStockThreshold: number;
  speakConfirmations: boolean;
  darkMode: boolean;
}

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

export interface ParsedVoiceCommand {
  detectedLang: VoiceLang;
  rawText: string;
  actionType: VoiceActionType;
  isQuery?: boolean;
  summary: string;
  needsMoreInfo?: boolean;
  missingFields?: Array<'itemName' | 'qty' | 'amount' | 'customerName'>;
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
  aiUsed?: boolean;
}

export interface VoiceQueryResult {
  type: string;
  title: string;
  answerEn: string;
  answerTe: string;
  navigateTo?: NavView;
  reportRange?: 'daily' | 'weekly' | 'monthly';
  data?: Record<string, unknown>;
}
