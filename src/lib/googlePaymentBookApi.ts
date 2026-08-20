export const PAYMENT_BOOK_STORES = [
  'Hounslow',
  'Streatham',
  'Gravesend',
  'Watford',
  'Eastham',
  'Hayes',
  'Perivale',
  'Mitcham',
] as const;

export interface GooglePaymentBookRow {
  id: string;
  store: string;
  sheetName: string;
  rowNumber: number;
  dateTime?: string | null;
  supplierName?: string | null;
  supplierInvoiceNumber?: string | null;
  invoiceDate?: string | null;
  invoiceDateOriginal?: string | null;
  internalInvoiceNumber?: string | null;
  bookingValue?: number | null;
  claimValue?: number | null;
  scanValue?: number | null;
  difference?: number | null;
  matchStatus?: 'MATCHED' | 'MISMATCH' | 'INCOMPLETE';
  linesChecked?: number | null;
  invoiceLines?: number | null;
  lineCheckStatus?: string;
  bookedBy?: string | null;
  checkedBy?: string | null;
  scannedBy?: string | null;
  actualNetCost?: number | null;
  actualRetailValue?: number | null;
  actualMarginPercent?: number | null;
  dontPost?: boolean | null;
  scanningInvoiceStatus?: string | null;
  comments?: string | null;
  invoiceLink?: string | null;
  invoiceImageUrls?: string[] | null;
  derivedStatus?: string;
  creditIssue?: string | null;
  sourceActive?: boolean;
}

export interface PaymentBookListResponse {
  success: boolean;
  configured: boolean;
  stale?: boolean;
  lastSuccessfulSync: string | null;
  lastError: string | null;
  summary: {
    totalInvoices: number;
    bookingTotal: number;
    totalClaims: number;
    valueMismatches: number;
    invoicesNotFullyChecked: number;
    dontPost: number;
  };
  total: number;
  rows: GooglePaymentBookRow[];
}

export interface PaymentBookStatusResponse {
  configured: boolean;
  connected: boolean;
  lastSuccessfulSync: string | null;
  lastError: string | null;
  storesFound: number;
  storeNames: string[];
  missingTabs: string[];
  rowsLoaded: number;
  cacheFresh: boolean;
  serviceAccountEmail?: string;
}

function qs(params: Record<string, string | undefined>) {
  const u = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v) u.set(k, v);
  });
  return u.toString();
}

export async function fetchPaymentBookStatus(): Promise<PaymentBookStatusResponse> {
  const res = await fetch('/api/payment-book/status');
  return res.json();
}

export async function fetchPaymentBook(params: Record<string, string | undefined> = {}): Promise<PaymentBookListResponse> {
  const res = await fetch(`/api/payment-book?${qs(params)}`);
  return res.json();
}

export async function fetchPaymentBookRowMedia(id: string): Promise<{
  success: boolean;
  items: { url: string; previewUrl: string; previewUrls?: string[]; driveId?: string; kind: 'image' | 'pdf' | 'file' }[];
  error?: string;
}> {
  const res = await fetch(`/api/payment-book/rows/${encodeURIComponent(id)}/media`);
  return res.json();
}

export async function updatePaymentBookRow(id: string, patch: Record<string, unknown>) {
  const res = await fetch(`/api/payment-book/rows/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return res.json() as Promise<{ success: boolean; message?: string; error?: string; row?: GooglePaymentBookRow }>;
}

export async function createPaymentBookRow(payload: Record<string, unknown>) {
  const res = await fetch('/api/payment-book/rows', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json() as Promise<{ success: boolean; message?: string; error?: string; row?: GooglePaymentBookRow }>;
}

export async function syncPaymentBook(): Promise<{
  success: boolean;
  message: string;
  rowsLoaded?: number;
  storesFound?: number;
  lastError?: string | null;
  lastSuccessfulSync?: string | null;
}> {
  const res = await fetch('/api/payment-book/sync', { method: 'POST' });
  return res.json();
}

export function isSafeHttpUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatGbp(value: number | null | undefined): string {
  if (value == null) return '—';
  return `£${value.toFixed(4)}`;
}

export function formatUkDateTime(iso: string | null | undefined): string {
  return formatPaymentBookDate(iso, true);
}

export function formatPaymentBookDate(value: string | number | null | undefined, withTime = false): string {
  if (value == null || value === '') return '—';
  const raw = typeof value === 'number' ? value : String(value).trim();
  if (raw === '' || raw === '-') return '—';

  const serial = typeof raw === 'number' ? raw : Number(raw);
  if (Number.isFinite(serial) && serial > 20000 && serial < 80000 && (typeof raw === 'number' || /^[0-9.]+$/.test(String(raw)))) {
    const d = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const date = `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
    if (withTime || Math.abs(serial % 1) > 0.000001) {
      return `${date} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
    }
    return date;
  }

  const text = String(raw);
  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (isoMatch) {
    const date = `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
    if (isoMatch[4]) return `${date} ${isoMatch[4]}:${isoMatch[5]}`;
    return date;
  }

  const dmy = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (dmy) {
    const pad = (n: number) => String(n).padStart(2, '0');
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    const date = `${pad(Number(dmy[1]))}/${pad(Number(dmy[2]))}/${year}`;
    if (dmy[4]) return `${date} ${pad(Number(dmy[4]))}:${dmy[5]}`;
    return date;
  }

  const d = new Date(text);
  if (!Number.isNaN(d.getTime())) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  }
  return text;
}
