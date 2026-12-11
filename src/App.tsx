import { useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BarChart3,
  BookOpenCheck,
  Bot,
  CheckCircle2,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  HardHat,
  LogOut,
  Package,
  ShoppingCart,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { db } from './db/database';
import { seedDatabaseIfEmpty } from './db/seed';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { processSyncQueue } from './services/syncService';
import type {
  Customer,
  Product,
  StockMovement,
  Transaction,
  UserAccount,
} from './types/pos';
import { LoginScreen } from './components/LoginScreen';
import { StorefrontView } from './components/StorefrontView';
import { PosView } from './components/PosView';
import { InventoryView } from './components/InventoryView';
import { DebtBookView } from './components/DebtBookView';
import { ReportsView } from './components/ReportsView';
import { AiAssistantView } from './components/AiAssistantView';

type NavTab = 'pos' | 'inventory' | 'debts' | 'reports' | 'ai';

const SESSION_STORAGE_KEY = 'mandorpos_active_user';
const IS_KATALOG_MODE = import.meta.env.VITE_APP_MODE === 'katalog';

export function App() {
  const [dbReady, setDbReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as UserAccount) : null;
    } catch {
      return null;
    }
  });
  const [activeTab, setActiveTab] = useState<NavTab>('pos');
  const [hideCostPrice, setHideCostPrice] = useState(false);

  const { browserOnline, demoOffline, toggleDemoOffline, isEffectivelyOnline } =
    useOnlineStatus();
  const [isSyncingNow, setIsSyncingNow] = useState(false);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const showSuccess = useCallback((message: string) => {
    setSuccessBanner(message);
  }, []);

  useEffect(() => {
    if (!successBanner) return;
    const timer = setTimeout(() => setSuccessBanner(null), 4500);
    return () => clearTimeout(timer);
  }, [successBanner]);

  useEffect(() => {
    seedDatabaseIfEmpty()
      .then(() => setDbReady(true))
      .catch((err) => {
        console.error('Seed error:', err);
        setDbReady(true);
      });
  }, []);

  const products = useLiveQuery(
    () => db.products.orderBy('name').toArray(),
    [],
    [] as Product[]
  );
  const customers = useLiveQuery(
    () => db.customers.orderBy('name').toArray(),
    [],
    [] as Customer[]
  );
  const transactions = useLiveQuery(
    () => db.transactions.orderBy('date').reverse().toArray(),
    [],
    [] as Transaction[]
  );
  const stockMovements = useLiveQuery(
    () => db.stockMovements.orderBy('date').reverse().toArray(),
    [],
    [] as StockMovement[]
  );
  const users = useLiveQuery(
    async () => {
      const list = await db.users.toArray();
      return list.sort((a, b) => a.name.localeCompare(b.name));
    },
    [],
    [] as UserAccount[]
  );
  const pendingSyncCount = useLiveQuery(
    () => db.syncQueue.where('status').equals('PENDING').count(),
    [],
    0
  );

  const runSyncWorker = useCallback(
    async (notify = true) => {
      if (!isEffectivelyOnline) return;
      setIsSyncingNow(true);
      try {
        const res = await processSyncQueue(true);
        if (res.errors.length > 0) {
          console.error('[AutoSync] Sebagian item tertunda:', res.errors);
        }
        if (res.syncedCount > 0 && notify) {
          showSuccess(`${res.syncedCount} Catatan Berhasil Terkirim ke Server!`);
        }
      } finally {
        setIsSyncingNow(false);
      }
    },
    [isEffectivelyOnline, showSuccess]
  );

  useEffect(() => {
    if (dbReady && isEffectivelyOnline && pendingSyncCount > 0) {
      void runSyncWorker(true);
    }
  }, [dbReady, isEffectivelyOnline, pendingSyncCount, runSyncWorker]);

  const handleLogin = (user: UserAccount) => {
    setCurrentUser(user);
    setActiveTab('pos');
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
    } catch {
      // ignore
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setActiveTab('pos');
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  if (!dbReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-900 text-xl font-extrabold text-white">
        Menyiapkan Database Toko...
      </div>
    );
  }

  if (IS_KATALOG_MODE) {
    return <StorefrontView localProducts={products} />;
  }

  if (!currentUser) {
    return <LoginScreen onLoginSuccess={handleLogin} />;
  }

  const isAdmin = currentUser.role === 'ADMIN';
  const effectiveHideCostPrice = isAdmin ? hideCostPrice : true;

  const lowStockCount = products.filter((p) => p.stock <= p.minStock).length;
  const activeDebtCount = customers.filter((c) => c.totalDebt > 0).length;

  const navItems: {
    id: NavTab;
    label: string;
    icon: typeof ShoppingCart;
    badge?: number;
    adminOnly?: boolean;
  }[] = [
    { id: 'pos', label: 'Kasir', icon: ShoppingCart },
    { id: 'inventory', label: 'Stok Barang', icon: Package, badge: lowStockCount || undefined },
    {
      id: 'debts',
      label: 'Catatan Hutang',
      icon: BookOpenCheck,
      badge: activeDebtCount || undefined,
    },
    {
      id: 'reports',
      label: 'Laporan',
      icon: BarChart3,
      badge: pendingSyncCount || undefined,
      adminOnly: true,
    },
    { id: 'ai', label: 'Asisten AI', icon: Bot, adminOnly: true },
  ];

  const visibleNavItems = navItems.filter((item) => !item.adminOnly || isAdmin);

  return (
    <div className="min-h-screen bg-slate-100 pb-20 text-slate-950">
      {/* Header Rapi & Responsif */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-800 bg-slate-900 px-3 py-2.5 text-white shadow-sm sm:px-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-600 text-white">
              <HardHat className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-tight text-white sm:text-base">
                Kasir Bangunan
              </h1>
              <p className="text-[11px] font-semibold text-amber-400">
                {currentUser.name} ({isAdmin ? 'Admin' : 'Pegawai'})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Tutup / Lihat Harga Modal (KHUSUS ADMIN) */}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setHideCostPrice((v) => !v)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition ${
                  hideCostPrice
                    ? 'border-amber-400 bg-amber-500 text-slate-950'
                    : 'border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                }`}
              >
                {hideCostPrice ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                <span className="hidden sm:inline">
                  {hideCostPrice ? 'Modal Ditutup' : 'Tutup Modal'}
                </span>
              </button>
            )}

            {/* Simulasi Offline/Online */}
            <button
              type="button"
              onClick={toggleDemoOffline}
              disabled={!browserOnline && !demoOffline}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition ${
                demoOffline
                  ? 'border-rose-400 bg-rose-600 text-white'
                  : 'border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
              }`}
            >
              {demoOffline ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
              <span className="hidden sm:inline">
                {demoOffline ? 'Mode Offline' : 'Tes Offline'}
              </span>
            </button>

            {/* Status Internet */}
            <div
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold ${
                isEffectivelyOnline
                  ? 'border-emerald-500/60 bg-emerald-700 text-white'
                  : 'border-rose-400 bg-rose-700 text-white'
              }`}
            >
              {isEffectivelyOnline ? (
                <Cloud className="h-4 w-4" />
              ) : (
                <CloudOff className="h-4 w-4" />
              )}
              <span>{isEffectivelyOnline ? 'Online' : 'Offline'}</span>
              {pendingSyncCount > 0 && (
                <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                  {pendingSyncCount}
                </span>
              )}
            </div>

            {/* Keluar / Ganti Akun */}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-xs font-bold text-white hover:bg-rose-700"
              title="Keluar / Ganti Pegawai"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Banner Offline */}
      {!isEffectivelyOnline && (
        <div className="no-print border-b-2 border-amber-400 bg-amber-100 px-4 py-3 text-center text-base font-extrabold text-slate-950">
          Sedang Tanpa Internet — Semua jualan &amp; stok tetap tersimpan aman di HP dan akan
          otomatis dikirim saat sinyal kembali.
        </div>
      )}

      {/* Konfirmasi Hijau Besar */}
      {successBanner && (
        <div className="no-print mx-auto mt-4 max-w-6xl px-4">
          <div className="flex items-center justify-center gap-3 rounded-2xl border-2 border-emerald-700 bg-emerald-600 px-5 py-4 text-center text-lg font-extrabold text-white shadow-lg">
            <CheckCircle2 className="h-7 w-7 shrink-0" />
            <span>{successBanner}</span>
          </div>
        </div>
      )}

      {/* Konten Utama */}
      <main className="mx-auto max-w-6xl p-4 sm:p-6">
        {activeTab === 'pos' && (
          <PosView
            products={products}
            customers={customers}
            onSavedSuccess={showSuccess}
          />
        )}

        {activeTab === 'inventory' && (
          <InventoryView
            products={products}
            hideCostPrice={effectiveHideCostPrice}
            isAdmin={isAdmin}
            isOnline={isEffectivelyOnline}
            onNotify={showSuccess}
          />
        )}

        {activeTab === 'debts' && (
          <DebtBookView
            customers={customers}
            transactions={transactions}
            onNotify={showSuccess}
          />
        )}

        {activeTab === 'reports' && isAdmin && (
          <ReportsView
            products={products}
            customers={customers}
            transactions={transactions}
            stockMovements={stockMovements}
            hideCostPrice={effectiveHideCostPrice}
            pendingSyncCount={pendingSyncCount}
            isOnline={isEffectivelyOnline}
            isSyncingNow={isSyncingNow}
            onManualSync={() => void runSyncWorker(true)}
          />
        )}

        {activeTab === 'ai' && isAdmin && (
          <AiAssistantView
            products={products}
            customers={customers}
            transactions={transactions}
            stockMovements={stockMovements}
            users={users}
            isOnline={isEffectivelyOnline}
            onNotify={showSuccess}
          />
        )}
      </main>

      {/* Bottom Navigation Bar */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-800 bg-slate-900 text-white shadow-xl">
        <div
          className={`mx-auto grid max-w-6xl gap-1 px-2 py-1.5 ${
            isAdmin ? 'grid-cols-5' : 'grid-cols-3'
          }`}
        >
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex h-13 flex-col items-center justify-center rounded-lg px-1 py-1 transition ${
                  active
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="mb-0.5 h-5 w-5" />
                <span className="text-center text-[11px] font-bold leading-tight sm:text-xs">
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span className="absolute right-2 top-1 rounded-full bg-rose-600 px-1.5 text-[10px] font-extrabold text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default App;
