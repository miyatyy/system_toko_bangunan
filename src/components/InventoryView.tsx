import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  Edit3,
  FileSpreadsheet,
  PackagePlus,
  Plus,
  Scissors,
  Search,
  Trash2,
} from 'lucide-react';
import { PRODUCT_CATEGORIES, type Product, type ProductCategory } from '../types/pos';
import { deleteProduct } from '../services/posService';
import { formatNumber, formatRupiah } from '../utils/format';
import { playSuccessBeep } from '../utils/sound';
import { ProductEditorModal, StockActionModal } from './InventoryModals';
import { CsvImportModal } from './CsvImportModal';

interface InventoryViewProps {
  products: Product[];
  hideCostPrice: boolean;
  isAdmin: boolean;
  onNotify: (msg: string) => void;
}

export function InventoryView({
  products,
  hideCostPrice,
  isAdmin,
  onNotify,
}: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ProductCategory | 'ALL'>('ALL');
  const [lowOnly, setLowOnly] = useState(false);
  const [showCsvImport, setShowCsvImport] = useState(false);

  const [editorProduct, setEditorProduct] = useState<Product | null | undefined>(undefined);
  const [stockModal, setStockModal] = useState<{
    product: Product;
    action: 'SUPPLIER_IN' | 'CONVERT' | 'OPNAME';
  } | null>(null);

  const lowStockCount = useMemo(
    () => products.filter((p) => p.stock <= p.minStock).length,
    [products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (lowOnly && p.stock > p.minStock) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
    });
  }, [products, search, categoryFilter, lowOnly]);

  const handleDelete = async (product: Product) => {
    if (!product.id) return;
    if (!window.confirm(`Yakin ingin menghapus "${product.name}"?`)) return;
    await deleteProduct(product.id);
    playSuccessBeep();
    onNotify(`Barang "${product.name}" berhasil dihapus.`);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar Pencarian & Tambah Barang */}
      <div className="space-y-4 rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-6 w-6 -translate-y-1/2 text-slate-700" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama barang di gudang..."
            className="min-h-[54px] w-full rounded-xl border-2 border-slate-300 bg-white pl-12 pr-4 text-lg font-semibold text-slate-950 placeholder:text-slate-500 focus:border-amber-600 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as ProductCategory | 'ALL')}
            className="min-h-[52px] rounded-xl border-2 border-slate-300 bg-white px-4 text-base font-bold text-slate-950"
          >
            <option value="ALL">Semua Jenis Barang</option>
            {PRODUCT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setLowOnly((v) => !v)}
            className={`min-h-[52px] rounded-xl border-2 px-4 text-base font-extrabold transition ${
              lowOnly
                ? 'border-rose-600 bg-rose-600 text-white'
                : 'border-rose-300 bg-rose-50 text-rose-900'
            }`}
          >
            Stok Hampir Habis ({lowStockCount})
          </button>

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setShowCsvImport(true)}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-2 border-slate-900 bg-white px-4 text-base font-extrabold text-slate-950 hover:bg-slate-100"
              >
                <FileSpreadsheet className="h-5 w-5 text-amber-700" />
                <span>Import CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setEditorProduct(null)}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 text-lg font-extrabold text-white shadow-sm hover:bg-amber-500"
              >
                <Plus className="h-6 w-6" />
                <span>Tambah Barang</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Daftar Kartu Barang (Ramah Sentuh & Jelas) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filtered.map((p) => {
          const isOut = p.stock <= 0;
          const isLow = !isOut && p.stock <= p.minStock;

          return (
            <div
              key={p.id}
              className={`flex flex-col justify-between rounded-2xl border-2 bg-white p-5 shadow-xs ${
                isLow ? 'border-rose-400' : 'border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-block rounded-lg bg-slate-900 px-2.5 py-1 text-sm font-bold text-amber-400">
                      {p.category}
                    </span>
                    <h3 className="mt-2 text-xl font-extrabold text-slate-950">{p.name}</h3>
                  </div>

                  <span
                    className={`shrink-0 rounded-xl px-3 py-1.5 text-base font-extrabold ${
                      isOut
                        ? 'bg-slate-200 text-slate-800'
                        : isLow
                          ? 'bg-rose-100 text-rose-900'
                          : 'bg-emerald-100 text-emerald-900'
                    }`}
                  >
                    {isOut ? 'Habis' : isLow ? 'Hampir Habis' : 'Aman'}
                  </span>
                </div>

                {/* Sisa Stok & Harga */}
                <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div>
                    <span className="block text-sm font-bold text-slate-700">Sisa Stok</span>
                    <span className="tabular-nums text-2xl font-extrabold text-slate-950">
                      {formatNumber(p.stock)} {p.baseUnit}
                    </span>
                    {p.retailUnit && (
                      <div className="text-base font-bold text-amber-800">
                        Eceran: {formatNumber(p.retailStock ?? 0)} {p.retailUnit}
                      </div>
                    )}
                  </div>

                  <div className="text-right">
                    <span className="block text-sm font-bold text-slate-700">Harga Jual</span>
                    <span className="tabular-nums text-2xl font-extrabold text-amber-700">
                      {formatRupiah(p.retailPrice)}
                    </span>
                    {isAdmin && (
                      <div className="text-sm font-bold text-slate-800">
                        Modal: {hideCostPrice ? 'Disembunyikan' : formatRupiah(p.costPrice)}
                      </div>
                    )}
                    <div className="text-sm font-semibold text-slate-700">
                      Berat: {p.unitWeightKg} kg/{p.baseUnit}
                    </div>
                  </div>
                </div>
              </div>

              {/* Tombol Aksi Besar */}
              <div className="mt-4 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setStockModal({ product: p, action: 'SUPPLIER_IN' })}
                  className="flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 text-base font-extrabold text-white hover:bg-emerald-700"
                >
                  <PackagePlus className="h-5 w-5" />
                  <span>+ Barang Masuk</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStockModal({ product: p, action: 'OPNAME' })}
                  className="flex min-h-[50px] items-center justify-center gap-2 rounded-xl border-2 border-rose-300 bg-rose-50 px-3 text-base font-extrabold text-rose-900 hover:bg-rose-100"
                >
                  <AlertOctagon className="h-5 w-5" />
                  <span>Barang Rusak</span>
                </button>

                {p.retailUnit && p.conversionRate && (
                  <button
                    type="button"
                    onClick={() => setStockModal({ product: p, action: 'CONVERT' })}
                    className="col-span-2 flex min-h-[50px] items-center justify-center gap-2 rounded-xl border-2 border-amber-500 bg-amber-50 px-3 text-base font-extrabold text-slate-950 hover:bg-amber-100"
                  >
                    <Scissors className="h-5 w-5 text-amber-700" />
                    <span>
                      Buka Kemasan (1 {p.baseUnit} = {p.conversionRate} {p.retailUnit})
                    </span>
                  </button>
                )}

                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => setEditorProduct(p)}
                      className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-white text-base font-bold text-slate-950 hover:bg-slate-100"
                    >
                      <Edit3 className="h-5 w-5" />
                      <span>Ubah Harga/Info</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDelete(p)}
                      className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-white text-base font-bold text-rose-800 hover:bg-rose-50"
                    >
                      <Trash2 className="h-5 w-5" />
                      <span>Hapus</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {editorProduct !== undefined && (
        <ProductEditorModal
          product={editorProduct}
          onClose={() => setEditorProduct(undefined)}
          onSaved={(msg) => {
            playSuccessBeep();
            onNotify(msg);
          }}
        />
      )}

      {stockModal && (
        <StockActionModal
          product={stockModal.product}
          action={stockModal.action}
          onClose={() => setStockModal(null)}
          onDone={(msg) => {
            playSuccessBeep();
            onNotify(msg);
          }}
        />
      )}

      {showCsvImport && (
        <CsvImportModal
          existingProducts={products}
          onClose={() => setShowCsvImport(false)}
          onImported={onNotify}
        />
      )}
    </div>
  );
}
