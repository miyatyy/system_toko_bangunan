import { useMemo, useState, type FormEvent } from 'react';
import { CalendarClock, CheckCircle2, Phone, Wallet, X } from 'lucide-react';
import type { Customer, Transaction } from '../types/pos';
import { receiveDebtPayment } from '../services/posService';
import { formatDateOnly, formatDateTime, formatRupiah } from '../utils/format';
import { playSuccessBeep } from '../utils/sound';

interface DebtBookViewProps {
  customers: Customer[];
  transactions: Transaction[];
  onNotify: (msg: string) => void;
}

export function DebtBookView({ customers, transactions, onNotify }: DebtBookViewProps) {
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [payingTx, setPayingTx] = useState<Transaction | null>(null);
  const [paymentInput, setPaymentInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const debtors = useMemo(() => customers.filter((c) => c.totalDebt > 0), [customers]);
  const totalPiutang = useMemo(
    () => debtors.reduce((sum, c) => sum + c.totalDebt, 0),
    [debtors]
  );

  const unpaidTransactions = useMemo(() => {
    return transactions.filter((t) => {
      if (t.status !== 'Belum Lunas') return false;
      if (selectedCustomerId !== null && t.customerId !== selectedCustomerId) return false;
      return true;
    });
  }, [transactions, selectedCustomerId]);

  const handleOpenPay = (tx: Transaction) => {
    const remaining = Math.max(0, tx.totalAmount - tx.amountPaid);
    setPayingTx(tx);
    setPaymentInput(String(remaining));
  };

  const handlePaySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!payingTx?.id) return;
    const amt = Number(paymentInput) || 0;
    if (amt <= 0) return;

    setSubmitting(true);
    try {
      await receiveDebtPayment({ transactionId: payingTx.id, paymentAmount: amt });
      playSuccessBeep();
      onNotify(`Pembayaran Hutang ${formatRupiah(amt)} Berhasil Disimpan!`);
      setPayingTx(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Ringkasan Total Hutang */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border-2 border-rose-300 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-base font-extrabold text-slate-900">
              Total Hutang Belum Dibayar
            </span>
            <Wallet className="h-6 w-6 text-rose-700" />
          </div>
          <div className="mt-2 tabular-nums text-3xl font-extrabold text-rose-700">
            {formatRupiah(totalPiutang)}
          </div>
          <p className="mt-1 text-base font-semibold text-slate-800">
            Dari {debtors.length} tukang / mandor
          </p>
        </div>

        <div className="rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-base font-extrabold text-slate-900">Nota Belum Lunas</span>
            <CalendarClock className="h-6 w-6 text-amber-700" />
          </div>
          <div className="mt-2 tabular-nums text-3xl font-extrabold text-slate-950">
            {transactions.filter((t) => t.status === 'Belum Lunas').length} Nota
          </div>
          <p className="mt-1 text-base font-semibold text-slate-800">
            Pilih nama di bawah untuk melihat notanya
          </p>
        </div>
      </div>

      {/* Daftar Tukang / Pelanggan */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-extrabold text-slate-950">Daftar Orang Berhutang</h3>
            {selectedCustomerId !== null && (
              <button
                type="button"
                onClick={() => setSelectedCustomerId(null)}
                className="min-h-[44px] rounded-xl bg-amber-100 px-3 text-base font-bold text-slate-950"
              >
                Lihat Semua
              </button>
            )}
          </div>

          {debtors.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-8 text-center text-base font-bold text-slate-800">
              <CheckCircle2 className="mx-auto mb-2 h-10 w-10 text-emerald-600" />
              Semua hutang sudah lunas!
            </div>
          ) : (
            debtors.map((cust) => {
              const isSelected = selectedCustomerId === cust.id;
              return (
                <button
                  key={cust.id}
                  type="button"
                  onClick={() => setSelectedCustomerId(isSelected ? null : (cust.id ?? null))}
                  className={`w-full rounded-2xl border-2 p-4 text-left shadow-xs transition ${
                    isSelected
                      ? 'border-amber-600 bg-amber-50'
                      : 'border-slate-200 bg-white hover:border-slate-400'
                  }`}
                >
                  <div className="text-lg font-extrabold text-slate-950">{cust.name}</div>
                  <div className="mt-1 flex items-center gap-2 text-base font-semibold text-slate-800">
                    <Phone className="h-4 w-4" />
                    <span>{cust.phone || '-'}</span>
                  </div>
                  <div className="mt-2 tabular-nums text-2xl font-extrabold text-rose-700">
                    Hutang: {formatRupiah(cust.totalDebt)}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Nota Belum Lunas */}
        <div className="space-y-3 lg:col-span-7">
          <h3 className="text-lg font-extrabold text-slate-950">Rincian Nota Hutang</h3>
          {unpaidTransactions.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-8 text-center text-base font-bold text-slate-800">
              Tidak ada nota hutang.
            </div>
          ) : (
            <div className="space-y-4">
              {unpaidTransactions.map((tx) => {
                const remaining = Math.max(0, tx.totalAmount - tx.amountPaid);
                return (
                  <div
                    key={tx.id}
                    className="rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div>
                        <div className="font-mono text-base font-extrabold text-slate-950">
                          {tx.invoiceNumber}
                        </div>
                        <div className="text-lg font-extrabold text-slate-950">
                          {tx.customerName}
                        </div>
                        <div className="text-base text-slate-800">
                          Tanggal: {formatDateTime(tx.date)}
                        </div>
                        {tx.dueDate && (
                          <div className="mt-1 inline-block rounded-lg bg-amber-100 px-3 py-1 text-sm font-extrabold text-slate-950">
                            Janji Bayar: {formatDateOnly(tx.dueDate)}
                          </div>
                        )}
                      </div>

                      <div className="sm:text-right">
                        <div className="text-base font-semibold text-slate-800">
                          Total: {formatRupiah(tx.totalAmount)} &bull; Sudah Bayar:{' '}
                          {formatRupiah(tx.amountPaid)}
                        </div>
                        <div className="mt-1 tabular-nums text-2xl font-extrabold text-rose-700">
                          Sisa: {formatRupiah(remaining)}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenPay(tx)}
                      className="mt-4 flex min-h-[52px] w-full items-center justify-center rounded-xl bg-emerald-600 px-4 text-lg font-extrabold text-white shadow-sm hover:bg-emerald-700"
                    >
                      Terima Pembayaran / Cicilan
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modal Pembayaran Cicilan */}
      {payingTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-slate-900 px-5 py-4 text-white">
              <div>
                <h3 className="text-lg font-extrabold">Terima Pembayaran Hutang</h3>
                <p className="font-mono text-sm text-amber-400">{payingTx.invoiceNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setPayingTx(null)}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handlePaySubmit} className="space-y-4 p-5 text-base">
              <div className="rounded-xl bg-slate-100 p-4">
                <div className="text-lg font-extrabold text-slate-950">{payingTx.customerName}</div>
                <div className="mt-1 flex justify-between font-bold text-slate-800">
                  <span>Sisa Hutang:</span>
                  <span className="tabular-nums text-xl font-extrabold text-rose-700">
                    {formatRupiah(Math.max(0, payingTx.totalAmount - payingTx.amountPaid))}
                  </span>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-950">
                  Jumlah Uang Dibayar (Rp) *
                </label>
                <input
                  type="number"
                  min="1"
                  max={Math.max(0, payingTx.totalAmount - payingTx.amountPaid)}
                  required
                  value={paymentInput}
                  onChange={(e) => setPaymentInput(e.target.value)}
                  className="min-h-[54px] w-full rounded-xl border-2 border-slate-400 px-4 tabular-nums text-2xl font-extrabold text-slate-950"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingTx(null)}
                  className="min-h-[52px] rounded-xl border-2 border-slate-400 font-extrabold text-slate-950"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[52px] rounded-xl bg-emerald-600 font-extrabold text-white hover:bg-emerald-700"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
