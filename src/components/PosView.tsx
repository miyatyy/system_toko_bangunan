import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Minus,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingCart,
  Trash2,
  Truck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  PRODUCT_CATEGORIES,
  type Customer,
  type PaymentMethod,
  type PriceTier,
  type Product,
  type ProductCategory,
  type Transaction,
  type TransactionItem,
} from '../types/pos';
import { checkoutTransaction, saveCustomer } from '../services/posService';
import { formatDateTime, formatNumber, formatRupiah } from '../utils/format';
import { playSuccessBeep } from '../utils/sound';
import { ProductThumbnail } from './ProductThumbnail';

interface PosViewProps {
  products: Product[];
  customers: Customer[];
  onSavedSuccess: (message: string) => void;
}

interface CartEntry {
  productId: number;
  sku: string;
  name: string;
  unit: string;
  isRetailUnit: boolean;
  qty: number;
  maxStock: number;
  costPrice: number;
  retailPrice: number;
  contractorPrice: number;
  wholesalePrice: number;
  conversionRate?: number;
  unitWeightKg: number;
}

function getTierUnitPrice(entry: CartEntry, tier: PriceTier): number {
  const base =
    tier === 'Eceran'
      ? entry.retailPrice
      : tier === 'Tukang'
        ? entry.contractorPrice
        : entry.wholesalePrice;

  if (entry.isRetailUnit && entry.conversionRate && entry.conversionRate > 0) {
    return Math.round(base / entry.conversionRate);
  }
  return base;
}

export function PosView({ products, customers, onSavedSuccess }: PosViewProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Pilih Barang
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | 'ALL'>('ALL');
  const [cart, setCart] = useState<CartEntry[]>([]);

  // Step 2: Pilih Cara Bayar
  const [priceTier, setPriceTier] = useState<PriceTier>('Eceran');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Tunai');
  const [amountPaidInput, setAmountPaidInput] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>(() => {
    const d = new Date(Date.now() + 14 * 24 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [deliveryRequired, setDeliveryRequired] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [driverName, setDriverName] = useState('');

  // Tambah Pelanggan Sederhana
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustRole, setNewCustRole] = useState<'Umum' | 'Tukang/Mandor' | 'Kontraktor'>(
    'Tukang/Mandor'
  );
  const [newCustPhone, setNewCustPhone] = useState('');

  // Step 3: Selesai & Cetak
  const [completedTx, setCompletedTx] = useState<Transaction | null>(null);
  const [docTab, setDocTab] = useState<'receipt' | 'delivery'>('receipt');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'ALL' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
    });
  }, [products, searchQuery, selectedCategory]);

  const addToCart = (product: Product, useRetailUnit = false) => {
    if (!product.id) return;
    setError(null);

    const availableStock = useRetailUnit ? product.retailStock ?? 0 : product.stock;
    if (availableStock <= 0) {
      setError(`Maaf, stok ${product.name} sudah habis.`);
      return;
    }

    setCart((prev) => {
      const idx = prev.findIndex(
        (c) => c.productId === product.id && c.isRetailUnit === useRetailUnit
      );
      if (idx >= 0) {
        const next = [...prev];
        const current = next[idx];
        next[idx] = {
          ...current,
          qty: Math.min(current.maxStock, Number((current.qty + 1).toFixed(2))),
        };
        return next;
      }

      const defaultQty = availableStock < 1 ? availableStock : 1;
      const unitLabel =
        useRetailUnit && product.retailUnit ? product.retailUnit : product.baseUnit;
      const effectiveCost =
        useRetailUnit && product.conversionRate
          ? Math.round(product.costPrice / product.conversionRate)
          : product.costPrice;

      return [
        ...prev,
        {
          productId: product.id!,
          sku: product.sku,
          name: product.name,
          unit: unitLabel,
          isRetailUnit: useRetailUnit,
          qty: defaultQty,
          maxStock: availableStock,
          costPrice: effectiveCost,
          retailPrice: product.retailPrice,
          contractorPrice: product.contractorPrice,
          wholesalePrice: product.wholesalePrice,
          conversionRate: product.conversionRate,
          unitWeightKg:
            useRetailUnit && product.conversionRate
              ? product.unitWeightKg / product.conversionRate
              : product.unitWeightKg,
        },
      ];
    });
  };

  const adjustCartQty = (productId: number, isRetailUnit: boolean, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId || item.isRetailUnit !== isRetailUnit) return item;
          const nextQty = Math.min(item.maxStock, Number((item.qty + delta).toFixed(2)));
          return { ...item, qty: nextQty };
        })
        .filter((item) => item.qty > 0)
    );
  };

  const setCartQtyDirect = (productId: number, isRetailUnit: boolean, raw: string) => {
    const val = Number(raw);
    setCart((prev) =>
      prev.map((item) => {
        if (item.productId !== productId || item.isRetailUnit !== isRetailUnit) return item;
        if (Number.isNaN(val) || val < 0) return { ...item, qty: 0 };
        return { ...item, qty: val };
      })
    );
  };

  const removeFromCart = (productId: number, isRetailUnit: boolean) => {
    setCart((prev) =>
      prev.filter((c) => !(c.productId === productId && c.isRetailUnit === isRetailUnit))
    );
  };

  const cartItemsWithTotals: TransactionItem[] = useMemo(() => {
    return cart.map((entry) => {
      const price = getTierUnitPrice(entry, priceTier);
      return {
        productId: entry.productId,
        sku: entry.sku,
        name: entry.name,
        unit: entry.unit,
        isRetailUnit: entry.isRetailUnit,
        qty: entry.qty,
        price,
        costPrice: entry.costPrice,
        unitWeightKg: entry.unitWeightKg,
        subtotal: Math.round(price * entry.qty),
      };
    });
  }, [cart, priceTier]);

  const grandTotal = useMemo(
    () => cartItemsWithTotals.reduce((sum, i) => sum + i.subtotal, 0),
    [cartItemsWithTotals]
  );

  const totalWeightKg = useMemo(
    () =>
      Math.round(
        cart.reduce((sum, item) => sum + item.unitWeightKg * item.qty, 0) * 10
      ) / 10,
    [cart]
  );
  const totalWeightTon = (totalWeightKg / 1000).toFixed(2);
  const isOverloadPickup = totalWeightKg > 1000;

  const parsedAmountPaid = Number(amountPaidInput) || 0;
  const changeAmount =
    paymentMethod === 'Tunai' ? Math.max(0, parsedAmountPaid - grandTotal) : 0;

  const handleGoToStep2 = () => {
    setError(null);
    if (cart.length === 0) {
      setError('Silakan pilih minimal 1 barang terlebih dahulu.');
      return;
    }
    for (const item of cart) {
      if (item.qty <= 0) {
        setError(`Jumlah "${item.name}" harus lebih dari 0.`);
        return;
      }
      if (item.qty > item.maxStock) {
        setError(
          `Jumlah "${item.name}" (${item.qty} ${item.unit}) melebihi sisa stok (${item.maxStock} ${item.unit}).`
        );
        return;
      }
    }
    if (!amountPaidInput) {
      setAmountPaidInput(String(grandTotal));
    }
    setStep(2);
  };

  const handleCustomerSelect = (val: string) => {
    setSelectedCustomerId(val);
    const cust = customers.find((c) => String(c.id) === val);
    if (cust) {
      if (cust.role === 'Tukang/Mandor') setPriceTier('Tukang');
      else if (cust.role === 'Kontraktor') setPriceTier('Grosir');
      else setPriceTier('Eceran');
      if (cust.address) setDeliveryAddress(cust.address);
    }
  };

  const handleQuickAddCustomer = async () => {
    if (!newCustName.trim()) return;
    const saved = await saveCustomer({
      name: newCustName.trim(),
      role: newCustRole,
      phone: newCustPhone.trim(),
      address: '',
    });
    if (saved.id) setSelectedCustomerId(String(saved.id));
    setNewCustName('');
    setNewCustPhone('');
    setShowNewCustomer(false);
  };

  const handleConfirmTransaction = async () => {
    setError(null);
    const cust = customers.find((c) => String(c.id) === selectedCustomerId);

    if (paymentMethod === 'Kasbon/Tempo' && !cust) {
      setError('Untuk Catat Hutang, wajib pilih nama Tukang / Pelanggan terlebih dahulu.');
      return;
    }

    if (paymentMethod === 'Tunai' && parsedAmountPaid < grandTotal) {
      setError('Uang yang diterima masih kurang dari total belanja.');
      return;
    }

    setSubmitting(true);
    try {
      const tx = await checkoutTransaction({
        customerId: cust?.id,
        customerName: cust?.name ?? 'Pembeli Umum',
        priceTier,
        items: cartItemsWithTotals,
        paymentMethod,
        amountPaid: paymentMethod === 'Transfer/QRIS' ? grandTotal : parsedAmountPaid,
        dueDate: paymentMethod === 'Kasbon/Tempo' ? dueDate : undefined,
        deliveryRequired,
        deliveryAddress,
        driverName,
      });

      playSuccessBeep();
      setCompletedTx(tx);
      setDocTab('receipt');
      setStep(3);
      onSavedSuccess('Transaksi Berhasil Disimpan!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartNewTransaction = () => {
    setCart([]);
    setAmountPaidInput('');
    setSelectedCustomerId('');
    setPriceTier('Eceran');
    setPaymentMethod('Tunai');
    setDeliveryRequired(false);
    setDeliveryAddress('');
    setDriverName('');
    setCompletedTx(null);
    setError(null);
    setStep(1);
  };

  return (
    <div className="space-y-5">
      {/* Stepper Header */}
      <div className="no-print grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-xs">
        {[
          { num: 1, title: '1. Pilih Barang' },
          { num: 2, title: '2. Cara Bayar' },
          { num: 3, title: '3. Selesai & Struk' },
        ].map((s) => {
          const active = step === s.num;
          const done = step > s.num;
          return (
            <div
              key={s.num}
              className={`flex h-9 items-center justify-center rounded-lg px-2 text-center text-xs font-bold sm:text-sm ${
                active
                  ? 'bg-amber-600 text-white shadow-xs'
                  : done
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-700'
              }`}
            >
              {s.title}
            </div>
          );
        })}
      </div>

      {error && (
        <div className="no-print rounded-2xl border-2 border-rose-500 bg-rose-50 p-4 text-base font-bold text-rose-900">
          {error}
        </div>
      )}

      {/* LANGKAH 1: PILIH BARANG */}
      {step === 1 && (
        <div className="space-y-5">
          {/* Pencarian & Kategori */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari barang (Semen, Pasir, Besi, Keramik)..."
                className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-9 text-sm font-medium text-slate-950 placeholder:text-slate-400 focus:border-amber-600 focus:bg-white focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md bg-slate-200 text-slate-800"
                  aria-label="Hapus pencarian"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`h-8 shrink-0 rounded-full px-3.5 text-xs font-bold transition ${
                  selectedCategory === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                Semua
              </button>
              {PRODUCT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`h-8 shrink-0 rounded-full px-3.5 text-xs font-bold transition ${
                    selectedCategory === cat
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Keranjang Ringkas (jika sudah ada barang dipilih) */}
          {cart.length > 0 && (
            <div className="space-y-3 rounded-2xl border-2 border-amber-500 bg-amber-50 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-950">
                  <ShoppingCart className="h-6 w-6 text-amber-700" />
                  <span>Barang Dipilih ({cart.length})</span>
                </h2>
                <span className="tabular-nums text-2xl font-extrabold text-slate-950">
                  {formatRupiah(grandTotal)}
                </span>
              </div>

              <div className="space-y-3">
                {cart.map((entry, idx) => {
                  const unitPrice = getTierUnitPrice(entry, priceTier);
                  return (
                    <div
                      key={`${entry.productId}-${entry.isRetailUnit}-${idx}`}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-amber-300 bg-white p-3 sm:flex-row sm:items-center"
                    >
                      <div>
                        <div className="text-lg font-extrabold text-slate-950">{entry.name}</div>
                        <div className="text-base font-semibold text-slate-800">
                          {formatRupiah(unitPrice)} / {entry.unit} (Sisa:{' '}
                          {formatNumber(entry.maxStock)})
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => adjustCartQty(entry.productId, entry.isRetailUnit, -1)}
                          className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-slate-300 bg-slate-100 text-slate-950"
                          aria-label="Kurangi"
                        >
                          <Minus className="h-5 w-5" />
                        </button>

                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          max={entry.maxStock}
                          value={entry.qty}
                          onChange={(e) =>
                            setCartQtyDirect(entry.productId, entry.isRetailUnit, e.target.value)
                          }
                          className="h-12 w-20 rounded-xl border-2 border-slate-400 text-center tabular-nums text-xl font-extrabold text-slate-950"
                        />

                        <button
                          type="button"
                          onClick={() => adjustCartQty(entry.productId, entry.isRetailUnit, 1)}
                          className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-slate-300 bg-slate-100 text-slate-950"
                          aria-label="Tambah"
                        >
                          <Plus className="h-5 w-5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => removeFromCart(entry.productId, entry.isRetailUnit)}
                          className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-100 text-rose-800"
                          aria-label="Hapus"
                        >
                          <Trash2 className="h-5 w-5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleGoToStep2}
                className="flex min-h-[56px] w-full items-center justify-center gap-3 rounded-xl bg-amber-600 px-6 text-xl font-extrabold text-white shadow-md hover:bg-amber-500"
              >
                <span>Lanjut ke Cara Bayar</span>
                <ArrowRight className="h-6 w-6" />
              </button>
            </div>
          )}

          {/* Daftar Kartu Barang (Grid Rapi & Proporsional ala Shopee) */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-3">
            {filteredProducts.map((product) => {
              const isOut = product.stock <= 0;
              return (
                <div
                  key={product.id}
                  className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs transition hover:border-amber-500 hover:shadow-sm"
                >
                  <div>
                    <div className="relative">
                      <ProductThumbnail
                        imageUrl={product.imageUrl}
                        name={product.name}
                        category={product.category}
                        size="card"
                      />
                      <span className="absolute left-1.5 top-1.5 rounded bg-slate-900/85 px-1.5 py-0.5 text-[10px] font-bold text-amber-400">
                        {product.category.split(' ')[0]}
                      </span>
                      <span
                        className={`absolute right-1.5 top-1.5 rounded px-1.5 py-0.5 tabular-nums text-[10px] font-bold ${
                          isOut
                            ? 'bg-slate-200 text-slate-800'
                            : product.stock <= product.minStock
                              ? 'bg-rose-600 text-white'
                              : 'bg-emerald-600 text-white'
                        }`}
                      >
                        {formatNumber(product.stock)} {product.baseUnit}
                      </span>
                    </div>

                    <h3 className="mt-2 line-clamp-2 min-h-[2.4rem] text-xs font-bold leading-snug text-slate-900 sm:text-sm">
                      {product.name}
                    </h3>

                    <div className="mt-1 tabular-nums text-sm font-extrabold text-amber-700 sm:text-base">
                      {formatRupiah(product.retailPrice)}
                      <span className="text-[11px] font-semibold text-slate-500">
                        /{product.baseUnit}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-col gap-1.5">
                    <button
                      type="button"
                      disabled={isOut}
                      onClick={() => addToCart(product, false)}
                      className="flex h-9 w-full items-center justify-center gap-1 rounded-lg bg-amber-600 px-2 text-xs font-bold text-white transition hover:bg-amber-500 disabled:bg-slate-200 disabled:text-slate-500"
                    >
                      <Plus className="h-4 w-4" />
                      <span>{isOut ? 'Habis' : `Pilih`}</span>
                    </button>

                    {product.retailUnit && (product.retailStock ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => addToCart(product, true)}
                        className="flex h-8 w-full items-center justify-center gap-1 rounded-lg border border-amber-500 bg-amber-50 px-2 text-[11px] font-bold text-slate-900 hover:bg-amber-100"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>
                          {product.retailUnit} ({product.retailStock})
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* LANGKAH 2: PILIH CARA BAYAR */}
      {step === 2 && (
        <div className="mx-auto max-w-2xl space-y-5 rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b-2 border-slate-100 pb-4">
            <h2 className="text-xl font-extrabold text-slate-950">
              Pembayaran &amp; Data Pembeli
            </h2>
            <span className="tabular-nums text-2xl font-extrabold text-amber-700">
              {formatRupiah(grandTotal)}
            </span>
          </div>

          {/* Jenis Pembeli */}
          <div className="space-y-2">
            <label className="block text-base font-extrabold text-slate-950">
              Jenis Pembeli (Umum / Tukang / Borongan)
            </label>
            <div className="grid grid-cols-3 gap-3">
              {(
                [
                  { id: 'Eceran', label: 'Pembeli Umum' },
                  { id: 'Tukang', label: 'Harga Tukang' },
                  { id: 'Grosir', label: 'Harga Borongan' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPriceTier(t.id)}
                  className={`min-h-[52px] rounded-xl border-2 px-2 text-base font-extrabold transition ${
                    priceTier === t.id
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Nama Pelanggan */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-base font-extrabold text-slate-950">
                Nama Pembeli / Tukang
              </label>
              <button
                type="button"
                onClick={() => setShowNewCustomer((v) => !v)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-100 px-3 text-base font-bold text-slate-950"
              >
                <UserPlus className="h-5 w-5" />
                <span>+ Tambah Nama Baru</span>
              </button>
            </div>

            <select
              value={selectedCustomerId}
              onChange={(e) => handleCustomerSelect(e.target.value)}
              className="min-h-[52px] w-full rounded-xl border-2 border-slate-300 bg-white px-4 text-lg font-bold text-slate-950"
            >
              <option value="">Pembeli Umum (Langsung Bayar)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            {showNewCustomer && (
              <div className="space-y-3 rounded-xl border-2 border-amber-400 bg-amber-50 p-4">
                <input
                  type="text"
                  placeholder="Nama Pembeli / Tukang *"
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 bg-white px-3 text-base font-semibold"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={newCustRole}
                    onChange={(e) =>
                      setNewCustRole(e.target.value as 'Umum' | 'Tukang/Mandor' | 'Kontraktor')
                    }
                    className="min-h-[48px] rounded-xl border-2 border-slate-300 bg-white px-3 text-base font-semibold"
                  >
                    <option value="Tukang/Mandor">Tukang / Mandor</option>
                    <option value="Kontraktor">Pemborong</option>
                    <option value="Umum">Umum</option>
                  </select>
                  <input
                    type="text"
                    placeholder="No. HP / WA"
                    value={newCustPhone}
                    onChange={(e) => setNewCustPhone(e.target.value)}
                    className="min-h-[48px] rounded-xl border-2 border-slate-300 bg-white px-3 text-base font-semibold"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleQuickAddCustomer()}
                  className="min-h-[48px] w-full rounded-xl bg-slate-900 text-base font-extrabold text-white"
                >
                  Simpan Nama Pembeli
                </button>
              </div>
            )}
          </div>

          {/* Cara Bayar */}
          <div className="space-y-3">
            <label className="block text-base font-extrabold text-slate-950">
              Cara Pembayaran
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(
                [
                  { id: 'Tunai', label: 'Uang Tunai' },
                  { id: 'Transfer/QRIS', label: 'Transfer / QRIS' },
                  { id: 'Kasbon/Tempo', label: 'Catat Hutang' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMethod(m.id)}
                  className={`min-h-[54px] rounded-xl border-2 px-3 text-lg font-extrabold transition ${
                    paymentMethod === m.id
                      ? 'border-amber-600 bg-amber-600 text-white'
                      : 'border-slate-300 bg-white text-slate-950'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {paymentMethod === 'Tunai' && (
              <div className="grid grid-cols-1 gap-4 rounded-xl border-2 border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-base font-bold text-slate-950">
                    Uang Diterima (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={amountPaidInput}
                    onChange={(e) => setAmountPaidInput(e.target.value)}
                    className="min-h-[52px] w-full rounded-xl border-2 border-slate-400 bg-white px-3 tabular-nums text-2xl font-extrabold text-slate-950"
                  />
                </div>
                <div className="flex flex-col justify-center sm:text-right">
                  <span className="text-base font-bold text-slate-800">Uang Kembalian:</span>
                  <span className="tabular-nums text-2xl font-extrabold text-emerald-700">
                    {formatRupiah(changeAmount)}
                  </span>
                </div>
              </div>
            )}

            {paymentMethod === 'Kasbon/Tempo' && (
              <div className="grid grid-cols-1 gap-4 rounded-xl border-2 border-rose-300 bg-rose-50 p-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-base font-bold text-slate-950">
                    Uang Muka / DP (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={amountPaidInput}
                    onChange={(e) => setAmountPaidInput(e.target.value)}
                    placeholder="0"
                    className="min-h-[52px] w-full rounded-xl border-2 border-slate-400 bg-white px-3 tabular-nums text-xl font-extrabold text-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-base font-bold text-slate-950">
                    Tanggal Janji Bayar
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="min-h-[52px] w-full rounded-xl border-2 border-slate-400 bg-white px-3 text-lg font-bold text-slate-950"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Kirim Pakai Mobil Toko */}
          <div className="space-y-3 rounded-xl border-2 border-slate-200 bg-slate-50 p-4">
            <label className="flex min-h-[48px] cursor-pointer items-center gap-3 text-lg font-extrabold text-slate-950">
              <input
                type="checkbox"
                checked={deliveryRequired}
                onChange={(e) => setDeliveryRequired(e.target.checked)}
                className="h-6 w-6 accent-amber-600"
              />
              <Truck className="h-6 w-6 text-amber-700" />
              <span>Kirim Pakai Mobil Toko (Buat Surat Jalan)</span>
            </label>

            {deliveryRequired && (
              <div className="space-y-3 pt-1">
                <div
                  className={`rounded-xl border-2 p-3 text-base font-extrabold ${
                    isOverloadPickup
                      ? 'border-rose-500 bg-rose-100 text-rose-950'
                      : 'border-emerald-400 bg-emerald-50 text-emerald-950'
                  }`}
                >
                  <div>
                    Perkiraan Berat Muatan: {formatNumber(totalWeightKg)} kg ({totalWeightTon} Ton)
                  </div>
                  {isOverloadPickup && (
                    <div className="mt-1 text-sm font-bold text-rose-800">
                      PERINGATAN OVERLOAD: Berat melebihi kapasitas standar pikap (1.000 kg / 1
                      Ton). Gunakan truk atau bagi pengiriman!
                    </div>
                  )}
                </div>
                <input
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Alamat Pengiriman / Lokasi Proyek"
                  className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 bg-white px-3 text-base font-semibold"
                />
                <input
                  type="text"
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder="Nama Supir (misal: Pak Slamet)"
                  className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 bg-white px-3 text-base font-semibold"
                />
              </div>
            )}
          </div>

          {/* Tombol Kembali & Simpan */}
          <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="flex min-h-[56px] items-center justify-center gap-2 rounded-xl border-2 border-slate-400 bg-white text-lg font-extrabold text-slate-950 hover:bg-slate-100"
            >
              <ArrowLeft className="h-6 w-6" />
              <span>Kembali</span>
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleConfirmTransaction()}
              className="flex min-h-[56px] items-center justify-center gap-2 rounded-xl bg-emerald-600 text-xl font-extrabold text-white shadow-md hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-6 w-6" />
              <span>{submitting ? 'Menyimpan...' : 'Simpan & Selesai'}</span>
            </button>
          </div>
        </div>
      )}

      {/* LANGKAH 3: SELESAI & CETAK STRUK */}
      {step === 3 && completedTx && (
        <div className="mx-auto max-w-2xl space-y-5">
          {/* Konfirmasi Hijau Besar */}
          <div className="no-print flex flex-col items-center rounded-2xl border-2 border-emerald-600 bg-emerald-600 p-6 text-center text-white shadow-lg">
            <CheckCircle2 className="h-14 w-14 text-white" />
            <h2 className="mt-2 text-2xl font-extrabold">Transaksi Berhasil Disimpan!</h2>
            <p className="mt-1 text-base font-semibold text-emerald-50">
              Nomor Nota: {completedTx.invoiceNumber} &bull; Total:{' '}
              {formatRupiah(completedTx.totalAmount)}
            </p>
          </div>

          {/* Tombol Pilih Struk / Surat Jalan & Cetak */}
          <div className="no-print grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setDocTab('receipt')}
              className={`flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-2 text-base font-extrabold ${
                docTab === 'receipt'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-300 bg-white text-slate-950'
              }`}
            >
              <Receipt className="h-5 w-5" />
              <span>Struk Belanja</span>
            </button>

            <button
              type="button"
              onClick={() => setDocTab('delivery')}
              className={`flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-2 text-base font-extrabold ${
                docTab === 'delivery'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-300 bg-white text-slate-950'
              }`}
            >
              <Truck className="h-5 w-5" />
              <span>Surat Jalan Supir</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-amber-600 text-lg font-extrabold text-white shadow-sm hover:bg-amber-500"
            >
              <Printer className="h-5 w-5" />
              <span>Cetak / Print</span>
            </button>
          </div>

          {/* Preview Dokumen */}
          <div className="rounded-2xl border-2 border-slate-200 bg-slate-100 p-4">
            {docTab === 'receipt' ? (
              <div
                id="printable-document"
                className="mx-auto w-full max-w-[340px] rounded-xl border border-slate-300 bg-white p-5 font-mono text-sm text-slate-950"
              >
                <div className="border-b border-dashed border-slate-400 pb-3 text-center">
                  <div className="text-base font-extrabold">TB. MANDOR JAYA</div>
                  <div className="text-xs">Jl. Raya Konstruksi No. 88</div>
                </div>

                <div className="space-y-1 border-b border-dashed border-slate-400 py-2 text-xs">
                  <div className="flex justify-between">
                    <span>Nota:</span>
                    <span className="font-bold">{completedTx.invoiceNumber}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Tanggal:</span>
                    <span>{formatDateTime(completedTx.date)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Pembeli:</span>
                    <span className="font-bold">{completedTx.customerName}</span>
                  </div>
                </div>

                <div className="space-y-2 border-b border-dashed border-slate-400 py-3 text-xs">
                  {completedTx.items.map((item, idx) => (
                    <div key={idx}>
                      <div className="font-bold">{item.name}</div>
                      <div className="flex justify-between">
                        <span>
                          {formatNumber(item.qty)} {item.unit} x {formatRupiah(item.price)}
                        </span>
                        <span className="font-bold">{formatRupiah(item.subtotal)}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-1 py-2 text-xs">
                  <div className="flex justify-between text-sm font-extrabold">
                    <span>TOTAL:</span>
                    <span>{formatRupiah(completedTx.totalAmount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Bayar ({completedTx.paymentMethod}):</span>
                    <span>{formatRupiah(completedTx.amountPaid)}</span>
                  </div>
                  {completedTx.changeAmount > 0 && (
                    <div className="flex justify-between font-bold">
                      <span>Kembali:</span>
                      <span>{formatRupiah(completedTx.changeAmount)}</span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div
                id="printable-document"
                className="mx-auto w-full max-w-xl rounded-xl border border-slate-300 bg-white p-6 text-sm text-slate-950"
              >
                <div className="border-b-2 border-slate-900 pb-3">
                  <h3 className="text-lg font-extrabold">SURAT JALAN PENGIRIMAN</h3>
                  <p className="text-sm font-bold">
                    {completedTx.invoiceNumber} &bull; {completedTx.customerName}
                  </p>
                  <p className="text-sm">
                    Alamat: {completedTx.deliveryAddress || 'Sesuai Konfirmasi Toko'} &bull; Supir:{' '}
                    {completedTx.driverName || '-'}
                  </p>
                  <p className="mt-1 text-sm font-extrabold">
                    Total Berat Muatan: {formatNumber(completedTx.totalWeightKg ?? 0)} kg (
                    {((completedTx.totalWeightKg ?? 0) / 1000).toFixed(2)} Ton)
                    {(completedTx.totalWeightKg ?? 0) > 1000 && (
                      <span className="ml-2 rounded bg-rose-600 px-2 py-0.5 text-xs text-white">
                        OVERLOAD &gt; 1 TON
                      </span>
                    )}
                  </p>
                </div>
                <table className="mt-4 w-full border-collapse border border-slate-400 text-sm">
                  <thead>
                    <tr className="bg-slate-100 font-bold">
                      <th className="border border-slate-400 px-3 py-2 text-left">Nama Barang</th>
                      <th className="border border-slate-400 px-3 py-2 text-right">Jumlah</th>
                    </tr>
                  </thead>
                  <tbody>
                    {completedTx.items.map((item, idx) => (
                      <tr key={idx}>
                        <td className="border border-slate-400 px-3 py-2 font-bold">
                          {item.name}
                        </td>
                        <td className="border border-slate-400 px-3 py-2 text-right font-extrabold">
                          {formatNumber(item.qty)} {item.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-8 grid grid-cols-2 gap-6 text-center text-sm font-bold">
                  <div>
                    <div>Supir Pengantar</div>
                    <div className="mt-14 border-t border-slate-500 pt-1">
                      ( {completedTx.driverName || '...................'} )
                    </div>
                  </div>
                  <div>
                    <div>Penerima Barang</div>
                    <div className="mt-14 border-t border-slate-500 pt-1">
                      ( ................... )
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleStartNewTransaction}
            className="no-print flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-xl font-extrabold text-white shadow-md hover:bg-slate-800"
          >
            <Plus className="h-6 w-6" />
            <span>Layani Pembeli Berikutnya</span>
          </button>
        </div>
      )}
    </div>
  );
}
