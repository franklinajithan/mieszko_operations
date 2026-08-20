import {
  Claim,
  HoldReason,
  Invoice,
  InvoiceActivity,
  InvoiceExceptionType,
  MarginRule,
  PaymentBookStatus,
  Store,
  Supplier,
} from '../types';

export const CURRENT_USER_KEY = 'mieszko-current-user';

export function getCurrentUserName(): string {
  try {
    return localStorage.getItem(CURRENT_USER_KEY) || 'Ajithan';
  } catch {
    return 'Ajithan';
  }
}

export const DEFAULT_MARGIN_RULES: MarginRule[] = [
  { id: 'default', name: 'Company default', goodMin: 35, reviewMin: 25 },
];

export const HOLD_REASONS: { id: HoldReason; label: string }[] = [
  { id: 'CLAIM_PENDING', label: 'Claim Pending' },
  { id: 'INVOICE_VALUE_INCORRECT', label: 'Invoice Value Incorrect' },
  { id: 'MISSING_GOODS', label: 'Missing Goods' },
  { id: 'COST_DIFFERENCE', label: 'Cost Difference' },
  { id: 'DUPLICATE_INVOICE', label: 'Duplicate Invoice' },
  { id: 'SUPPLIER_DISPUTE', label: 'Supplier Dispute' },
  { id: 'AWAITING_MANAGER_APPROVAL', label: 'Awaiting Manager Approval' },
  { id: 'MISSING_DELIVERY', label: 'Missing Delivery' },
  { id: 'MISSING_DOCUMENT', label: 'Missing Document' },
  { id: 'OTHER', label: 'Other' },
];

export const VALUE_TOLERANCE = 0.00005;

export function money(n: number | undefined | null): number {
  return Number(Number(n || 0).toFixed(4));
}

export function formatMoney(n: number | undefined | null): string {
  return `£${money(n).toFixed(4)}`;
}

export function valuesMatch(a?: number, b?: number): boolean {
  if (a == null || b == null) return false;
  return Math.abs(money(a) - money(b)) <= VALUE_TOLERANCE;
}

export function supplierInvoiceValue(inv: Invoice): number {
  return money(inv.supplierInvoiceValue ?? inv.grossAmount);
}

export function bookingValue(inv: Invoice): number | undefined {
  return inv.bookingValue != null ? money(inv.bookingValue) : undefined;
}

export function scanValue(inv: Invoice): number | undefined {
  return inv.scanValue != null ? money(inv.scanValue) : undefined;
}

export function valueDifference(inv: Invoice): number | null {
  const book = bookingValue(inv);
  const scan = scanValue(inv);
  if (book == null || scan == null) return null;
  return money(book - scan);
}

export function tripleMatch(inv: Invoice): 'ALL_MATCH' | 'MISMATCH' | 'INCOMPLETE' {
  const sup = supplierInvoiceValue(inv);
  const book = bookingValue(inv);
  const scan = scanValue(inv);
  if (book == null || scan == null) return 'INCOMPLETE';
  if (valuesMatch(sup, book) && valuesMatch(book, scan)) return 'ALL_MATCH';
  return 'MISMATCH';
}

export function netCost(inv: Invoice): number {
  return money(inv.actualNetCost ?? inv.netAmount ?? bookingValue(inv) ?? supplierInvoiceValue(inv));
}

export function retailValue(inv: Invoice): number {
  return money(inv.actualRetailValue || 0);
}

export function profit(inv: Invoice): number {
  return money(retailValue(inv) - netCost(inv));
}

export function marginPercent(inv: Invoice): number | null {
  const retail = retailValue(inv);
  if (!retail) return null;
  return Number(((profit(inv) / retail) * 100).toFixed(2));
}

export function resolveMarginRule(inv: Invoice, rules: MarginRule[] = DEFAULT_MARGIN_RULES): MarginRule {
  return (
    rules.find((r) => r.supplierId && r.supplierId === inv.supplierId) ||
    rules.find((r) => r.storeId && r.storeId === inv.storeId) ||
    rules.find((r) => !r.supplierId && !r.storeId && !r.department && !r.category) ||
    DEFAULT_MARGIN_RULES[0]
  );
}

export function marginBand(inv: Invoice, rules?: MarginRule[]): 'GOOD' | 'REVIEW' | 'LOW' | 'N/A' {
  const pct = marginPercent(inv);
  if (pct == null) return 'N/A';
  const rule = resolveMarginRule(inv, rules);
  if (pct >= rule.goodMin) return 'GOOD';
  if (pct >= rule.reviewMin) return 'REVIEW';
  return 'LOW';
}

export function invoiceClaims(inv: Invoice, claims: Claim[]): Claim[] {
  return claims.filter(
    (c) => c.invoiceId === inv.id || (c.invoiceNumber && c.invoiceNumber === inv.invoiceNumber && c.storeId === inv.storeId)
  );
}

export function claimValueTotal(inv: Invoice, claims: Claim[]): number {
  return money(invoiceClaims(inv, claims).reduce((sum, c) => sum + (c.totalClaimValue || 0), 0));
}

export function linesStatus(inv: Invoice): { complete: boolean; missing: number; label: string } {
  const total = inv.invoiceLineCount ?? inv.items?.length ?? 0;
  const checked = inv.linesChecked ?? 0;
  const missing = Math.max(0, total - checked);
  if (!total) return { complete: false, missing: 0, label: 'No line count' };
  if (missing === 0) return { complete: true, missing: 0, label: 'COMPLETE' };
  return { complete: false, missing, label: `${missing} LINES NOT CHECKED` };
}

export function canReadyToPost(inv: Invoice, claims: Claim[]): boolean {
  if (inv.dontPost) return false;
  if (tripleMatch(inv) !== 'ALL_MATCH') return false;
  if (!linesStatus(inv).complete) return false;
  const openClaims = invoiceClaims(inv, claims).filter((c) => !['CLOSED', 'CREDIT_RECEIVED', 'REJECTED'].includes(c.status));
  if (openClaims.length) return false;
  return true;
}

export function derivePaymentBookStatus(inv: Invoice, claims: Claim[]): PaymentBookStatus {
  if (inv.dontPost) return 'ON_HOLD';
  if (inv.paymentBookStatus === 'PAID' || inv.paymentBookStatus === 'POSTED') return inv.paymentBookStatus;
  const related = invoiceClaims(inv, claims);
  if (related.some((c) => c.status === 'CREDIT_RECEIVED')) return 'CREDIT_PENDING';
  if (related.some((c) => c.status === 'SENT' || c.status === 'ACKNOWLEDGED')) return 'CLAIM_SENT';
  if (related.some((c) => ['DRAFT', 'WAITING_APPROVAL', 'APPROVED'].includes(c.status))) return 'CLAIM_REQUIRED';
  if (tripleMatch(inv) === 'MISMATCH') return 'VALUE_MISMATCH';
  if (inv.paymentBookStatus === 'CHECKING') return 'CHECKING';
  if (scanValue(inv) != null && bookingValue(inv) != null && linesStatus(inv).complete && canReadyToPost(inv, claims)) {
    return inv.paymentBookStatus === 'READY_TO_POST' ? 'READY_TO_POST' : 'VERIFIED';
  }
  if (scanValue(inv) != null) return 'SCANNED';
  if (bookingValue(inv) != null) return 'SCANNING_REQUIRED';
  if (inv.paymentBookStatus === 'BOOKED' || inv.bookedBy) return 'BOOKED';
  return inv.paymentBookStatus || 'RECEIVED';
}

export function statusMeta(status: PaymentBookStatus): { label: string; variant: 'slate' | 'blue' | 'green' | 'amber' | 'red' | 'purple' | 'emerald' | 'cyan'; tone: string } {
  const map: Record<PaymentBookStatus, { label: string; variant: 'slate' | 'blue' | 'green' | 'amber' | 'red' | 'purple' | 'emerald' | 'cyan'; tone: string }> = {
    RECEIVED: { label: 'Received', variant: 'purple', tone: 'Invoice processing' },
    BOOKED: { label: 'Booked', variant: 'blue', tone: 'Information / pending' },
    SCANNING_REQUIRED: { label: 'Scanning required', variant: 'amber', tone: 'Attention required' },
    SCANNED: { label: 'Scanned', variant: 'cyan', tone: 'Information / pending' },
    VALUE_MISMATCH: { label: 'Value mismatch', variant: 'red', tone: 'Attention required' },
    CHECKING: { label: 'Checking', variant: 'purple', tone: 'Invoice processing' },
    CLAIM_REQUIRED: { label: 'Claim required', variant: 'red', tone: 'Attention required' },
    CLAIM_SENT: { label: 'Claim sent', variant: 'blue', tone: 'Information / pending' },
    CREDIT_PENDING: { label: 'Credit pending', variant: 'amber', tone: 'Waiting' },
    VERIFIED: { label: 'Verified', variant: 'green', tone: 'Completed / verified' },
    ON_HOLD: { label: 'On hold', variant: 'slate', tone: 'Waiting / do not post' },
    READY_TO_POST: { label: 'Ready to post', variant: 'emerald', tone: 'Completed / verified' },
    POSTED: { label: 'Posted', variant: 'green', tone: 'Completed / verified' },
    PAID: { label: 'Paid', variant: 'green', tone: 'Completed / verified' },
  };
  return map[status];
}

export interface DuplicateHit {
  existing: Invoice;
  reason: string;
}

export function findDuplicates(inv: Invoice, all: Invoice[]): DuplicateHit[] {
  const hits: DuplicateHit[] = [];
  const number = (inv.invoiceNumber || '').trim().toLowerCase();
  if (!number) return hits;

  for (const other of all) {
    if (other.id === inv.id) continue;
    const otherNum = (other.invoiceNumber || '').trim().toLowerCase();
    if (!otherNum) continue;
    if (other.supplierId === inv.supplierId && otherNum === number) {
      hits.push({ existing: other, reason: 'Same supplier + same invoice number' });
      continue;
    }
    if (otherNum === number && other.storeId !== inv.storeId) {
      hits.push({ existing: other, reason: 'Invoice already booked at another store' });
      continue;
    }
    if (
      otherNum === number &&
      valuesMatch(supplierInvoiceValue(other), supplierInvoiceValue(inv)) &&
      other.invoiceDate === inv.invoiceDate
    ) {
      hits.push({ existing: other, reason: 'Same value + same invoice date' });
    }
  }
  return hits;
}

export type OutstandingKind =
  | 'BOOKING_VALUE_MISSING'
  | 'INVOICE_NUMBER_MISSING'
  | 'SCAN_NOT_COMPLETED'
  | 'SCAN_VALUE_MISMATCH'
  | 'LINES_NOT_CHECKED'
  | 'CLAIM_REQUIRED'
  | 'CLAIM_NOT_SENT'
  | 'CREDIT_PENDING'
  | 'ON_HOLD'
  | 'APPROVAL_PENDING';

export interface OutstandingItem {
  kind: OutstandingKind;
  label: string;
  invoice: Invoice;
}

export function outstandingWork(invoices: Invoice[], claims: Claim[]): OutstandingItem[] {
  const items: OutstandingItem[] = [];
  for (const inv of invoices) {
    const status = derivePaymentBookStatus(inv, claims);
    if (!inv.invoiceNumber) items.push({ kind: 'INVOICE_NUMBER_MISSING', label: 'Invoice number missing', invoice: inv });
    if (bookingValue(inv) == null) items.push({ kind: 'BOOKING_VALUE_MISSING', label: 'Booking value missing', invoice: inv });
    if (scanValue(inv) == null && bookingValue(inv) != null) {
      items.push({ kind: 'SCAN_NOT_COMPLETED', label: 'Scan not completed', invoice: inv });
    }
    if (tripleMatch(inv) === 'MISMATCH') {
      items.push({ kind: 'SCAN_VALUE_MISMATCH', label: 'Scan value mismatch', invoice: inv });
    }
    if (!linesStatus(inv).complete && (inv.invoiceLineCount || inv.items?.length)) {
      items.push({ kind: 'LINES_NOT_CHECKED', label: 'Invoice lines not checked', invoice: inv });
    }
    if (status === 'CLAIM_REQUIRED') items.push({ kind: 'CLAIM_REQUIRED', label: 'Claim required', invoice: inv });
    const related = invoiceClaims(inv, claims);
    if (related.some((c) => c.status === 'APPROVED' || c.status === 'DRAFT')) {
      items.push({ kind: 'CLAIM_NOT_SENT', label: 'Claim not sent', invoice: inv });
    }
    if (status === 'CREDIT_PENDING') items.push({ kind: 'CREDIT_PENDING', label: 'Credit note pending', invoice: inv });
    if (inv.dontPost || status === 'ON_HOLD') items.push({ kind: 'ON_HOLD', label: 'Invoice on hold', invoice: inv });
    if (status === 'VERIFIED') items.push({ kind: 'APPROVAL_PENDING', label: 'Approval pending', invoice: inv });
  }
  return items;
}

export interface InvoiceException {
  invoice: Invoice;
  type: InvoiceExceptionType;
  expected: number | string;
  actual: number | string;
  difference: number;
  owner: string;
  daysOutstanding: number;
}

export function buildExceptions(invoices: Invoice[], claims: Claim[]): InvoiceException[] {
  const now = Date.now();
  const list: InvoiceException[] = [];
  for (const inv of invoices) {
    const days = Math.max(0, Math.floor((now - new Date(inv.createdAt).getTime()) / 86400000));
    const owner = inv.bookedBy || inv.createdBy || getCurrentUserName();
    const book = bookingValue(inv);
    const scan = scanValue(inv);
    const sup = supplierInvoiceValue(inv);
    if (book != null && !valuesMatch(sup, book)) {
      list.push({
        invoice: inv,
        type: 'BOOKING_DIFFERENCE',
        expected: sup,
        actual: book,
        difference: money(sup - book),
        owner,
        daysOutstanding: days,
      });
    }
    if (scan != null && book != null && !valuesMatch(book, scan)) {
      list.push({
        invoice: inv,
        type: 'SCAN_DIFFERENCE',
        expected: book,
        actual: scan,
        difference: money(book - scan),
        owner,
        daysOutstanding: days,
      });
    }
    if (marginBand(inv) === 'LOW') {
      list.push({
        invoice: inv,
        type: 'LOW_MARGIN',
        expected: `${resolveMarginRule(inv).goodMin}%`,
        actual: `${marginPercent(inv)}%`,
        difference: money((marginPercent(inv) || 0) - resolveMarginRule(inv).goodMin),
        owner,
        daysOutstanding: days,
      });
    }
    const status = derivePaymentBookStatus(inv, claims);
    if (status === 'CLAIM_REQUIRED' || status === 'CLAIM_SENT') {
      list.push({
        invoice: inv,
        type: status === 'CLAIM_SENT' ? 'CLAIM_PENDING' : 'CLAIM_PENDING',
        expected: supplierInvoiceValue(inv),
        actual: claimValueTotal(inv, claims),
        difference: claimValueTotal(inv, claims),
        owner,
        daysOutstanding: days,
      });
    }
    if (status === 'CREDIT_PENDING') {
      list.push({
        invoice: inv,
        type: 'CREDIT_PENDING',
        expected: claimValueTotal(inv, claims),
        actual: 'Awaiting credit',
        difference: claimValueTotal(inv, claims),
        owner,
        daysOutstanding: days,
      });
    }
  }
  return list;
}

export function dailyProgress(invoices: Invoice[], claims: Claim[], dayIso = new Date().toISOString().slice(0, 10)) {
  const today = invoices.filter((i) => (i.createdAt || '').slice(0, 10) === dayIso || i.invoiceDate === dayIso);
  const source = today.length ? today : invoices;
  let received = source.length;
  let booked = 0;
  let scanned = 0;
  let checked = 0;
  let claimsReq = 0;
  let hold = 0;
  let ready = 0;
  let completed = 0;
  for (const inv of source) {
    const st = derivePaymentBookStatus(inv, claims);
    if (bookingValue(inv) != null || inv.bookedBy) booked += 1;
    if (scanValue(inv) != null) scanned += 1;
    if (linesStatus(inv).complete) checked += 1;
    if (st === 'CLAIM_REQUIRED' || st === 'CLAIM_SENT') claimsReq += 1;
    if (st === 'ON_HOLD') hold += 1;
    if (st === 'READY_TO_POST') ready += 1;
    if (st === 'POSTED' || st === 'PAID' || st === 'VERIFIED') completed += 1;
  }
  return { received, booked, scanned, checked, claimsReq, hold, ready, completed };
}

export interface UserTask {
  kind: string;
  label: string;
  count: number;
}

export function myTasks(invoices: Invoice[], claims: Claim[], user = getCurrentUserName()): UserTask[] {
  const work = outstandingWork(invoices, claims);
  const counts: Record<string, number> = {};
  for (const item of work) {
    counts[item.kind] = (counts[item.kind] || 0) + 1;
  }
  const labels: Record<string, string> = {
    SCAN_NOT_COMPLETED: 'invoices to scan',
    LINES_NOT_CHECKED: 'invoices to check',
    SCAN_VALUE_MISMATCH: 'value mismatches',
    CLAIM_NOT_SENT: 'claims to send',
    CREDIT_PENDING: 'supplier replies awaiting review',
    BOOKING_VALUE_MISSING: 'invoices to book',
    ON_HOLD: 'invoices on hold',
  };
  return Object.entries(counts)
    .filter(([k]) => labels[k])
    .map(([kind, count]) => ({ kind, count, label: labels[kind] }));
}

export function appendActivity(inv: Invoice, action: string, comment?: string, user = getCurrentUserName()): InvoiceActivity[] {
  return [
    ...(inv.activity || []),
    {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      at: new Date().toISOString(),
      user,
      action,
      comment,
    },
  ];
}

export function storeShortName(store?: Store): string {
  if (!store) return 'Unknown';
  return store.storeName.replace('Mieszko Supermarket ', '');
}

export function claimStatusLabel(inv: Invoice, claims: Claim[]): string {
  const related = invoiceClaims(inv, claims);
  if (!related.length) return 'None';
  if (related.some((c) => c.status === 'SENT' || c.status === 'ACKNOWLEDGED')) return 'Sent';
  if (related.some((c) => c.status === 'CREDIT_RECEIVED')) return 'Credit received';
  if (related.some((c) => c.status === 'DRAFT' || c.status === 'WAITING_APPROVAL')) return 'Draft';
  return related[0].status.replace(/_/g, ' ');
}

export function postingStatusLabel(inv: Invoice, claims: Claim[]): string {
  const st = derivePaymentBookStatus(inv, claims);
  if (inv.dontPost || st === 'ON_HOLD') return 'Do not post';
  if (st === 'PAID') return 'Paid';
  if (st === 'POSTED') return 'Posted';
  if (st === 'READY_TO_POST') return 'Ready';
  return 'Not ready';
}
