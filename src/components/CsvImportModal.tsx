import { useState } from 'react';
import Papa from 'papaparse';
import { CheckCircle2, Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import {
  BASE_UNITS,
  PRODUCT_CATEGORIES,
  type BaseUnit,
  type Product,
  type ProductCategory,
} from '../types/pos';
import { bulkImportProducts, type ProductInput } from '../services/posService';
import { formatRupiah } from '../utils/format';
import { playSuccessBeep } from '../utils/sound';

interface CsvImportModalProps {
  existingProducts: Product[];
  onClose: () => void;
  onImported: (msg: string) => void;
}

interface ParsedRowPreview {
  rowNumber: number;
  sku: string;
  name: string;
  category: ProductCategory;
  baseUnit: BaseUnit;
  retailUnit?: string;
  conversionRate?: number;
  stock: number;
  minStock: number;
  costPrice: number;
  retailPrice: number;
  contractorPrice: number;
  wholesalePrice: number;
  unitWeightKg: number;
  isDuplicate: boolean;
  error?: string;
}

const TEMPLATE_CSV = [
  'sku,name,category,baseUnit,retailUnit,conversionRate,stock,minStock,costPrice,retailPrice,contractorPrice,wholesalePrice,unitWeightKg',
  'SMN-GRS-40,Semen Gresik 40kg,Semen & Pasir,Sak,,,80,20,48000,56000,54000,52000,40',
  'KRM-60-GRM,Keramik Granit 60x60 Cream,Keramik & Granit,Dus,Keping,4,30,8,112000,138000,132000,126000,24',
  'BSI-ULR-13,Besi Beton Ulir 13mm,Besi & Baja,Batang,,,60,15,108000,125000,120000,116000,12.5',
].join('\r\n');

export function CsvImportModal({
  existingProducts,
  onClose,
  onImported,
}: CsvImportModalProps) {
  const [rows, setRows] = useState<ParsedRowPreview[]>([]);
  const [duplicateMode, setDuplicateMode] = useState<'UPDATE' | 'SKIP'>('UPDATE');
  const [importing, setImporting] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  const existingSkus = new Set(existingProducts.map((p) => p.sku.toUpperCase()));

  const handleDownloadTemplate = () => {
    const blob = new Blob(['\uFEFF' + TEMPLATE_CSV], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.setAttribute('download', 'template_barang_bangunan.csv');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    setFileError(null);

    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.errors.length > 0 && results.data.length === 0) {
          setFileError('File CSV tidak dapat dibaca. Pastikan formatnya benar.');
          return;
        }

        const parsed: ParsedRowPreview[] = results.data.map((raw, idx) => {
          const sku = (raw.sku ?? '').trim().toUpperCase();
          const name = (raw.name ?? '').trim();
          const rawCat = (raw.category ?? '').trim();
          const category = PRODUCT_CATEGORIES.includes(rawCat as ProductCategory)
            ? (rawCat as ProductCategory)
            : 'Alat & Paku';
          const rawUnit = (raw.baseUnit ?? '').trim();
          const baseUnit = BASE_UNITS.includes(rawUnit as BaseUnit)
            ? (rawUnit as BaseUnit)
            : 'Pcs';

          const stock = Number(raw.stock);
          const minStock = Number(raw.minStock || 5);
          const costPrice = Number(raw.costPrice);
          const retailPrice = Number(raw.retailPrice);
          const contractorPrice = Number(raw.contractorPrice || raw.retailPrice);
          const wholesalePrice = Number(raw.wholesalePrice || raw.retailPrice);
          const unitWeightKg = Number(raw.unitWeightKg || 1);
          const conversionRate = raw.conversionRate ? Number(raw.conversionRate) : undefined;

          let rowError: string | undefined;
          if (!sku || !name) {
            rowError = 'SKU dan Nama wajib diisi';
          } else if (
            Number.isNaN(stock) ||
            stock < 0 ||
            Number.isNaN(costPrice) ||
            costPrice < 0 ||
            Number.isNaN(retailPrice) ||
            retailPrice < 0
          ) {
            rowError = 'Angka stok / harga tidak valid';
          }

          return {
            rowNumber: idx + 1,
            sku,
            name,
            category,
            baseUnit,
            retailUnit: (raw.retailUnit ?? '').trim() || undefined,
            conversionRate: conversionRate && !Number.isNaN(conversionRate) ? conversionRate : undefined,
            stock: Number.isNaN(stock) ? 0 : stock,
            minStock: Number.isNaN(minStock) ? 5 : minStock,
            costPrice: Number.isNaN(costPrice) ? 0 : costPrice,
            retailPrice: Number.isNaN(retailPrice) ? 0 : retailPrice,
            contractorPrice: Number.isNaN(contractorPrice) ? 0 : contractorPrice,
            wholesalePrice: Number.isNaN(wholesalePrice) ? 0 : wholesalePrice,
            unitWeightKg: Number.isNaN(unitWeightKg) ? 1 : unitWeightKg,
            isDuplicate: existingSkus.has(sku),
            error: rowError,
          };
        });

        setRows(parsed);
      },
    });
  };

  const validRows = rows.filter((r) => !r.error);
  const invalidCount = rows.length - validRows.length;

  const handleConfirmImport = async () => {
    if (validRows.length === 0) return;
    setImporting(true);
    try {
      const payload: ProductInput[] = validRows.map((r) => ({
        sku: r.sku,
        name: r.name,
        category: r.category,
        baseUnit: r.baseUnit,
        retailUnit: r.retailUnit,
        conversionRate: r.conversionRate,
        stock: r.stock,
        retailStock: 0,
        minStock: r.minStock,
        costPrice: r.costPrice,
        retailPrice: r.retailPrice,
        contractorPrice: r.contractorPrice,
        wholesalePrice: r.wholesalePrice,
        unitWeightKg: r.unitWeightKg,
      }));

      const res = await bulkImportProducts(payload, duplicateMode);
      playSuccessBeep();
      onImported(
        `Import CSV Selesai! ${res.inserted} barang baru, ${res.updated} diperbarui, ${res.skipped} dilewati.`
      );
      onClose();
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-slate-900 px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-6 w-6 text-amber-400" />
            <h2 className="text-lg font-extrabold">Import Data Barang Massal (CSV)</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5 text-base">
          {/* Step 1: Download Template & Upload */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="flex min-h-[54px] items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-slate-50 px-4 font-extrabold text-slate-950 hover:bg-slate-100"
            >
              <Download className="h-5 w-5 text-amber-700" />
              <span>Download Template CSV</span>
            </button>

            <label className="flex min-h-[54px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 font-extrabold text-white shadow-sm hover:bg-amber-500">
              <Upload className="h-5 w-5" />
              <span>Pilih File CSV dari HP/Laptop</span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
              />
            </label>
          </div>

          {fileError && (
            <div className="rounded-xl border-2 border-rose-500 bg-rose-50 p-3 font-bold text-rose-900">
              {fileError}
            </div>
          )}

          {/* Duplicate SKU Option */}
          {rows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-slate-200 bg-slate-50 p-3.5">
              <span className="font-bold text-slate-950">
                Jika Kode Barang (SKU) sudah ada di toko:
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDuplicateMode('UPDATE')}
                  className={`min-h-[44px] rounded-xl px-4 text-sm font-extrabold ${
                    duplicateMode === 'UPDATE'
                      ? 'bg-slate-900 text-white'
                      : 'border-2 border-slate-300 bg-white text-slate-900'
                  }`}
                >
                  Update Stok &amp; Harga
                </button>
                <button
                  type="button"
                  onClick={() => setDuplicateMode('SKIP')}
                  className={`min-h-[44px] rounded-xl px-4 text-sm font-extrabold ${
                    duplicateMode === 'SKIP'
                      ? 'bg-slate-900 text-white'
                      : 'border-2 border-slate-300 bg-white text-slate-900'
                  }`}
                >
                  Lewati
                </button>
              </div>
            </div>
          )}

          {/* Preview Table */}
          {rows.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm font-bold">
                <span className="text-emerald-800">Siap Disimpan: {validRows.length} baris</span>
                {invalidCount > 0 && (
                  <span className="text-rose-700">Baris Bermasalah: {invalidCount}</span>
                )}
              </div>

              <div className="max-h-72 overflow-auto rounded-xl border-2 border-slate-200">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="sticky top-0 bg-slate-900 text-white">
                    <tr>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2">Nama Barang</th>
                      <th className="px-3 py-2 text-right">Stok</th>
                      <th className="px-3 py-2 text-right">Modal</th>
                      <th className="px-3 py-2 text-right">Jual</th>
                      <th className="px-3 py-2 text-right">Berat</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {rows.map((r) => (
                      <tr
                        key={r.rowNumber}
                        className={r.error ? 'bg-rose-100 text-rose-950' : 'bg-white'}
                      >
                        <td className="px-3 py-2 font-mono font-bold">{r.sku || '-'}</td>
                        <td className="px-3 py-2 font-bold">{r.name || '-'}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {r.stock} {r.baseUnit}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatRupiah(r.costPrice)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums font-bold">
                          {formatRupiah(r.retailPrice)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {r.unitWeightKg} kg
                        </td>
                        <td className="px-3 py-2 font-bold">
                          {r.error ? (
                            <span className="text-rose-800">{r.error}</span>
                          ) : r.isDuplicate ? (
                            <span className="text-amber-800">SKU Sudah Ada</span>
                          ) : (
                            <span className="text-emerald-800">Baru</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-slate-200 bg-slate-50 p-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[52px] rounded-xl border-2 border-slate-400 bg-white text-base font-extrabold text-slate-950"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={importing || validRows.length === 0}
            onClick={() => void handleConfirmImport()}
            className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-emerald-600 text-base font-extrabold text-white hover:bg-emerald-700 disabled:bg-slate-300"
          >
            <CheckCircle2 className="h-5 w-5" />
            <span>
              {importing
                ? 'Menyimpan...'
                : `Simpan ${validRows.length} Barang ke Toko`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
