import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Edit3, History, Plus, Search, UserPlus, Users, X } from 'lucide-react';
import { CustomerUdhar } from '../types/shop';

interface CustomerUdharViewProps {
  customers: CustomerUdhar[];
  onAddUdhar: (customerId: string, amount: number, note: string) => void;
  onRecordPayment: (customerId: string, amount: number, method: 'Cash' | 'UPI' | 'Bank', note: string) => void;
  onAddCustomer: (payload: { name: string; phone: string; villageOrArea: string; initialBalance: number }) => void;
  onEditCustomer: (id: string, payload: { name: string; teluguName?: string; phone: string; villageOrArea: string }) => void;
  onBackHome: () => void;
}

export const CustomerUdharView: React.FC<CustomerUdharViewProps> = ({
  customers,
  onAddUdhar,
  onRecordPayment,
  onAddCustomer,
  onEditCustomer,
  onBackHome,
}) => {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'due' | 'settled'>('all');
  const [activeModal, setActiveModal] = useState<{
    type: 'udhar' | 'repay';
    customer: CustomerUdhar;
  } | null>(null);
  const [historyCustomerId, setHistoryCustomerId] = useState<string | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<CustomerUdhar | null>(null);
  const [amountInput, setAmountInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [payMethod, setPayMethod] = useState<'Cash' | 'UPI'>('Cash');

  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newArea, setNewArea] = useState('');
  const [newOpeningBalance, setNewOpeningBalance] = useState('');

  const summary = useMemo(() => {
    const totalDue = customers.reduce((sum, c) => sum + c.balance, 0);
    const dueCount = customers.filter((c) => c.balance > 0).length;
    return { totalDue, dueCount, totalCustomers: customers.length };
  }, [customers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      const matchesQ =
        !q ||
        c.name.toLowerCase().includes(q) ||
        (c.teluguName?.toLowerCase().includes(q) ?? false) ||
        c.phone.includes(q) ||
        c.villageOrArea.toLowerCase().includes(q);
      if (!matchesQ) return false;
      if (filterMode === 'due') return c.balance > 0;
      if (filterMode === 'settled') return c.balance === 0;
      return true;
    });
  }, [customers, search, filterMode]);

  const handleTransactionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModal) return;
    const amt = Number(amountInput);
    if (!amt || amt <= 0) return;

    if (activeModal.type === 'udhar') {
      onAddUdhar(activeModal.customer.id, amt, noteInput.trim() || 'Shop credit entry');
    } else {
      onRecordPayment(activeModal.customer.id, amt, payMethod, noteInput.trim() || 'Udhar repayment');
    }
    setActiveModal(null);
    setAmountInput('');
    setNoteInput('');
  };

  const handleCreateCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onAddCustomer({
      name: newName.trim(),
      phone: newPhone.trim() || '98000 00000',
      villageOrArea: newArea.trim() || 'Local Area',
      initialBalance: Math.max(0, Number(newOpeningBalance) || 0),
    });
    setNewName('');
    setNewPhone('');
    setNewArea('');
    setNewOpeningBalance('');
    setShowAddCustomer(false);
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
              Customer Udhar (Khata)
            </h2>
            <p className="font-body text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4]">
              {summary.dueCount} customers due · Total receivable ₹{summary.totalDue.toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAddCustomer((p) => !p)}
          className="inline-flex items-center gap-2 rounded-lg bg-light-primary px-4 py-2 font-label text-[13px] font-semibold text-light-on-primary hover:bg-light-primary-container transition-colors whitespace-nowrap"
        >
          <UserPlus className="w-4 h-4" />
          <span>{showAddCustomer ? 'Close Form' : 'Add Customer'}</span>
        </button>
      </div>

      {showAddCustomer && (
        <form
          onSubmit={handleCreateCustomer}
          className="rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/60 dark:border-[#3E4945] p-5 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end"
        >
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
              Customer Name
            </label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Srinivas Rao"
              className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
              Phone Number
            </label>
            <input
              type="text"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="98480 12345"
              className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
              Street / Area
            </label>
            <input
              type="text"
              value={newArea}
              onChange={(e) => setNewArea(e.target.value)}
              placeholder="Gandhi Nagar"
              className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px]"
            />
          </div>
          <div className="flex gap-2 items-end">
            <div className="flex-1 flex flex-col gap-1">
              <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                Opening Udhar (₹)
              </label>
              <input
                type="number"
                min="0"
                value={newOpeningBalance}
                onChange={(e) => setNewOpeningBalance(e.target.value)}
                placeholder="0"
                className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px] tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-light-primary px-4 py-2 font-label text-[13px] font-semibold text-light-on-primary hover:bg-light-primary-container"
            >
              Save
            </button>
          </div>
        </form>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl bg-warning-container/60 dark:bg-[#7A4200]/20 border border-light-outline-variant/40 dark:border-[#3E4945] p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-warning text-on-warning flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">Total Udhar Outstanding</p>
            <p className="font-headline text-[20px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums">
              ₹{summary.totalDue.toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-info-container/45 dark:bg-[#174EA6]/20 border border-light-outline-variant/40 dark:border-[#3E4945] p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-info text-on-info flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">Customers with Due</p>
            <p className="font-headline text-[20px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums">
              {summary.dueCount} of {summary.totalCustomers}
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-success-container/50 dark:bg-[#0D5022]/20 border border-light-outline-variant/40 dark:border-[#3E4945] p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-success text-on-success flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">Settled Accounts</p>
            <p className="font-headline text-[20px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums">
              {summary.totalCustomers - summary.dueCount} cleared
            </p>
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-5 shadow-sm flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {(['all', 'due', 'settled'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold capitalize transition-colors ${
                  filterMode === mode
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface dark:bg-[#112038] text-light-on-surface-variant dark:text-[#BDC9C4]'
                }`}
              >
                {mode === 'all' ? 'All Customers' : mode === 'due' ? 'Due Balance' : 'Settled'}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, or area..."
              className="w-full rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] pl-9 pr-3 py-2 text-[13px]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant/50 dark:border-[#3E4945] text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-3">Phone &amp; Area</th>
                <th className="py-2.5 px-3">Last Activity</th>
                <th className="py-2.5 px-3 text-right">Balance Due</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/30 dark:divide-[#3E4945]/60 text-[13px]">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-light-surface-container-low/60 dark:hover:bg-[#112038]">
                  <td className="py-3 px-3">
                    <div className="font-semibold text-light-on-surface dark:text-[#D7E3FF]">{c.name}</div>
                    {c.teluguName && (
                      <div className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4]">{c.teluguName}</div>
                    )}
                  </td>
                  <td className="py-3 px-3 text-light-on-surface-variant dark:text-[#BDC9C4]">
                    <div className="font-mono text-[12px] tabular-nums">{c.phone}</div>
                    <div className="text-[12px]">{c.villageOrArea}</div>
                  </td>
                  <td className="py-3 px-3 text-[12px] font-mono tabular-nums text-light-on-surface-variant dark:text-[#BDC9C4]">
                    {c.lastUpdated}
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                    {c.balance > 0 ? (
                      <span className="text-on-warning-container dark:text-[#FCD34D]">
                        ₹{c.balance.toLocaleString('en-IN')}
                      </span>
                    ) : (
                      <span className="text-success dark:text-[#7BD7BD]">₹0 (Settled)</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setHistoryCustomerId(c.id)}
                        aria-label={`View history for ${c.name}`}
                        title="Transaction History"
                        className="p-1.5 rounded-lg border border-light-outline-variant/60 dark:border-[#3E4945] hover:border-light-primary text-light-on-surface dark:text-[#D7E3FF]"
                      >
                        <History className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCustomer(c)}
                        aria-label={`Edit ${c.name}`}
                        title="Edit Customer"
                        className="p-1.5 rounded-lg border border-light-outline-variant/60 dark:border-[#3E4945] hover:border-light-primary text-light-on-surface dark:text-[#D7E3FF]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveModal({ type: 'udhar', customer: c });
                          setAmountInput('');
                          setNoteInput('');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-light-outline-variant/60 dark:border-[#3E4945] px-2.5 py-1 text-[12px] font-semibold text-light-on-surface dark:text-[#D7E3FF] hover:border-light-primary"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Credit</span>
                      </button>
                      <button
                        type="button"
                        disabled={c.balance <= 0}
                        onClick={() => {
                          setActiveModal({ type: 'repay', customer: c });
                          setAmountInput(String(c.balance));
                          setNoteInput('');
                        }}
                        className="rounded-lg bg-light-primary px-2.5 py-1 text-[12px] font-semibold text-light-on-primary hover:bg-light-primary-container disabled:opacity-40"
                      >
                        Receive
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Credit / Repayment Modal */}
      {activeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <form
            onSubmit={handleTransactionSubmit}
            className="w-full max-w-md rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/60 dark:border-[#3E4945] p-6 shadow-xl flex flex-col gap-4"
          >
            <h3 className="font-headline text-[18px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
              {activeModal.type === 'udhar'
                ? `Add Udhar — ${activeModal.customer.name}`
                : `Receive Payment — ${activeModal.customer.name}`}
            </h3>
            <p className="text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4]">
              Current Balance Due: <strong className="font-mono tabular-nums">₹{activeModal.customer.balance.toLocaleString('en-IN')}</strong>
            </p>

            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                Amount (₹)
              </label>
              <input
                type="number"
                required
                min="1"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="500"
                className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[14px] font-mono tabular-nums"
              />
            </div>

            {activeModal.type === 'repay' && (
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Payment Method
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Cash', 'UPI'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPayMethod(m)}
                      className={`py-2 rounded-lg text-[13px] font-semibold border ${
                        payMethod === m
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface dark:bg-[#112038] border-light-outline-variant/60 dark:border-[#3E4945]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                Note (Optional)
              </label>
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder={activeModal.type === 'udhar' ? 'e.g. Rice & cooking oil' : 'e.g. PhonePe transfer'}
                className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-lg border border-light-outline-variant/60 dark:border-[#3E4945] px-4 py-2 text-[13px] font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-light-primary px-4 py-2 text-[13px] font-semibold text-light-on-primary hover:bg-light-primary-container"
              >
                Save Entry
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Individual Customer Transaction History Modal */}
      {historyCustomerId && (() => {
        const cust = customers.find((c) => c.id === historyCustomerId);
        if (!cust) return null;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/60 dark:border-[#3E4945] p-6 shadow-xl flex flex-col gap-4 max-h-[80vh]">
              <div className="flex items-center justify-between border-b border-light-outline-variant/40 dark:border-[#3E4945] pb-3">
                <div>
                  <h3 className="font-headline text-[18px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
                    {cust.name} — Udhar Ledger
                  </h3>
                  <p className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                    {cust.phone} · Outstanding: ₹{cust.balance.toLocaleString('en-IN')}
                  </p>
                </div>
                <button type="button" onClick={() => setHistoryCustomerId(null)} aria-label="Close history">
                  <X className="w-4 h-4" />
                </button>
              </div>
              {cust.transactions.length === 0 ? (
                <p className="text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4] py-4">
                  No transactions recorded for this customer yet.
                </p>
              ) : (
                <div className="divide-y divide-light-outline-variant/30 dark:divide-[#3E4945]/60 overflow-y-auto pr-1">
                  {cust.transactions.map((t) => (
                    <div key={t.id} className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                      <div>
                        <span className="font-semibold text-light-on-surface dark:text-[#D7E3FF]">
                          {t.type === 'credit' ? 'Credit Given' : `Repayment (${t.paymentMethod ?? 'Cash'})`}
                        </span>
                        <p className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                          {t.date} · {t.note}
                        </p>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          t.type === 'credit'
                            ? 'text-on-warning-container dark:text-[#FCD34D]'
                            : 'text-success dark:text-[#7BD7BD]'
                        }`}
                      >
                        {t.type === 'credit' ? '+' : '-'}₹{t.amount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Edit Customer Modal */}
      {editingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editingCustomer.name.trim()) return;
              onEditCustomer(editingCustomer.id, {
                name: editingCustomer.name.trim(),
                teluguName: editingCustomer.teluguName?.trim() || undefined,
                phone: editingCustomer.phone.trim() || '98000 00000',
                villageOrArea: editingCustomer.villageOrArea.trim() || 'Local Area',
              });
              setEditingCustomer(null);
            }}
            className="w-full max-w-md rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/60 dark:border-[#3E4945] p-6 shadow-xl flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[18px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
                Edit Customer
              </h3>
              <button type="button" onClick={() => setEditingCustomer(null)} aria-label="Close edit customer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={editingCustomer.name}
                  onChange={(e) => setEditingCustomer({ ...editingCustomer, name: e.target.value })}
                  className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={editingCustomer.phone}
                  onChange={(e) => setEditingCustomer({ ...editingCustomer, phone: e.target.value })}
                  className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Street / Area
                </label>
                <input
                  type="text"
                  value={editingCustomer.villageOrArea}
                  onChange={(e) => setEditingCustomer({ ...editingCustomer, villageOrArea: e.target.value })}
                  className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCustomer(null)}
                className="rounded-lg border border-light-outline-variant/60 dark:border-[#3E4945] px-4 py-2 text-[13px] font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-light-primary px-4 py-2 text-[13px] font-semibold text-light-on-primary hover:bg-light-primary-container"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
