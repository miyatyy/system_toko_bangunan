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
  }
}

export const db = new TokoBangunanPOSDB();
