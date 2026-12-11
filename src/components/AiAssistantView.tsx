import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bot,
  Calculator,
  Database,
  Key,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { checkSupabaseConnection, isSupabaseConfigured } from '../lib/supabase';
import type {
  Customer,
  Product,
  StockMovement,
  Transaction,
  UserAccount,
  UserRole,
} from '../types/pos';
import { computeStoreAnalytics } from '../services/aiAnalyticsService';
import {
  generateHybridAiReport,
  getDeepSeekApiKey,
  saveDeepSeekApiKey,
  type AiReportResult,
} from '../services/deepseekService';
import { saveUserAccount } from '../services/posService';
import { formatNumber, formatRupiah } from '../utils/format';
import { playSuccessBeep } from '../utils/sound';

interface AiAssistantViewProps {
  products: Product[];
  customers: Customer[];
  transactions: Transaction[];
  stockMovements: StockMovement[];
  users: UserAccount[];
  isOnline: boolean;
  onNotify: (msg: string) => void;
}

export function AiAssistantView({
  products,
  customers,
  transactions,
  stockMovements,
  users,
  isOnline,
  onNotify,
}: AiAssistantViewProps) {
  const analytics = useMemo(
    () => computeStoreAnalytics(products, customers, transactions, stockMovements),
    [products, customers, transactions, stockMovements]
  );

  const [apiKeyInput, setApiKeyInput] = useState(() => getDeepSeekApiKey());
  const [aiReport, setAiReport] = useState<AiReportResult | null>(null);
  const [generating, setGenerating] = useState(false);
  const [supabaseConnected, setSupabaseConnected] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    checkSupabaseConnection(isOnline).then((ok) => {
      if (active) setSupabaseConnected(ok);
    });
    return () => {
      active = false;
    };
  }, [isOnline]);

  // Manajemen Pegawai (Admin)
  const [editingUserId, setEditingUserId] = useState<number | undefined>(undefined);
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userPin, setUserPin] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userRole, setUserRole] = useState<UserRole>('STAFF');
  const [userError, setUserError] = useState<string | null>(null);

  const handleSaveApiKey = () => {
    saveDeepSeekApiKey(apiKeyInput);
    playSuccessBeep();
    onNotify('Kunci DeepSeek AI Berhasil Disimpan!');
  };

  const handleGenerateAi = async () => {
    setGenerating(true);
    try {
      const result = await generateHybridAiReport(analytics, isOnline);
      setAiReport(result);
      playSuccessBeep();
    } finally {
      setGenerating(false);
    }
  };

  const handleEditUser = (u: UserAccount) => {
    setEditingUserId(u.id);
    setUserName(u.name);
    setUserEmail(u.email);
    setUserPin(u.pin);
    setUserPassword(u.password);
    setUserRole(u.role);
    setUserError(null);
  };

  const handleResetUserForm = () => {
    setEditingUserId(undefined);
    setUserName('');
    setUserEmail('');
    setUserPin('');
    setUserPassword('');
    setUserRole('STAFF');
    setUserError(null);
  };

  const handleSaveUser = async (e: FormEvent) => {
    e.preventDefault();
    setUserError(null);
    try {
      await saveUserAccount({
        id: editingUserId,
        name: userName,
        email: userEmail,
        pin: userPin,
        password: userPassword,
        role: userRole,
      });
      playSuccessBeep();
      onNotify(
        editingUserId
          ? `Akun "${userName}" Berhasil Diperbarui!`
          : `Pegawai Baru "${userName}" Berhasil Ditambahkan!`
      );
      handleResetUserForm();
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Gagal menyimpan akun.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Tombol Generate AI */}
      <div className="rounded-2xl border-2 border-slate-900 bg-slate-900 p-5 text-white shadow-md">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-600 text-white">
              <Bot className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold">Asisten AI &amp; Analitik Cerdas</h2>
              <p className="text-base text-slate-300">
                Menghitung keuntungan, saran kulakan hemat (EOQ), &amp; cek kejanggalan otomatis.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerateAi()}
            className="flex min-h-[54px] shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-600 px-5 text-lg font-extrabold text-white shadow hover:bg-amber-500 disabled:opacity-60"
          >
            <Sparkles className="h-6 w-6" />
            <span>
              {generating ? 'Sedang Menganalisa...' : 'Generate Laporan & Analisis Otomatis AI'}
            </span>
          </button>
        </div>
      </div>

      {/* Hasil Ringkasan Eksekutif AI */}
      {aiReport && (
        <div className="rounded-2xl border-2 border-emerald-500 bg-white p-5 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <h3 className="text-xl font-extrabold text-slate-950">
              Ringkasan Analisis Bisnis Toko
            </h3>
            <span
              className={`rounded-lg px-3 py-1 text-sm font-extrabold ${
                aiReport.source === 'DEEPSEEK_API'
                  ? 'bg-emerald-100 text-emerald-900'
                  : 'bg-amber-100 text-amber-950'
              }`}
            >
              {aiReport.source === 'DEEPSEEK_API'
                ? 'DeepSeek AI (Online)'
                : 'Mesin Analisis Lokal (Offline)'}
            </span>
          </div>
          <pre className="whitespace-pre-wrap font-sans text-base font-semibold leading-relaxed text-slate-950">
            {aiReport.content}
          </pre>
        </div>
      )}

      {/* Rasio Akuntansi Otomatis */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-xs">
          <span className="text-base font-bold text-slate-800">Keuntungan Kotor (Gross Profit)</span>
          <div className="mt-1 tabular-nums text-2xl font-extrabold text-emerald-700">
            {formatRupiah(analytics.grossProfit)}
          </div>
        </div>
        <div className="rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-xs">
          <span className="text-base font-bold text-slate-800">Persentase Untung (Margin)</span>
          <div className="mt-1 tabular-nums text-2xl font-extrabold text-slate-950">
            {analytics.netProfitMarginPct}%
          </div>
        </div>
        <div className="rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-xs">
          <span className="text-base font-bold text-slate-800">Perputaran Stok (Turnover)</span>
          <div className="mt-1 tabular-nums text-2xl font-extrabold text-amber-700">
            {analytics.inventoryTurnoverRatio}x
          </div>
        </div>
      </div>

      {/* Anomali Pembukuan */}
      {analytics.anomalies.length > 0 && (
        <div className="rounded-2xl border-2 border-rose-400 bg-rose-50 p-5">
          <h3 className="flex items-center gap-2 text-lg font-extrabold text-rose-950">
            <AlertTriangle className="h-6 w-6 text-rose-700" />
            <span>Peringatan Kejanggalan Pembukuan</span>
          </h3>
          <ul className="mt-2 list-disc space-y-1 pl-6 text-base font-bold text-rose-900">
            {analytics.anomalies.map((a, idx) => (
              <li key={idx}>{a}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Kalkulator Matematika Inventori (EOQ & Safety Stock) */}
      <div className="rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center gap-2.5">
          <Calculator className="h-6 w-6 text-amber-700" />
          <div>
            <h3 className="text-lg font-extrabold text-slate-950">
              Saran Kulakan Paling Hemat (Rumus EOQ &amp; Stok Aman)
            </h3>
            <p className="text-sm font-semibold text-slate-700">
              Dihitung otomatis di HP tanpa internet: EOQ = √(2 × Permintaan × Biaya Pesan / Biaya
              Simpan)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {analytics.eoqRecommendations.map((item) => (
            <div
              key={item.productId}
              className={`rounded-xl border-2 p-4 ${
                item.needsRestock
                  ? 'border-amber-500 bg-amber-50'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-lg font-extrabold text-slate-950">{item.name}</div>
                <span
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                    item.needsRestock
                      ? 'bg-rose-600 text-white'
                      : 'bg-emerald-100 text-emerald-900'
                  }`}
                >
                  {item.needsRestock ? 'Perlu Kulakan' : 'Stok Cukup'}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-sm font-bold text-slate-800">
                <div>
                  Sisa: {formatNumber(item.currentStock)} {item.baseUnit}
                </div>
                <div>
                  Batas Aman: {item.safetyStock} {item.baseUnit}
                </div>
                <div className="text-amber-800">
                  Saran Beli: {item.eoqQty} {item.baseUnit}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Pengaturan Admin: DeepSeek API Key & Manajemen Pegawai */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* DeepSeek API Key */}
        <div className="space-y-4 rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <Key className="h-6 w-6 text-amber-700" />
            <h3 className="text-lg font-extrabold text-slate-950">
              Pengaturan Kunci DeepSeek AI
            </h3>
          </div>
          <p className="text-base text-slate-800">
            Masukkan API Key DeepSeek untuk analisis bahasa alami saat internet nyambung. Jika
            kosong, aplikasi tetap memakai Kalkulator Lokal.
          </p>
          <input
            type="password"
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            placeholder="sk-xxxxxxxxxxxxxxxxxxxxxxxx"
            className="min-h-[50px] w-full rounded-xl border-2 border-slate-300 px-3 font-mono text-base"
          />
          <button
            type="button"
            onClick={handleSaveApiKey}
            className="min-h-[50px] w-full rounded-xl bg-slate-900 text-base font-extrabold text-white hover:bg-slate-800"
          >
            Simpan Kunci DeepSeek
          </button>

          {/* Status Koneksi Supabase (hanya tampil jika terhubung) */}
          {supabaseConnected && isSupabaseConfigured && (
            <div className="mt-2 flex items-center justify-between rounded-xl border-2 border-emerald-200 bg-emerald-50 px-4 py-3">
              <div className="flex items-center gap-2">
                <Database className="h-5 w-5 text-emerald-800" />
                <span className="text-sm font-bold text-slate-900">Status Server Cloud:</span>
              </div>
              <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-extrabold text-emerald-900">
                Terhubung ke Cloud Supabase
              </span>
            </div>
          )}
        </div>

        {/* Manajemen Pegawai & Ubah PIN */}
        <div className="space-y-4 rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <Users className="h-6 w-6 text-amber-700" />
            <h3 className="text-lg font-extrabold text-slate-950">
              Daftar Akun &amp; PIN Pegawai
            </h3>
          </div>

          <div className="space-y-2">
            {users.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3"
              >
                <div>
                  <div className="text-base font-extrabold text-slate-950">{u.name}</div>
                  <div className="text-sm font-semibold text-slate-700">
                    {u.role === 'ADMIN' ? 'Pemilik (Admin)' : 'Pegawai (Kasir)'} &bull; PIN:{' '}
                    <span className="font-mono font-bold">{u.pin}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleEditUser(u)}
                  className="min-h-[44px] rounded-xl border-2 border-slate-300 bg-white px-3 text-sm font-extrabold text-slate-950"
                >
                  Ubah PIN
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleSaveUser} className="space-y-3 border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-base font-extrabold text-slate-950">
                <UserPlus className="h-5 w-5" />
                <span>{editingUserId ? 'Ubah Akun / PIN' : 'Tambah Pegawai Baru'}</span>
              </span>
              {editingUserId && (
                <button
                  type="button"
                  onClick={handleResetUserForm}
                  className="text-sm font-bold text-amber-700 underline"
                >
                  Batal Ubah
                </button>
              )}
            </div>

            {userError && (
              <div className="rounded-xl bg-rose-100 p-2.5 text-sm font-bold text-rose-900">
                {userError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Nama Lengkap *"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                className="min-h-[48px] rounded-xl border-2 border-slate-300 px-3 text-base font-semibold"
              />
              <input
                required
                type="email"
                placeholder="Email *"
                value={userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
                className="min-h-[48px] rounded-xl border-2 border-slate-300 px-3 text-base font-semibold"
              />
              <input
                required
                maxLength={6}
                placeholder="PIN 6 Angka *"
                value={userPin}
                onChange={(e) => setUserPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="min-h-[48px] rounded-xl border-2 border-slate-300 px-3 font-mono text-base font-bold"
              />
              <select
                value={userRole}
                onChange={(e) => setUserRole(e.target.value as UserRole)}
                className="min-h-[48px] rounded-xl border-2 border-slate-300 bg-white px-3 text-base font-bold"
              >
                <option value="STAFF">Pegawai (Kasir)</option>
                <option value="ADMIN">Pemilik (Admin)</option>
              </select>
            </div>

            <button
              type="submit"
              className="min-h-[48px] w-full rounded-xl bg-amber-600 text-base font-extrabold text-white hover:bg-amber-500"
            >
              {editingUserId ? 'Simpan Perubahan Akun' : 'Tambah Pegawai'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
