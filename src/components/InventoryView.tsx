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
import { ProductThumbnail } from './ProductThumbnail';

interface InventoryViewProps {
  products: Product[];
  hideCostPrice: boolean;
  isAdmin: boolean;
  isOnline: boolean;
  onNotify: (msg: string) => void;
}

export function InventoryView({
  products,
  hideCostPrice,
  isAdmin,
  isOnline,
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
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama barang atau SKU..."
            className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm font-medium text-slate-950 placeholder:text-slate-400 focus:border-amber-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as ProductCategory | 'ALL')}
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900"
          >
            <option value="ALL">Semua Kategori</option>
            {PRODUCT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setLowOnly((v) => !v)}
            className={`h-9 rounded-lg border px-3 text-xs font-bold transition ${
              lowOnly
                ? 'border-rose-600 bg-rose-600 text-white'
                : 'border-rose-300 bg-rose-50 text-rose-900'
            }`}
          >
            Hampir Habis ({lowStockCount})
          </button>

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setShowCsvImport(true)}
                className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-900 bg-white px-3 text-xs font-bold text-slate-950 hover:bg-slate-100"
              >
                <FileSpreadsheet className="h-4 w-4 text-amber-700" />
                <span>Import CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setEditorProduct(null)}
                className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-bold text-white shadow-xs hover:bg-amber-500"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Barang</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Daftar Kartu Barang (Grid Rapi ala Shopee & Responsif) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-3">
        {filtered.map((p) => {
          const isOut = p.stock <= 0;
          const isLow = !isOut && p.stock <= p.minStock;

          return (
            <div
              key={p.id}
              className={`flex flex-col justify-between rounded-xl border bg-white p-2.5 shadow-xs ${
                isLow ? 'border-rose-300' : 'border-slate-200'
              }`}
            >
              <div>
                <div className="relative">
                  <ProductThumbnail
                    imageUrl={p.imageUrl}
                    name={p.name}
                    category={p.category}
                    size="card"
                  />
                  <span className="absolute left-1.5 top-1.5 rounded bg-slate-900/85 px-1.5 py-0.5 text-[10px] font-bold text-amber-400">
                    {p.category.split(' ')[0]}
                  </span>
                  <span
                    className={`absolute right-1.5 top-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      isOut
                        ? 'bg-slate-200 text-slate-800'
                        : isLow
                          ? 'bg-rose-600 text-white'
                          : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {isOut ? 'Habis' : isLow ? 'Menipis' : 'Aman'}
                  </span>
                </div>

                <h3 className="mt-2 line-clamp-2 min-h-[2.4rem] text-xs font-bold leading-snug text-slate-950 sm:text-sm">
                  {p.name}
                </h3>

                {/* Sisa Stok & Harga */}
                <div className="mt-1.5 space-y-0.5 rounded-lg bg-slate-50 p-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Stok:</span>
                    <span className="tabular-nums font-extrabold text-slate-950">
                      {formatNumber(p.stock)} {p.baseUnit}
                    </span>
                  </div>
                  {p.retailUnit && (
                    <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800">
                      <span>Eceran:</span>
                      <span>
                        {formatNumber(p.retailStock ?? 0)} {p.retailUnit}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Jual:</span>
                    <span className="tabular-nums font-extrabold text-amber-700">
                      {formatRupiah(p.retailPrice)}
                    </span>
                  </div>
                  {isAdmin && (
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500">Modal:</span>
                      <span className="tabular-nums font-semibold text-slate-700">
                        {hideCostPrice ? '••••••' : formatRupiah(p.costPrice)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Tombol Aksi Proporsional */}
              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setStockModal({ product: p, action: 'SUPPLIER_IN' })}
                  className="flex h-8 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2 text-[11px] font-bold text-white hover:bg-emerald-700"
                >
                  <PackagePlus className="h-3.5 w-3.5" />
                  <span>Masuk</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStockModal({ product: p, action: 'OPNAME' })}
                  className="flex h-8 items-center justify-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2 text-[11px] font-bold text-rose-800 hover:bg-rose-100"
                >
                  <AlertOctagon className="h-3.5 w-3.5" />
                  <span>Rusak</span>
                </button>

                {p.retailUnit && p.conversionRate && (
                  <button
                    type="button"
                    onClick={() => setStockModal({ product: p, action: 'CONVERT' })}
                    className="col-span-2 flex h-8 items-center justify-center gap-1 rounded-lg border border-amber-400 bg-amber-50 px-2 text-[11px] font-bold text-slate-900 hover:bg-amber-100"
                  >
                    <Scissors className="h-3.5 w-3.5 text-amber-700" />
                    <span>
                      Pecah 1 {p.baseUnit} → {p.conversionRate} {p.retailUnit}
                    </span>
                  </button>
                )}

                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => setEditorProduct(p)}
                      className="flex h-8 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-900 hover:bg-slate-100"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDelete(p)}
                      className="flex h-8 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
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
          isOnline={isOnline}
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
