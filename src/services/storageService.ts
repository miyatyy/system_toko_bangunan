import { db } from '../db/database';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { dataUrlToBlob } from '../utils/imageCompressor';
import { enqueueSyncItem } from './syncService';

export const DEFAULT_STORE_ID = 'tb-mandor-jaya';
export const PRODUCT_IMAGES_BUCKET = 'product-images';

export async function uploadProductImageToSupabase(
  sku: string,
  blobOrDataUrl: Blob | string,
  storeId = DEFAULT_STORE_ID
): Promise<string> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase belum dikonfigurasi.');
  }

  const blob =
    typeof blobOrDataUrl === 'string' ? dataUrlToBlob(blobOrDataUrl) : blobOrDataUrl;
  const safeSku = sku.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const filePath = `${storeId}/${safeSku}-${Date.now()}.jpg`;

  const { error: uploadError } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(filePath, blob, {
      contentType: 'image/jpeg',
      upsert: true,
    });

  if (uploadError) {
    console.error('[SupabaseStorage ERROR][upload]', {
      bucket: PRODUCT_IMAGES_BUCKET,
      filePath,
      message: uploadError.message,
    });
    throw new Error(`Upload foto ke Supabase gagal: ${uploadError.message}`);
  }

  const { data } = supabase.storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(filePath);
  return data.publicUrl;
}

export async function saveProductImageOfflineFirst(params: {
  productId: number;
  sku: string;
  blob: Blob;
  dataUrl: string;
  isOnline: boolean;
}): Promise<{ imageUrl: string; uploadedToCloud: boolean }> {
  const { productId, sku, blob, dataUrl, isOnline } = params;
  const now = new Date().toISOString();

  if (isOnline && isSupabaseConfigured && supabase) {
    try {
      const publicUrl = await uploadProductImageToSupabase(sku, blob);
      await db.products.update(productId, {
        imageUrl: publicUrl,
        synced: false,
        updatedAt: now,
      });
      const updated = await db.products.get(productId);
      if (updated) {
        await enqueueSyncItem('product', productId, 'UPDATE', updated);
      }
      return { imageUrl: publicUrl, uploadedToCloud: true };
    } catch (err) {
      console.warn('[StorageService] Upload online gagal, simpan lokal untuk sync nanti:', err);
    }
  }

  // Mode Offline: simpan DataURL terkompresi di IndexedDB + antrekan ke syncQueue
  await db.transaction('rw', db.products, db.syncQueue, async () => {
    await db.products.update(productId, {
      imageUrl: dataUrl,
      synced: false,
      updatedAt: now,
    });
    await enqueueSyncItem('productImage', productId, 'UPDATE', {
      productId,
      sku,
      dataUrl,
    });
  });

  return { imageUrl: dataUrl, uploadedToCloud: false };
}
