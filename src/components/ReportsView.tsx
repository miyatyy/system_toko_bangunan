import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Clock, Cloud, Download, RefreshCw, TrendingUp } from 'lucide-react';
import type { Customer, Product, StockMovement, Transaction } from '../types/pos';
import { exportSalesToCsv, exportStockToCsv } from '../utils/csvExport';
import { formatDateTime, formatNumber, formatRupiah } from '../utils/format';

interface ReportsViewProps {
  products: Product[];
  customers: Customer[];
  transactions: Transaction[];
  stockMovements: StockMovement[];
  hideCostPrice: boolean;
  pendingSyncCount: number;
  isOnline: boolean;
  isSyncingNow: boolean;
  onManualSync: () => void;
}

type PeriodType = 'TODAY' | 'WEEK' | 'MONTH' | 'YEAR';

const PIE_COLORS = ['#d97706', '#0f172a', '#059669', '#2563eb', '#dc2626', '#7c3aed'];

export function ReportsView({
  products,
  customers,
  transactions,
  stockMovements,
  hideCostPrice,
  pendingSyncCount,
  isOnline,
  isSyncingNow,
  onManualSync,
}: ReportsViewProps) {
  const [period, setPeriod] = useState<PeriodType>('TODAY');
  const [subTab, setSubTab] = useState<'SALES' | 'STOCK_CARD'>('SALES');
  const [operationalCost, setOperationalCost] = useState<string>('150000');

  const now = new Date();
  const parsedOpCost = Number(operationalCost) || 0;

  const filteredTransactions = useMemo(() => {
    const todayStr = now.toISOString().slice(0, 10);
    const weekAgo = new Date(now.getTime() - 6 * 24 * 3600 * 1000);
    const monthAgo = new Date(now.getTime() - 29 * 24 * 3600 * 1000);
    const yearStr = now.toISOString().slice(0, 4);

    return transactions.filter((t) => {
      const d = new Date(t.date);
      if (period === 'TODAY') return t.date.slice(0, 10) === todayStr;
      if (period === 'WEEK') return d >= new Date(weekAgo.toDateString());
      if (period === 'MONTH') return d >= new Date(monthAgo.toDateString());
      return t.date.slice(0, 4) === yearStr;
    });
  }, [transactions, period]);

  const finance = useMemo(() => {
    const omzet = filteredTransactions.reduce((s, t) => s + t.totalAmount, 0);
    const hpp = filteredTransactions.reduce((s, t) => s + t.totalCost, 0);
    const grossProfit = omzet - hpp;
    const netProfit = grossProfit - parsedOpCost;
    const totalDebt = customers.reduce((s, c) => s + c.totalDebt, 0);
    return { omzet, hpp, grossProfit, netProfit, totalDebt };
  }, [filteredTransactions, customers, parsedOpCost]);

  // Grafik 1: Omzet vs Laba Bersih sesuai periode
  const trendChartData = useMemo(() => {
    const buckets = new Map<string, { label: string; omzet: number; laba: number }>();

    if (period === 'TODAY') {
      for (let h = 7; h <= 20; h++) {
        const key = String(h).padStart(2, '0');
        buckets.set(key, { label: `${key}:00`, omzet: 0, laba: 0 });
      }
      for (const tx of filteredTransactions) {
        const hour = String(new Date(tx.date).getHours()).padStart(2, '0');
        const b = buckets.get(hour) ?? { label: `${hour}:00`, omzet: 0, laba: 0 };
        b.omzet += tx.totalAmount;
        b.laba += tx.totalAmount - tx.totalCost;
        buckets.set(hour, b);
      }
    } else if (period === 'WEEK' || period === 'MONTH') {
      const days = period === 'WEEK' ? 7 : 30;
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(now.getTime() - i * 24 * 3600 * 1000);
        const key = d.toISOString().slice(0, 10);
        const label = `${d.getDate()}/${d.getMonth() + 1}`;
        buckets.set(key, { label, omzet: 0, laba: 0 });
      }
      for (const tx of filteredTransactions) {
        const key = tx.date.slice(0, 10);
        const b = buckets.get(key);
        if (b) {
          b.omzet += tx.totalAmount;
          b.laba += tx.totalAmount - tx.totalCost;
        }
      }
    } else {
      const monthNames = [
        'Jan',
        'Feb',
        'Mar',
        'Apr',
        'Mei',
        'Jun',
        'Jul',
        'Agu',
        'Sep',
        'Okt',
        'Nov',
        'Des',
      ];
      for (let m = 0; m < 12; m++) {
        const key = String(m).padStart(2, '0');
        buckets.set(key, { label: monthNames[m], omzet: 0, laba: 0 });
      }
      for (const tx of filteredTransactions) {
        const mKey = String(new Date(tx.date).getMonth()).padStart(2, '0');
        const b = buckets.get(mKey);
        if (b) {
          b.omzet += tx.totalAmount;
          b.laba += tx.totalAmount - tx.totalCost;
        }
      }
    }

    return Array.from(buckets.values());
  }, [filteredTransactions, period]);

  // Grafik 2: Donut Komposisi Penjualan per Kategori
  const categoryChartData = useMemo(() => {
    const productMap = new Map(products.map((p) => [p.id, p.category]));
    const catTotals = new Map<string, number>();

    for (const tx of filteredTransactions) {
      for (const item of tx.items) {
        const cat = productMap.get(item.productId) ?? 'Lainnya';
        catTotals.set(cat, (catTotals.get(cat) ?? 0) + item.subtotal);
      }
    }

    return Array.from(catTotals.entries()).map(([name, value]) => ({ name, value }));
  }, [filteredTransactions, products]);

  return (
    <div className="space-y-5">
      {/* Status Sinyal & Export */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div
            className={`rounded-xl p-3 ${
              pendingSyncCount > 0
                ? 'bg-amber-100 text-amber-800'
                : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            <Cloud className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-lg font-extrabold text-slate-950">
              {pendingSyncCount > 0
                ? `${pendingSyncCount} Catatan Menunggu Sinyal Internet`
                : 'Semua Catatan Sudah Tersimpan Aman'}
            </h3>
            <p className="text-base font-semibold text-slate-800">
              {isOnline ? 'Internet Terhubung' : 'Tidak Ada Internet (Data Aman di HP)'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onManualSync}
            disabled={!isOnline || isSyncingNow || pendingSyncCount === 0}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-slate-900 px-4 text-base font-extrabold text-white disabled:bg-slate-200 disabled:text-slate-500"
          >
            <RefreshCw className={`h-5 w-5 ${isSyncingNow ? 'animate-spin' : ''}`} />
            <span>Kirim Ulang Data</span>
          </button>

          <button
            type="button"
            onClick={() => exportStockToCsv(products, !hideCostPrice)}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-slate-300 bg-white px-4 text-base font-extrabold text-slate-950"
          >
            <Download className="h-5 w-5" />
            <span>Excel Stok</span>
          </button>

          <button
            type="button"
            onClick={() => exportSalesToCsv(filteredTransactions, !hideCostPrice)}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-600 px-4 text-base font-extrabold text-white"
          >
            <Download className="h-5 w-5" />
            <span>Excel Penjualan</span>
          </button>
        </div>
      </div>

      {/* Filter Periode Besar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            { id: 'TODAY', label: 'Hari Ini (Per Jam)' },
            { id: 'WEEK', label: 'Mingguan (7 Hari)' },
            { id: 'MONTH', label: 'Bulanan (30 Hari)' },
            { id: 'YEAR', label: 'Tahunan (12 Bulan)' },
          ] as const
        ).map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPeriod(p.id)}
            className={`min-h-[52px] rounded-xl border-2 px-3 text-base font-extrabold transition ${
              period === p.id
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-300 bg-white text-slate-950'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Kartu KPI Real-Time */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-xs">
          <span className="text-sm font-bold text-slate-800">Omzet Kotor</span>
          <div className="mt-1 tabular-nums text-2xl font-extrabold text-slate-950">
            {formatRupiah(finance.omzet)}
          </div>
        </div>

        <div className="rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-xs">
          <span className="text-sm font-bold text-slate-800">HPP (Modal Terjual)</span>
          <div className="mt-1 tabular-nums text-2xl font-extrabold text-slate-900">
            {hideCostPrice ? 'Ditutup' : formatRupiah(finance.hpp)}
          </div>
        </div>

        <div className="rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-xs">
          <label className="block text-sm font-bold text-slate-800">
            Biaya Operasional (Rp)
          </label>
          <input
            type="number"
            min="0"
            value={operationalCost}
            onChange={(e) => setOperationalCost(e.target.value)}
            className="mt-1 w-full rounded-lg border-2 border-slate-300 px-2 py-1 tabular-nums text-lg font-extrabold text-slate-950"
          />
        </div>

        <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-emerald-950">Laba Rugi Bersih</span>
            <TrendingUp className="h-5 w-5 text-emerald-700" />
          </div>
          <div
            className={`mt-1 tabular-nums text-2xl font-extrabold ${
              finance.netProfit >= 0 ? 'text-emerald-800' : 'text-rose-700'
            }`}
          >
            {hideCostPrice ? 'Ditutup' : formatRupiah(finance.netProfit)}
          </div>
        </div>

        <div className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-4 shadow-xs">
          <span className="text-sm font-bold text-rose-950">Piutang Kasbon Aktif</span>
          <div className="mt-1 tabular-nums text-2xl font-extrabold text-rose-700">
            {formatRupiah(finance.totalDebt)}
          </div>
        </div>
      </div>

      {/* Grafik Real-Time (Recharts) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Grafik Area Omzet vs Laba */}
        <div className="rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <h3 className="mb-4 text-lg font-extrabold text-slate-950">
            Grafik Omzet vs Laba Kotor
          </h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fill: '#0f172a', fontSize: 12, fontWeight: 700 }} />
                <YAxis
                  tickFormatter={(v: number) => `${Math.round(v / 1000)}rb`}
                  tick={{ fill: '#0f172a', fontSize: 12, fontWeight: 700 }}
                />
                <Tooltip formatter={(val) => formatRupiah(Number(val ?? 0))} />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="omzet"
                  name="Omzet Penjualan"
                  stroke="#d97706"
                  fill="#fde68a"
                  strokeWidth={3}
                />
                <Area
                  type="monotone"
                  dataKey="laba"
                  name="Laba Kotor"
                  stroke="#059669"
                  fill="#a7f3d0"
                  strokeWidth={3}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Grafik Donut Komposisi per Kategori */}
        <div className="rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <h3 className="mb-4 text-lg font-extrabold text-slate-950">
            Penjualan per Jenis Barang
          </h3>
          {categoryChartData.length === 0 ? (
            <div className="flex h-72 items-center justify-center text-base font-bold text-slate-700">
              Belum ada penjualan di periode ini.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={90}
                    paddingAngle={3}
                  >
                    {categoryChartData.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => formatRupiah(Number(val ?? 0))} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Pilih Tab Catatan */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setSubTab('SALES')}
          className={`min-h-[50px] rounded-xl border-2 text-base font-extrabold ${
            subTab === 'SALES'
              ? 'border-amber-600 bg-amber-600 text-white'
              : 'border-slate-300 bg-white text-slate-950'
          }`}
        >
          Catatan Penjualan ({filteredTransactions.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('STOCK_CARD')}
          className={`min-h-[50px] rounded-xl border-2 text-base font-extrabold ${
            subTab === 'STOCK_CARD'
              ? 'border-amber-600 bg-amber-600 text-white'
              : 'border-slate-300 bg-white text-slate-950'
          }`}
        >
          Keluar Masuk Barang ({stockMovements.length})
        </button>
      </div>

      {/* Daftar Catatan */}
      {subTab === 'SALES' ? (
        <div className="space-y-3">
          {filteredTransactions.map((tx) => (
            <div
              key={tx.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-base font-extrabold text-slate-950">
                    {tx.invoiceNumber}
                  </span>
                  <span
                    className={`rounded-lg px-2.5 py-0.5 text-sm font-extrabold ${
                      tx.status === 'Lunas'
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-rose-100 text-rose-900'
                    }`}
                  >
                    {tx.status}
                  </span>
                  {tx.synced ? (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-sm font-bold text-emerald-800">
                      <CheckCircle2 className="h-4 w-4" /> Tersimpan di Server
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-0.5 text-sm font-bold text-amber-950">
                      <Clock className="h-4 w-4" /> Menunggu Sinyal Internet
                    </span>
                  )}
                </div>
                <div className="mt-1 text-lg font-extrabold text-slate-950">{tx.customerName}</div>
                <div className="text-base text-slate-800">
                  {formatDateTime(tx.date)} &bull; {tx.paymentMethod}
                </div>
              </div>

              <div className="sm:text-right">
                <div className="tabular-nums text-2xl font-extrabold text-slate-950">
                  {formatRupiah(tx.totalAmount)}
                </div>
                {!hideCostPrice && (
                  <div className="text-base font-bold text-emerald-800">
                    Untung: {formatRupiah(tx.totalAmount - tx.totalCost)}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {stockMovements.map((m) => (
            <div
              key={m.id}
              className="flex flex-col justify-between gap-2 rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
            >
              <div>
                <div className="text-lg font-extrabold text-slate-950">{m.productName}</div>
                <div className="text-base font-semibold text-slate-800">{m.note}</div>
                <div className="text-sm text-slate-700">{formatDateTime(m.date)}</div>
              </div>
              <div className="sm:text-right">
                <div
                  className={`tabular-nums text-2xl font-extrabold ${
                    m.qtyChange >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {m.qtyChange > 0 ? '+' : ''}
                  {formatNumber(m.qtyChange)} {m.unit}
                </div>
                <div className="text-base font-bold text-slate-800">
                  Sisa: {formatNumber(m.remainingStock)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
