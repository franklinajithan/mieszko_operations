import { PaymentBookRow } from './paymentBookTypes';
import { buildHeaderIndex } from './paymentBookParse';
import { getSheetsWriteClient, getSpreadsheetId, listSheetTitles, readSheetValues } from './googleSheetsService';
import { matchingTabsForStore } from './paymentBookReader';

export const WRITABLE_FIELDS = [
  'dateTime',
  'supplierName',
  'supplierInvoiceNumber',
  'invoiceDate',
  'creditIssue',
  'internalInvoiceNumber',
  'bookingValue',
  'claimValue',
  'scannedBy',
  'scanValue',
  'linesChecked',
  'invoiceLines',
  'checkedBy',
  'bookedBy',
  'actualNetCost',
  'actualRetailValue',
  'dontPost',
  'scanningInvoiceStatus',
  'comments',
  'invoiceLink',
] as const;

export type WritableField = (typeof WRITABLE_FIELDS)[number];

const LOCKED_SHEET_COLUMNS = new Set(['A', 'B', 'C', 'D', 'E', 'F']);

function isLockedSheetColumn(col: number, letter: string): boolean {
  return col <= 5 || LOCKED_SHEET_COLUMNS.has(letter);
}

function quoteSheet(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

function columnLetter(index: number): string {
  let n = index + 1;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function toCellValue(field: WritableField, value: unknown): string | number {
  if (value === null || value === undefined || value === '') return '';
  if (field === 'dontPost') {
    if (value === true || String(value).toLowerCase() === 'yes' || String(value).toLowerCase() === 'true') return 'Yes';
    if (value === false || String(value).toLowerCase() === 'no') return 'No';
    return '';
  }
  if (
    field === 'bookingValue' ||
    field === 'claimValue' ||
    field === 'scanValue' ||
    field === 'actualNetCost' ||
    field === 'actualRetailValue' ||
    field === 'linesChecked' ||
    field === 'invoiceLines'
  ) {
    const n = Number(value);
    return Number.isFinite(n) ? n : '';
  }
  return String(value);
}

async function headerIndexForSheet(sheetName: string): Promise<Record<string, number>> {
  const values = await readSheetValues(`${quoteSheet(sheetName)}!1:1`);
  return buildHeaderIndex(values[0] || []);
}

export async function resolveWritableSheet(storeOrSheet: string): Promise<string> {
  const available = await listSheetTitles();
  if (available.includes(storeOrSheet)) return storeOrSheet;
  const matches = matchingTabsForStore(available, storeOrSheet);
  if (!matches.length) throw new Error(`No Payment Book tab found for ${storeOrSheet}`);
  let best = matches[0];
  let bestLen = 0;
  for (const tab of matches) {
    const rows = await readSheetValues(quoteSheet(tab));
    if ((rows?.length || 0) > bestLen) {
      best = tab;
      bestLen = rows.length;
    }
  }
  return best;
}

export async function updatePaymentBookSheetRow(
  sheetName: string,
  rowNumber: number,
  patch: Partial<Record<WritableField, unknown>>
): Promise<void> {
  if (!rowNumber || rowNumber < 2) throw new Error('Refusing to write header row.');
  const index = await headerIndexForSheet(sheetName);
  const sheets = await getSheetsWriteClient();
  const spreadsheetId = getSpreadsheetId();
  const data: { range: string; values: (string | number)[][] }[] = [];

  for (const field of WRITABLE_FIELDS) {
    if (!(field in patch)) continue;
    if (
      field === 'supplierInvoiceNumber' ||
      field === 'dateTime' ||
      field === 'invoiceDate' ||
      field === 'supplierName' ||
      field === 'creditIssue'
    ) {
      continue;
    }
    let col = Number(index[field]);
    if (field === 'internalInvoiceNumber' && (col === 3 || columnLetter(col) === 'D')) {
      col = 6;
    }
    if (!Number.isFinite(col)) continue;
    const letter = columnLetter(col);
    if (isLockedSheetColumn(col, letter)) continue;
    data.push({
      range: `${quoteSheet(sheetName)}!${letter}${rowNumber}`,
      values: [[toCellValue(field, patch[field])]],
    });
  }

  const safe = data.filter((item) => {
    const match = item.range.match(/!([A-Z]+)\d+$/i);
    return Boolean(match && !LOCKED_SHEET_COLUMNS.has(match[1].toUpperCase()));
  });
  if (!safe.length) throw new Error('No mapped columns to update.');

  console.log(`[PaymentBookWrite] UPDATE ${sheetName} row ${rowNumber} cells ${safe.map((d) => d.range).join(', ')}`);
  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId,
    requestBody: {
      valueInputOption: 'USER_ENTERED',
      data: safe,
    },
  });
}

export async function appendPaymentBookSheetRow(
  store: string,
  fields: Partial<Record<WritableField, unknown>>
): Promise<{ sheetName: string; rowNumber: number }> {
  const sheetName = await resolveWritableSheet(store);
  const headerValues = await readSheetValues(`${quoteSheet(sheetName)}!1:1`);
  const header = headerValues[0] || [];
  const index = buildHeaderIndex(header);
  const width = Math.max(header.length, ...Object.values(index).map((n) => n + 1), 1);
  const row = Array.from({ length: width }, () => '' as string | number);
  for (const field of WRITABLE_FIELDS) {
    if (!(field in fields)) continue;
    const col = index[field];
    if (col == null) continue;
    if (field === 'supplierInvoiceNumber' || isLockedSheetColumn(col, columnLetter(col))) {
      if (field === 'supplierInvoiceNumber' && index.internalInvoiceNumber != null && index.internalInvoiceNumber > 5) {
        row[index.internalInvoiceNumber] = toCellValue('internalInvoiceNumber', fields[field]);
      }
      continue;
    }
    row[col] = toCellValue(field, fields[field]);
  }
  if (!fields.dateTime) {
    const dateCol = index.dateTime;
    if (dateCol != null && (row[dateCol] === '' || row[dateCol] == null)) {
      const now = new Date();
      row[dateCol] = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    }
  }

  console.log(`[PaymentBookWrite] APPEND ${sheetName}`);
  const sheets = await getSheetsWriteClient();
  const spreadsheetId = getSpreadsheetId();
  const result = await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: quoteSheet(sheetName),
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [row] },
  });
  const updatedRange = result.data.updates?.updatedRange || '';
  const match = updatedRange.match(/![A-Z]+(\d+)/i);
  const rowNumber = match ? Number(match[1]) : 0;
  return { sheetName, rowNumber };
}

export function applyPatchToRow(row: PaymentBookRow, patch: Partial<Record<WritableField, unknown>>): PaymentBookRow {
  const next = { ...row };
  for (const field of WRITABLE_FIELDS) {
    if (!(field in patch)) continue;
    if (
      field === 'supplierInvoiceNumber' ||
      field === 'dateTime' ||
      field === 'invoiceDate' ||
      field === 'supplierName' ||
      field === 'creditIssue'
    ) {
      continue;
    }
    (next as Record<string, unknown>)[field] = patch[field] as never;
  }
  return next;
}
