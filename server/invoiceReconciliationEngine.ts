import { PaymentBookRow, PAYMENT_BOOK_VALUE_TOLERANCE } from './paymentBookTypes';
import { dateIsoDay } from './paymentBookParse';
import {
  DUPLICATE_SCORE,
  DUPLICATE_SCORE_HIGH,
  DuplicateCandidate,
  INCOMPLETE_RULES,
  InvoiceReconciliationRecord,
  ReconciliationStatus,
  ReviewPriority,
  VALUE_MISMATCH_HIGH,
  VALUE_MISMATCH_MEDIUM,
} from './invoiceReconciliationTypes';

function norm(value: unknown): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function moneyKey(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '';
  return value.toFixed(4);
}

export function driveIdsFromRow(row: PaymentBookRow): string[] {
  const text = [...(row.invoiceImageUrls || []), row.invoiceLink || ''].join(' ');
  const ids = new Set<string>();
  const matches = text.matchAll(/(?:id=|\/d\/)([a-zA-Z0-9_-]{20,})/g);
  for (const m of matches) ids.add(m[1]);
  return Array.from(ids);
}

export function sourceFingerprint(row: PaymentBookRow): string {
  return [
    norm(row.supplierName),
    norm(row.supplierInvoiceNumber),
    dateIsoDay(row.invoiceDate) || dateIsoDay(row.invoiceDateOriginal) || '',
    moneyKey(row.bookingValue),
    moneyKey(row.scanValue),
    moneyKey(row.claimValue),
  ].join('|');
}

export function defaultInclude(status: ReconciliationStatus): boolean {
  if (status === 'DUPLICATE' || status === 'IGNORED') return false;
  if (status === 'VALID' || status === 'RESOLVED' || status === 'UNREVIEWED') return true;
  return true;
}

export function incompleteReasons(row: PaymentBookRow): string[] {
  const reasons: string[] = [];
  if (INCOMPLETE_RULES.missingBooking && row.bookingValue == null) reasons.push('Booking value missing');
  if (INCOMPLETE_RULES.missingScan && row.scanValue == null) reasons.push('Scan value missing');
  if (INCOMPLETE_RULES.missingSupplier && !row.supplierName) reasons.push('Supplier missing');
  if (INCOMPLETE_RULES.missingInvoiceNumber && !row.supplierInvoiceNumber) reasons.push('Invoice number missing');
  if (INCOMPLETE_RULES.missingImage && !(row.invoiceImageUrls || []).length && !row.invoiceLink) reasons.push('Invoice image missing');
  if (
    INCOMPLETE_RULES.incompleteLines &&
    row.invoiceLines != null &&
    row.linesChecked != null &&
    row.linesChecked !== row.invoiceLines
  ) {
    reasons.push('Lines not fully checked');
  }
  if (INCOMPLETE_RULES.missingInternalInvoice && !row.internalInvoiceNumber) reasons.push('Internal invoice missing');
  return reasons;
}

export function suggestedStatus(row: PaymentBookRow, candidates: DuplicateCandidate[]): ReconciliationStatus {
  const top = candidates[0];
  if (top && top.score >= 60) return 'POSSIBLE_DUPLICATE';
  if (incompleteReasons(row).length) return 'INCOMPLETE';
  if ((row.claimValue || 0) > 0) return 'CLAIM_REQUIRED';
  return 'UNREVIEWED';
}

export function duplicateScore(a: PaymentBookRow, b: PaymentBookRow): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];
  if (norm(a.supplierName) && norm(a.supplierName) === norm(b.supplierName)) {
    score += DUPLICATE_SCORE.supplier;
    reasons.push('Same supplier');
  }
  if (norm(a.supplierInvoiceNumber) && norm(a.supplierInvoiceNumber) === norm(b.supplierInvoiceNumber)) {
    score += DUPLICATE_SCORE.invoiceNumber;
    reasons.push('Same invoice number');
  }
  if (norm(a.store) && norm(a.store) === norm(b.store)) {
    score += DUPLICATE_SCORE.store;
    reasons.push('Same store');
  }
  const da = dateIsoDay(a.invoiceDate) || dateIsoDay(a.invoiceDateOriginal);
  const db = dateIsoDay(b.invoiceDate) || dateIsoDay(b.invoiceDateOriginal);
  if (da && da === db) {
    score += DUPLICATE_SCORE.invoiceDate;
    reasons.push('Same invoice date');
  }
  if (a.bookingValue != null && b.bookingValue != null && Math.abs(a.bookingValue - b.bookingValue) <= PAYMENT_BOOK_VALUE_TOLERANCE) {
    score += DUPLICATE_SCORE.bookingValue;
    reasons.push('Same booking value');
  }
  if (a.scanValue != null && b.scanValue != null && Math.abs(a.scanValue - b.scanValue) <= PAYMENT_BOOK_VALUE_TOLERANCE) {
    score += DUPLICATE_SCORE.scanValue;
    reasons.push('Same scan value');
  }
  const imagesA = driveIdsFromRow(a);
  const imagesB = driveIdsFromRow(b);
  if (imagesA.some((id) => imagesB.includes(id))) {
    score += DUPLICATE_SCORE.image;
    reasons.push('Same invoice image');
  }
  return { score: Math.min(100, score), reasons };
}

export function duplicateStrength(a: PaymentBookRow, b: PaymentBookRow, score: number): DuplicateCandidate['strength'] {
  const sameStore = norm(a.store) === norm(b.store);
  const sameSupplier = norm(a.supplierName) === norm(b.supplierName);
  const sameInv = norm(a.supplierInvoiceNumber) === norm(b.supplierInvoiceNumber) && Boolean(norm(a.supplierInvoiceNumber));
  const sameDate = (dateIsoDay(a.invoiceDate) || dateIsoDay(a.invoiceDateOriginal)) === (dateIsoDay(b.invoiceDate) || dateIsoDay(b.invoiceDateOriginal));
  const sameBook =
    a.bookingValue != null &&
    b.bookingValue != null &&
    Math.abs(a.bookingValue - b.bookingValue) <= PAYMENT_BOOK_VALUE_TOLERANCE;
  if (sameStore && sameSupplier && sameInv && sameDate && sameBook) return 'very_strong';
  if (sameStore && sameSupplier && sameInv && sameBook) return 'strong';
  if (sameSupplier && sameInv && sameDate) return 'possible';
  if (score >= 70) return 'strong';
  return 'possible';
}

function pushIndex(map: Map<string, string[]>, key: string, id: string) {
  if (!key) return;
  const list = map.get(key) || [];
  list.push(id);
  map.set(key, list);
}

export interface DuplicateIndex {
  byId: Map<string, PaymentBookRow>;
  idx: Map<string, string[]>;
}

export function buildDuplicateIndex(pool: PaymentBookRow[]): DuplicateIndex {
  const byId = new Map<string, PaymentBookRow>();
  const idx = new Map<string, string[]>();
  for (const other of pool) {
    byId.set(other.id, other);
    if (norm(other.supplierInvoiceNumber)) {
      pushIndex(idx, `inv|${norm(other.store)}|${norm(other.supplierName)}|${norm(other.supplierInvoiceNumber)}`, other.id);
      pushIndex(idx, `num|${norm(other.supplierName)}|${norm(other.supplierInvoiceNumber)}`, other.id);
    }
  }
  return { byId, idx };
}

export function duplicateIdSet(index: DuplicateIndex): Set<string> {
  const ids = new Set<string>();
  for (const list of index.idx.values()) {
    if (list.length > 1) for (const id of list) ids.add(id);
  }
  return ids;
}

export function findDuplicateCandidatesFromIndex(row: PaymentBookRow, index: DuplicateIndex, limit = 5): DuplicateCandidate[] {
  const ids = new Set<string>();
  if (norm(row.supplierInvoiceNumber)) {
    for (const key of [
      `inv|${norm(row.store)}|${norm(row.supplierName)}|${norm(row.supplierInvoiceNumber)}`,
      `num|${norm(row.supplierName)}|${norm(row.supplierInvoiceNumber)}`,
    ]) {
      for (const id of index.idx.get(key) || []) if (id !== row.id) ids.add(id);
    }
  }
  const out: DuplicateCandidate[] = [];
  for (const id of ids) {
    const other = index.byId.get(id);
    if (!other) continue;
    const { score, reasons } = duplicateScore(row, other);
    if (score < 45 || reasons.length < 2) continue;
    out.push({
      otherPaymentBookId: other.id,
      score,
      reasons,
      strength: duplicateStrength(row, other, score),
    });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function findDuplicateCandidates(row: PaymentBookRow, pool: PaymentBookRow[], limit = 5): DuplicateCandidate[] {
  return findDuplicateCandidatesFromIndex(row, buildDuplicateIndex(pool), limit);
}

export function reviewPriority(row: PaymentBookRow, status: ReconciliationStatus, candidates: DuplicateCandidate[]): ReviewPriority {
  const diff = row.difference == null ? 0 : Math.abs(row.difference);
  const booking = Math.abs(row.bookingValue || 0);
  if (row.matchStatus === 'MISMATCH' && diff >= VALUE_MISMATCH_HIGH) return 'Critical';
  if (status === 'POSSIBLE_DUPLICATE' && (candidates[0]?.score || 0) >= DUPLICATE_SCORE_HIGH && booking >= 200) return 'High';
  if (row.matchStatus === 'MISMATCH' && diff >= VALUE_MISMATCH_MEDIUM) return 'High';
  if (status === 'INCOMPLETE' && (row.bookingValue == null || row.scanValue == null)) return 'High';
  if (status === 'POSSIBLE_DUPLICATE') return 'Medium';
  if (status === 'CLAIM_REQUIRED') return 'Medium';
  if (!(row.invoiceImageUrls || []).length && !row.invoiceLink) return 'Low';
  if (row.matchStatus === 'MISMATCH') return 'Medium';
  return 'Low';
}

export function daysSinceEntry(row: PaymentBookRow): number | null {
  const day = dateIsoDay(row.dateTime);
  if (!day) return null;
  const then = new Date(`${day}T00:00:00Z`).getTime();
  if (Number.isNaN(then)) return null;
  return Math.max(0, Math.floor((Date.now() - then) / 86400000));
}

export function needsReview(
  row: PaymentBookRow,
  rec: InvoiceReconciliationRecord,
  candidates: DuplicateCandidate[]
): boolean {
  if (rec.sourceChanged || rec.reconciliationStatus === 'RE_REVIEW_REQUIRED') return true;
  if (rec.reviewedAt) return false;
  if (candidates.length) return true;
  if (incompleteReasons(row).length) return true;
  if (row.matchStatus === 'MISMATCH') return true;
  if (!(row.invoiceImageUrls || []).length && !row.invoiceLink) return true;
  if (rec.reconciliationStatus === 'POSSIBLE_MISSING' || rec.reconciliationStatus === 'CLAIM_REQUIRED') return true;
  return rec.reconciliationStatus === 'UNREVIEWED' && incompleteReasons(row).length > 0;
}

export function includedValue(row: PaymentBookRow, rec: InvoiceReconciliationRecord): number {
  if (!rec.includeInCalculation) return 0;
  return row.bookingValue || 0;
}
