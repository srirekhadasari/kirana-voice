import React, { useMemo, useState } from 'react';
import { ArrowLeft, CreditCard, IndianRupee } from 'lucide-react';
import { CustomerUdhar, PaymentRecord } from '../types/shop';

interface PaymentManagementViewProps {
  customers: CustomerUdhar[];
  payments: PaymentRecord[];
  onRecordPayment: (
    customerId: string,
    amount: number,
    method: 'Cash' | 'UPI' | 'Bank',
    note: string
  ) => void;
  onBackHome: () => void;
}

export const PaymentManagementView: React.FC<PaymentManagementViewProps> = ({
  customers,
  payments,
  onRecordPayment,
  onBackHome,
}) => {
  const dueCustomers = useMemo(() => customers.filter((c) => c.balance > 0), [customers]);
  const [customerId, setCustomerId] = useState(dueCustomers[0]?.id ?? customers[0]?.id ?? '');
  const activeCustomerId = customerId || dueCustomers[0]?.id || customers[0]?.id || '';
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'Cash' | 'UPI' | 'Bank'>('UPI');
  const [note, setNote] = useState('');
  const [methodFilter, setMethodFilter] = useState<'All' | 'Cash' | 'UPI' | 'Bank'>('All');

  const filteredPayments = useMemo(() => {
    if (methodFilter === 'All') return payments;
    return payments.filter((p) => p.method === methodFilter);
  }, [payments, methodFilter]);

  const totalCollected = useMemo(
    () => payments.reduce((sum, p) => sum + p.amount, 0),
    [payments]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(amount);
    if (!activeCustomerId || !val || val <= 0) return;
    onRecordPayment(activeCustomerId, val, method, note.trim() || `${method} payment received`);
    setAmount('');
    setNote('');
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
              Payment Management
            </h2>
            <p className="font-body text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4]">
              Record Cash, UPI &amp; Bank repayments from customers · Total collected ₹{totalCollected.toLocaleString('en-IN')}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Record Received Payment Form */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-5 shadow-sm flex flex-col gap-4"
        >
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-light-primary dark:text-[#7BD7BD]" />
            <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
              Record Received Payment
            </h3>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
              Customer
            </label>
            <select
              value={activeCustomerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px]"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — Due ₹{c.balance.toLocaleString('en-IN')}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
              Amount Received (₹)
            </label>
            <input
              type="number"
              required
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 500"
              className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[14px] font-mono tabular-nums"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
              Payment Mode
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['UPI', 'Cash', 'Bank'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`py-2 rounded-lg text-[13px] font-semibold border transition-colors ${method === m
                      ? 'bg-light-primary text-light-on-primary border-light-primary'
                      : 'bg-light-surface dark:bg-[#112038] border-light-outline-variant/60 dark:border-[#3E4945]'
                    }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
              Reference / Note
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. PhonePe UTR or cash handed over"
              className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px]"
            />
          </div>

          <button
            type="submit"
            className="rounded-xl bg-light-primary px-5 py-2.5 font-label text-[14px] font-semibold text-light-on-primary hover:bg-light-primary-container transition-colors"
          >
            Save Received Payment
          </button>
        </form>

        {/* Payments History */}
        <section className="xl:col-span-7 rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-5 shadow-sm flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
              Received Payments Log
            </h3>
            <div className="flex items-center gap-1.5">
              {(['All', 'UPI', 'Cash', 'Bank'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethodFilter(m)}
                  className={`px-3 py-1 rounded-lg text-[12px] font-semibold transition-colors ${methodFilter === m
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface dark:bg-[#112038] text-light-on-surface-variant dark:text-[#BDC9C4]'
                    }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-light-outline-variant/30 dark:divide-[#3E4945]/60">
            {filteredPayments.map((p) => (
              <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                    <IndianRupee className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-[14px] text-light-on-surface dark:text-[#D7E3FF] truncate">
                      {p.customerName}
                    </div>
                    <div className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4] truncate">
                      {p.date} · {p.time} · {p.method} · {p.note}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-[15px] font-bold text-success dark:text-[#7BD7BD] tabular-nums">
                    +₹{p.amount.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[11px] text-light-on-surface-variant dark:text-[#BDC9C4]">{p.source}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
