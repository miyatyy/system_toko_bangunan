import Dexie, { type Table } from 'dexie';
import type {
  Customer,
  Product,
  StockMovement,
  SyncQueueItem,
  Transaction,
  UserAccount,
} from '../types/pos';

export class TokoBangunanPOSDB extends Dexie {
  products!: Table<Product, number>;
  customers!: Table<Customer, number>;
  transactions!: Table<Transaction, number>;
  stockMovements!: Table<StockMovement, number>;
  syncQueue!: Table<SyncQueueItem, number>;
  users!: Table<UserAccount, number>;

  constructor() {
    super('TokoBangunanPOS_DB');
    this.version(1).stores({
      products: '++id, &sku, name, category, synced, updatedAt',
      customers: '++id, name, role, totalDebt, synced, updatedAt',
      transactions:
        '++id, &invoiceNumber, date, customerId, paymentMethod, status, synced, updatedAt',
      stockMovements: '++id, date, productId, type, synced, updatedAt',
      syncQueue: '++id, entityType, entityId, status, timestamp',
    });

    this.version(2)
      .stores({
        products: '++id, &sku, name, category, synced, updatedAt',
        customers: '++id, name, role, totalDebt, synced, updatedAt',
        transactions:
          '++id, &invoiceNumber, date, customerId, paymentMethod, status, synced, updatedAt',
        stockMovements: '++id, date, productId, type, synced, updatedAt',
        syncQueue: '++id, entityType, entityId, status, timestamp',
        users: '++id, &email, pin, role, active, synced, updatedAt',
      })
      .upgrade(async (tx) => {
        await tx
          .table('products')
          .toCollection()
          .modify((p: Partial<Product>) => {
            if (p.unitWeightKg === undefined) {
              p.unitWeightKg = p.baseUnit === 'Kubik' ? 1400 : p.baseUnit === 'Sak' ? 50 : 10;
            }
          });
      });

    this.version(3).stores({
      products: '++id, &sku, name, category, synced, updatedAt',
      customers: '++id, name, role, totalDebt, synced, updatedAt',
      transactions:
        '++id, &invoiceNumber, date, customerId, paymentMethod, status, synced, updatedAt',
      stockMovements: '++id, date, productId, type, synced, updatedAt',
      syncQueue: '++id, entityType, entityId, status, timestamp',
      users: '++id, &email, name, pin, role, active, synced, updatedAt',
    });

    this.version(4)
      .stores({
        products: '++id, &sku, name, category, synced, updatedAt',
        customers: '++id, name, role, totalDebt, synced, updatedAt',
        transactions:
          '++id, &invoiceNumber, date, customerId, paymentMethod, status, synced, updatedAt',
        stockMovements: '++id, date, productId, type, synced, updatedAt',
        syncQueue: '++id, entityType, entityId, status, timestamp',
        users: '++id, &email, name, pin, role, active, synced, updatedAt',
      })
      .upgrade(async (tx) => {
        const defaultImages: Record<string, string> = {
          'SMN-TR-50': '/products/semen-tiga-roda.svg',
          'BSI-PL-10': '/products/besi-beton.svg',
          'PSR-BGK-01': '/products/pasir-bangka.svg',
          'CAT-DLX-5K': '/products/cat-dulux.svg',
          'PIP-RCK-34': '/products/pipa-rucika.svg',
          'KRM-40-PTH': '/products/keramik-lantai.svg',
          'PKU-KY-7C': '/products/paku-kayu.svg',
          'HBL-10-KBK': '/products/bata-hebel.svg',
          'KBL-NYM-215': '/products/kabel-nym.svg',
          'THN-ASP-1L': '/products/thinner-a.svg',
        };
        await tx
          .table('products')
          .toCollection()
          .modify((p: Partial<Product>) => {
            if (!p.imageUrl && p.sku && defaultImages[p.sku]) {
              p.imageUrl = defaultImages[p.sku];
            }
          });
      });

    this.version(5)
      .stores({
        products: '++id, &sku, name, category, synced, updatedAt',
        customers: '++id, name, role, totalDebt, synced, updatedAt',
        transactions:
          '++id, &invoiceNumber, date, customerId, paymentMethod, status, synced, updatedAt',
        stockMovements: '++id, date, productId, type, synced, updatedAt',
        syncQueue: '++id, entityType, entityId, status, timestamp',
        users: '++id, &email, name, pin, role, active, synced, updatedAt',
      })
      .upgrade(async (tx) => {
        const realPhotoImages: Record<string, string> = {
          'SMN-TR-50': '/products/semen-tiga-roda.jpg',
          'BSI-PL-10': '/products/besi-beton.jpg',
          'PSR-BGK-01': '/products/pasir-bangka.jpg',
          'CAT-DLX-5K': '/products/cat-dulux.jpg',
          'PIP-RCK-34': '/products/pipa-rucika.jpg',
          'KRM-40-PTH': '/products/keramik-lantai.jpg',
          'PKU-KY-7C': '/products/paku-kayu.jpg',
          'HBL-10-KBK': '/products/bata-hebel.jpg',
          'KBL-NYM-215': '/products/kabel-nym.jpg',
          'THN-ASP-1L': '/products/thinner-a.jpg',
        };
        await tx
          .table('products')
          .toCollection()
          .modify((p: Partial<Product>) => {
            if (p.sku && realPhotoImages[p.sku] && (!p.imageUrl || p.imageUrl.endsWith('.svg'))) {
              p.imageUrl = realPhotoImages[p.sku];
            }
          });
      });
  }
}

export const db = new TokoBangunanPOSDB();
