import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import {
  Clock,
  Filter,
  HardHat,
  LogIn,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  X,
} from 'lucide-react';
import { firestoreDb } from '../lib/firebase';
import { PRODUCT_CATEGORIES, type Product, type ProductCategory } from '../types/pos';
import { formatNumber, formatRupiah } from '../utils/format';
import { ProductThumbnail } from './ProductThumbnail';

interface StorefrontViewProps {
  localProducts: Product[];
  onOpenLogin?: () => void;
}

const ADMIN_WA_NUMBER = '6281250140404';
const ADMIN_WA_NAME = 'Mahmud Yusuf';

function WhatsAppLogo({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M16.01 2.67c-7.36 0-13.34 5.97-13.34 13.33 0 2.35.61 4.64 1.78 6.66L2.56 29.5l7.01-1.84a13.28 13.28 0 0 0 6.44 1.66h.01c7.36 0 13.33-5.98 13.33-13.34 0-3.56-1.39-6.91-3.91-9.43a13.25 13.25 0 0 0-9.43-3.88Zm0 24.42h-.01a11.06 11.06 0 0 1-5.64-1.54l-.4-.24-4.16 1.09 1.11-4.05-.26-.42a11.05 11.05 0 0 1-1.7-5.93c0-6.11 4.97-11.08 11.09-11.08 2.96 0 5.74 1.15 7.83 3.25a11.02 11.02 0 0 1 3.24 7.83c0 6.12-4.97 11.09-11.1 11.09Zm6.08-8.3c-.33-.17-1.97-.97-2.27-1.08-.31-.11-.53-.17-.75.17-.22.33-.86 1.08-1.05 1.3-.19.22-.39.25-.72.08-.33-.17-1.4-.52-2.67-1.65-.99-.88-1.65-1.97-1.85-2.3-.19-.33-.02-.51.15-.68.15-.15.33-.39.5-.58.17-.19.22-.33.33-.55.11-.22.06-.42-.03-.58-.08-.17-.75-1.81-1.03-2.48-.27-.65-.55-.56-.75-.57h-.64c-.22 0-.58.08-.89.42-.31.33-1.17 1.14-1.17 2.78 0 1.64 1.19 3.23 1.36 3.45.17.22 2.35 3.59 5.69 5.03.79.34 1.41.55 1.9.7.8.25 1.52.22 2.1.13.64-.1 1.97-.81 2.24-1.58.28-.78.28-1.45.19-1.58-.08-.14-.3-.22-.63-.39Z" />
    </svg>
  );
}

function buildWaLink(product?: Product): string {
  const text = product
    ? `Halo Pak ${ADMIN_WA_NAME}, saya mau konsultasi / pesan *${product.name}* (Harga ${formatRupiah(
        product.retailPrice
      )}/${product.baseUnit}). Apakah stoknya masih ada?`
    : `Halo Pak ${ADMIN_WA_NAME}, saya ingin konsultasi / memesan bahan bangunan di TB. Mahmud Yusuf.`;
  return `https://wa.me/${ADMIN_WA_NUMBER}?text=${encodeURIComponent(text)}`;
}

type StockFilter = 'ALL' | 'IN_STOCK' | 'LOW_STOCK';
type SortOption = 'NAME_ASC' | 'PRICE_ASC' | 'PRICE_DESC';

export function StorefrontView({ localProducts, onOpenLogin }: StorefrontViewProps) {
  const [cloudProducts, setCloudProducts] = useState<Product[] | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | 'ALL'>('ALL');
  const [stockFilter, setStockFilter] = useState<StockFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('NAME_ASC');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Sinkronisasi real-time stok & harga dari Firestore POS
  useEffect(() => {
    const unsub = onSnapshot(
      collection(firestoreDb, 'products'),
      (snap) => {
        if (snap.empty) {
          setCloudProducts(null);
          return;
        }
        const list: Product[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Product;
          if (data && data.name) {
            list.push({ ...data, id: data.id ?? Number(docSnap.id) });
          }
        });
        if (list.length > 0) {
          setCloudProducts(list);
        }
      },
      () => {
        setCloudProducts(null);
      }
    );
    return () => unsub();
  }, []);

  const displayProducts = cloudProducts ?? localProducts;

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of displayProducts) {
      counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
    }
    return counts;
  }, [displayProducts]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = displayProducts.filter((p) => {
      if (selectedCategory !== 'ALL' && p.category !== selectedCategory) return false;
      if (stockFilter === 'IN_STOCK' && p.stock <= 0) return false;
      if (stockFilter === 'LOW_STOCK' && (p.stock <= 0 || p.stock > p.minStock)) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'PRICE_ASC') return a.retailPrice - b.retailPrice;
      if (sortBy === 'PRICE_DESC') return b.retailPrice - a.retailPrice;
      return a.name.localeCompare(b.name);
    });
  }, [displayProducts, searchQuery, selectedCategory, stockFilter, sortBy]);

  const sidebarContent = (
    <div className="space-y-5">
      {/* Kategori Produk */}
      <div>
        <h3 className="mb-2.5 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
          <Filter className="h-3.5 w-3.5 text-amber-600" />
          <span>Kategori Material</span>
        </h3>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('ALL');
              setMobileSidebarOpen(false);
            }}
            className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-bold transition ${
              selectedCategory === 'ALL'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span>Semua Material</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                selectedCategory === 'ALL'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {displayProducts.length}
            </span>
          </button>

          {PRODUCT_CATEGORIES.map((cat) => {
            const count = categoryCounts.get(cat) ?? 0;
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  setMobileSidebarOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-semibold transition ${
                  active
                    ? 'bg-slate-900 font-bold text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>{cat}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    active ? 'bg-amber-500 text-slate-950' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter Ketersediaan Stok */}
      <div className="border-t border-slate-200 pt-4">
        <h3 className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Ketersediaan Stok
        </h3>
        <div className="space-y-1.5">
          {(
            [
              { id: 'ALL', label: 'Tampilkan Semua' },
              { id: 'IN_STOCK', label: 'Stok Tersedia' },
              { id: 'LOW_STOCK', label: 'Stok Terbatas' },
            ] as const
          ).map((opt) => (
            <label
              key={opt.id}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              <input
                type="radio"
                name="stockFilter"
                checked={stockFilter === opt.id}
                onChange={() => setStockFilter(opt.id)}
                className="h-4 w-4 accent-amber-600"
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Urutkan Harga */}
      <div className="border-t border-slate-200 pt-4">
        <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Urutkan Tampilan
        </h3>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortOption)}
          className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-amber-600 focus:outline-none"
        >
          <option value="NAME_ASC">Nama Barang (A – Z)</option>
          <option value="PRICE_ASC">Harga Terendah</option>
          <option value="PRICE_DESC">Harga Tertinggi</option>
        </select>
      </div>

      {/* Info Singkat Toko di Sidebar */}
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-slate-800">
        <div className="font-extrabold text-slate-900">Info Pemesanan</div>
        <p className="mt-1 leading-relaxed text-slate-700">
          Untuk pembelian partai besar atau permintaan kirim ke lokasi proyek, silakan klik logo
          WhatsApp di pojok kanan bawah.
        </p>
        <div className="mt-2 font-bold text-slate-900">
          Admin: {ADMIN_WA_NAME}
          <br />
          0812-5014-0404
        </div>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen bg-slate-100 text-slate-950">
      {/* Latar Belakang Bertema Bangunan Transparan */}
      <div
        className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center opacity-[0.06]"
        style={{ backgroundImage: "url('/bg-construction.jpg')" }}
        aria-hidden="true"
      />

      {/* Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-amber-400 shadow-xs">
              <HardHat className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                TB. Mahmud Yusuf
              </h1>
              <p className="text-[11px] font-semibold text-slate-500">
                Toko Bahan Bangunan &amp; Material Konstruksi
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="#profil-toko"
              className="hidden rounded-lg px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 sm:inline-block"
            >
              Profil Toko
            </a>
            <a
              href="#katalog-produk"
              className="hidden rounded-lg px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 sm:inline-block"
            >
              Katalog Barang
            </a>

            {onOpenLogin && (
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-bold text-white transition hover:bg-amber-600"
              >
                <LogIn className="h-4 w-4" />
                <span>Masuk Kasir</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero + Profil Toko dengan Background Bangunan Transparan */}
      <section
        id="profil-toko"
        className="relative z-10 overflow-hidden border-b border-slate-200 bg-slate-900 text-white"
      >
        <img
          src="/bg-construction.jpg"
          alt="Latar belakang proyek bangunan"
          className="absolute inset-0 h-full w-full object-cover opacity-25"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-900/80 to-slate-900/65" />

        <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="inline-block rounded-lg border border-amber-400/40 bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300">
                Melayani Eceran, Tukang &amp; Kebutuhan Proyek
              </div>
              <h2 className="text-2xl font-extrabold leading-snug tracking-tight sm:text-4xl">
                TB. Mahmud Yusuf — Solusi Material Bangunan Berkualitas
              </h2>
              <p className="max-w-2xl text-sm leading-relaxed text-slate-200 sm:text-base">
                <strong>TB. Mahmud Yusuf</strong> adalah toko bahan bangunan yang menyediakan
                berbagai material konstruksi utama mulai dari semen, besi beton SNI, pasir Bangka,
                bata ringan hebel, keramik lantai, cat tembok, hingga perlengkapan pipa dan listrik.
                Seluruh daftar harga dan sisa stok di halaman ini terhubung langsung dengan sistem
                kasir toko kami.
              </p>

              <div className="flex flex-wrap gap-3 pt-1 text-xs font-semibold text-slate-200">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 backdrop-blur-xs">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" /> Material Standar SNI
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 backdrop-blur-xs">
                  <Truck className="h-4 w-4 text-amber-400" /> Armada Kirim ke Lokasi Proyek
                </span>
              </div>
            </div>

            {/* Kartu Info Toko */}
            <div className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-md lg:col-span-5">
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-amber-300">
                Informasi Toko
              </h3>
              <div className="mt-4 space-y-3 text-sm">
                <div className="flex items-start gap-3">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div>
                    <div className="font-bold text-white">Jam Operasional</div>
                    <div className="text-slate-200">Senin – Sabtu, 07.30 – 17.00 WITA</div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div>
                    <div className="font-bold text-white">Layanan Pengiriman</div>
                    <div className="text-slate-200">
                      Tersedia pikap &amp; truk untuk pengantaran material ke proyek Anda
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div>
                    <div className="font-bold text-white">Kontak Pemilik / Admin</div>
                    <div className="text-slate-200">
                      {ADMIN_WA_NAME} (0812-5014-0404)
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Katalog + Sidebar */}
      <main
        id="katalog-produk"
        className="relative z-10 mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-8"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Sidebar Desktop (Kiri) */}
          <aside className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-20 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xs backdrop-blur-xs">
              {sidebarContent}
            </div>
          </aside>

          {/* Konten Produk (Kanan) */}
          <div className="space-y-4 lg:col-span-9">
            {/* Search Bar & Tombol Filter Mobile */}
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-xs sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama barang (Semen, Besi 10mm, Pasir, Keramik, Cat)..."
                  className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-9 text-sm font-medium text-slate-950 placeholder:text-slate-400 focus:border-amber-600 focus:bg-white focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md bg-slate-200 text-slate-800"
                    aria-label="Hapus pencarian"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 text-xs font-bold text-slate-900 lg:hidden"
              >
                <SlidersHorizontal className="h-4 w-4 text-amber-600" />
                <span>Filter &amp; Kategori</span>
              </button>
            </div>

            {/* Chip Kategori Cepat di HP/Tablet */}
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 lg:hidden">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`h-8 shrink-0 rounded-full px-3.5 text-xs font-bold ${
                  selectedCategory === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-800'
                }`}
              >
                Semua
              </button>
              {PRODUCT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`h-8 shrink-0 rounded-full px-3.5 text-xs font-bold ${
                    selectedCategory === cat
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Info Jumlah Produk */}
            <div className="flex items-center justify-between px-1 text-xs font-semibold text-slate-600">
              <span>
                Menampilkan <strong className="text-slate-900">{filteredProducts.length}</strong>{' '}
                produk
                {selectedCategory !== 'ALL' ? ` di kategori ${selectedCategory}` : ''}
              </span>
            </div>

            {/* Grid Produk Rapi & Bersih (Tanpa banyak logo WA) */}
            {filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center text-sm font-semibold text-slate-600">
                Barang tidak ditemukan. Coba ubah kata kunci atau pilih kategori lain.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 sm:gap-4">
                {filteredProducts.map((product) => {
                  const isOut = product.stock <= 0;
                  return (
                    <div
                      key={product.id ?? product.sku}
                      className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xs transition hover:-translate-y-0.5 hover:border-amber-500 hover:shadow-md"
                    >
                      <div>
                        <div className="relative">
                          <ProductThumbnail
                            imageUrl={product.imageUrl}
                            name={product.name}
                            category={product.category}
                            size="card"
                          />
                          <span className="absolute left-1.5 top-1.5 rounded-md bg-slate-900/85 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                            {product.category.split(' ')[0]}
                          </span>
                          <span
                            className={`absolute right-1.5 top-1.5 rounded-md px-2 py-0.5 tabular-nums text-[10px] font-bold shadow-xs ${
                              isOut
                                ? 'bg-slate-200 text-slate-800'
                                : product.stock <= product.minStock
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-emerald-600 text-white'
                            }`}
                          >
                            {isOut
                              ? 'Habis'
                              : `Stok ${formatNumber(product.stock)} ${product.baseUnit}`}
                          </span>
                        </div>

                        <h3 className="mt-2.5 line-clamp-2 min-h-[2.4rem] text-xs font-bold leading-snug text-slate-900 sm:text-sm">
                          {product.name}
                        </h3>

                        <div className="mt-1.5 flex items-baseline gap-1">
                          <span className="tabular-nums text-sm font-extrabold text-amber-700 sm:text-base">
                            {formatRupiah(product.retailPrice)}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-500">
                            /{product.baseUnit}
                          </span>
                        </div>
                      </div>

                      <a
                        href={buildWaLink(product)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2.5 flex h-8 w-full items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-xs font-bold text-slate-800 transition hover:border-amber-600 hover:bg-amber-600 hover:text-white"
                      >
                        Tanya / Pesan
                      </a>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Mobile Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative z-10 h-full w-80 max-w-[85vw] overflow-y-auto bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <span className="text-base font-extrabold text-slate-900">Filter Katalog</span>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="relative z-10 border-t border-slate-200 bg-white/95 px-4 py-6 text-slate-700 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 text-center text-xs sm:flex-row sm:text-left">
          <div>
            <span className="font-extrabold text-slate-900">TB. Mahmud Yusuf</span> &bull; Toko
            Bahan Bangunan &amp; Material Konstruksi
          </div>
          <div className="text-slate-500">
            &copy; {new Date().getFullYear()} TB. Mahmud Yusuf. Harga &amp; Stok Real-Time.
          </div>
        </div>
      </footer>

      {/* 1 Floating WhatsApp Logo Button (Konsultasi / Pesan) */}
      <a
        href={buildWaLink()}
        target="_blank"
        rel="noopener noreferrer"
        title={`Konsultasi / Pesan via WhatsApp (${ADMIN_WA_NAME})`}
        aria-label={`Konsultasi WhatsApp ${ADMIN_WA_NAME}`}
        className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-xl ring-4 ring-white transition hover:scale-105 hover:bg-[#1ebe5b]"
      >
        <WhatsAppLogo className="h-8 w-8" />
      </a>
    </div>
  );
}
