export type ReconciliationStatus =
  | 'UNREVIEWED'
  | 'VALID'
  | 'POSSIBLE_DUPLICATE'
  | 'DUPLICATE'
  | 'INCOMPLETE'
  | 'POSSIBLE_MISSING'
  | 'MISSING'
  | 'CLAIM_REQUIRED'
  | 'RESOLVED'
  | 'IGNORED'
  | 'RE_REVIEW_REQUIRED';

export type ReviewPriority = 'Critical' | 'High' | 'Medium' | 'Low';

export type DeliveryMatchStatus =
  | 'NO_DELIVERY_DATA'
  | 'MATCHED_DELIVERY'
  | 'POSSIBLE_DELIVERY_MATCH'
  | 'UNMATCHED_DELIVERY'
  | 'UNMATCHED_INVOICE';

export interface InvoiceReconciliationRecord {
  id: string;
  paymentBookId: string;
  sourceSheet: string;
  sourceRowNumber: number;
  store: string | null;
  supplier: string | null;
  supplierInvoiceNumber: string | null;
  invoiceDate: string | null;
  paymentBookDate: string | null;
  bookingValue: number | null;
  scanValue: number | null;
  claimValue: number | null;
  invoiceImageAvailable: boolean;
  reconciliationStatus: ReconciliationStatus;
  includeInCalculation: boolean;
  duplicateOfId?: string | null;
  duplicateGroupId?: string | null;
  duplicateScore?: number | null;
  claimRequired?: boolean;
  manualMissingValue?: number | null;
  manualLossValue?: number | null;
  reviewNotes?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  sourceFingerprint?: string | null;
  sourceChanged?: boolean;
  deliveryId?: string | null;
  deliveryDate?: string | null;
  deliveryReference?: string | null;
  deliveryValue?: number | null;
  deliveryMatchStatus?: DeliveryMatchStatus | null;
  deliveryMatchConfidence?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReconciliationAuditEntry {
  id: string;
  timestamp: string;
  user: string;
  paymentBookId: string;
  action: string;
  oldStatus: ReconciliationStatus | null;
  newStatus: ReconciliationStatus | null;
  oldIncludeInCalculation: boolean | null;
  newIncludeInCalculation: boolean | null;
  notes?: string | null;
}

export interface DuplicateCandidate {
  otherPaymentBookId: string;
  score: number;
  reasons: string[];
  strength: 'very_strong' | 'strong' | 'possible';
}

export const INCOMPLETE_RULES = {
  missingBooking: true,
  missingScan: true,
  missingSupplier: true,
  missingInvoiceNumber: true,
  missingImage: false,
  incompleteLines: true,
  missingInternalInvoice: false,
} as const;

export const DUPLICATE_SCORE = {
  supplier: 25,
  invoiceNumber: 35,
  store: 15,
  invoiceDate: 10,
  bookingValue: 10,
  scanValue: 5,
  image: 25,
} as const;

export const VALUE_MISMATCH_HIGH = 1000;
export const VALUE_MISMATCH_MEDIUM = 20;
export const DUPLICATE_SCORE_HIGH = 80;
