import { db } from '../db/database';
import type { SyncAction, SyncEntityType, SyncQueueItem } from '../types/pos';

/**
 * ============================================================================
 * PANDUAN INTEGRASI BACKEND CLOUD (SUPABASE / FIREBASE FIRESTORE)
 * ============================================================================
 * File ini memisahkan seluruh logika sinkronisasi Offline-First agar mudah
 * dihubungkan ke server cloud tanpa mengubah kode UI atau POS Kasir.
 *
 * Cara menghubungkan ke Supabase:
 * 1. Install `@supabase/supabase-js` dan buat client `supabase`.
 * 2. Di dalam `CloudSyncAdapter.pushItem()`, mapping `item.entityType` ke nama tabel:
 *    - 'product'       -> `supabase.from('products').upsert(parsedPayload)`
 *    - 'customer'      -> `supabase.from('customers').upsert(parsedPayload)`
 *    - 'transaction'   -> `supabase.from('transactions').upsert(parsedPayload)`
 *    - 'stockMovement' -> `supabase.from('stock_movements').upsert(parsedPayload)`
 *    Untuk action === 'DELETE', panggil `.delete().eq('id', item.entityId)`.
 *
 * Cara menghubungkan ke Firebase Firestore:
 * 1. Install `firebase` dan inisialisasi `dbFirestore = getFirestore(app)`.
 * 2. Di dalam `CloudSyncAdapter.pushItem()`, gunakan `setDoc(doc(dbFirestore, collectionName, String(item.entityId)), parsedPayload, { merge: true })`
 *    atau `deleteDoc(...)` jika action === 'DELETE'.
 * ============================================================================
 */

export interface CloudSyncAdapter {
  readonly providerName: string;
  pushItem(item: SyncQueueItem): Promise<void>;
}

export class MockCloudSyncAdapter implements CloudSyncAdapter {
  readonly providerName = 'Cloud Demo Worker (Siap Supabase / Firestore)';
  private readonly delayMs: number;

  constructor(delayMs = 380) {
    this.delayMs = delayMs;
  }

  async pushItem(item: SyncQueueItem): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    console.info(
      `[SyncService][${item.entityType.toUpperCase()}:${item.action}] ID=${item.entityId}`,
      JSON.parse(item.payload)
    );
  }
}

const activeAdapter: CloudSyncAdapter = new MockCloudSyncAdapter(380);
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
}

/**
 * Worker sinkronisasi bertahap (FIFO):
 * Memproses setiap item `PENDING` di `syncQueue` satu per satu saat koneksi Online,
 * menandai item sebagai `SYNCED`, lalu meng-update flag `synced: true` pada tabel terkait.
 */
export async function processSyncQueue(
  isOnline: boolean,
  onProgress?: (remainingPending: number) => void
): Promise<SyncWorkerResult> {
  if (!isOnline || syncInProgress) {
    return { syncedCount: 0, failedCount: 0 };
  }

  syncInProgress = true;
  let syncedCount = 0;
  let failedCount = 0;

  try {
    const pendingItems = await db.syncQueue
      .where('status')
      .equals('PENDING')
      .sortBy('timestamp');

    let remaining = pendingItems.length;

    for (const item of pendingItems) {
      if (item.id === undefined) continue;
      // Hentikan jika tiba-tiba offline di tengah proses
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
              if (item.entityType === 'product') {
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
        console.error('[SyncService] Gagal mengirim item:', item, err);
      }
    }
  } finally {
    syncInProgress = false;
  }

  return { syncedCount, failedCount };
}
