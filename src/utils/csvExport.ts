import type { Product, Transaction } from '../types/pos';

function escapeCsvCell(value: string | number | boolean | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | undefined)[][]
): void {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const csvContent = '\uFEFF' + csvLines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportStockToCsv(products: Product[], includeCostPrice: boolean): void {
  const dateTag = new Date().toISOString().slice(0, 10);
  const headers = [
    'SKU',
    'Nama Barang',
    'Kategori',
    'Satuan Utama',
    'Stok Utama',
    'Satuan Eceran',
    'Stok Eceran',
    'Batas Min',
    'Status Stok',
    ...(includeCostPrice ? ['HPP / Harga Modal (Rp)', 'Nilai Aset Modal (Rp)'] : []),
    'Harga Eceran (Rp)',
    'Harga Tukang (Rp)',
    'Harga Grosir (Rp)',
    'Status Sync',
  ];

  const rows = products.map((p) => [
    p.sku,
    p.name,
    p.category,
    p.baseUnit,
    p.stock,
    p.retailUnit ?? '-',
    p.retailStock ?? 0,
    p.minStock,
    p.stock <= 0 ? 'HABIS' : p.stock <= p.minStock ? 'STOK MENIPIS' : 'AMAN',
    ...(includeCostPrice ? [p.costPrice, Math.round(p.stock * p.costPrice)] : []),
    p.retailPrice,
    p.contractorPrice,
    p.wholesalePrice,
    p.synced ? 'Tersinkron' : 'Pending',
  ]);

  downloadCsv(`laporan-stok-toko-bangunan-${dateTag}.csv`, headers, rows);
}

export function exportSalesToCsv(transactions: Transaction[], includeCostPrice: boolean): void {
  const dateTag = new Date().toISOString().slice(0, 10);
  const headers = [
    'No. Nota',
    'Tanggal',
    'Pelanggan',
    'Tier Harga',
    'Metode Bayar',
    'Status',
    'Total Omzet (Rp)',
    ...(includeCostPrice ? ['Total HPP (Rp)', 'Laba Kotor (Rp)'] : []),
    'Dibayar (Rp)',
    'Sisa Piutang (Rp)',
    'Pengiriman',
    'Status Sync',
  ];

  const rows = transactions.map((t) => [
    t.invoiceNumber,
    t.date,
    t.customerName,
    t.priceTier,
    t.paymentMethod,
    t.status,
    t.totalAmount,
    ...(includeCostPrice ? [t.totalCost, t.totalAmount - t.totalCost] : []),
    t.amountPaid,
    Math.max(0, t.totalAmount - t.amountPaid),
    t.deliveryRequired ? `${t.deliveryAddress ?? ''} (${t.driverName ?? ''})` : 'Ambil Sendiri',
    t.synced ? 'Tersinkron' : 'Pending',
  ]);

  downloadCsv(`laporan-penjualan-toko-bangunan-${dateTag}.csv`, headers, rows);
}
