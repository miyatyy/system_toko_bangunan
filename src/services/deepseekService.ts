import { formatNumber, formatRupiah } from '../utils/format';
import type { StoreAnalyticsSummary } from './aiAnalyticsService';

const API_KEY_STORAGE_KEY = 'mandorpos_deepseek_api_key';

export function getDeepSeekApiKey(): string {
  const fromStorage =
    typeof localStorage !== 'undefined' ? localStorage.getItem(API_KEY_STORAGE_KEY) : null;
  if (fromStorage && fromStorage.trim()) return fromStorage.trim();
  const fromEnv = import.meta.env?.VITE_DEEPSEEK_API_KEY as string | undefined;
  return fromEnv?.trim() ?? '';
}

export function saveDeepSeekApiKey(key: string): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(API_KEY_STORAGE_KEY, key.trim());
  }
}

export interface AiReportResult {
  source: 'DEEPSEEK_API' | 'LOCAL_ENGINE';
  content: string;
}

function buildLocalFallbackReport(summary: StoreAnalyticsSummary): string {
  const lines: string[] = [];

  lines.push('1. BARANG PALING LAKU & REKOMENDASI KULAKAN:');
  if (summary.topProducts.length > 0) {
    const topNames = summary.topProducts
      .slice(0, 3)
      .map((p) => `${p.name} (${formatNumber(p.qtySold)} terjual)`)
      .join(', ');
    lines.push(`- Barang terlaris saat ini: ${topNames}.`);
  } else {
    lines.push('- Belum ada data penjualan yang cukup.');
  }

  if (summary.criticalProducts.length > 0) {
    const critList = summary.criticalProducts
      .map((c) => `${c.name} (sisa ${formatNumber(c.stock)} ${c.unit})`)
      .join(', ');
    lines.push(`- Segera kulakan barang yang hampir habis: ${critList}.`);
  } else {
    lines.push('- Semua stok barang masih dalam batas aman.');
  }

  const restockEoq = summary.eoqRecommendations.filter((e) => e.needsRestock).slice(0, 3);
  if (restockEoq.length > 0) {
    lines.push(
      `- Saran jumlah beli paling hemat (rumus EOQ): ${restockEoq
        .map((r) => `${r.name} = ${r.eoqQty} ${r.baseUnit}`)
        .join('; ')}.`
    );
  }

  lines.push('');
  lines.push('2. KESEHATAN UANG & KEUNTUNGAN TOKO:');
  lines.push(
    `- Total Penjualan: ${formatRupiah(summary.totalRevenue)} | Keuntungan Kotor: ${formatRupiah(
      summary.grossProfit
    )} (Margin ${summary.netProfitMarginPct}%).`
  );
  if (summary.netProfitMarginPct > 0 && summary.netProfitMarginPct < 10) {
    lines.push(
      '- PERHATIAN: Margin keuntungan di bawah 10%, cek ulang harga modal terbaru dari supplier.'
    );
  }
  if (summary.totalDebt > summary.totalRevenue * 0.4 && summary.totalDebt > 0) {
    lines.push(
      `- PERHATIAN: Piutang kasbon (${formatRupiah(
        summary.totalDebt
      )}) cukup besar. Segera tagih nota yang mendekati jatuh tempo.`
    );
  } else {
    lines.push(`- Total piutang kasbon saat ini: ${formatRupiah(summary.totalDebt)}.`);
  }

  lines.push('');
  lines.push('3. PEMERIKSAAN ANOMALI PEMBUKUAN:');
  if (summary.anomalies.length > 0) {
    for (const a of summary.anomalies) {
      lines.push(`- ${a}`);
    }
  } else {
    lines.push('- Tidak ditemukan harga jual di bawah modal atau kejanggalan stok.');
  }

  return lines.join('\n');
}

export async function generateHybridAiReport(
  summary: StoreAnalyticsSummary,
  isOnline: boolean
): Promise<AiReportResult> {
  const apiKey = getDeepSeekApiKey();

  if (!isOnline || !apiKey) {
    return {
      source: 'LOCAL_ENGINE',
      content: buildLocalFallbackReport(summary),
    };
  }

  try {
    const structuredPayload = {
      omzet: summary.totalRevenue,
      labaKotor: summary.grossProfit,
      marginPersen: summary.netProfitMarginPct,
      perputaranStok: summary.inventoryTurnoverRatio,
      totalHutangKasbon: summary.totalDebt,
      limaBarangTerlaris: summary.topProducts,
      barangStokKritis: summary.criticalProducts,
      kasbonJatuhTempo: summary.overdueDebts,
      anomaliTerdeteksi: summary.anomalies,
    };

    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        temperature: 0.4,
        messages: [
          {
            role: 'system',
            content:
              'Anda adalah asisten bisnis toko bahan bangunan yang berbicara dalam bahasa Indonesia sederhana, sopan, dan mudah dipahami pemilik toko berusia lanjut. Berikan 3 poin ringkas: (1) Barang paling laku & saran kulakan, (2) Kesehatan kas & laba rugi, (3) Peringatan anomali pembukuan.',
          },
          {
            role: 'user',
            content: `Analisa ringkasan data toko berikut:\n${JSON.stringify(
              structuredPayload,
              null,
              2
            )}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new Error('Respons AI kosong.');
    }

    return {
      source: 'DEEPSEEK_API',
      content: text,
    };
  } catch (err) {
    console.warn('[DeepSeek] Fallback ke Local Rule-Based Engine:', err);
    return {
      source: 'LOCAL_ENGINE',
      content: buildLocalFallbackReport(summary),
    };
  }
}
