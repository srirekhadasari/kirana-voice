import React, { useMemo, useState } from 'react';
import { ArrowLeft, Download, TrendingUp } from 'lucide-react';
import { getTodayIso } from '../lib/api';
import { CustomerUdhar, ExpenseRecord, InventoryItem, PaymentRecord, SaleRecord } from '../types/shop';

interface ReportsViewProps {
  sales: SaleRecord[];
  expenses: ExpenseRecord[];
  inventory: InventoryItem[];
  customers: CustomerUdhar[];
  payments: PaymentRecord[];
  onBackHome: () => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  sales,
  expenses,
  inventory,
  customers,
  payments,
  onBackHome,
}) => {
  const [range, setRange] = useState<'daily' | 'weekly' | 'monthly'>('weekly');

  const referenceToday = useMemo(() => getTodayIso(), []);

  const filteredSales = useMemo(() => {
    const refDate = new Date(referenceToday + 'T00:00:00');
    return sales.filter((s) => {
      if (range === 'daily') return s.date === referenceToday;
      const d = new Date(s.date + 'T00:00:00');
      const diffDays = Math.floor((refDate.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
      if (range === 'weekly') return diffDays >= 0 && diffDays < 7;
      return s.date.slice(0, 7) === referenceToday.slice(0, 7);
    });
  }, [sales, range, referenceToday]);

  const filteredExpenses = useMemo(() => {
    const refDate = new Date(referenceToday + 'T00:00:00');
    return expenses.filter((e) => {
      if (range === 'daily') return e.date === referenceToday;
      const d = new Date(e.date + 'T00:00:00');
      const diffDays = Math.floor((refDate.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
      if (range === 'weekly') return diffDays >= 0 && diffDays < 7;
      return e.date.slice(0, 7) === referenceToday.slice(0, 7);
    });
  }, [expenses, range, referenceToday]);

  const chartDays = useMemo(() => {
    const ref = new Date(referenceToday + 'T00:00:00');
    const days: Array<{ day: string; date: string; iso: string; sales: number; expenses: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(ref);
      d.setDate(ref.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const daySales = sales.filter((s) => s.date === iso).reduce((sum, s) => sum + s.totalAmount, 0);
      const dayExp = expenses.filter((e) => e.date === iso).reduce((sum, e) => sum + e.amount, 0);
      days.push({
        day: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        date: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        iso,
        sales: daySales,
        expenses: dayExp,
      });
    }
    return days;
  }, [sales, expenses, referenceToday]);

  const metrics = useMemo(() => {
    const revenue = filteredSales.reduce((sum, s) => sum + s.totalAmount, 0);
    const expense = filteredExpenses.reduce((sum, e) => sum + e.amount, 0);
    return {
      revenue,
      expense,
      net: revenue - expense,
      billsCount: filteredSales.length,
    };
  }, [filteredSales, filteredExpenses]);

  const stockSummary = useMemo(() => {
    const totalUnits = inventory.reduce((s, i) => s + i.stockQty, 0);
    const lowStock = inventory.filter((i) => i.stockQty <= i.reorderLevel);
    const totalValue = inventory.reduce((s, i) => s + i.stockQty * i.unitPrice, 0);
    return { totalProducts: inventory.length, totalUnits, lowStock, totalValue };
  }, [inventory]);

  const dueCustomers = useMemo(
    () => [...customers].filter((c) => c.balance > 0).sort((a, b) => b.balance - a.balance),
    [customers]
  );

  const topItems = useMemo(
    () => [...inventory].sort((a, b) => b.soldToday * b.unitPrice - a.soldToday * a.unitPrice).slice(0, 6),
    [inventory]
  );

  const maxChartVal = useMemo(
    () => Math.max(...chartDays.map((d) => d.sales), 1000),
    [chartDays]
  );

  const paymentSplit = useMemo(() => {
    const split = { Cash: 0, UPI: 0, Udhar: 0 };
    filteredSales.forEach((s) => {
      split[s.paymentMode] += s.totalAmount;
    });
    return split;
  }, [filteredSales]);

  const handleExportCsv = () => {
    const rows = [
      ['Report Range', range.toUpperCase()],
      ['Total Sales (INR)', String(metrics.revenue)],
      ['Total Expenses (INR)', String(metrics.expense)],
      ['Net Profit (INR)', String(metrics.net)],
      ['Total Bills', String(metrics.billsCount)],
      [],
      ['Bill No', 'Date', 'Time', 'Customer', 'Payment Mode', 'Source', 'Total (INR)'],
      ...filteredSales.map((s) => [
        s.billNumber,
        s.date,
        s.time,
        `"${s.customerName}"`,
        s.paymentMode,
        s.source,
        String(s.totalAmount),
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kirana-voice-${range}-report-${referenceToday}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 rounded-lg border border-light-outline-variant/60 dark:border-[#3E4945] bg-light-surface-container-lowest dark:bg-[#112038] px-3 py-2 text-[13px] font-semibold text-light-on-surface dark:text-[#D7E3FF] hover:border-light-primary transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Dashboard</span>
          </button>
          <div>
            <h2 className="font-headline text-[22px] leading-[28px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
              Business Reports
            </h2>
            <p className="font-body text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4]">
              Revenue, expenses, top-moving kirana items &amp; Udhar summary
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-light-surface-container-lowest dark:bg-[#112038] p-1 border border-light-outline-variant/60 dark:border-[#3E4945]">
            {(['daily', 'weekly', 'monthly'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setRange(tab)}
                className={`px-3 py-1 rounded-md text-[12px] font-semibold capitalize ${
                  range === tab
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant dark:text-[#BDC9C4]'
                }`}
              >
                {tab === 'daily' ? 'Daily' : tab === 'weekly' ? 'Weekly' : 'Monthly'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-light-primary px-4 py-2 font-label text-[13px] font-semibold text-light-on-primary hover:bg-light-primary-container transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl bg-success-container/50 dark:bg-[#0D5022]/25 border border-light-outline-variant/40 dark:border-[#3E4945] p-4">
          <p className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
            Total Sales ({range === 'daily' ? 'Today' : range === 'weekly' ? '7 Days' : 'This Month'})
          </p>
          <p className="font-headline text-[24px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums mt-1">
            ₹{metrics.revenue.toLocaleString('en-IN')}
          </p>
          <p className="text-[12px] text-success dark:text-[#7BD7BD] tabular-nums mt-0.5">
            {metrics.billsCount} bills recorded
          </p>
        </div>

        <div className="rounded-xl bg-warning-container/55 dark:bg-[#7A4200]/20 border border-light-outline-variant/40 dark:border-[#3E4945] p-4">
          <p className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
            Operating Expenses
          </p>
          <p className="font-headline text-[24px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums mt-1">
            ₹{metrics.expense.toLocaleString('en-IN')}
          </p>
          <p className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4] mt-0.5">
            Wholesale, electricity &amp; supplies
          </p>
        </div>

        <div className="rounded-xl bg-info-container/50 dark:bg-[#174EA6]/20 border border-light-outline-variant/40 dark:border-[#3E4945] p-4">
          <p className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
            Estimated Profit
          </p>
          <p className="font-headline text-[24px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums mt-1">
            ₹{metrics.net.toLocaleString('en-IN')}
          </p>
          <p className="text-[12px] text-info dark:text-[#93C5FD] tabular-nums mt-0.5">
            {Math.round((metrics.net / Math.max(1, metrics.revenue)) * 100)}% gross-to-expense ratio
          </p>
        </div>

        <div className="rounded-xl bg-light-surface-container dark:bg-[#1C2A43] border border-light-outline-variant/40 dark:border-[#3E4945] p-4">
          <p className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
            Udhar Collected Recently
          </p>
          <p className="font-headline text-[24px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums mt-1">
            ₹{payments.reduce((s, p) => s + p.amount, 0).toLocaleString('en-IN')}
          </p>
          <p className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4] tabular-nums mt-0.5">
            ₹{customers.reduce((s, c) => s + c.balance, 0).toLocaleString('en-IN')} still due
          </p>
        </div>
      </div>

      {/* 7-Day Sales vs Expenses Chart + Payment Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-8 rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-5 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-light-primary dark:text-[#7BD7BD]" />
              <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
                7-Day Sales vs Expenses
              </h3>
            </div>
            <div className="flex items-center gap-4 text-[12px] font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-light-primary" /> Sales
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-warning" /> Expenses
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-3 items-end h-56 pt-4 border-b border-light-outline-variant/40 dark:border-[#3E4945]">
            {chartDays.map((d) => {
              const saleH = Math.max(8, Math.round((d.sales / maxChartVal) * 100));
              const expH = Math.max(4, Math.round((d.expenses / maxChartVal) * 100));
              return (
                <div key={d.date} className="flex flex-col items-center gap-2 h-full justify-end group">
                  <div className="text-[11px] font-mono tabular-nums text-light-on-surface-variant dark:text-[#BDC9C4]">
                    ₹{(d.sales / 1000).toFixed(1)}k
                  </div>
                  <div className="w-full flex items-end justify-center gap-1.5 h-36">
                    <div
                      title={`${d.date} Sales: ₹${d.sales.toLocaleString('en-IN')}`}
                      style={{ height: `${saleH}%` }}
                      className="w-5 sm:w-6 rounded-t-md bg-light-primary transition-all"
                    />
                    <div
                      title={`${d.date} Expenses: ₹${d.expenses.toLocaleString('en-IN')}`}
                      style={{ height: `${expH}%` }}
                      className="w-3 sm:w-4 rounded-t-md bg-warning/85 transition-all"
                    />
                  </div>
                  <div className="text-center pb-1">
                    <div className="text-[12px] font-semibold text-light-on-surface dark:text-[#D7E3FF]">{d.day}</div>
                    <div className="text-[11px] text-light-on-surface-variant dark:text-[#BDC9C4]">{d.date}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Top Selling Products & Today's Mode Split */}
        <section className="xl:col-span-4 rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-5 shadow-sm flex flex-col gap-5">
          <div>
            <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-[#D7E3FF] mb-3">
              Today&apos;s Payment Split
            </h3>
            <div className="flex flex-col gap-2 text-[13px]">
              {(['UPI', 'Cash', 'Udhar'] as const).map((mode) => (
                <div key={mode} className="flex items-center justify-between">
                  <span className="font-medium text-light-on-surface-variant dark:text-[#BDC9C4]">{mode}</span>
                  <span className="font-mono font-bold tabular-nums text-light-on-surface dark:text-[#D7E3FF]">
                    ₹{paymentSplit[mode].toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-light-outline-variant/40 dark:border-[#3E4945]">
            <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-[#D7E3FF] mb-3">
              Top Moving Items Today
            </h3>
            <div className="flex flex-col gap-2.5">
              {topItems.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-2 text-[13px]">
                  <div className="min-w-0">
                    <div className="font-semibold text-light-on-surface dark:text-[#D7E3FF] truncate">
                      {item.name}
                    </div>
                    <div className="text-[11px] text-light-on-surface-variant dark:text-[#BDC9C4] tabular-nums">
                      {item.soldToday} {item.unit} sold
                    </div>
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-light-primary dark:text-[#7BD7BD] shrink-0">
                    ₹{(item.soldToday * item.unitPrice).toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Stock Summary & Customer Outstanding Balances */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-5 shadow-sm flex flex-col gap-3">
          <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
            Stock Summary ({stockSummary.totalProducts} SKUs · {stockSummary.totalUnits} units)
          </h3>
          <p className="text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4]">
            Total Retail Stock Value: <strong className="font-mono">₹{stockSummary.totalValue.toLocaleString('en-IN')}</strong> ·{' '}
            {stockSummary.lowStock.length} items at or below alert level
          </p>
          <div className="divide-y divide-light-outline-variant/30 dark:divide-[#3E4945]/60 max-h-52 overflow-y-auto">
            {stockSummary.lowStock.length === 0 ? (
              <p className="py-3 text-[13px] text-success dark:text-[#7BD7BD]">All inventory items are adequately stocked.</p>
            ) : (
              stockSummary.lowStock.map((item) => (
                <div key={item.id} className="py-2 flex items-center justify-between text-[13px]">
                  <span className="font-medium text-light-on-surface dark:text-[#D7E3FF]">{item.name}</span>
                  <span className="font-mono font-semibold text-on-warning-container dark:text-[#FCD34D]">
                    {item.stockQty} {item.unit} left (min {item.reorderLevel})
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-5 shadow-sm flex flex-col gap-3">
          <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
            Customer Outstanding Balances ({dueCustomers.length})
          </h3>
          <div className="divide-y divide-light-outline-variant/30 dark:divide-[#3E4945]/60 max-h-52 overflow-y-auto">
            {dueCustomers.length === 0 ? (
              <p className="py-3 text-[13px] text-success dark:text-[#7BD7BD]">All customer balances are settled.</p>
            ) : (
              dueCustomers.map((c) => (
                <div key={c.id} className="py-2 flex items-center justify-between text-[13px]">
                  <div>
                    <span className="font-semibold text-light-on-surface dark:text-[#D7E3FF]">{c.name}</span>
                    <span className="ml-2 text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4]">{c.phone}</span>
                  </div>
                  <span className="font-mono font-bold text-on-warning-container dark:text-[#FCD34D] tabular-nums">
                    ₹{c.balance.toLocaleString('en-IN')}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
