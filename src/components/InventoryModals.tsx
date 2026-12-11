import { useState, type FormEvent } from 'react';
import { AlertOctagon, Camera, PackagePlus, Scissors, Trash2, X } from 'lucide-react';
import {
  BASE_UNITS,
  PRODUCT_CATEGORIES,
  type BaseUnit,
  type Product,
  type ProductCategory,
} from '../types/pos';
import {
  convertBaseToRetail,
  saveProduct,
  stockInSupplier,
  stockOpnameDamage,
  type ProductInput,
} from '../services/posService';
import { saveProductImageOfflineFirst } from '../services/storageService';
import { compressProductImage } from '../utils/imageCompressor';
import { formatNumber, formatRupiah } from '../utils/format';
import { ProductThumbnail } from './ProductThumbnail';

interface ProductEditorModalProps {
  product?: Product | null;
  isOnline: boolean;
  onClose: () => void;
  onSaved: (msg: string) => void;
}

export function ProductEditorModal({
  product,
  isOnline,
  onClose,
  onSaved,
}: ProductEditorModalProps) {
  const isEdit = Boolean(product);
  const [sku, setSku] = useState(product?.sku ?? `BRG-${Date.now().toString().slice(-4)}`);
  const [name, setName] = useState(product?.name ?? '');
  const [category, setCategory] = useState<ProductCategory>(
    product?.category ?? PRODUCT_CATEGORIES[0]
  );
  const [baseUnit, setBaseUnit] = useState<BaseUnit>(product?.baseUnit ?? BASE_UNITS[0]);
  const [retailUnit, setRetailUnit] = useState(product?.retailUnit ?? '');
  const [conversionRate, setConversionRate] = useState(
    product?.conversionRate ? String(product.conversionRate) : ''
  );
  const [stock, setStock] = useState(product ? String(product.stock) : '0');
  const [minStock, setMinStock] = useState(product ? String(product.minStock) : '5');
  const [costPrice, setCostPrice] = useState(product ? String(product.costPrice) : '');
  const [retailPrice, setRetailPrice] = useState(product ? String(product.retailPrice) : '');
  const [contractorPrice, setContractorPrice] = useState(
    product ? String(product.contractorPrice) : ''
  );
  const [wholesalePrice, setWholesalePrice] = useState(
    product ? String(product.wholesalePrice) : ''
  );
  const [unitWeightKg, setUnitWeightKg] = useState(
    product ? String(product.unitWeightKg) : '1'
  );
  const [imageUrl, setImageUrl] = useState<string | undefined>(product?.imageUrl);
  const [pendingBlob, setPendingBlob] = useState<{ blob: Blob; dataUrl: string } | null>(null);
  const [photoStatus, setPhotoStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handlePhotoSelect = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setPhotoStatus('Memperkecil ukuran foto...');
    try {
      const res = await compressProductImage(file, 300, 0.7);
      setImageUrl(res.dataUrl);
      setPendingBlob({ blob: res.blob, dataUrl: res.dataUrl });
      const kbAfter = Math.max(1, Math.round(res.compressedSizeBytes / 1024));
      if (res.wasAutoConverted) {
        const mbBefore = (res.originalSizeBytes / (1024 * 1024)).toFixed(1);
        setPhotoStatus(
          `Foto > 2 MB (${mbBefore} MB) otomatis diperkecil menjadi ${kbAfter} KB.`
        );
      } else {
        setPhotoStatus(`Foto siap disimpan (${kbAfter} KB).`);
      }
    } catch (err) {
      setPhotoStatus(null);
      setError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!sku.trim() || !name.trim()) {
      setError('Kode dan Nama Barang wajib diisi.');
      return;
    }

    const input: ProductInput = {
      sku: sku.trim().toUpperCase(),
      name: name.trim(),
      category,
      baseUnit,
      retailUnit: retailUnit.trim() || undefined,
      conversionRate: conversionRate ? Number(conversionRate) : undefined,
      stock: Number(stock) || 0,
      retailStock: product?.retailStock ?? 0,
      minStock: Number(minStock) || 0,
      costPrice: Number(costPrice) || 0,
      retailPrice: Number(retailPrice) || 0,
      contractorPrice: Number(contractorPrice) || Number(retailPrice) || 0,
      wholesalePrice: Number(wholesalePrice) || Number(retailPrice) || 0,
      unitWeightKg: Number(unitWeightKg) || 0,
      imageUrl: pendingBlob ? undefined : imageUrl,
    };

    setSaving(true);
    try {
      const savedProduct = await saveProduct(input, product?.id);
      if (pendingBlob && savedProduct.id !== undefined) {
        await saveProductImageOfflineFirst({
          productId: savedProduct.id,
          sku: savedProduct.sku,
          blob: pendingBlob.blob,
          dataUrl: pendingBlob.dataUrl,
          isOnline,
        });
      }
      onSaved(
        isEdit
          ? `Data "${input.name}" Berhasil Diperbarui!`
          : `Barang "${input.name}" Berhasil Disimpan!`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan barang.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-slate-900 px-5 py-4 text-white">
          <h2 className="text-xl font-extrabold">
            {isEdit ? 'Ubah Data Barang' : 'Tambah Barang Baru'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800 text-white"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5 text-base">
          {error && (
            <div className="rounded-xl border-2 border-rose-500 bg-rose-50 p-3 font-bold text-rose-900">
              {error}
            </div>
          )}

          {/* Foto Barang (Kamera / Galeri) */}
          <div className="flex flex-col gap-3 rounded-2xl border-2 border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
            <ProductThumbnail
              imageUrl={imageUrl}
              name={name || 'Foto Barang'}
              category={category}
              size="lg"
            />
            <div className="flex-1 space-y-2">
              <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-base font-extrabold text-white shadow-xs hover:bg-slate-800">
                <Camera className="h-5 w-5 text-amber-400" />
                <span>Ambil Foto Barang (Kamera / Galeri)</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => void handlePhotoSelect(e.target.files?.[0])}
                />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700">
                <span>Maks 2 MB (foto besar otomatis diperkecil &lt; 50 KB)</span>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageUrl(undefined);
                      setPendingBlob(null);
                      setPhotoStatus(null);
                    }}
                    className="inline-flex items-center gap-1 text-rose-700 hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Hapus Foto</span>
                  </button>
                )}
              </div>
              {photoStatus && (
                <div className="text-sm font-bold text-emerald-800">{photoStatus}</div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-bold text-slate-950">Kode Barang *</label>
              <input
                required
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 px-3 font-mono font-bold uppercase"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-bold text-slate-950">Nama Barang *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Semen Tiga Roda 50kg"
                className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 px-3 font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-slate-950">Jenis / Kategori</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ProductCategory)}
                className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 bg-white px-3 font-semibold"
              >
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-950">Satuan Utama</label>
              <select
                value={baseUnit}
                onChange={(e) => setBaseUnit(e.target.value as BaseUnit)}
                className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 bg-white px-3 font-semibold"
              >
                {BASE_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="mb-1 block font-bold text-slate-950">Stok Saat Ini</label>
              <input
                type="number"
                step="any"
                min="0"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 px-3 tabular-nums text-lg font-extrabold"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-950">Batas Hampir Habis</label>
              <input
                type="number"
                step="any"
                min="0"
                value={minStock}
                onChange={(e) => setMinStock(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 px-3 tabular-nums text-lg font-extrabold"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-950">Berat (Kg/{baseUnit})</label>
              <input
                type="number"
                step="any"
                min="0"
                value={unitWeightKg}
                onChange={(e) => setUnitWeightKg(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 px-3 tabular-nums text-lg font-extrabold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-slate-950">Harga Modal / Kulak (Rp) *</label>
              <input
                type="number"
                min="0"
                required
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 px-3 tabular-nums text-lg font-extrabold"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-950">Harga Jual Umum (Rp) *</label>
              <input
                type="number"
                min="0"
                required
                value={retailPrice}
                onChange={(e) => setRetailPrice(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 px-3 tabular-nums text-lg font-extrabold"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-950">Harga Tukang (Rp)</label>
              <input
                type="number"
                min="0"
                value={contractorPrice}
                onChange={(e) => setContractorPrice(e.target.value)}
                placeholder="Sama dengan umum jika kosong"
                className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 px-3 tabular-nums text-lg font-extrabold"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-950">Harga Borongan (Rp)</label>
              <input
                type="number"
                min="0"
                value={wholesalePrice}
                onChange={(e) => setWholesalePrice(e.target.value)}
                placeholder="Sama dengan umum jika kosong"
                className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 px-3 tabular-nums text-lg font-extrabold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 rounded-xl bg-slate-100 p-3">
            <div>
              <label className="mb-1 block text-sm font-bold text-slate-900">
                Satuan Eceran (Opsional)
              </label>
              <input
                value={retailUnit}
                onChange={(e) => setRetailUnit(e.target.value)}
                placeholder="Misal: Keping / Meter"
                className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 bg-white px-3 text-base"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-bold text-slate-900">
                Isi per {baseUnit}
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={conversionRate}
                onChange={(e) => setConversionRate(e.target.value)}
                placeholder="Misal: 6"
                className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 bg-white px-3 text-base font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[52px] rounded-xl border-2 border-slate-400 font-extrabold text-slate-950"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[52px] rounded-xl bg-emerald-600 font-extrabold text-white hover:bg-emerald-700"
            >
              {saving ? 'Menyimpan...' : 'Simpan Barang'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface StockActionModalProps {
  product: Product;
  action: 'SUPPLIER_IN' | 'CONVERT' | 'OPNAME';
  onClose: () => void;
  onDone: (msg: string) => void;
}

export function StockActionModal({
  product,
  action,
  onClose,
  onDone,
}: StockActionModalProps) {
  const [qty, setQty] = useState('1');
  const [newCost, setNewCost] = useState(String(product.costPrice));
  const [costMethod, setCostMethod] = useState<'AVERAGE' | 'REPLACE'>('AVERAGE');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const parsedQty = Number(qty) || 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!product.id) return;

    setSubmitting(true);
    try {
      if (action === 'SUPPLIER_IN') {
        await stockInSupplier({
          productId: product.id,
          qty: parsedQty,
          newCostPrice: Number(newCost) || product.costPrice,
          costMethod,
          note,
        });
        onDone(`Barang Masuk +${parsedQty} ${product.baseUnit} Berhasil Disimpan!`);
      } else if (action === 'CONVERT') {
        await convertBaseToRetail({
          productId: product.id,
          baseQtyToOpen: parsedQty,
        });
        const added = parsedQty * (product.conversionRate ?? 1);
        onDone(
          `Berhasil Buka ${parsedQty} ${product.baseUnit} jadi +${added} ${product.retailUnit}!`
        );
      } else {
        await stockOpnameDamage({
          productId: product.id,
          qtyAdjust: -Math.abs(parsedQty),
          note: note || 'Barang Rusak / Pecah',
        });
        onDone(`Catatan Barang Rusak (-${parsedQty} ${product.baseUnit}) Berhasil Disimpan!`);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-slate-900 px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            {action === 'SUPPLIER_IN' && <PackagePlus className="h-6 w-6 text-emerald-400" />}
            {action === 'CONVERT' && <Scissors className="h-6 w-6 text-amber-400" />}
            {action === 'OPNAME' && <AlertOctagon className="h-6 w-6 text-rose-400" />}
            <div>
              <h2 className="text-lg font-extrabold">
                {action === 'SUPPLIER_IN'
                  ? 'Tambah Barang Masuk'
                  : action === 'CONVERT'
                    ? 'Buka Kemasan Satuan'
                    : 'Catat Barang Rusak'}
              </h2>
              <p className="text-sm text-slate-300">{product.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5 text-base">
          <div className="flex justify-between rounded-xl bg-slate-100 px-4 py-3">
            <span className="font-bold text-slate-800">Stok Saat Ini:</span>
            <span className="tabular-nums text-xl font-extrabold text-slate-950">
              {formatNumber(product.stock)} {product.baseUnit}
            </span>
          </div>

          {error && (
            <div className="rounded-xl border-2 border-rose-500 bg-rose-50 p-3 font-bold text-rose-900">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block font-bold text-slate-950">
              Jumlah ({product.baseUnit}) *
            </label>
            <input
              type="number"
              step="any"
              min="0.01"
              required
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 px-4 tabular-nums text-2xl font-extrabold text-slate-950"
            />
          </div>

          {action === 'CONVERT' && product.retailUnit && product.conversionRate && (
            <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3 font-bold text-slate-950">
              Membuka {formatNumber(parsedQty)} {product.baseUnit} akan menambah +
              {formatNumber(parsedQty * product.conversionRate)} {product.retailUnit}.
            </div>
          )}

          {action === 'SUPPLIER_IN' && (
            <div className="space-y-3 rounded-xl bg-slate-100 p-3.5">
              <div>
                <label className="mb-1 block font-bold text-slate-950">
                  Harga Modal Terbaru (Rp)
                </label>
                <input
                  type="number"
                  min="0"
                  value={newCost}
                  onChange={(e) => setNewCost(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 bg-white px-3 tabular-nums text-lg font-extrabold"
                />
                <span className="mt-1 block text-sm text-slate-700">
                  Modal sebelumnya: {formatRupiah(product.costPrice)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setCostMethod('AVERAGE')}
                  className={`min-h-[48px] rounded-xl border-2 px-2 text-sm font-extrabold ${
                    costMethod === 'AVERAGE'
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-950'
                  }`}
                >
                  Hitung Rata-rata
                </button>
                <button
                  type="button"
                  onClick={() => setCostMethod('REPLACE')}
                  className={`min-h-[48px] rounded-xl border-2 px-2 text-sm font-extrabold ${
                    costMethod === 'REPLACE'
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-950'
                  }`}
                >
                  Pakai Harga Baru
                </button>
              </div>
            </div>
          )}

          {action !== 'CONVERT' && (
            <div>
              <label className="mb-1 block font-bold text-slate-950">
                Keterangan {action === 'SUPPLIER_IN' ? '(Nama Supplier)' : '(Penyebab Rusak)'}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  action === 'SUPPLIER_IN'
                    ? 'Misal: Kiriman Gudang Jaya'
                    : 'Misal: Semen mengeras / keramik pecah'
                }
                className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 px-3 text-base"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[52px] rounded-xl border-2 border-slate-400 font-extrabold text-slate-950"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || parsedQty <= 0}
              className="min-h-[52px] rounded-xl bg-emerald-600 font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
