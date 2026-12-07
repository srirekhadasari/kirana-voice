import React, { useMemo, useState } from 'react';
import { ArrowLeft, Edit3, History, Minus, Package, Plus, Search, Trash2, AlertTriangle, X } from 'lucide-react';
import { InventoryItem, ProductCategory, StockMovement } from '../types/shop';

interface StockManagementViewProps {
  inventory: InventoryItem[];
  stockMovements: StockMovement[];
  onAdjustStock: (id: string, delta: number, reason?: string) => void;
  onAddProduct: (item: Omit<InventoryItem, 'id' | 'soldToday'>) => void;
  onEditProduct: (id: string, updates: Omit<InventoryItem, 'id' | 'soldToday'>) => void;
  onDeleteProduct: (id: string) => void;
  onBackHome: () => void;
}

const CATEGORIES: Array<'All' | 'Low Stock' | ProductCategory> = [
  'All',
  'Low Stock',
  'Grains & Pulses',
  'Oils & Ghee',
  'Spices & Masala',
  'Dairy & Beverages',
  'Snacks & Household',
];

export const StockManagementView: React.FC<StockManagementViewProps> = ({
  inventory,
  stockMovements,
  onAdjustStock,
  onAddProduct,
  onEditProduct,
  onDeleteProduct,
  onBackHome,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | 'Low Stock' | ProductCategory>('All');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<InventoryItem | null>(null);

  const [newName, setNewName] = useState('');
  const [newTeluguName, setNewTeluguName] = useState('');
  const [newCategory, setNewCategory] = useState<ProductCategory>('Grains & Pulses');
  const [newUnit, setNewUnit] = useState('kg');
  const [newPurchasePrice, setNewPurchasePrice] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newQty, setNewQty] = useState('');
  const [newReorder, setNewReorder] = useState('15');

  const stats = useMemo(() => {
    const totalUnits = inventory.reduce((sum, item) => sum + item.stockQty, 0);
    const lowStock = inventory.filter((item) => item.stockQty <= item.reorderLevel).length;
    const totalValue = inventory.reduce((sum, item) => sum + item.stockQty * item.unitPrice, 0);
    return { totalSkus: inventory.length, totalUnits, lowStock, totalValue };
  }, [inventory]);

  const filteredItems = useMemo(() => {
    return inventory.filter((item) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.teluguName.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);

      if (!matchesSearch) return false;
      if (categoryFilter === 'All') return true;
      if (categoryFilter === 'Low Stock') return item.stockQty <= item.reorderLevel;
      return item.category === categoryFilter;
    });
  }, [inventory, search, categoryFilter]);

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPrice || newQty === '') return;
    const sellPrice = Math.max(1, Number(newPrice));
    const buyPrice = newPurchasePrice ? Math.max(0, Number(newPurchasePrice)) : Math.round(sellPrice * 0.85);
    onAddProduct({
      name: newName.trim(),
      teluguName: newTeluguName.trim() || newName.trim(),
      category: newCategory,
      unit: newUnit,
      purchasePrice: buyPrice,
      unitPrice: sellPrice,
      stockQty: Math.max(0, Number(newQty)),
      reorderLevel: Math.max(1, Number(newReorder) || 15),
    });
    setNewName('');
    setNewTeluguName('');
    setNewPurchasePrice('');
    setNewPrice('');
    setNewQty('');
    setShowAddForm(false);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editingItem.name.trim()) return;
    onEditProduct(editingItem.id, {
      name: editingItem.name.trim(),
      teluguName: editingItem.teluguName.trim() || editingItem.name.trim(),
      category: editingItem.category,
      unit: editingItem.unit,
      purchasePrice: Math.max(0, Number(editingItem.purchasePrice) || 0),
      unitPrice: Math.max(1, Number(editingItem.unitPrice) || 1),
      stockQty: Math.max(0, Number(editingItem.stockQty) || 0),
      reorderLevel: Math.max(1, Number(editingItem.reorderLevel) || 10),
    });
    setEditingItem(null);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Top Action Header */}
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
              Stock Management
            </h2>
            <p className="font-body text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4]">
              {stats.totalSkus} products · {stats.totalUnits.toLocaleString('en-IN')} total units · Inventory value ₹
              {stats.totalValue.toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-lg border border-light-outline-variant/60 dark:border-[#3E4945] bg-light-surface-container-lowest dark:bg-[#112038] px-3.5 py-2 font-label text-[13px] font-semibold text-light-on-surface dark:text-[#D7E3FF] hover:border-light-primary transition-colors whitespace-nowrap"
          >
            <History className="w-4 h-4" />
            <span>{showHistory ? 'Hide History' : `Stock History (${stockMovements.length})`}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-lg bg-light-primary px-4 py-2 font-label text-[13px] font-semibold text-light-on-primary hover:bg-light-primary-container transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{showAddForm ? 'Close Form' : 'Add Product'}</span>
          </button>
        </div>
      </div>

      {/* Add Product Drawer */}
      {showAddForm && (
        <form
          onSubmit={handleCreateProduct}
          className="rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/60 dark:border-[#3E4945] p-5 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
              Product Name (English)
            </label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Basmati Rice"
              className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[14px] text-light-on-surface dark:text-[#D7E3FF]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
              Telugu Name (Optional)
            </label>
            <input
              type="text"
              value={newTeluguName}
              onChange={(e) => setNewTeluguName(e.target.value)}
              placeholder="ఉదా. బాస్మతి బియ్యం"
              className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[14px] text-light-on-surface dark:text-[#D7E3FF]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
              Category
            </label>
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as ProductCategory)}
              className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[14px] text-light-on-surface dark:text-[#D7E3FF]"
            >
              <option value="Grains & Pulses">Grains &amp; Pulses</option>
              <option value="Oils & Ghee">Oils &amp; Ghee</option>
              <option value="Spices & Masala">Spices &amp; Masala</option>
              <option value="Dairy & Beverages">Dairy &amp; Beverages</option>
              <option value="Snacks & Household">Snacks &amp; Household</option>
            </select>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:col-span-2 lg:col-span-1">
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                Unit
              </label>
              <select
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
                className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-2 py-2 text-[14px] text-light-on-surface dark:text-[#D7E3FF]"
              >
                <option value="kg">kg</option>
                <option value="L">L</option>
                <option value="pkt">pkt</option>
                <option value="jar">jar</option>
                <option value="pcs">pcs</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                Buy (₹)
              </label>
              <input
                type="number"
                min="0"
                value={newPurchasePrice}
                onChange={(e) => setNewPurchasePrice(e.target.value)}
                placeholder="68"
                className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-2 py-2 text-[14px] text-light-on-surface dark:text-[#D7E3FF] tabular-nums"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                Sell (₹)
              </label>
              <input
                type="number"
                required
                min="1"
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                placeholder="80"
                className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-2 py-2 text-[14px] text-light-on-surface dark:text-[#D7E3FF] tabular-nums"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                Qty
              </label>
              <input
                type="number"
                required
                min="0"
                value={newQty}
                onChange={(e) => setNewQty(e.target.value)}
                placeholder="50"
                className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-2 py-2 text-[14px] text-light-on-surface dark:text-[#D7E3FF] tabular-nums"
              />
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-4 flex items-center justify-between pt-2 border-t border-light-outline-variant/40 dark:border-[#3E4945]">
            <div className="flex items-center gap-2">
              <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                Low-Stock Alert Threshold:
              </label>
              <input
                type="number"
                min="1"
                value={newReorder}
                onChange={(e) => setNewReorder(e.target.value)}
                className="w-20 rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-2 py-1 text-[13px] tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-light-primary px-5 py-2 font-label text-[13px] font-semibold text-light-on-primary hover:bg-light-primary-container transition-colors"
            >
              Save Product
            </button>
          </div>
        </form>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl bg-info-container/45 dark:bg-[#174EA6]/20 border border-light-outline-variant/40 dark:border-[#3E4945] p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-info text-on-info flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">Total Units in Shop</p>
            <p className="font-headline text-[20px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums">
              {stats.totalUnits.toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-warning-container/60 dark:bg-[#7A4200]/20 border border-light-outline-variant/40 dark:border-[#3E4945] p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-warning text-on-warning flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">Low Stock Alerts</p>
            <p className="font-headline text-[20px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums">
              {stats.lowStock} items need restock
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-success-container/50 dark:bg-[#0D5022]/20 border border-light-outline-variant/40 dark:border-[#3E4945] p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-success text-on-success flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">Estimated Stock Value</p>
            <p className="font-headline text-[20px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums">
              ₹{stats.totalValue.toLocaleString('en-IN')}
            </p>
          </div>
        </div>
      </div>

      {/* Filter & Inventory Table */}
      <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-5 shadow-sm flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Category Segmented Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-colors whitespace-nowrap ${categoryFilter === cat
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface dark:bg-[#112038] text-light-on-surface-variant dark:text-[#BDC9C4] hover:text-light-on-surface'
                  }`}
              >
                {cat === 'Low Stock' ? `Low Stock (${stats.lowStock})` : cat}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="relative w-full lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search English or Telugu name..."
              aria-label="Search products"
              className="w-full rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] pl-9 pr-3 py-2 text-[13px] text-light-on-surface dark:text-[#D7E3FF] focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="py-12 text-center flex flex-col items-center gap-2">
            <Package className="w-8 h-8 text-light-on-surface-variant/60" />
            <p className="font-title text-[15px] font-semibold text-light-on-surface dark:text-[#D7E3FF]">
              No matching products found
            </p>
            <p className="text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4]">
              Try clearing the search filter or add a new item to your shop inventory.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant/50 dark:border-[#3E4945] text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                  <th className="py-2.5 px-3">Product</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3 text-right">Buy / Sell</th>
                  <th className="py-2.5 px-3 text-right">Sold Today</th>
                  <th className="py-2.5 px-3 text-center">Current Stock</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/30 dark:divide-[#3E4945]/60 text-[13px]">
                {filteredItems.map((item) => {
                  const isOut = item.stockQty === 0;
                  const isLow = item.stockQty > 0 && item.stockQty <= item.reorderLevel;
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-light-surface-container-low/60 dark:hover:bg-[#112038] transition-colors"
                    >
                      <td className="py-3 px-3">
                        <div className="font-semibold text-light-on-surface dark:text-[#D7E3FF]">{item.name}</div>
                        <div className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                          {item.teluguName}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-light-on-surface-variant dark:text-[#BDC9C4] whitespace-nowrap">
                        {item.category}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-light-on-surface dark:text-[#D7E3FF] whitespace-nowrap">
                        <span className="text-light-on-surface-variant dark:text-[#BDC9C4] text-[11px]">
                          ₹{item.purchasePrice} /
                        </span>{' '}
                        ₹{item.unitPrice}/{item.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-light-on-surface-variant dark:text-[#BDC9C4] whitespace-nowrap">
                        {item.soldToday} {item.unit}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => onAdjustStock(item.id, -1, 'Manual stock adjustment')}
                            disabled={item.stockQty <= 0}
                            aria-label={`Decrease stock for ${item.name}`}
                            className="w-7 h-7 rounded-md border border-light-outline-variant/60 dark:border-[#3E4945] flex items-center justify-center hover:bg-light-surface-container disabled:opacity-40"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="min-w-[64px] text-center font-mono font-semibold tabular-nums text-light-on-surface dark:text-[#D7E3FF]">
                            {item.stockQty} {item.unit}
                          </span>
                          <button
                            type="button"
                            onClick={() => onAdjustStock(item.id, 5, 'Manual stock restock')}
                            aria-label={`Increase stock by 5 for ${item.name}`}
                            className="w-7 h-7 rounded-md border border-light-outline-variant/60 dark:border-[#3E4945] flex items-center justify-center hover:bg-light-surface-container"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {isOut ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-light-error-container text-light-on-error-container px-2.5 py-0.5 text-[12px] font-semibold">
                            Out of Stock
                          </span>
                        ) : isLow ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-warning-container text-on-warning-container px-2.5 py-0.5 text-[12px] font-semibold">
                            Low Stock
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md bg-success-container text-on-success-container px-2.5 py-0.5 text-[12px] font-semibold">
                            In Stock
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingItem(item)}
                            aria-label={`Edit ${item.name}`}
                            className="p-1.5 rounded-lg border border-light-outline-variant/60 dark:border-[#3E4945] hover:border-light-primary text-light-on-surface dark:text-[#D7E3FF]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingItem(item)}
                            aria-label={`Delete ${item.name}`}
                            className="p-1.5 rounded-lg border border-light-outline-variant/60 dark:border-[#3E4945] hover:border-[#BA1A1A] text-light-on-surface-variant hover:text-[#BA1A1A]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Stock Update History */}
      {showHistory && (
        <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-5 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
              Stock Update History
            </h3>
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="text-[12px] font-semibold text-light-on-surface-variant hover:text-light-on-surface"
            >
              Close
            </button>
          </div>
          {stockMovements.length === 0 ? (
            <p className="text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4]">No stock movements yet.</p>
          ) : (
            <div className="divide-y divide-light-outline-variant/30 dark:divide-[#3E4945]/60 max-h-64 overflow-y-auto">
              {stockMovements.map((m) => (
                <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                  <div>
                    <span className="font-semibold text-light-on-surface dark:text-[#D7E3FF]">{m.productName}</span>
                    <p className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                      {m.reason} · {m.source} · {m.createdAt}
                    </p>
                  </div>
                  <span
                    className={`font-mono font-bold tabular-nums ${m.changeQty >= 0 ? 'text-success dark:text-[#7BD7BD]' : 'text-[#BA1A1A]'
                      }`}
                  >
                    {m.changeQty >= 0 ? `+${m.changeQty}` : m.changeQty}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Edit Product Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/60 dark:border-[#3E4945] p-6 shadow-xl flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[18px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
                Edit Product
              </h3>
              <button type="button" onClick={() => setEditingItem(null)} aria-label="Close edit modal">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Product Name
                </label>
                <input
                  type="text"
                  required
                  value={editingItem.name}
                  onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                  className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Telugu Name
                </label>
                <input
                  type="text"
                  value={editingItem.teluguName}
                  onChange={(e) => setEditingItem({ ...editingItem, teluguName: e.target.value })}
                  className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Purchase Price (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={editingItem.purchasePrice}
                  onChange={(e) => setEditingItem({ ...editingItem, purchasePrice: Number(e.target.value) })}
                  className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px] tabular-nums"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Selling Price (₹)
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={editingItem.unitPrice}
                  onChange={(e) => setEditingItem({ ...editingItem, unitPrice: Number(e.target.value) })}
                  className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px] tabular-nums"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Available Quantity
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={editingItem.stockQty}
                  onChange={(e) => setEditingItem({ ...editingItem, stockQty: Number(e.target.value) })}
                  className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px] tabular-nums"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Low Stock Alert Level
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={editingItem.reorderLevel}
                  onChange={(e) => setEditingItem({ ...editingItem, reorderLevel: Number(e.target.value) })}
                  className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[13px] tabular-nums"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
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

      {/* Delete Confirmation Modal */}
      {deletingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/60 dark:border-[#3E4945] p-6 shadow-xl flex flex-col gap-4">
            <h3 className="font-headline text-[18px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
              Delete Product?
            </h3>
            <p className="text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4]">
              Are you sure you want to remove <strong>{deletingItem.name}</strong> from your inventory?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingItem(null)}
                className="rounded-lg border border-light-outline-variant/60 dark:border-[#3E4945] px-4 py-2 text-[13px] font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteProduct(deletingItem.id);
                  setDeletingItem(null);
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
