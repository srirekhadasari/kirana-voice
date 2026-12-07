import React, { useMemo, useState } from 'react';
import { ArrowLeft, Minus, Plus, Printer, ReceiptText, Search, Trash2, X } from 'lucide-react';
import { CustomerUdhar, InventoryItem, PaymentMode, SaleLineItem, SaleRecord } from '../types/shop';

interface SalesBillingViewProps {
  inventory: InventoryItem[];
  sales: SaleRecord[];
  customers: CustomerUdhar[];
  onCreateSale: (payload: {
    customerName: string;
    customerId?: string;
    items: SaleLineItem[];
    paymentMode: PaymentMode;
  }) => Promise<SaleRecord | null>;
  onBackHome: () => void;
}

export const SalesBillingView: React.FC<SalesBillingViewProps> = ({
  inventory,
  sales,
  customers,
  onCreateSale,
  onBackHome,
}) => {
  const [searchItem, setSearchItem] = useState('');
  const [cart, setCart] = useState<SaleLineItem[]>([]);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Cash');
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(customers[0]?.id ?? '');
  const [selectedBill, setSelectedBill] = useState<SaleRecord | null>(null);
  const [stockError, setStockError] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    const q = searchItem.trim().toLowerCase();
    return inventory.filter(
      (i) =>
        !q ||
        i.name.toLowerCase().includes(q) ||
        i.teluguName.toLowerCase().includes(q)
    );
  }, [inventory, searchItem]);

  const cartTotal = useMemo(() => cart.reduce((sum, item) => sum + item.total, 0), [cart]);

  const addToCart = (item: InventoryItem) => {
    setStockError(null);
    if (item.stockQty <= 0) {
      setStockError(`${item.name} is out of stock.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.itemId === item.id);
      if (existing) {
        if (existing.qty + 1 > item.stockQty) {
          setStockError(`Only ${item.stockQty} ${item.unit} of ${item.name} available in stock.`);
          return prev;
        }
        return prev.map((c) =>
          c.itemId === item.id
            ? { ...c, qty: c.qty + 1, total: (c.qty + 1) * c.unitPrice }
            : c
        );
      }
      return [
        ...prev,
        {
          itemId: item.id,
          name: item.name,
          qty: 1,
          unit: item.unit,
          unitPrice: item.unitPrice,
          total: item.unitPrice,
        },
      ];
    });
  };

  const updateCartQty = (itemId: string | undefined, delta: number) => {
    setStockError(null);
    const invItem = inventory.find((i) => i.id === itemId);
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.itemId !== itemId) return c;
          const nextQty = c.qty + delta;
          if (nextQty <= 0) return null;
          if (invItem && nextQty > invItem.stockQty) {
            setStockError(`Cannot exceed available stock (${invItem.stockQty} ${invItem.unit}) for ${invItem.name}.`);
            return c;
          }
          return { ...c, qty: nextQty, total: nextQty * c.unitPrice };
        })
        .filter((x): x is SaleLineItem => x !== null)
    );
  };

  const handleCompleteBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;

    const effectiveCustId = selectedCustomerId || customers[0]?.id || '';
    const cust =
      paymentMode === 'Udhar'
        ? customers.find((c) => c.id === effectiveCustId)
        : undefined;

    if (paymentMode === 'Udhar' && !cust) {
      setStockError('Please add a customer first before creating an Udhar bill.');
      return;
    }

    const finalCustomerName =
      paymentMode === 'Udhar' && cust
        ? cust.name
        : customerName.trim() || 'Walk-in Customer';

    const created = await onCreateSale({
      customerName: finalCustomerName,
      customerId: cust?.id,
      items: cart,
      paymentMode,
    });

    if (created) {
      setCart([]);
      setCustomerName('Walk-in Customer');
      setSelectedBill(created);
    }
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
              Sales &amp; Billing
            </h2>
            <p className="font-body text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4]">
              Create quick Cash, UPI, or Udhar bills and automatically deduct stock
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: POS Quick Bill Builder */}
        <section className="xl:col-span-7 rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-5 shadow-sm flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
              New Bill Builder
            </h3>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchItem}
                onChange={(e) => setSearchItem(e.target.value)}
                placeholder="Tap item to add to bill..."
                className="w-full rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] pl-9 pr-3 py-1.5 text-[13px] text-light-on-surface dark:text-[#D7E3FF]"
              />
            </div>
          </div>

          {/* Quick-Add Product Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
            {filteredProducts.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={item.stockQty <= 0}
                onClick={() => addToCart(item)}
                className="text-left rounded-xl border border-light-outline-variant/50 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] p-3 hover:border-light-primary disabled:opacity-45 disabled:cursor-not-allowed transition-colors flex flex-col justify-between gap-1"
              >
                <div className="font-semibold text-[13px] text-light-on-surface dark:text-[#D7E3FF] line-clamp-1">
                  {item.name}
                </div>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-mono font-semibold text-light-primary dark:text-[#7BD7BD] tabular-nums">
                    ₹{item.unitPrice}/{item.unit}
                  </span>
                  <span className={`tabular-nums ${item.stockQty <= 0 ? 'text-[#BA1A1A] font-semibold' : 'text-light-on-surface-variant dark:text-[#BDC9C4]'}`}>
                    {item.stockQty <= 0 ? 'Out of stock' : `${item.stockQty} left`}
                  </span>
                </div>
              </button>
            ))}
          </div>

          {stockError && (
            <div className="rounded-lg bg-light-error-container text-light-on-error-container px-3 py-2 text-[12px] font-semibold">
              {stockError}
            </div>
          )}

          {/* Cart Items */}
          <form onSubmit={handleCompleteBill} className="pt-4 border-t border-light-outline-variant/40 dark:border-[#3E4945] flex flex-col gap-4">
            {cart.length === 0 ? (
              <div className="py-6 text-center text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                Select products above to start building a customer bill.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {cart.map((line) => (
                  <div
                    key={line.itemId || line.name}
                    className="flex items-center justify-between gap-3 rounded-lg bg-light-surface dark:bg-[#112038] px-3 py-2 border border-light-outline-variant/40 dark:border-[#3E4945]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-light-on-surface dark:text-[#D7E3FF] truncate">
                        {line.name}
                      </p>
                      <p className="text-[11px] font-mono text-light-on-surface-variant dark:text-[#BDC9C4] tabular-nums">
                        ₹{line.unitPrice} × {line.qty} {line.unit}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCartQty(line.itemId, -1)}
                        className="w-7 h-7 rounded-md border border-light-outline-variant/60 dark:border-[#3E4945] flex items-center justify-center"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center font-mono text-[13px] font-semibold tabular-nums">
                        {line.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(line.itemId, 1)}
                        className="w-7 h-7 rounded-md border border-light-outline-variant/60 dark:border-[#3E4945] flex items-center justify-center"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="w-20 text-right font-mono text-[13px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums shrink-0">
                      ₹{line.total.toLocaleString('en-IN')}
                    </div>

                    <button
                      type="button"
                      onClick={() => updateCartQty(line.itemId, -line.qty)}
                      aria-label={`Remove ${line.name}`}
                      className="p-1 text-light-on-surface-variant hover:text-[#BA1A1A]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Payment Mode & Customer */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Payment Mode
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['Cash', 'UPI', 'Udhar'] as PaymentMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPaymentMode(mode)}
                      className={`py-2 rounded-lg text-[12px] font-semibold border transition-colors ${
                        paymentMode === mode
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface dark:bg-[#112038] text-light-on-surface dark:text-[#D7E3FF] border-light-outline-variant/60 dark:border-[#3E4945]'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                  {paymentMode === 'Udhar' ? 'Select Udhar Customer' : 'Customer Name (Optional)'}
                </label>
                {paymentMode === 'Udhar' ? (
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                    className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px] text-light-on-surface dark:text-[#D7E3FF]"
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (Due: ₹{c.balance})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Walk-in Customer"
                    className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px] text-light-on-surface dark:text-[#D7E3FF]"
                  />
                )}
              </div>
            </div>

            {/* Total & Save */}
            <div className="flex items-center justify-between pt-3 border-t border-light-outline-variant/40 dark:border-[#3E4945]">
              <div>
                <p className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4]">Grand Total</p>
                <p className="font-headline text-[24px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums">
                  ₹{cartTotal.toLocaleString('en-IN')}
                </p>
              </div>
              <button
                type="submit"
                disabled={cart.length === 0}
                className="rounded-xl bg-light-primary px-6 py-2.5 font-label text-[14px] font-semibold text-light-on-primary hover:bg-light-primary-container disabled:opacity-45 transition-colors"
              >
                Complete &amp; Save Bill
              </button>
            </div>
          </form>
        </section>

        {/* Right: Recent Bills Ledger */}
        <section className="xl:col-span-5 rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-5 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
              Today&apos;s Bills ({sales.length})
            </h3>
            <span className="font-mono text-[13px] font-semibold text-success dark:text-[#7BD7BD] tabular-nums">
              ₹{sales.reduce((s, b) => s + b.totalAmount, 0).toLocaleString('en-IN')}
            </span>
          </div>

          <div className="flex flex-col gap-2.5 max-h-[540px] overflow-y-auto pr-1">
            {sales.map((bill) => (
              <button
                key={bill.id}
                type="button"
                onClick={() => setSelectedBill(bill)}
                className="text-left rounded-xl border border-light-outline-variant/50 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] p-3.5 hover:border-light-primary transition-colors flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-light-on-surface dark:text-[#D7E3FF]">
                    <span className="font-mono">{bill.billNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{bill.customerName}</span>
                  </div>
                  <div className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4] mt-0.5">
                    {bill.time} · {bill.items.length} items · {bill.paymentMode} · {bill.source}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono text-[15px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums">
                    ₹{bill.totalAmount.toLocaleString('en-IN')}
                  </div>
                  <span className="text-[11px] font-semibold text-light-primary dark:text-[#7BD7BD]">
                    View Bill
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Receipt Modal */}
      {selectedBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/60 dark:border-[#3E4945] p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-light-outline-variant/40 dark:border-[#3E4945] pb-3">
              <div className="flex items-center gap-2">
                <ReceiptText className="w-5 h-5 text-light-primary dark:text-[#7BD7BD]" />
                <h4 className="font-headline text-[18px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
                  Bill #{selectedBill.billNumber}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBill(null)}
                aria-label="Close receipt"
                className="p-1.5 rounded-lg hover:bg-light-surface-container"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4] flex justify-between">
              <span>Customer: <strong className="text-light-on-surface dark:text-[#D7E3FF]">{selectedBill.customerName}</strong></span>
              <span className="tabular-nums">{selectedBill.date} · {selectedBill.time}</span>
            </div>

            <div className="divide-y divide-light-outline-variant/30 dark:divide-[#3E4945] border-y border-light-outline-variant/40 dark:border-[#3E4945] py-2">
              {selectedBill.items.map((item, idx) => (
                <div key={idx} className="py-2 flex items-center justify-between text-[13px]">
                  <div>
                    <div className="font-semibold text-light-on-surface dark:text-[#D7E3FF]">{item.name}</div>
                    <div className="text-[11px] font-mono text-light-on-surface-variant dark:text-[#BDC9C4] tabular-nums">
                      {item.qty} {item.unit} × ₹{item.unitPrice}
                    </div>
                  </div>
                  <div className="font-mono font-semibold tabular-nums">₹{item.total.toLocaleString('en-IN')}</div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                Paid via {selectedBill.paymentMode} ({selectedBill.source})
              </span>
              <span className="font-headline text-[22px] font-bold text-light-primary dark:text-[#7BD7BD] tabular-nums">
                ₹{selectedBill.totalAmount.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-light-outline-variant/40 dark:border-[#3E4945]">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-light-primary px-4 py-2 text-[13px] font-semibold text-light-on-primary hover:bg-light-primary-container"
              >
                <Printer className="w-4 h-4" />
                <span>Print Invoice</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
