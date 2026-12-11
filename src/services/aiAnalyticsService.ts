import type { Customer, Product, StockMovement, Transaction } from '../types/pos';

export interface EoqRecommendation {
  productId: number;
  name: string;
  baseUnit: string;
  currentStock: number;
  minStock: number;
  dailyDemand: number;
  eoqQty: number;
  safetyStock: number;
  needsRestock: boolean;
}

export interface StoreAnalyticsSummary {
  totalRevenue: number;
  totalCogs: number;
  grossProfit: number;
  netProfitMarginPct: number;
  inventoryTurnoverRatio: number;
  totalInventoryValue: number;
  totalDebt: number;
  topProducts: { name: string; qtySold: number; revenue: number }[];
  criticalProducts: { name: string; stock: number; minStock: number; unit: string }[];
  overdueDebts: { customerName: string; invoiceNumber: string; remaining: number; dueDate: string }[];
  anomalies: string[];
  eoqRecommendations: EoqRecommendation[];
}

export function computeStoreAnalytics(
  products: Product[],
  customers: Customer[],
  transactions: Transaction[],
  stockMovements: StockMovement[],
  orderCostS = 75000 // Estimasi biaya pesan/ongkir per kulakan (Rp)
): StoreAnalyticsSummary {
  const totalRevenue = transactions.reduce((s, t) => s + t.totalAmount, 0);
  const totalCogs = transactions.reduce((s, t) => s + t.totalCost, 0);
  const grossProfit = totalRevenue - totalCogs;
  const netProfitMarginPct =
    totalRevenue > 0 ? Math.round((grossProfit / totalRevenue) * 1000) / 10 : 0;

  const totalInventoryValue = products.reduce((s, p) => s + p.stock * p.costPrice, 0);
  const inventoryTurnoverRatio =
    totalInventoryValue > 0
      ? Math.round((totalCogs / totalInventoryValue) * 100) / 100
      : 0;

  const totalDebt = customers.reduce((s, c) => s + c.totalDebt, 0);

  // Hitung 5 barang paling laris
  const productSales = new Map<number, { name: string; qtySold: number; revenue: number }>();
  for (const tx of transactions) {
    for (const item of tx.items) {
      const prev = productSales.get(item.productId) ?? {
        name: item.name,
        qtySold: 0,
        revenue: 0,
      };
      prev.qtySold += item.qty;
      prev.revenue += item.subtotal;
      productSales.set(item.productId, prev);
    }
  }
  const topProducts = Array.from(productSales.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  const criticalProducts = products
    .filter((p) => p.stock <= p.minStock)
    .map((p) => ({
      name: p.name,
      stock: p.stock,
      minStock: p.minStock,
      unit: p.baseUnit,
    }));

  const today = new Date().toISOString().slice(0, 10);
  const overdueDebts = transactions
    .filter((t) => t.status === 'Belum Lunas' && t.dueDate && t.dueDate <= today)
    .map((t) => ({
      customerName: t.customerName,
      invoiceNumber: t.invoiceNumber,
      remaining: Math.max(0, t.totalAmount - t.amountPaid),
      dueDate: t.dueDate!,
    }));

  // Deteksi Anomali Pembukuan
  const anomalies: string[] = [];
  for (const p of products) {
    if (p.retailPrice <= p.costPrice) {
      anomalies.push(
        `Harga jual "${p.name}" (${p.retailPrice.toLocaleString('id-ID')}) lebih rendah atau sama dengan harga modal (${p.costPrice.toLocaleString('id-ID')}).`
      );
    }
  }

  const damagedMovements = stockMovements.filter((m) => m.type === 'OPNAME_RUSAK');
  if (damagedMovements.length >= 2) {
    anomalies.push(
      `Tercatat ${damagedMovements.length} kali penyesuaian barang rusak/hilang. Periksa penyimpanan gudang.`
    );
  }

  // Kalkulator EOQ: EOQ = sqrt((2 * D_tahunan * S) / H)
  const eoqRecommendations: EoqRecommendation[] = products
    .map((p) => {
      const sold = productSales.get(p.id ?? -1)?.qtySold ?? 0;
      const dailyDemand = Math.max(0.5, Math.round((sold / 7) * 10) / 10);
      const annualDemand = dailyDemand * 365;
      const holdingCostH = Math.max(500, p.costPrice * 0.15); // 15% biaya simpan tahunan
      const eoqQty = Math.max(
        1,
        Math.round(Math.sqrt((2 * annualDemand * orderCostS) / holdingCostH))
      );
      const safetyStock = Math.max(p.minStock, Math.ceil(dailyDemand * 3));
      const needsRestock = p.stock <= safetyStock;

      return {
        productId: p.id ?? 0,
        name: p.name,
        baseUnit: p.baseUnit,
        currentStock: p.stock,
        minStock: p.minStock,
        dailyDemand,
        eoqQty,
        safetyStock,
        needsRestock,
      };
    })
    .sort((a, b) => Number(b.needsRestock) - Number(a.needsRestock))
    .slice(0, 6);

  return {
    totalRevenue,
    totalCogs,
    grossProfit,
    netProfitMarginPct,
    inventoryTurnoverRatio,
    totalInventoryValue,
    totalDebt,
    topProducts,
    criticalProducts,
    overdueDebts,
    anomalies,
    eoqRecommendations,
  };
}
