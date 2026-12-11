import { useState, type FormEvent } from 'react';
import { Delete, HardHat, KeyRound, Lock, Mail } from 'lucide-react';
import type { UserAccount } from '../types/pos';
import { authenticateByEmail, authenticateByPin } from '../services/posService';

interface LoginScreenProps {
  onLoginSuccess: (user: UserAccount) => void;
  onBackToStorefront?: () => void;
}

export function LoginScreen({ onLoginSuccess, onBackToStorefront }: LoginScreenProps) {
  const [mode, setMode] = useState<'PIN' | 'EMAIL'>('PIN');
  const [pin, setPin] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handlePinDigit = (digit: string) => {
    setError(null);
    if (pin.length < 6) {
      const next = pin + digit;
      setPin(next);
      if (next.length === 6) {
        void submitPin(next);
      }
    }
  };

  const submitPin = async (pinValue: string) => {
    setLoading(true);
    setError(null);
    try {
      const user = await authenticateByPin(pinValue);
      if (!user) {
        setError('PIN salah atau akun tidak aktif. Coba lagi.');
        setPin('');
        return;
      }
      onLoginSuccess(user);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const user = await authenticateByEmail(email, password);
      if (!user) {
        setError('Email atau kata sandi salah.');
        return;
      }
      onLoginSuccess(user);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 p-4 text-slate-950">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border-2 border-slate-700 bg-white shadow-2xl">
        {/* Header */}
        <div className="bg-slate-950 px-6 py-5 text-center text-white">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-600 text-white shadow">
            <HardHat className="h-8 w-8" />
          </div>
          <h1 className="mt-3 text-2xl font-extrabold">Kasir Bangunan</h1>
          <p className="text-base font-semibold text-slate-300">
            Silakan Masuk untuk Mulai Bekerja
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-2 bg-slate-100 p-3">
          <button
            type="button"
            onClick={() => {
              setMode('PIN');
              setError(null);
            }}
            className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl text-base font-extrabold transition ${
              mode === 'PIN'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-white text-slate-800'
            }`}
          >
            <KeyRound className="h-5 w-5" />
            <span>Masuk Pakai PIN</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('EMAIL');
              setError(null);
            }}
            className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl text-base font-extrabold transition ${
              mode === 'EMAIL'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-white text-slate-800'
            }`}
          >
            <Mail className="h-5 w-5" />
            <span>Email Admin</span>
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 rounded-xl border-2 border-rose-500 bg-rose-50 p-3 text-center text-base font-bold text-rose-900">
              {error}
            </div>
          )}

          {mode === 'PIN' ? (
            <div className="space-y-5">
              {/* 6-digit PIN Dots */}
              <div>
                <div className="mb-2 text-center text-base font-bold text-slate-800">
                  Tekan 6 Angka PIN Anda
                </div>
                <div className="flex justify-center gap-3">
                  {[0, 1, 2, 3, 4, 5].map((idx) => (
                    <div
                      key={idx}
                      className={`flex h-12 w-11 items-center justify-center rounded-xl border-2 text-2xl font-extrabold ${
                        pin[idx]
                          ? 'border-amber-600 bg-amber-50 text-slate-950'
                          : 'border-slate-300 bg-slate-50 text-slate-400'
                      }`}
                    >
                      {pin[idx] ? '●' : ''}
                    </div>
                  ))}
                </div>
              </div>

              {/* Big Numeric Keypad */}
              <div className="grid grid-cols-3 gap-3">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    disabled={loading}
                    onClick={() => handlePinDigit(digit)}
                    className="min-h-[56px] rounded-2xl border-2 border-slate-300 bg-white text-2xl font-extrabold text-slate-950 shadow-xs active:bg-amber-100"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setPin('')}
                  className="min-h-[56px] rounded-2xl border-2 border-slate-300 bg-slate-100 text-base font-extrabold text-slate-900"
                >
                  Ulang
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handlePinDigit('0')}
                  className="min-h-[56px] rounded-2xl border-2 border-slate-300 bg-white text-2xl font-extrabold text-slate-950 shadow-xs active:bg-amber-100"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={() => setPin((p) => p.slice(0, -1))}
                  className="flex min-h-[56px] items-center justify-center rounded-2xl border-2 border-slate-300 bg-slate-100 text-slate-950"
                  aria-label="Hapus 1 angka"
                >
                  <Delete className="h-6 w-6" />
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleEmailSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-base font-bold text-slate-950">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@toko.id"
                  className="min-h-[52px] w-full rounded-xl border-2 border-slate-300 px-4 text-lg font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block text-base font-bold text-slate-950">
                  Kata Sandi
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="min-h-[52px] w-full rounded-xl border-2 border-slate-300 px-4 text-lg font-semibold"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-amber-600 text-lg font-extrabold text-white hover:bg-amber-500"
              >
                <Lock className="h-5 w-5" />
                <span>{loading ? 'Memeriksa...' : 'Masuk Sekarang'}</span>
              </button>
            </form>
          )}

          {/* Demo Info Box */}
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-center text-sm font-semibold text-slate-800">
            <div>Demo PIN Pemilik (Admin): <strong className="font-mono">123456</strong></div>
            <div>Demo PIN Kasir (Pegawai): <strong className="font-mono">111111</strong></div>
          </div>

          {onBackToStorefront && (
            <button
              type="button"
              onClick={onBackToStorefront}
              className="mt-3 w-full rounded-xl border border-slate-300 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-100"
            >
              ← Kembali ke Katalog Website Toko
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
