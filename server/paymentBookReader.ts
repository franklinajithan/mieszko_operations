import { PAYMENT_BOOK_STORES, PAYMENT_BOOK_VALUE_TOLERANCE, PaymentBookRow } from './paymentBookTypes';
import { listSheetTitles, readSheetValues } from './googleSheetsService';
import {
  buildHeaderIndex,
  businessKey,
  cell,
  extractDriveImageUrls,
  invoiceImageColumnIndexes,
  isRowEmpty,
  parseBoolean,
  parseMoney,
  parseNumber,
  parseUkDate,
  sourceKey,
  text,
  invoiceIdentifier,
} from './paymentBookParse';

export function configuredStoreTabs(): string[] {
  const extra = (process.env.GOOGLE_SHEETS_EXTRA_TABS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return [...PAYMENT_BOOK_STORES, ...extra];
}

function normalizeTab(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '');
}

const TAB_ALIASES: Record<string, string[]> = {
  gravesend: ['gravsend'],
};

export function matchingTabsForStore(available: string[], wanted: string): string[] {
  const wantedNorm = normalizeTab(wanted);
  const aliases = new Set([wantedNorm, ...(TAB_ALIASES[wantedNorm] || [])]);
  return available.filter((t) => {
    const n = normalizeTab(t);
    return n === wantedNorm || aliases.has(n);
  });
}

function matchTab(available: string[], wanted: string): string | null {
  const matches = matchingTabsForStore(available, wanted);
  if (!matches.length) return null;
  const exact = matches.find((t) => t === wanted) || matches.find((t) => t.trim().toLowerCase() === wanted.toLowerCase());
  return exact || matches[0];
}

export function deriveRowFields(row: PaymentBookRow): PaymentBookRow {
  const book = row.bookingValue;
  const scan = row.scanValue;
  let matchStatus: PaymentBookRow['matchStatus'] = 'INCOMPLETE';
  let difference: number | null = null;
  if (book != null && scan != null) {
    difference = Number((book - scan).toFixed(4));
    matchStatus = Math.abs(difference) <= PAYMENT_BOOK_VALUE_TOLERANCE ? 'MATCHED' : 'MISMATCH';
  }

  let lineCheckStatus = 'NOT AVAILABLE';
  if (row.linesChecked != null && row.invoiceLines != null) {
    if (row.linesChecked === row.invoiceLines) lineCheckStatus = 'COMPLETE';
    else {
      const remaining = Math.max(0, row.invoiceLines - row.linesChecked);
      lineCheckStatus = `${remaining} LINES REMAINING`;
    }
  }

  const statuses: string[] = [];
  if (row.dontPost) statuses.push('DO NOT POST');
  if ((row.claimValue || 0) > 0) statuses.push('CLAIM');
  if (matchStatus === 'MISMATCH') statuses.push('VALUE MISMATCH');
  if (matchStatus === 'MATCHED') statuses.push('MATCHED');
  if (lineCheckStatus !== 'COMPLETE' && lineCheckStatus !== 'NOT AVAILABLE') statuses.push('CHECKING REQUIRED');
  if (
    matchStatus === 'MATCHED' &&
    lineCheckStatus === 'COMPLETE' &&
    !row.dontPost
  ) {
    statuses.push('COMPLETE');
  }

  return {
    ...row,
    difference,
    matchStatus,
    lineCheckStatus,
    derivedStatus: statuses[0] || 'RECEIVED',
  };
}

export async function getPaymentBookForStore(storeName: string): Promise<{
  store: string;
  sheetName: string | null;
  rows: PaymentBookRow[];
  skipped: boolean;
}> {
  const available = await listSheetTitles();
  const candidates = matchingTabsForStore(available, storeName);
  if (!candidates.length) {
    console.log(`[PaymentBookSync] ${storeName}: tab not found`);
    return { store: storeName, sheetName: null, rows: [], skipped: true };
  }

  let sheetName = matchTab(available, storeName) || candidates[0];
  let values = await readSheetValues(`'${sheetName.replace(/'/g, "''")}'`);
  if (candidates.length > 1) {
    for (const tab of candidates) {
      if (tab === sheetName) continue;
      const other = await readSheetValues(`'${tab.replace(/'/g, "''")}'`);
      if ((other?.length || 0) > (values?.length || 0)) {
        sheetName = tab;
        values = other;
      }
    }
  }
  if (!values.length) {
    console.log(`[PaymentBookSync] ${storeName}: 0 rows`);
    return { store: storeName, sheetName, rows: [], skipped: false };
  }

  const header = values[0];
  const index = buildHeaderIndex(header);
  const invoiceImageCols = invoiceImageColumnIndexes(header);
  const syncedAt = new Date().toISOString();
  const rows: PaymentBookRow[] = [];

  for (let i = 1; i < values.length; i++) {
    const raw = values[i];
    if (isRowEmpty(raw)) continue;
    const rowNumber = i + 1;
    const dateTimeParsed = parseUkDate(cell(raw, index.dateTime));
    const invoiceDateParsed = parseUkDate(cell(raw, index.invoiceDate), dateTimeParsed.iso);
    const supplierName = text(raw, index.supplierName);
    const supplierInvoiceNumber = invoiceIdentifier(cell(raw, index.supplierInvoiceNumber));
    const invoiceImageUrls = invoiceImageCols.flatMap((col) => extractDriveImageUrls(cell(raw, col)));
    const row: PaymentBookRow = deriveRowFields({
      id: sourceKey(sheetName, rowNumber),
      businessKey: businessKey(storeName, supplierName, supplierInvoiceNumber, invoiceDateParsed.iso),
      sheetName,
      store: storeName,
      rowNumber,
      dateTime: dateTimeParsed.isoDateTime || dateTimeParsed.iso || text(raw, index.dateTime),
      supplierName,
      supplierInvoiceNumber,
      invoiceDate: invoiceDateParsed.iso,
      invoiceDateOriginal: invoiceDateParsed.display || invoiceDateParsed.iso,
      creditIssue: text(raw, index.creditIssue),
      internalInvoiceNumber: invoiceIdentifier(cell(raw, index.internalInvoiceNumber)),
      bookingValue: parseMoney(cell(raw, index.bookingValue)),
      claimValue: parseMoney(cell(raw, index.claimValue)),
      scannedBy: text(raw, index.scannedBy),
      scanValue: parseMoney(cell(raw, index.scanValue)),
      linesChecked: parseNumber(cell(raw, index.linesChecked)),
      invoiceLines: parseNumber(cell(raw, index.invoiceLines)),
      checkedBy: text(raw, index.checkedBy),
      bookedBy: text(raw, index.bookedBy),
      actualNetCost: parseMoney(cell(raw, index.actualNetCost)),
      actualRetailValue: parseMoney(cell(raw, index.actualRetailValue)),
      actualNetMargin: parseMoney(cell(raw, index.actualNetMargin)),
      actualMarginPercent: parseNumber(cell(raw, index.actualMarginPercent)),
      dontPost: parseBoolean(cell(raw, index.dontPost)),
      scanningInvoiceStatus: text(raw, index.scanningInvoiceStatus),
      comments: text(raw, index.comments),
      invoiceLink: invoiceImageUrls[0] || text(raw, index.invoiceLink),
      invoiceImageUrls,
      sourceSheet: sheetName,
      sourceRowNumber: rowNumber,
      sourceStore: storeName,
      sourceLastSyncedAt: syncedAt,
      sourceActive: true,
      sourceDeletedAt: null,
      syncSource: 'google_sheets',
    });
    rows.push(row);
  }

  console.log(`[PaymentBookSync] ${storeName}: ${rows.length} rows`);
  return { store: storeName, sheetName, rows, skipped: false };
}

export async function getAllPaymentBookRows(): Promise<{
  rows: PaymentBookRow[];
  storesFound: string[];
  missingTabs: string[];
}> {
  const wanted = configuredStoreTabs();
  let available: string[] = [];
  try {
    available = await listSheetTitles();
  } catch (err) {
    throw err;
  }

  const storesFound: string[] = [];
  const missingTabs: string[] = [];
  const rows: PaymentBookRow[] = [];

  for (const store of wanted) {
    const tab = matchTab(available, store);
    if (!tab) {
      missingTabs.push(store);
      continue;
    }
    storesFound.push(store);
    const result = await getPaymentBookForStore(store);
    rows.push(...result.rows);
  }

  return { rows, storesFound, missingTabs };
}
