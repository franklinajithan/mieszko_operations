import { Promotion } from '../types';
import { hydrateItemsWithImages, savePromoImagesFromItems } from './promoImageStore';

const LEGACY_LS_KEY = 'mieszko-promotions-v1';
const DB_NAME = 'mieszko-promo-data';
const DB_VERSION = 1;
const STORE = 'promotions';
const CATALOG_ID = '__catalog__';

interface PromoCatalogRecord {
  id: typeof CATALOG_ID;
  promotions: Promotion[];
  updatedAt: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Strip large image blobs from promotion JSON — images live in IndexedDB by barcode. */
function slimPromotions(promotions: Promotion[]): Promotion[] {
  return promotions.map((p) => ({
    ...p,
    items: (p.items || []).map((item) => {
      if (!item.imageUrl || item.imageUrl.length >= 2000) {
        const { imageUrl: _removed, ...rest } = item;
        return rest;
      }
      return item;
    }),
  }));
}

function loadLegacyLocalStorage(): Promotion[] {
  try {
    const raw = localStorage.getItem(LEGACY_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Promotion[]) : [];
  } catch {
    return [];
  }
}

async function readCatalogFromIdb(): Promise<{ promotions: Promotion[]; exists: boolean }> {
  const db = await openDb();
  const record = await new Promise<PromoCatalogRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(CATALOG_ID);
    req.onsuccess = () => resolve(req.result as PromoCatalogRecord | undefined);
    req.onerror = () => reject(req.error);
  });
  db.close();
  if (!record) return { promotions: [], exists: false };
  return { promotions: record.promotions ?? [], exists: true };
}

async function writeCatalogToIdb(promotions: Promotion[]): Promise<void> {
  const db = await openDb();
  const record: PromoCatalogRecord = {
    id: CATALOG_ID,
    promotions: slimPromotions(promotions),
    updatedAt: new Date().toISOString(),
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

/** Load all saved promotions (IndexedDB, with localStorage migration). */
export async function loadPromotions(): Promise<Promotion[]> {
  try {
    const { promotions: fromIdb, exists: idbHasCatalog } = await readCatalogFromIdb();
    const fromLs = loadLegacyLocalStorage();

    // Prefer the source that actually has data; recover from backup if one store was wiped
    if (fromIdb.length > 0) return fromIdb;
    if (fromLs.length > 0) {
      await writeCatalogToIdb(fromLs);
      return fromLs;
    }
    if (idbHasCatalog) return fromIdb;

    return [];
  } catch (err) {
    console.warn('IndexedDB promotion load failed, trying localStorage:', err);
    return loadLegacyLocalStorage();
  }
}

/** Persist all promotion campaigns locally. */
export async function savePromotions(promotions: Promotion[]): Promise<void> {
  const slimmed = slimPromotions(promotions);

  try {
    await writeCatalogToIdb(slimmed);
  } catch (err) {
    console.warn('IndexedDB promotion save failed:', err);
  }

  // Keep a small legacy copy for recovery if IndexedDB is cleared
  try {
    localStorage.setItem(LEGACY_LS_KEY, JSON.stringify(slimmed));
  } catch (err) {
    console.warn('localStorage promotion backup failed:', err);
  }
}

/** @deprecated Use loadPromotions() */
export function loadPromotionsFromStorage(): Promotion[] {
  return loadLegacyLocalStorage();
}

/** @deprecated Use savePromotions() */
export function savePromotionsToStorage(promotions: Promotion[]): void {
  void savePromotions(promotions);
}

/** Save product images by barcode, then hydrate items from the image library. */
export async function persistPromotionWithImages(promo: Promotion): Promise<Promotion> {
  await savePromoImagesFromItems(promo.items || []);
  const items = await hydrateItemsWithImages(promo.items || []);
  return { ...promo, items };
}

/** Re-attach stored images to promotion line items. */
export async function hydratePromotions(promotions: Promotion[]): Promise<Promotion[]> {
  const out: Promotion[] = [];
  for (const p of promotions) {
    out.push({
      ...p,
      items: await hydrateItemsWithImages(p.items || []),
    });
  }
  return out;
}

/** Firestore-safe payload (no large image data URLs). */
export function slimPromotionForRemote(promo: Promotion): Promotion {
  return {
    ...promo,
    items: (promo.items || []).map(({ imageUrl: _img, ...rest }) => rest),
  };
}
