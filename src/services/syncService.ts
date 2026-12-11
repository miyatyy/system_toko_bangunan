import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { db } from '../db/database';
import { firestoreDb } from '../lib/firebase';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  Customer,
  Product,
  StockMovement,
  SyncAction,
  SyncEntityType,
  SyncQueueItem,
  Transaction,
  UserAccount,
} from '../types/pos';
import { DEFAULT_STORE_ID, uploadProductImageToSupabase } from './storageService';

export interface CloudSyncAdapter {
  readonly providerName: string;
  pushItem(item: SyncQueueItem): Promise<void>;
}

function mapToSupabaseRow(
  entityType: Exclude<SyncEntityType, 'productImage'>,
  parsed: Record<string, unknown>
): Record<string, unknown> {
  if (entityType === 'product') {
    const p = parsed as unknown as Product;
    return {
      id: p.id,
      store_id: DEFAULT_STORE_ID,
      sku: p.sku,
      name: p.name,
      category: p.category,
      base_unit: p.baseUnit,
      retail_unit: p.retailUnit ?? null,
      conversion_rate: p.conversionRate ?? null,
      stock: p.stock,
      retail_stock: p.retailStock ?? 0,
      min_stock: p.minStock,
      cost_price: p.costPrice,
      retail_price: p.retailPrice,
      contractor_price: p.contractorPrice,
      wholesale_price: p.wholesalePrice,
      unit_weight_kg: p.unitWeightKg ?? 1,
      image_url: p.imageUrl ?? null,
      updated_at: p.updatedAt,
    };
  }

  if (entityType === 'customer') {
    const c = parsed as unknown as Customer;
    return {
      id: c.id,
      store_id: DEFAULT_STORE_ID,
      name: c.name,
      role: c.role,
      phone: c.phone,
      address: c.address,
      total_debt: c.totalDebt,
      updated_at: c.updatedAt,
    };
  }

  if (entityType === 'transaction') {
    const t = parsed as unknown as Transaction;
    return {
      id: t.id,
      store_id: DEFAULT_STORE_ID,
      invoice_number: t.invoiceNumber,
      date: t.date,
      customer_id: t.customerId ?? null,
      customer_name: t.customerName,
      price_tier: t.priceTier,
      items: t.items,
      total_amount: t.totalAmount,
      total_cost: t.totalCost,
      total_weight_kg: t.totalWeightKg ?? 0,
      payment_method: t.paymentMethod,
      amount_paid: t.amountPaid,
      change_amount: t.changeAmount,
      due_date: t.dueDate ?? null,
      delivery_required: t.deliveryRequired,
      delivery_address: t.deliveryAddress ?? null,
      driver_name: t.driverName ?? null,
      status: t.status,
      updated_at: t.updatedAt,
    };
  }

  if (entityType === 'stockMovement') {
    const m = parsed as unknown as StockMovement;
    return {
      id: m.id,
      store_id: DEFAULT_STORE_ID,
      date: m.date,
      product_id: m.productId,
      product_name: m.productName,
      unit: m.unit,
      type: m.type,
      qty_change: m.qtyChange,
      remaining_stock: m.remainingStock,
      note: m.note,
      updated_at: m.updatedAt,
    };
  }

  if (entityType === 'user') {
    const u = parsed as unknown as UserAccount;
    return {
      id: u.id,
      store_id: DEFAULT_STORE_ID,
      name: u.name,
      email: u.email,
      pin: u.pin,
      role: u.role,
      active: u.active,
      updated_at: u.updatedAt,
    };
  }

  // monthlyReport -> monthly_pdf_reports
  return {
    ...parsed,
    store_id: (parsed.store_id as string) ?? DEFAULT_STORE_ID,
  };
}

export class HybridCloudSyncAdapter implements CloudSyncAdapter {
  readonly providerName = 'Supabase PostgreSQL + Storage & Firebase Firestore';

  async pushItem(item: SyncQueueItem): Promise<void> {
    const parsed = JSON.parse(item.payload) as Record<string, unknown>;

    // 1. Handle Product Image Upload ke Supabase Storage
    if (item.entityType === 'productImage') {
      const productId = Number(parsed.productId);
      const sku = String(parsed.sku ?? 'ITEM');
      const dataUrl = String(parsed.dataUrl ?? '');
      if (!dataUrl.startsWith('data:image/')) return;

      if (isSupabaseConfigured && supabase) {
        const publicUrl = await uploadProductImageToSupabase(sku, dataUrl);
        const now = new Date().toISOString();

        await db.products.update(productId, {
          imageUrl: publicUrl,
          synced: true,
          updatedAt: now,
        });

        const { error } = await supabase
          .from('products')
          .update({ image_url: publicUrl, updated_at: now })
          .eq('id', productId);

        if (error) {
          console.error('[SupabaseSync ERROR][products:image_url]', {
            productId,
            code: error.code,
            message: error.message,
            details: error.details,
            hint: error.hint,
          });
          throw new Error(`Supabase (products.image_url): ${error.message}`);
        }

        try {
          await setDoc(
            doc(firestoreDb, 'products', String(productId)),
            { imageUrl: publicUrl, updatedAt: now },
            { merge: true }
          );
        } catch (err) {
          console.warn('[FirestoreSync][productImage]', err);
        }
      }
      return;
    }

    const collectionMap: Record<Exclude<SyncEntityType, 'productImage'>, string> = {
      product: 'products',
      customer: 'customers',
      transaction: 'transactions',
      stockMovement: 'stock_movements',
      user: 'users',
      monthlyReport: 'monthly_pdf_reports',
    };

    const tableName = collectionMap[item.entityType];

    // 2. Push ke Supabase PostgreSQL (snake_case + store_id)
    if (isSupabaseConfigured && supabase) {
      if (item.action === 'DELETE') {
        const { error } = await supabase
          .from(tableName)
          .delete()
          .eq('id', item.entityId);

        if (error) {
          console.error(`[SupabaseSync ERROR][${tableName}:DELETE]`, {
            entityId: item.entityId,
            code: error.code,
            message: error.message,
            details: error.details,
            hint: error.hint,
          });
          throw new Error(`Supabase (${tableName} DELETE): ${error.message}`);
        }
      } else {
        const mappedRow = mapToSupabaseRow(item.entityType, parsed);
        const { error } = await supabase
          .from(tableName)
          .upsert(mappedRow, { onConflict: 'id' });

        if (error) {
          console.error(`[SupabaseSync ERROR][${tableName}:UPSERT]`, {
            entityId: item.entityId,
            mappedRow,
            code: error.code,
            message: error.message,
            details: error.details,
            hint: error.hint,
          });
          throw new Error(`Supabase (${tableName}): ${error.message}`);
        }
      }
    }

    // 3. Push ke Firebase Firestore (cadangan cloud)
    try {
      const docRef = doc(firestoreDb, tableName, String(item.entityId));
      if (item.action === 'DELETE') {
        await deleteDoc(docRef);
      } else {
        await setDoc(docRef, parsed, { merge: true });
      }
    } catch (err) {
      console.warn(`[FirestoreSync][${tableName}:${item.action}]`, err);
    }
  }
}

const activeAdapter: CloudSyncAdapter = new HybridCloudSyncAdapter();
let syncInProgress = false;

export function getSyncProviderName(): string {
  return activeAdapter.providerName;
}

export async function enqueueSyncItem(
  entityType: SyncEntityType,
  entityId: number,
  action: SyncAction,
  payload: unknown
): Promise<void> {
  await db.syncQueue.add({
    entityType,
    entityId,
    action,
    payload: JSON.stringify(payload),
    timestamp: new Date().toISOString(),
    status: 'PENDING',
  });
}

export interface SyncWorkerResult {
  syncedCount: number;
  failedCount: number;
  errors: string[];
}

export async function processSyncQueue(
  isOnline: boolean,
  onProgress?: (remainingPending: number) => void
): Promise<SyncWorkerResult> {
  if (!isOnline || syncInProgress) {
    return { syncedCount: 0, failedCount: 0, errors: [] };
  }

  syncInProgress = true;
  let syncedCount = 0;
  let failedCount = 0;
  const errors: string[] = [];

  try {
    const pendingItems = await db.syncQueue
      .where('status')
      .equals('PENDING')
      .sortBy('timestamp');

    let remaining = pendingItems.length;

    for (const item of pendingItems) {
      if (item.id === undefined) continue;
      if (!navigator.onLine) break;

      try {
        await activeAdapter.pushItem(item);

        await db.transaction(
          'rw',
          [
            db.syncQueue,
            db.products,
            db.customers,
            db.transactions,
            db.stockMovements,
            db.users,
          ],
          async () => {
            await db.syncQueue.update(item.id!, { status: 'SYNCED' });

            const otherPending = await db.syncQueue
              .where('entityType')
              .equals(item.entityType)
              .and(
                (q) =>
                  q.entityId === item.entityId &&
                  q.status === 'PENDING' &&
                  q.id !== item.id
              )
              .count();

            if (otherPending === 0 && item.action !== 'DELETE') {
              if (item.entityType === 'product' || item.entityType === 'productImage') {
                await db.products.update(item.entityId, { synced: true });
              } else if (item.entityType === 'customer') {
                await db.customers.update(item.entityId, { synced: true });
              } else if (item.entityType === 'transaction') {
                await db.transactions.update(item.entityId, { synced: true });
              } else if (item.entityType === 'stockMovement') {
                await db.stockMovements.update(item.entityId, { synced: true });
              } else if (item.entityType === 'user') {
                await db.users.update(item.entityId, { synced: true });
              }
            }
          }
        );

        syncedCount += 1;
        remaining -= 1;
        onProgress?.(remaining);
      } catch (err) {
        failedCount += 1;
        const msg = err instanceof Error ? err.message : 'Gagal sinkronisasi ke server.';
        if (!errors.includes(msg)) {
          errors.push(msg);
        }
        console.error('[SyncService] Item gagal disinkronkan:', item, err);
      }
    }
  } finally {
    syncInProgress = false;
  }

  return { syncedCount, failedCount, errors };
}
