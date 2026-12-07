/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthView } from './components/AuthView';
import { CustomerUdharView } from './components/CustomerUdharView';
import { DashboardHome, RecentTransactionItem } from './components/DashboardHome';
import { ExpenseManagementView } from './components/ExpenseManagementView';
import { Header } from './components/Header';
import { HelpView } from './components/HelpView';
import { PaymentManagementView } from './components/PaymentManagementView';
import { ReportsView } from './components/ReportsView';
import { SalesBillingView } from './components/SalesBillingView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { StockManagementView } from './components/StockManagementView';
import {
  api,
  ApiError,
  AuthResponse,
  getStoredToken,
  getTodayIso,
  mapCustomer,
  mapExpense,
  mapPayment,
  mapProduct,
  mapSale,
  mapStockMovement,
  setStoredToken,
} from './lib/api';
import {
  CustomerUdhar,
  ExpenseCategory,
  ExpenseRecord,
  InventoryItem,
  NavView,
  ParsedVoiceCommand,
  PaymentMode,
  PaymentRecord,
  SaleLineItem,
  SaleRecord,
  ShopSettings,
  StockMovement,
  VoiceLang,
  VoiceQueryResult,
} from './types/shop';

const EMPTY_SETTINGS: ShopSettings = {
  shopName: 'Kirana Voice',
  ownerName: 'Shop Owner',
  ownerInitials: 'SO',
  defaultLang: 'te',
  lowStockThreshold: 15,
  speakConfirmations: true,
  darkMode: false,
};

export default function App() {
  const [authChecking, setAuthChecking] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loadingData, setLoadingData] = useState(false);

  const [activeView, setActiveView] = useState<NavView>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerUdhar[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [settings, setSettings] = useState<ShopSettings>(EMPTY_SETTINGS);
  const [voiceLang, setVoiceLang] = useState<VoiceLang>('te');
  const [externalPrefillCommand, setExternalPrefillCommand] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.darkMode]);

  // Online / Offline listener
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  const speakFeedback = useCallback(
    (text: string, lang: VoiceLang) => {
      if (!settings.speakConfirmations || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = lang === 'te' ? 'te-IN' : 'en-IN';
        utter.rate = 1.0;
        window.speechSynthesis.speak(utter);
      } catch {
        // ignore speech synthesis errors
      }
    },
    [settings.speakConfirmations]
  );

  const loadAllShopData = useCallback(
    async (syncLang = false) => {
      setLoadingData(true);
      try {
        const [shopRes, prodRes, movRes, salesRes, custRes, payRes, expRes] = await Promise.all([
          api.getShopSettings(),
          api.getProducts(),
          api.getStockMovements(),
          api.getSales(),
          api.getCustomers(),
          api.getPayments(),
          api.getExpenses(),
        ]);

        const today = getTodayIso();
        const mappedSales = salesRes.sales.map(mapSale);

        // Compute soldToday per product from today's sales
        const soldTodayMap: Record<string, number> = {};
        mappedSales
          .filter((s) => s.date === today)
          .forEach((s) => {
            s.items.forEach((li) => {
              if (li.itemId) {
                soldTodayMap[li.itemId] = (soldTodayMap[li.itemId] ?? 0) + li.qty;
              }
            });
          });

        setSettings(shopRes.shop);
        if (syncLang) {
          setVoiceLang(shopRes.shop.defaultLang);
        }
        setInventory(prodRes.products.map((p) => mapProduct(p, soldTodayMap)));
        setStockMovements(movRes.movements.map(mapStockMovement));
        setSales(mappedSales);
        setCustomers(custRes.customers.map(mapCustomer));
        setPayments(payRes.payments.map(mapPayment));
        setExpenses(expRes.expenses.map(mapExpense));
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setStoredToken(null);
          setIsAuthenticated(false);
          return;
        }
        showToast(err instanceof Error ? err.message : 'Failed to load shop data');
      } finally {
        setLoadingData(false);
      }
    },
    [showToast]
  );

  // Restore session on mount
  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }

    api
      .me()
      .then(async () => {
        setIsAuthenticated(true);
        await loadAllShopData(true);
      })
      .catch(() => {
        setStoredToken(null);
        setIsAuthenticated(false);
      })
      .finally(() => {
        setAuthChecking(false);
      });
  }, [loadAllShopData]);

  const handleAuthSuccess = useCallback(
    async (res: AuthResponse) => {
      setStoredToken(res.token);
      setIsAuthenticated(true);
      setActiveView('home');
      await loadAllShopData(true);
      showToast(`Welcome, ${res.user.name}!`);
    },
    [loadAllShopData, showToast]
  );

  const handleLogout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // ignore network error on logout
    }
    setStoredToken(null);
    setIsAuthenticated(false);
    setInventory([]);
    setSales([]);
    setCustomers([]);
    setPayments([]);
    setExpenses([]);
    setStockMovements([]);
    setSettings(EMPTY_SETTINGS);
    setActiveView('home');
  }, []);

  const todayIso = getTodayIso();

  // Computed Today's Overview metrics from live SQLite records
  const todaySalesList = useMemo(
    () => sales.filter((s) => s.date === todayIso),
    [sales, todayIso]
  );

  const todaySalesTotal = useMemo(
    () => todaySalesList.reduce((sum, s) => sum + s.totalAmount, 0),
    [todaySalesList]
  );

  const todayBillCount = todaySalesList.length;

  const totalStockUnits = useMemo(
    () => inventory.reduce((sum, item) => sum + item.stockQty, 0),
    [inventory]
  );

  const lowStockItems = useMemo(
    () => inventory.filter((item) => item.stockQty <= item.reorderLevel),
    [inventory]
  );

  const lowStockCount = lowStockItems.length;

  const salesByMode = useMemo(() => {
    const map: Record<PaymentMode, number> = { Cash: 0, UPI: 0, Udhar: 0 };
    todaySalesList.forEach((s) => {
      map[s.paymentMode] += s.totalAmount;
    });
    return map;
  }, [todaySalesList]);

  const recentTransactions = useMemo<RecentTransactionItem[]>(() => {
    const saleEntries: RecentTransactionItem[] = sales.slice(0, 4).map((s) => ({
      id: s.id,
      title: `Bill #${s.billNumber} · ${s.customerName}`,
      subtitle: `${s.date} · ${s.time} · ${s.paymentMode}`,
      amount: s.totalAmount,
      kind: 'sale',
    }));
    const expEntries: RecentTransactionItem[] = expenses.slice(0, 2).map((e) => ({
      id: e.id,
      title: e.description || e.category,
      subtitle: `${e.date} · ${e.category} · ${e.paymentMethod}`,
      amount: e.amount,
      kind: 'expense',
    }));
    return [...saleEntries, ...expEntries].slice(0, 5);
  }, [sales, expenses]);

  const totalUdharDue = useMemo(
    () => customers.reduce((sum, c) => sum + Math.max(0, c.balance), 0),
    [customers]
  );

  const udharCustomersDueCount = useMemo(
    () => customers.filter((c) => c.balance > 0).length,
    [customers]
  );

  const todayExpensesTotal = useMemo(
    () => expenses.filter((e) => e.date === todayIso).reduce((sum, e) => sum + e.amount, 0),
    [expenses, todayIso]
  );

  const todayExpensesCount = useMemo(
    () => expenses.filter((e) => e.date === todayIso).length,
    [expenses, todayIso]
  );

  // ── Stock handlers ──────────────────────────────────────────────────────────
  const handleAdjustStock = useCallback(
    async (id: string, delta: number, reason = 'Manual stock adjustment') => {
      try {
        await api.adjustStock(id, delta, reason);
        await loadAllShopData();
        showToast(delta > 0 ? `Added +${delta} stock` : `Reduced ${Math.abs(delta)} stock`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Stock adjustment failed');
      }
    },
    [loadAllShopData, showToast]
  );

  const handleAddProduct = useCallback(
    async (item: Omit<InventoryItem, 'id' | 'soldToday'>) => {
      try {
        await api.createProduct({
          name: item.name,
          teluguName: item.teluguName,
          category: item.category,
          unit: item.unit,
          purchasePrice: item.purchasePrice,
          sellingPrice: item.unitPrice,
          stockQty: item.stockQty,
          reorderLevel: item.reorderLevel,
        });
        await loadAllShopData();
        showToast(`Added ${item.name} to stock`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to add product');
      }
    },
    [loadAllShopData, showToast]
  );

  const handleEditProduct = useCallback(
    async (id: string, updates: Omit<InventoryItem, 'id' | 'soldToday'>) => {
      try {
        await api.updateProduct(id, {
          name: updates.name,
          teluguName: updates.teluguName,
          category: updates.category,
          unit: updates.unit,
          purchasePrice: updates.purchasePrice,
          sellingPrice: updates.unitPrice,
          reorderLevel: updates.reorderLevel,
        });
        await loadAllShopData();
        showToast(`Updated ${updates.name}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to update product');
      }
    },
    [loadAllShopData, showToast]
  );

  const handleDeleteProduct = useCallback(
    async (id: string) => {
      const target = inventory.find((i) => i.id === id);
      try {
        await api.deleteProduct(id);
        await loadAllShopData();
        showToast(`Deleted ${target?.name ?? 'product'}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to delete product');
      }
    },
    [inventory, loadAllShopData, showToast]
  );

  // ── Sales & Billing handler ─────────────────────────────────────────────────
  const handleCreateSale = useCallback(
    async (payload: {
      customerName: string;
      customerId?: string;
      items: SaleLineItem[];
      paymentMode: PaymentMode;
      source?: 'Manual' | 'Voice';
    }): Promise<SaleRecord | null> => {
      try {
        const res = await api.createSale({
          customerName: payload.customerName,
          customerId: payload.customerId,
          paymentMode: payload.paymentMode,
          source: payload.source ?? 'Manual',
          items: payload.items.map((li) => ({
            productId: Number(li.itemId),
            qty: li.qty,
            unitPrice: li.unitPrice,
          })),
        });
        const createdSale = mapSale(res.sale);
        await loadAllShopData();
        showToast(`Saved Bill #${createdSale.billNumber} (₹${createdSale.totalAmount.toLocaleString('en-IN')})`);
        return createdSale;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to create bill');
        return null;
      }
    },
    [loadAllShopData, showToast]
  );

  // ── Customer Udhar & Payment handlers ───────────────────────────────────────
  const handleAddUdhar = useCallback(
    async (customerId: string, amount: number, note: string) => {
      try {
        await api.addUdhar(customerId, amount, note);
        await loadAllShopData();
        showToast(`Added ₹${amount.toLocaleString('en-IN')} Udhar`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to add udhar');
      }
    },
    [loadAllShopData, showToast]
  );

  const handleRecordPayment = useCallback(
    async (
      customerId: string,
      amount: number,
      method: 'Cash' | 'UPI' | 'Bank',
      note: string,
      source: 'Manual' | 'Voice' = 'Manual'
    ) => {
      try {
        const res = await api.recordPayment(customerId, amount, method, note, source);
        await loadAllShopData();
        showToast(`Received ₹${amount.toLocaleString('en-IN')} from ${res.customer.name}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to record payment');
      }
    },
    [loadAllShopData, showToast]
  );

  const handleAddCustomer = useCallback(
    async (payload: { name: string; phone: string; villageOrArea: string; initialBalance: number }) => {
      try {
        await api.createCustomer(payload);
        await loadAllShopData();
        showToast(`Added customer ${payload.name}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to add customer');
      }
    },
    [loadAllShopData, showToast]
  );

  const handleEditCustomer = useCallback(
    async (id: string, payload: { name: string; teluguName?: string; phone: string; villageOrArea: string }) => {
      try {
        await api.updateCustomer(id, payload);
        await loadAllShopData();
        showToast(`Updated customer ${payload.name}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to update customer');
      }
    },
    [loadAllShopData, showToast]
  );

  // ── Expense handlers ────────────────────────────────────────────────────────
  const handleAddExpense = useCallback(
    async (payload: {
      category: ExpenseCategory;
      description: string;
      amount: number;
      date?: string;
      paymentMethod: 'Cash' | 'UPI';
      source?: 'Manual' | 'Voice';
    }) => {
      try {
        await api.createExpense(payload);
        await loadAllShopData();
        showToast(`Logged expense ₹${payload.amount.toLocaleString('en-IN')}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to add expense');
      }
    },
    [loadAllShopData, showToast]
  );

  const handleEditExpense = useCallback(
    async (
      id: string,
      payload: {
        category: ExpenseCategory;
        description: string;
        amount: number;
        date: string;
        paymentMethod: 'Cash' | 'UPI';
      }
    ) => {
      try {
        await api.updateExpense(id, payload);
        await loadAllShopData();
        showToast('Updated expense entry');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to update expense');
      }
    },
    [loadAllShopData, showToast]
  );

  const handleDeleteExpense = useCallback(
    async (id: string) => {
      try {
        await api.deleteExpense(id);
        await loadAllShopData();
        showToast('Expense entry removed');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to delete expense');
      }
    },
    [loadAllShopData, showToast]
  );

  // ── Voice Command Commit Handler ────────────────────────────────────────────
  const handleCommitVoiceCommand = useCallback(
    async (
      parsed: ParsedVoiceCommand
    ): Promise<{ message: string; queryResult?: VoiceQueryResult; error?: string }> => {
      try {
        const res = await api.executeVoice(parsed);
        if (res.kind !== 'query') {
          await loadAllShopData();
        }
        speakFeedback(res.message, parsed.detectedLang);
        showToast(res.message);
        return { message: res.message, queryResult: res.queryResult };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Voice command execution failed';
        showToast(errMsg);
        return { message: '', error: errMsg };
      }
    },
    [loadAllShopData, showToast, speakFeedback]
  );

  // ── Save Settings handler ───────────────────────────────────────────────────
  const handleSaveSettings = useCallback(
    async (next: ShopSettings) => {
      try {
        const res = await api.updateShopSettings(next);
        setSettings(res.shop);
        setVoiceLang(res.shop.defaultLang);
        showToast('Shop settings saved');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to save settings');
      }
    },
    [showToast]
  );

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface dark:bg-[#04132B] text-light-on-surface dark:text-[#D7E3FF]">
        <div className="rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 px-8 py-6 shadow-sm text-center">
          <div className="font-headline text-[18px] font-bold">Loading Kirana Voice...</div>
          <div className="font-body text-[13px] text-light-on-surface-variant mt-1">
            Verifying your shop session
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AuthView onAuthSuccess={handleAuthSuccess} />;
  }

  return (
    <div className="min-h-screen flex bg-light-surface dark:bg-[#04132B] text-light-on-surface dark:text-[#D7E3FF] p-2 sm:p-3 gap-4 transition-colors">
      <Sidebar
        activeView={activeView}
        onNavigate={setActiveView}
        shopName={settings.shopName}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 gap-4">
        <Header
          shopName={settings.shopName}
          ownerInitials={settings.ownerInitials}
          isOnline={isOnline}
          activeView={activeView}
          onNavigate={setActiveView}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onLogout={handleLogout}
        />

        <main className="flex-1 flex flex-col max-w-[1440px] w-full mx-auto px-1 sm:px-2 pb-6">
          {loadingData && inventory.length === 0 && sales.length === 0 && (
            <div className="mb-3 rounded-xl bg-info-container/40 px-4 py-2 text-[12px] font-semibold text-info">
              Syncing shop data from SQLite...
            </div>
          )}

          {activeView === 'home' && (
            <DashboardHome
              shopName={settings.shopName}
              lang={voiceLang}
              onChangeLang={setVoiceLang}
              todaySalesTotal={todaySalesTotal}
              todayBillCount={todayBillCount}
              totalStockUnits={totalStockUnits}
              lowStockCount={lowStockCount}
              totalUdharDue={totalUdharDue}
              udharCustomersDueCount={udharCustomersDueCount}
              todayExpensesTotal={todayExpensesTotal}
              todayExpensesCount={todayExpensesCount}
              lowStockItems={lowStockItems}
              recentTransactions={recentTransactions}
              salesByMode={salesByMode}
              onNavigate={setActiveView}
              onCommitVoiceCommand={handleCommitVoiceCommand}
              externalPrefillCommand={externalPrefillCommand}
              onClearExternalPrefill={() => setExternalPrefillCommand(null)}
            />
          )}

          {activeView === 'stock' && (
            <StockManagementView
              inventory={inventory}
              stockMovements={stockMovements}
              onAdjustStock={handleAdjustStock}
              onAddProduct={handleAddProduct}
              onEditProduct={handleEditProduct}
              onDeleteProduct={handleDeleteProduct}
              onBackHome={() => setActiveView('home')}
            />
          )}

          {activeView === 'sales' && (
            <SalesBillingView
              inventory={inventory}
              sales={sales}
              customers={customers}
              onCreateSale={handleCreateSale}
              onBackHome={() => setActiveView('home')}
            />
          )}

          {activeView === 'udhar' && (
            <CustomerUdharView
              customers={customers}
              onAddUdhar={handleAddUdhar}
              onRecordPayment={handleRecordPayment}
              onAddCustomer={handleAddCustomer}
              onEditCustomer={handleEditCustomer}
              onBackHome={() => setActiveView('home')}
            />
          )}

          {activeView === 'payments' && (
            <PaymentManagementView
              customers={customers}
              payments={payments}
              onRecordPayment={handleRecordPayment}
              onBackHome={() => setActiveView('home')}
            />
          )}

          {activeView === 'expenses' && (
            <ExpenseManagementView
              expenses={expenses}
              onAddExpense={handleAddExpense}
              onEditExpense={handleEditExpense}
              onDeleteExpense={handleDeleteExpense}
              onBackHome={() => setActiveView('home')}
            />
          )}

          {activeView === 'reports' && (
            <ReportsView
              sales={sales}
              expenses={expenses}
              inventory={inventory}
              customers={customers}
              payments={payments}
              onBackHome={() => setActiveView('home')}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              settings={settings}
              onSaveSettings={handleSaveSettings}
              onLogout={handleLogout}
              onBackHome={() => setActiveView('home')}
            />
          )}

          {activeView === 'help' && (
            <HelpView
              onTryVoicePhrase={(phrase, lang) => {
                setVoiceLang(lang);
                setExternalPrefillCommand(phrase);
                setActiveView('home');
              }}
              onBackHome={() => setActiveView('home')}
            />
          )}
        </main>
      </div>

      {/* Live Action Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-xl bg-light-primary text-light-on-primary px-4 py-2.5 shadow-lg font-label text-[13px] font-semibold"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
