export function normalizeHeader(value: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^\w% ]/g, '');
}

export const COLUMN_ALIASES: Record<string, string[]> = {
  dateTime: ['date time', 'date & time', 'datetime', 'date', 'timestamp'],
  supplierName: ['supplier', 'supplier name'],
  supplierInvoiceNumber: ['supplier invoice number', 'supplier invoice no', 'supplier invoice'],
  invoiceDate: ['invoice date', 'inv date'],
  creditIssue: ['any credit issue', 'credit issue', 'credit / issue', 'any credit / issue', 'credit', 'any cl', 'any credit'],
  internalInvoiceNumber: ['internal invoice number', 'internal invoice', 'internal inv', 'office invoice'],
  bookingValue: ['booking value', 'booked value', 'book value'],
  claimValue: ['claim value', 'claim', 'claims', 'laim value'],
  scannedBy: ['scanned by', 'scan by'],
  scanValue: ['scan value', 'scanned value', 'scanning value'],
  linesChecked: ['number of lines checked', 'lines checked', 'checked lines', 'nes check', 'lines check', 'line check'],
  invoiceLines: ['number of invoice lines', 'invoice lines', 'invoice line count', 'lines', 'i the invoice', 'the invoice'],
  checkedBy: ['checked by'],
  bookedBy: ['booked by', 'oliwia'],
  actualNetCost: ['actual net cost', 'net cost'],
  actualRetailValue: ['actual retail value', 'actual retail', 'retail value', 'retail'],
  actualNetMargin: ['actual net margin', 'net margin', 'profit'],
  actualMarginPercent: ['actual margin %', 'actual margin percent', 'margin %', 'margin percent', 'margin'],
  dontPost: ['dont post', "don't post", 'do not post', 'hold'],
  scanningInvoiceStatus: ['scanning invoice status', 'scan status', 'scanning status'],
  comments: ['comments', 'comment', 'notes', 'note'],
  invoiceLink: [
    'invoice document link',
    'invoice link',
    'document link',
    'invoice document',
    'link',
    'url',
  ],
};

export function buildHeaderIndex(headerRow: unknown[]): Record<string, number> {
  const index: Record<string, number> = {};
  const invoiceNoCols: number[] = [];
  headerRow.forEach((cell, i) => {
    const normalized = normalizeHeader(String(cell ?? ''));
    if (!normalized) return;
    if (normalized === 'invoice no' || normalized === 'invoice number' || normalized === 'inv no') {
      invoiceNoCols.push(i);
      return;
    }
    for (const [field, aliases] of Object.entries(COLUMN_ALIASES)) {
      if (index[field] != null) continue;
      if (aliases.includes(normalized) || aliases.some((a) => a.length >= 8 && normalized.startsWith(a))) {
        index[field] = i;
      }
    }
  });
  // D "Invoice No" is supplier invoice (locked). G "INVOICE NO" is internal invoice (editable).
  if (invoiceNoCols[0] != null) index.supplierInvoiceNumber = invoiceNoCols[0];
  if (invoiceNoCols[1] != null) index.internalInvoiceNumber = invoiceNoCols[1];
  else if (invoiceNoCols[0] != null && invoiceNoCols[0] !== 6) index.internalInvoiceNumber = 6;

  const fallback: Record<string, number> = {
    dateTime: 0,
    invoiceDate: 1,
    supplierName: 2,
    supplierInvoiceNumber: 3,
    creditIssue: 4,
    internalInvoiceNumber: 6,
    bookingValue: 7,
    claimValue: 8,
    scannedBy: 9,
    scanValue: 10,
    linesChecked: 11,
    invoiceLines: 12,
    bookedBy: 13,
  };
  for (const [field, col] of Object.entries(fallback)) {
    if (index[field] == null) index[field] = col;
  }
  return index;
}

export function invoiceImageColumnIndexes(headerRow: unknown[]): number[] {
  const cols: number[] = [];
  headerRow.forEach((cell, i) => {
    const normalized = normalizeHeader(String(cell ?? ''));
    if (normalized.startsWith('invoice imag') || normalized.startsWith('invoiceimage')) cols.push(i);
  });
  return cols;
}

export function extractDriveImageUrls(value: unknown): string[] {
  if (value == null || value === '') return [];
  const text = String(value);
  const urls = new Set<string>();
  const matches = text.match(/https?:\/\/(?:drive|docs)\.google\.com\/[^\s"'<>]+/gi) || [];
  for (const raw of matches) urls.add(raw.replace(/[),.;]+$/, ''));
  const ids = text.match(/(?:open\?id=|[?&]id=|\/d\/)([a-zA-Z0-9_-]{20,})/g) || [];
  for (const part of ids) {
    const id = part.replace(/^.*(?:id=|\/d\/)/, '');
    if (id) urls.add(`https://drive.google.com/open?id=${id}`);
  }
  return Array.from(urls);
}

export function parseMoney(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const cleaned = String(value)
    .replace(/£/g, '')
    .replace(/,/g, '')
    .trim();
  if (!cleaned || cleaned === '-') return null;
  const number = Number(cleaned);
  return Number.isFinite(number) ? number : null;
}

export function parseNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const cleaned = String(value).replace(/,/g, '').trim();
  if (!cleaned || cleaned === '-') return null;
  const number = Number(cleaned);
  return Number.isFinite(number) ? number : null;
}

export function parseBoolean(value: unknown): boolean | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'boolean') return value;
  const v = String(value).trim().toLowerCase();
  if (!v || v === '-') return null;
  if (['yes', 'y', 'true', '1', 'dont post', "don't post", 'do not post', 'hold'].includes(v)) return true;
  if (['no', 'n', 'false', '0'].includes(v)) return false;
  return null;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function validCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return false;
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

function isoYmd(year: number, month: number, day: number): string | null {
  if (validCalendarDate(year, month, day)) return `${year}-${pad(month)}-${pad(day)}`;
  return null;
}

function isoFromParts(year: number, month: number, day: number): string | null {
  return isoYmd(year, month, day) || isoYmd(year, day, month);
}

function closerIso(a: string | null, b: string | null, hint: string): string | null {
  if (a && a.slice(0, 7) === hint.slice(0, 7)) return a;
  if (b && b.slice(0, 7) === hint.slice(0, 7)) return b;
  if (a && b) {
    const hintTime = new Date(`${hint}T00:00:00Z`).getTime();
    const da = Math.abs(new Date(`${a}T00:00:00Z`).getTime() - hintTime);
    const db = Math.abs(new Date(`${b}T00:00:00Z`).getTime() - hintTime);
    return da <= db ? a : b;
  }
  return a || b;
}

function fromExcelSerial(value: number): { iso: string; isoDateTime: string; display: string } {
  const d = new Date(Date.UTC(1899, 11, 30) + value * 86400000);
  const iso = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const time = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  const hasTime = Math.abs(value % 1) > 0.000001;
  return {
    iso,
    isoDateTime: hasTime ? `${iso}T${time}:00.000Z` : iso,
    display: hasTime ? `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${time}` : `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`,
  };
}

/** Parse UK-first dates, Excel serials, and ISO values. */
export function parseUkDate(
  value: unknown,
  hintIso?: string | null
): { iso: string | null; isoDateTime: string | null; original: string | null; display: string | null } {
  if (value === null || value === undefined || value === '') {
    return { iso: null, isoDateTime: null, original: null, display: null };
  }
  if (typeof value === 'number' && value > 20000 && value < 80000) {
    const parts = fromExcelSerial(value);
    return { iso: parts.iso, isoDateTime: parts.isoDateTime, original: String(value), display: parts.display };
  }
  const original = String(value).trim();
  if (!original || original === '-') return { iso: null, isoDateTime: null, original: null, display: null };

  const serial = Number(original);
  if (Number.isFinite(serial) && serial > 20000 && serial < 80000 && /^[0-9.]+$/.test(original)) {
    const parts = fromExcelSerial(serial);
    return { iso: parts.iso, isoDateTime: parts.isoDateTime, original, display: parts.display };
  }

  const isoMatch = original.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (isoMatch) {
    const iso = isoFromParts(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
    if (!iso) return { iso: null, isoDateTime: null, original, display: original };
    const hasTime = Boolean(isoMatch[4]);
    const [, y, m, d] = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/) || [];
    const display = hasTime
      ? `${d}/${m}/${y} ${isoMatch[4]}:${isoMatch[5]}`
      : `${d}/${m}/${y}`;
    return { iso, isoDateTime: hasTime ? `${iso}T${isoMatch[4]}:${isoMatch[5]}:00.000Z` : iso, original, display };
  }

  const dmy = original.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (dmy) {
    const first = Number(dmy[1]);
    const second = Number(dmy[2]);
    const year = Number(dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3]);
    const asDmy = isoYmd(year, second, first);
    const asMdy = isoYmd(year, first, second);
    let iso: string | null = null;
    if (first > 12 && second <= 12) iso = asDmy;
    else if (second > 12 && first <= 12) iso = asMdy;
    else if (hintIso) iso = closerIso(asMdy, asDmy, hintIso);
    else iso = asMdy || asDmy;
    if (!iso) return { iso: null, isoDateTime: null, original, display: original };
    const [, y, month, day] = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/) || [];
    const hasTime = Boolean(dmy[4]);
    const display = hasTime ? `${day}/${month}/${y} ${pad(Number(dmy[4]))}:${dmy[5]}` : `${day}/${month}/${y}`;
    return { iso, isoDateTime: hasTime ? `${iso}T${pad(Number(dmy[4]))}:${dmy[5]}:00` : iso, original, display };
  }

  const named = original.match(/^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{2,4})$/);
  if (named) {
    const months: Record<string, string> = {
      jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
      jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
    };
    const m = months[named[2].slice(0, 3).toLowerCase()];
    if (m) {
      const year = named[3].length === 2 ? `20${named[3]}` : named[3];
      const iso = isoFromParts(Number(year), Number(m), Number(named[1]));
      if (!iso) return { iso: null, isoDateTime: null, original, display: original };
      return { iso, isoDateTime: iso, original, display: `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` };
    }
  }

  return { iso: null, isoDateTime: null, original, display: null };
}

export function dateIsoDay(value: unknown): string | null {
  return parseUkDate(value).iso;
}

export function cell(row: unknown[], index: number | undefined): unknown {
  if (index == null) return null;
  return row[index];
}

export function invoiceIdentifier(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (Math.abs(value - Math.round(value)) < 1e-9) return String(Math.round(value));
    return String(value);
  }
  let s = String(value).trim();
  if (!s || s === '-') return null;
  if (/^\d+\.0+$/.test(s)) s = s.replace(/\.0+$/, '');
  return s;
}

export function text(row: unknown[], index: number | undefined): string | null {
  const v = cell(row, index);
  if (v === null || v === undefined || v === '') return null;
  const s = String(v).trim();
  return s && s !== '-' ? s : null;
}

export function isRowEmpty(row: unknown[]): boolean {
  return !row || row.every((c) => c === null || c === undefined || String(c).trim() === '');
}

export function sourceKey(sheetName: string, rowNumber: number): string {
  return `${sheetName}::${rowNumber}`;
}

export function businessKey(store: string, supplier: string | null, invoice: string | null, invoiceDate: string | null): string {
  return [store, supplier || '', invoice || '', invoiceDate || ''].join('|').toLowerCase();
}
