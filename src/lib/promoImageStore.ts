/** Persistent promotion product images keyed by barcode (IndexedDB). */

const DB_NAME = 'mieszko-promo-images';
const DB_VERSION = 1;
const STORE = 'images';

export interface PromoImageRecord {
  barcode: string;
  imageUrl: string;
  fileName?: string;
  productName?: string;
  brand?: string;
  updatedAt: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'barcode' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function normalizeBarcode(barcode: string): string {
  return String(barcode || '')
    .replace(/\s/g, '')
    .replace(/\.0$/, '')
    .trim();
}

export function excelCellToBarcode(value: unknown): string {
  if (value == null || value === '') return '';
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(Math.round(value));
  }
  const text = String(value).trim();
  if (/e[+-]?\d+/i.test(text)) {
    const n = Number(text);
    if (Number.isFinite(n)) return String(Math.round(n));
  }
  return normalizeBarcode(text);
}

export function barcodeFromImageFileName(name: string): string {
  const base = (name.split(/[/\\]/).pop() || name).trim();
  const noExt = base.replace(/\.(webp|png|jpe?g|gif|bmp|avif)$/i, '');
  const sequences = noExt.match(/\d+/g);
  if (!sequences || sequences.length === 0) return normalizeBarcode(noExt);
  return sequences.reduce((longest, part) => (part.length > longest.length ? part : longest));
}

export function isPromoImageFile(file: File): boolean {
  const name = file.name || '';
  if (/\.(webp|png|jpe?g|gif|bmp|avif)$/i.test(name)) return true;
  return (file.type || '').startsWith('image/');
}

export function findImageFileForBarcode(barcode: string, files: File[]): File | undefined {
  const key = normalizeBarcode(barcode);
  if (!key) return undefined;
  const stripped = key.replace(/^0+/, '') || key;
  for (const file of files) {
    const fromName = barcodeFromImageFileName(file.webkitRelativePath || file.name);
    const fileKey = normalizeBarcode(fromName);
    const fileStripped = fileKey.replace(/^0+/, '') || fileKey;
    if (fileKey === key || (stripped && fileStripped === stripped)) return file;
  }
  return undefined;
}

export async function savePromoImage(
  barcode: string,
  imageUrl: string,
  meta?: { fileName?: string; productName?: string; brand?: string }
): Promise<PromoImageRecord | null> {
  const key = normalizeBarcode(barcode);
  if (!key || !imageUrl) return null;

  const record: PromoImageRecord = {
    barcode: key,
    imageUrl,
    fileName: meta?.fileName || `${key}.webp`,
    productName: meta?.productName,
    brand: meta?.brand,
    updatedAt: new Date().toISOString(),
  };

  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return record;
}

/** Prefer the library photo for this barcode; use fallback only if none is stored. */
export async function resolvePromoImage(
  barcode: string,
  fallback?: string
): Promise<string | undefined> {
  const stored = await getPromoImage(barcode);
  return stored || fallback || undefined;
}

export async function getPromoImage(barcode: string): Promise<string | undefined> {
  const key = normalizeBarcode(barcode);
  if (!key) return undefined;
  const db = await openDb();
  const result = await new Promise<PromoImageRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result as PromoImageRecord | undefined);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return result?.imageUrl;
}

export async function listPromoImages(): Promise<PromoImageRecord[]> {
  const db = await openDb();
  const rows = await new Promise<PromoImageRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve((req.result as PromoImageRecord[]) || []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function deletePromoImage(barcode: string): Promise<void> {
  const key = normalizeBarcode(barcode);
  if (!key) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function saveBulkPromoImages(
  files: File[]
): Promise<{ saved: number; skipped: string[]; barcodes: string[] }> {
  const skipped: string[] = [];
  const barcodes: string[] = [];
  for (const file of files.filter(isPromoImageFile)) {
    const barcode = barcodeFromImageFileName(file.webkitRelativePath || file.name);
    if (!barcode) {
      skipped.push(file.name);
      continue;
    }
    const dataUrl = await fileToCompressedDataUrl(file);
    await savePromoImage(barcode, dataUrl, { fileName: file.name });
    barcodes.push(barcode);
  }
  return { saved: barcodes.length, skipped, barcodes };
}

export async function savePromoImagesFromItems(
  items: { barcode: string; imageUrl?: string; productName?: string; brand?: string }[]
): Promise<number> {
  let saved = 0;
  for (const item of items) {
    if (!item.barcode || !item.imageUrl) continue;
    await savePromoImage(item.barcode, item.imageUrl, {
      productName: item.productName,
      brand: item.brand,
      fileName: `${normalizeBarcode(item.barcode)}.webp`,
    });
    saved += 1;
  }
  return saved;
}

export async function hydrateItemsWithImages<T extends { barcode: string; imageUrl?: string }>(
  items: T[]
): Promise<T[]> {
  const next: T[] = [];
  for (const item of items) {
    if (item.imageUrl) {
      next.push(item);
      continue;
    }
    const fromDb = await getPromoImage(item.barcode);
    next.push(fromDb ? { ...item, imageUrl: fromDb } : item);
  }
  return next;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Could not read image'));
    reader.readAsDataURL(file);
  });
}

function canvasToDataUrl(canvas: HTMLCanvasElement, quality: number): string {
  const webp = canvas.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp')) return webp;
  return canvas.toDataURL('image/jpeg', quality);
}

/** Resize/compress image for reliable local storage & previews */
export async function fileToCompressedDataUrl(
  file: File,
  maxWidth = 900,
  quality = 0.82
): Promise<string> {
  const raw = await readFileAsDataUrl(file);
  if (!raw) throw new Error(`Could not read ${file.name}`);

  if (file.size < 80_000) return raw;

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxWidth / Math.max(bitmap.width, 1));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return raw;
    }
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    return canvasToDataUrl(canvas, quality);
  } catch {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / Math.max(img.width, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(raw);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvasToDataUrl(canvas, quality));
      };
      img.onerror = () => resolve(raw);
      img.src = raw;
    });
  }
}
