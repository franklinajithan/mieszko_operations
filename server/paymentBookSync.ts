import fs from 'fs';
import path from 'path';
import { PaymentBookCacheFile, PaymentBookRow, PaymentBookSyncLog } from './paymentBookTypes';
import { getAllPaymentBookRows } from './paymentBookReader';
import { isGoogleSheetsConfigured } from './googleSheetsService';
import { dateIsoDay } from './paymentBookParse';

const DATA_DIR = path.join(process.cwd(), 'data');
const CACHE_FILE = path.join(DATA_DIR, 'payment-book-cache.json');

function ttlMs(): number {
  const n = Number(process.env.PAYMENT_BOOK_CACHE_TTL_MS || 180000);
  return Number.isFinite(n) && n > 0 ? n : 180000;
}

function emptyCache(): PaymentBookCacheFile {
  return {
    lastSuccessfulSync: null,
    lastError: null,
    storesFound: [],
    missingTabs: [],
    rows: [],
    lastSyncLog: null,
  };
}

function readCacheFile(): PaymentBookCacheFile {
  try {
    if (!fs.existsSync(CACHE_FILE)) return emptyCache();
    return { ...emptyCache(), ...JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')) };
  } catch {
    return emptyCache();
  }
}

function writeCacheFile(cache: PaymentBookCacheFile) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2));
}

let memory = readCacheFile();
let inflight: Promise<PaymentBookCacheFile> | null = null;

export function getCachedPaymentBook(): PaymentBookCacheFile {
  return memory;
}

export function cacheIsFresh(): boolean {
  if (!memory.lastSuccessfulSync) return false;
  return Date.now() - new Date(memory.lastSuccessfulSync).getTime() < ttlMs();
}

export async function syncPaymentBookFromGoogle(force = false): Promise<PaymentBookCacheFile> {
  if (!isGoogleSheetsConfigured()) {
    memory = {
      ...memory,
      lastError: 'Google Sheets is not configured. Add credentials to the server environment.',
    };
    return memory;
  }

  if (!force && cacheIsFresh() && memory.rows.length) {
    return memory;
  }

  if (inflight) return inflight;

  inflight = (async () => {
    const log: PaymentBookSyncLog = {
      startedAt: new Date().toISOString(),
      success: false,
      rowsRead: 0,
      rowsCreated: 0,
      rowsUpdated: 0,
      rowsSkipped: 0,
      storesProcessed: [],
    };

    console.log('[PaymentBookSync] Starting Google Sheets sync');

    try {
      const { rows, storesFound, missingTabs } = await getAllPaymentBookRows();
      const previous = new Map(memory.rows.map((r) => [r.id, r]));
      const seen = new Set<string>();
      const nextRows: PaymentBookRow[] = [];

      for (const row of rows) {
        seen.add(row.id);
        const existing = previous.get(row.id);
        if (existing) {
          log.rowsUpdated += 1;
          nextRows.push({ ...existing, ...row, sourceActive: true, sourceDeletedAt: null });
        } else {
          log.rowsCreated += 1;
          nextRows.push(row);
        }
      }

      for (const [id, existing] of previous) {
        if (seen.has(id)) continue;
        log.rowsSkipped += 1;
        nextRows.push({
          ...existing,
          sourceActive: false,
          sourceDeletedAt: existing.sourceDeletedAt || new Date().toISOString(),
        });
      }

      log.rowsRead = rows.length;
      log.storesProcessed = storesFound;
      log.success = true;
      log.completedAt = new Date().toISOString();

      memory = {
        lastSuccessfulSync: log.completedAt,
        lastError: null,
        storesFound,
        missingTabs,
        rows: nextRows,
        lastSyncLog: log,
      };
      writeCacheFile(memory);
      console.log(`[PaymentBookSync] Completed: ${rows.length} rows`);
      return memory;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      log.success = false;
      log.completedAt = new Date().toISOString();
      log.errorMessage = message;
      memory = {
        ...memory,
        lastError: message,
        lastSyncLog: log,
      };
      writeCacheFile(memory);
      console.error('[PaymentBookSync] Failed:', message);
      return memory;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

export function filterPaymentBookRows(
  rows: PaymentBookRow[],
  query: {
    store?: string;
    supplier?: string;
    invoice?: string;
    status?: string;
    search?: string;
    match?: string;
    claim?: string;
    checked?: string;
    dontPost?: string;
    scanningStatus?: string;
    invoiceDate?: string;
    startDate?: string;
    endDate?: string;
    includeInactive?: string;
  }
): PaymentBookRow[] {
  const store = (query.store || '').toLowerCase();
  const supplier = (query.supplier || '').toLowerCase();
  const invoice = (query.invoice || '').toLowerCase();
  const status = (query.status || '').toLowerCase();
  const search = (query.search || '').toLowerCase();
  const match = (query.match || '').toLowerCase();
  const claim = (query.claim || '').toLowerCase();
  const checked = (query.checked || '').toLowerCase();
  const dontPost = (query.dontPost || '').toLowerCase();
  const scanningStatus = (query.scanningStatus || '').toLowerCase();
  const invoiceDate = query.invoiceDate || '';
  const startDate = query.startDate || '';
  const endDate = query.endDate || '';

  return rows.filter((row) => {
    if (!query.includeInactive && row.sourceActive === false) return false;
    if (store && store !== 'all' && row.store.toLowerCase() !== store) return false;
    if (supplier && !(row.supplierName || '').toLowerCase().includes(supplier)) return false;
    if (invoice && !(row.supplierInvoiceNumber || '').toLowerCase().includes(invoice)) return false;
    if (status && !(row.derivedStatus || '').toLowerCase().includes(status)) return false;
    if (match === 'matched' && row.matchStatus !== 'MATCHED') return false;
    if (match === 'mismatch' && row.matchStatus !== 'MISMATCH') return false;
    if (claim === 'claim' && !(row.claimValue && row.claimValue > 0)) return false;
    if (claim === 'noclaim' && (row.claimValue || 0) > 0) return false;
    if (checked === 'checked' && row.lineCheckStatus !== 'COMPLETE') return false;
    if (checked === 'notchecked' && row.lineCheckStatus === 'COMPLETE') return false;
    if (dontPost === 'yes' && !row.dontPost) return false;
    if (dontPost === 'no' && row.dontPost) return false;
    if (scanningStatus && !(row.scanningInvoiceStatus || '').toLowerCase().includes(scanningStatus)) return false;
    if (invoiceDate && row.invoiceDate !== invoiceDate && row.invoiceDateOriginal !== invoiceDate) return false;
    if (startDate || endDate) {
      const day = dateIsoDay(row.dateTime) || dateIsoDay(row.invoiceDate) || dateIsoDay(row.invoiceDateOriginal);
      if (!day) return false;
      if (startDate && day < startDate) return false;
      if (endDate && day > endDate) return false;
    }
    if (search) {
      const hay = [
        row.supplierName,
        row.supplierInvoiceNumber,
        row.internalInvoiceNumber,
        row.bookedBy,
        row.checkedBy,
        row.comments,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });
}

export function upsertCachedRow(row: PaymentBookRow) {
  const idx = memory.rows.findIndex((r) => r.id === row.id);
  if (idx >= 0) memory.rows[idx] = row;
  else memory.rows.unshift(row);
  writeCacheFile(memory);
}
