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

export const PAYMENT_BOOK_VALUE_TOLERANCE = 0.01;

export type PaymentBookStoreName = (typeof PAYMENT_BOOK_STORES)[number] | string;

export interface PaymentBookRow {
  id: string;
  businessKey: string;
  sheetName: string;
  store: string;
  rowNumber: number;
  dateTime?: string | null;
  supplierName?: string | null;
  supplierInvoiceNumber?: string | null;
  invoiceDate?: string | null;
  invoiceDateOriginal?: string | null;
  creditIssue?: string | null;
  internalInvoiceNumber?: string | null;
  bookingValue?: number | null;
  claimValue?: number | null;
  scannedBy?: string | null;
  scanValue?: number | null;
  linesChecked?: number | null;
  invoiceLines?: number | null;
  checkedBy?: string | null;
  bookedBy?: string | null;
  actualNetCost?: number | null;
  actualRetailValue?: number | null;
  actualNetMargin?: number | null;
  actualMarginPercent?: number | null;
  dontPost?: boolean | null;
  scanningInvoiceStatus?: string | null;
  comments?: string | null;
  invoiceLink?: string | null;
  invoiceImageUrls?: string[] | null;
  sourceSheet: string;
  sourceRowNumber: number;
  sourceStore: string;
  sourceLastSyncedAt: string;
  sourceActive: boolean;
  sourceDeletedAt?: string | null;
  syncSource: 'google_sheets';
  difference?: number | null;
  matchStatus?: 'MATCHED' | 'MISMATCH' | 'INCOMPLETE';
  lineCheckStatus?: string;
  derivedStatus?: string;
}

export interface PaymentBookSyncLog {
  startedAt: string;
  completedAt?: string;
  success: boolean;
  rowsRead: number;
  rowsCreated: number;
  rowsUpdated: number;
  rowsSkipped: number;
  storesProcessed: string[];
  errorMessage?: string;
}

export interface PaymentBookCacheFile {
  lastSuccessfulSync: string | null;
  lastError: string | null;
  storesFound: string[];
  missingTabs: string[];
  rows: PaymentBookRow[];
  lastSyncLog: PaymentBookSyncLog | null;
}
