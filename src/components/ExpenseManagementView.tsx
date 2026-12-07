import React, { useMemo, useState } from 'react';
import { ArrowLeft, Edit3, Trash2, Wallet, X } from 'lucide-react';
import { getTodayIso } from '../lib/api';
import { ExpenseCategory, ExpenseRecord } from '../types/shop';

interface ExpenseManagementViewProps {
  expenses: ExpenseRecord[];
  onAddExpense: (payload: {
    category: ExpenseCategory;
    description: string;
    amount: number;
    date?: string;
    paymentMethod: 'Cash' | 'UPI';
  }) => void;
  onEditExpense: (
    id: string,
    payload: {
      category: ExpenseCategory;
      description: string;
      amount: number;
      date: string;
      paymentMethod: 'Cash' | 'UPI';
    }
  ) => void;
  onDeleteExpense: (id: string) => void;
  onBackHome: () => void;
}

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Electricity',
  'Transport',
  'Rent',
  'Supplier payments',
  'Maintenance',
  'Others',
];

export const ExpenseManagementView: React.FC<ExpenseManagementViewProps> = ({
  expenses,
  onAddExpense,
  onEditExpense,
  onDeleteExpense,
  onBackHome,
}) => {
  const todayIso = getTodayIso();
  const [category, setCategory] = useState<ExpenseCategory>('Electricity');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayIso);
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'UPI'>('Cash');
  const [filterCat, setFilterCat] = useState<'All' | ExpenseCategory>('All');
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [deletingExpense, setDeletingExpense] = useState<ExpenseRecord | null>(null);

  const todayTotal = useMemo(
    () =>
      expenses
        .filter((e) => e.date === todayIso)
        .reduce((sum, e) => sum + e.amount, 0),
    [expenses, todayIso]
  );

  const filtered = useMemo(() => {
    if (filterCat === 'All') return expenses;
    return expenses.filter((e) => e.category === filterCat);
  }, [expenses, filterCat]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(amount);
    if (!description.trim() || !val || val <= 0) return;
    onAddExpense({
      category,
      description: description.trim(),
      amount: val,
      date,
      paymentMethod,
    });
    setDescription('');
    setAmount('');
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
              Expense Management
            </h2>
            <p className="font-body text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4]">
              Today&apos;s expenses ₹{todayTotal.toLocaleString('en-IN')} · {expenses.length} total logs
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-5 shadow-sm flex flex-col gap-4"
        >
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-light-primary dark:text-[#7BD7BD]" />
            <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
              Add Daily Expense
            </h3>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px]"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
              Description
            </label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Begum Bazaar transport auto"
              className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                Amount (₹)
              </label>
              <input
                type="number"
                required
                min="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="450"
                className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[14px] font-mono tabular-nums"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                Paid By
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['Cash', 'UPI'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`py-2 rounded-lg text-[13px] font-semibold border ${
                      paymentMethod === m
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface dark:bg-[#112038] border-light-outline-variant/60 dark:border-[#3E4945]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
              Date
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px]"
            />
          </div>

          <button
            type="submit"
            className="rounded-xl bg-light-primary px-5 py-2.5 font-label text-[14px] font-semibold text-light-on-primary hover:bg-light-primary-container transition-colors"
          >
            Save Expense
          </button>
        </form>

        <section className="xl:col-span-7 rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-5 shadow-sm flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
              Expense Logs
            </h3>
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value as 'All' | ExpenseCategory)}
              aria-label="Filter expense category"
              className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-1.5 text-[12px] font-semibold"
            >
              <option value="All">All Categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="divide-y divide-light-outline-variant/30 dark:divide-[#3E4945]/60">
            {filtered.map((exp) => (
              <div key={exp.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-[14px] text-light-on-surface dark:text-[#D7E3FF]">
                    {exp.description}
                  </div>
                  <div className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                    {exp.category} · {exp.date} · {exp.time} · {exp.paymentMethod} · {exp.source}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-[15px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums mr-1">
                    ₹{exp.amount.toLocaleString('en-IN')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingExpense(exp)}
                    aria-label={`Edit expense ${exp.description}`}
                    className="p-1.5 rounded-lg text-light-on-surface-variant hover:text-light-primary hover:bg-light-surface-container transition-colors"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingExpense(exp)}
                    aria-label={`Delete expense ${exp.description}`}
                    className="p-1.5 rounded-lg text-light-on-surface-variant hover:text-[#BA1A1A] hover:bg-light-error-container/30 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Edit Expense Modal */}
      {editingExpense && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editingExpense.description.trim() || editingExpense.amount <= 0) return;
              onEditExpense(editingExpense.id, {
                category: editingExpense.category,
                description: editingExpense.description.trim(),
                amount: Number(editingExpense.amount),
                date: editingExpense.date,
                paymentMethod: editingExpense.paymentMethod,
              });
              setEditingExpense(null);
            }}
            className="w-full max-w-md rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/60 dark:border-[#3E4945] p-6 shadow-xl flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[18px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
                Edit Expense
              </h3>
              <button type="button" onClick={() => setEditingExpense(null)} aria-label="Close edit expense">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Category
                </label>
                <select
                  value={editingExpense.category}
                  onChange={(e) => setEditingExpense({ ...editingExpense, category: e.target.value as ExpenseCategory })}
                  className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px]"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Description
                </label>
                <input
                  type="text"
                  required
                  value={editingExpense.description}
                  onChange={(e) => setEditingExpense({ ...editingExpense, description: e.target.value })}
                  className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                    Amount (₹)
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editingExpense.amount}
                    onChange={(e) => setEditingExpense({ ...editingExpense, amount: Number(e.target.value) })}
                    className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px] tabular-nums"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={editingExpense.date}
                    onChange={(e) => setEditingExpense({ ...editingExpense, date: e.target.value })}
                    className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px]"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingExpense(null)}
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

      {/* Delete Expense Confirmation */}
      {deletingExpense && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/60 dark:border-[#3E4945] p-6 shadow-xl flex flex-col gap-4">
            <h3 className="font-headline text-[18px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
              Delete Expense?
            </h3>
            <p className="text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4]">
              Remove expense <strong>{deletingExpense.description}</strong> (₹{deletingExpense.amount.toLocaleString('en-IN')})?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingExpense(null)}
                className="rounded-lg border border-light-outline-variant/60 dark:border-[#3E4945] px-4 py-2 text-[13px] font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteExpense(deletingExpense.id);
                  setDeletingExpense(null);
                }}
                className="rounded-lg bg-[#BA1A1A] px-4 py-2 text-[13px] font-semibold text-white hover:opacity-90"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
