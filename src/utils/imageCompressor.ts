export interface CompressedImageResult {
  blob: Blob;
  dataUrl: string;
  originalSizeBytes: number;
  compressedSizeBytes: number;
  wasAutoConverted: boolean;
}

const MAX_INPUT_RAW_BYTES = 15 * 1024 * 1024; // Batas aman browser 15 MB sebelum auto-convert
const TARGET_MAX_BYTES = 2 * 1024 * 1024; // Maks 2 MB setelah konversi

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
    img.src = src;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal mengompresi gambar.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Mengompresi foto dari kamera HP / galeri secara otomatis menggunakan HTML5 Canvas:
 * - Mendukung auto-convert jika ukuran asli > 2 MB
 * - Mengubah ukuran proporsional dengan lebar maksimal 300px
 * - Format JPEG kualitas 0.7 (target < 50 KB)
 */
export async function compressProductImage(
  file: File,
  maxWidth = 300,
  quality = 0.7
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File yang dipilih bukan gambar (pilih JPG/PNG/WebP).');
  }

  if (file.size > MAX_INPUT_RAW_BYTES) {
    throw new Error('Ukuran file mentah terlalu besar (> 15 MB).');
  }

  const wasAutoConverted = file.size > TARGET_MAX_BYTES;
  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  const scale = img.width > maxWidth ? maxWidth / img.width : 1;
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas tidak tersedia di perangkat ini.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const blob = await canvasToJpegBlob(canvas, quality);
  if (blob.size > TARGET_MAX_BYTES) {
    throw new Error('Ukuran gambar hasil kompresi masih melebihi batas 2 MB.');
  }

  const dataUrl = await readFileAsDataUrl(blob);

  return {
    blob,
    dataUrl,
    originalSizeBytes: file.size,
    compressedSizeBytes: blob.size,
    wasAutoConverted,
  };
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:(.*?);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}
