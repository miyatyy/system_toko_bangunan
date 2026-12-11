import { db } from './database';
import type {
  Customer,
  Product,
  StockMovement,
  Transaction,
  UserAccount,
} from '../types/pos';

let seedPromise: Promise<void> | null = null;

export async function seedDatabaseIfEmpty(): Promise<void> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    const now = new Date();
    const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600 * 1000).toISOString();
    const daysFromNow = (d: number) =>
      new Date(now.getTime() + d * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const todayCompact = now.toISOString().slice(0, 10).replace(/-/g, '');

    // Seed Users jika belum ada
    const userCount = await db.users.count();
    if (userCount === 0) {
      const defaultUsers: Omit<UserAccount, 'id'>[] = [
        {
          name: 'Bpk. Pemilik Toko (Admin)',
          email: 'admin@toko.id',
          pin: '123456',
          password: 'admin123',
          role: 'ADMIN',
          active: true,
          synced: true,
          updatedAt: hoursAgo(48),
        },
        {
          name: 'Kasir / Pegawai Toko',
          email: 'kasir@toko.id',
          pin: '111111',
          password: 'kasir123',
          role: 'STAFF',
          active: true,
          synced: true,
          updatedAt: hoursAgo(48),
        },
      ];
      await db.users.bulkAdd(defaultUsers);
    }

    const count = await db.products.count();
    if (count > 0) return;

    const initialProducts: Omit<Product, 'id'>[] = [
      {
        sku: 'SMN-TR-50',
        name: 'Semen Tiga Roda 50kg',
        category: 'Semen & Pasir',
        baseUnit: 'Sak',
        stock: 120,
        retailStock: 0,
        minStock: 25,
        costPrice: 57000,
        retailPrice: 65000,
        contractorPrice: 63000,
        wholesalePrice: 61000,
        unitWeightKg: 50,
        imageUrl: '/products/semen-tiga-roda.jpg',
        synced: true,
        updatedAt: hoursAgo(24),
      },
      {
        sku: 'BSI-PL-10',
        name: 'Besi Beton Polos 10mm',
        category: 'Besi & Baja',
        baseUnit: 'Batang',
        stock: 85,
        retailStock: 0,
        minStock: 30,
        costPrice: 66000,
        retailPrice: 78000,
        contractorPrice: 74000,
        wholesalePrice: 71000,
        unitWeightKg: 7.4,
        imageUrl: '/products/besi-beton.jpg',
        synced: true,
        updatedAt: hoursAgo(20),
      },
      {
        sku: 'PSR-BGK-01',
        name: 'Pasir Bangka per Kubik',
        category: 'Semen & Pasir',
        baseUnit: 'Kubik',
        stock: 4.5,
        retailStock: 0,
        minStock: 5,
        costPrice: 255000,
        retailPrice: 320000,
        contractorPrice: 305000,
        wholesalePrice: 290000,
        unitWeightKg: 1400,
        imageUrl: '/products/pasir-bangka.jpg',
        synced: true,
        updatedAt: hoursAgo(18),
      },
      {
        sku: 'CAT-DLX-5K',
        name: 'Cat Tembok Dulux 5kg',
        category: 'Cat & Pelapis',
        baseUnit: 'Kaleng',
        stock: 22,
        retailStock: 0,
        minStock: 8,
        costPrice: 132000,
        retailPrice: 162000,
        contractorPrice: 155000,
        wholesalePrice: 148000,
        unitWeightKg: 5.5,
        imageUrl: '/products/cat-dulux.jpg',
        synced: true,
        updatedAt: hoursAgo(16),
      },
      {
        sku: 'PIP-RCK-34',
        name: 'Pipa PVC Rucika 3/4" AW',
        category: 'Pipa & Sanitasi',
        baseUnit: 'Batang',
        retailUnit: 'Meter',
        conversionRate: 4,
        stock: 40,
        retailStock: 8,
        minStock: 12,
        costPrice: 31000,
        retailPrice: 40000,
        contractorPrice: 37000,
        wholesalePrice: 35000,
        unitWeightKg: 2.2,
        imageUrl: '/products/pipa-rucika.jpg',
        synced: true,
        updatedAt: hoursAgo(14),
      },
      {
        sku: 'KRM-40-PTH',
        name: 'Keramik Lantai 40x40 Putih per Dus',
        category: 'Keramik & Granit',
        baseUnit: 'Dus',
        retailUnit: 'Keping',
        conversionRate: 6,
        stock: 36,
        retailStock: 12,
        minStock: 10,
        costPrice: 54000,
        retailPrice: 68000,
        contractorPrice: 64000,
        wholesalePrice: 60000,
        unitWeightKg: 16,
        imageUrl: '/products/keramik-lantai.jpg',
        synced: true,
        updatedAt: hoursAgo(12),
      },
      {
        sku: 'PKU-KY-7C',
        name: 'Paku Kayu 7cm per Kg',
        category: 'Alat & Paku',
        baseUnit: 'Kg',
        stock: 28,
        retailStock: 0,
        minStock: 10,
        costPrice: 17500,
        retailPrice: 24000,
        contractorPrice: 22000,
        wholesalePrice: 20500,
        unitWeightKg: 1,
        imageUrl: '/products/paku-kayu.jpg',
        synced: true,
        updatedAt: hoursAgo(10),
      },
      {
        sku: 'HBL-10-KBK',
        name: 'Bata Hebel 10cm per Kubik',
        category: 'Semen & Pasir',
        baseUnit: 'Kubik',
        retailUnit: 'Pcs',
        conversionRate: 83,
        stock: 7.5,
        retailStock: 40,
        minStock: 4,
        costPrice: 540000,
        retailPrice: 630000,
        contractorPrice: 610000,
        wholesalePrice: 585000,
        unitWeightKg: 650,
        imageUrl: '/products/bata-hebel.jpg',
        synced: true,
        updatedAt: hoursAgo(8),
      },
      {
        sku: 'KBL-NYM-215',
        name: 'Kabel NYM 2x1.5 per Roll',
        category: 'Alat & Paku',
        baseUnit: 'Roll',
        retailUnit: 'Meter',
        conversionRate: 50,
        stock: 6,
        retailStock: 25,
        minStock: 8,
        costPrice: 365000,
        retailPrice: 430000,
        contractorPrice: 410000,
        wholesalePrice: 395000,
        unitWeightKg: 4.5,
        imageUrl: '/products/kabel-nym.jpg',
        synced: true,
        updatedAt: hoursAgo(6),
      },
      {
        sku: 'THN-ASP-1L',
        name: 'Thinner A Special per Kaleng',
        category: 'Cat & Pelapis',
        baseUnit: 'Kaleng',
        stock: 19,
        retailStock: 0,
        minStock: 10,
        costPrice: 27000,
        retailPrice: 35000,
        contractorPrice: 33000,
        wholesalePrice: 31000,
        unitWeightKg: 1,
        imageUrl: '/products/thinner-a.jpg',
        synced: true,
        updatedAt: hoursAgo(4),
      },
    ];

    const initialCustomers: Omit<Customer, 'id'>[] = [
      {
        name: 'Bpk. Hendra - Mandor Proyek Perumahan',
        role: 'Tukang/Mandor',
        phone: '0812-3456-7890',
        address: 'Perum Graha Asri Blok C-12, Sidoarjo',
        totalDebt: 1450000,
        synced: true,
        updatedAt: hoursAgo(5),
      },
      {
        name: 'Mas Agus - Tukang Bangunan',
        role: 'Tukang/Mandor',
        phone: '0857-9988-1122',
        address: 'Jl. Kenanga No. 45, Waru',
        totalDebt: 0,
        synced: true,
        updatedAt: hoursAgo(12),
      },
      {
        name: 'CV. Karya Mandiri',
        role: 'Kontraktor',
        phone: '0811-2233-4455',
        address: 'Kawasan Ruko Niaga Blok A-3',
        totalDebt: 0,
        synced: true,
        updatedAt: hoursAgo(2),
      },
    ];

    await db.transaction(
      'rw',
      db.products,
      db.customers,
      db.transactions,
      db.stockMovements,
      async () => {
        const productIds = (await db.products.bulkAdd(initialProducts, {
          allKeys: true,
        })) as number[];
        const customerIds = (await db.customers.bulkAdd(initialCustomers, {
          allKeys: true,
        })) as number[];

        const semenId = productIds[0];
        const besiId = productIds[1];
        const pasirId = productIds[2];
        const keramikId = productIds[5];

        const hendraId = customerIds[0];
        const agusId = customerIds[1];
        const karyaId = customerIds[2];

        const sampleTransactions: Omit<Transaction, 'id'>[] = [
          {
            invoiceNumber: `INV-${todayCompact}-0001`,
            date: hoursAgo(5),
            customerId: hendraId,
            customerName: 'Bpk. Hendra - Mandor Proyek Perumahan',
            priceTier: 'Tukang',
            items: [
              {
                productId: semenId,
                sku: 'SMN-TR-50',
                name: 'Semen Tiga Roda 50kg',
                unit: 'Sak',
                qty: 15,
                price: 63000,
                costPrice: 57000,
                unitWeightKg: 50,
                subtotal: 945000,
              },
              {
                productId: besiId,
                sku: 'BSI-PL-10',
                name: 'Besi Beton Polos 10mm',
                unit: 'Batang',
                qty: 10,
                price: 74000,
                costPrice: 66000,
                unitWeightKg: 7.4,
                subtotal: 740000,
              },
            ],
            totalAmount: 1685000,
            totalCost: 1515000,
            totalWeightKg: 824,
            paymentMethod: 'Kasbon/Tempo',
            amountPaid: 235000,
            changeAmount: 0,
            dueDate: daysFromNow(14),
            deliveryRequired: true,
            deliveryAddress: 'Proyek Perum Graha Asri Blok C-12',
            driverName: 'Pak Slamet (Pikap L300)',
            status: 'Belum Lunas',
            synced: true,
            updatedAt: hoursAgo(5),
          },
          {
            invoiceNumber: `INV-${todayCompact}-0002`,
            date: hoursAgo(3),
            customerId: agusId,
            customerName: 'Mas Agus - Tukang Bangunan',
            priceTier: 'Tukang',
            items: [
              {
                productId: keramikId,
                sku: 'KRM-40-PTH',
                name: 'Keramik Lantai 40x40 Putih per Dus',
                unit: 'Dus',
                qty: 5,
                price: 64000,
                costPrice: 54000,
                unitWeightKg: 16,
                subtotal: 320000,
              },
            ],
            totalAmount: 320000,
            totalCost: 270000,
            totalWeightKg: 80,
            paymentMethod: 'Tunai',
            amountPaid: 350000,
            changeAmount: 30000,
            deliveryRequired: false,
            status: 'Lunas',
            synced: true,
            updatedAt: hoursAgo(3),
          },
          {
            invoiceNumber: `INV-${todayCompact}-0003`,
            date: hoursAgo(1.5),
            customerId: karyaId,
            customerName: 'CV. Karya Mandiri',
            priceTier: 'Grosir',
            items: [
              {
                productId: pasirId,
                sku: 'PSR-BGK-01',
                name: 'Pasir Bangka per Kubik',
                unit: 'Kubik',
                qty: 1.5,
                price: 290000,
                costPrice: 255000,
                unitWeightKg: 1400,
                subtotal: 435000,
              },
              {
                productId: semenId,
                sku: 'SMN-TR-50',
                name: 'Semen Tiga Roda 50kg',
                unit: 'Sak',
                qty: 20,
                price: 61000,
                costPrice: 57000,
                unitWeightKg: 50,
                subtotal: 1220000,
              },
            ],
            totalAmount: 1655000,
            totalCost: 1522500,
            totalWeightKg: 3100,
            paymentMethod: 'Transfer/QRIS',
            amountPaid: 1655000,
            changeAmount: 0,
            deliveryRequired: true,
            deliveryAddress: 'Gudang Proyek Ruko Niaga Blok A-3',
            driverName: 'Mas Dani (Engkel)',
            status: 'Lunas',
            synced: true,
            updatedAt: hoursAgo(1.5),
          },
        ];

        await db.transactions.bulkAdd(sampleTransactions);

        const sampleMovements: Omit<StockMovement, 'id'>[] = [
          {
            date: hoursAgo(12),
            productId: semenId,
            productName: 'Semen Tiga Roda 50kg',
            unit: 'Sak',
            type: 'MASUK_SUPPLIER',
            qtyChange: 100,
            remainingStock: 155,
            note: 'Restok DO PT Indocement',
            synced: true,
            updatedAt: hoursAgo(12),
          },
          {
            date: hoursAgo(5),
            productId: semenId,
            productName: 'Semen Tiga Roda 50kg',
            unit: 'Sak',
            type: 'KELUAR_PENJUALAN',
            qtyChange: -15,
            remainingStock: 140,
            note: `Nota INV-${todayCompact}-0001 (Bpk. Hendra)`,
            synced: true,
            updatedAt: hoursAgo(5),
          },
          {
            date: hoursAgo(1.5),
            productId: pasirId,
            productName: 'Pasir Bangka per Kubik',
            unit: 'Kubik',
            type: 'KELUAR_PENJUALAN',
            qtyChange: -1.5,
            remainingStock: 4.5,
            note: `Nota INV-${todayCompact}-0003 (CV. Karya Mandiri)`,
            synced: true,
            updatedAt: hoursAgo(1.5),
          },
        ];

        await db.stockMovements.bulkAdd(sampleMovements);
      }
    );
  })();

  return seedPromise;
}
