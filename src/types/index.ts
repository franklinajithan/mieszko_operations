export type StoreStatus = 'ACTIVE' | 'INACTIVE';

export interface Store {
  id: string;
  storeCode: string;
  storeName: string;
  paymentBookTab?: string | null;
  companyName: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  postcode: string;
  country: string;
  telephone: string;
  email: string;
  managerName: string;
  managerEmail: string;
  status: StoreStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Supplier {
  id: string;
  supplierCode: string;
  supplierName: string;
  contactName: string;
  email: string;
  claimEmail: string;
  accountsEmail: string;
  phone: string;
  address: string;
  paymentTerms: string;
  notes?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type TaskStatus = 
  | 'NEW'
  | 'IN_PROGRESS'
  | 'WAITING_APPROVAL'
  | 'WAITING_INFORMATION'
  | 'SCHEDULED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'FAILED';

export interface TaskComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface TaskChecklistItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface Task {
  id: string;
  taskNumber: string;
  title: string;
  description: string;
  taskType: string;
  storeId?: string;
  supplierId?: string;
  assignedTo: string;
  createdBy: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string;
  dueTime?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
  attachmentIds?: string[];
  comments?: TaskComment[];
  checklist?: TaskChecklistItem[];
}

export type PromotionType = 'WEEKLY' | 'SEASONAL' | 'CLEARANCE' | 'MULTI_BUY';
export type LeafletTheme =
  | 'DEFAULT'
  | 'CHRISTMAS'
  | 'EASTER'
  | 'WINTER'
  | 'SUMMER'
  | 'DONUT_DAY'
  | 'HIT_PROMO'
  | 'HALLOWEEN'
  | 'VALENTINES'
  | 'BLACK_FRIDAY'
  | 'NEW_YEAR';
export type PromotionStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'ACTIVE'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'APPROVED'
  | 'ARCHIVED';

export interface PromotionItem {
  id: string;
  itemCode: string;
  barcode: string;
  productName: string;
  brand: string;
  size: string;
  /** Unit label on price ribbon, e.g. EACH */
  unit?: string;
  /** Weight / pack size display, e.g. 275G */
  weight?: string;
  /** Product photo URL or data URL; typically matched as {barcode}.webp */
  imageUrl?: string;
  normalPrice: number;
  promotionPrice: number;
  discountAmount: number;
  discountPercentage: number;
  startDate: string;
  endDate: string;
  /** When true, label shows "Until further notice" instead of an end date */
  untilFurtherNotice?: boolean;
  labelQuantity: number;
  storeIds: string[];
  /** Optional campaign name used when importing / creating multiple promotions at once */
  campaignName?: string;
  productId?: string;
  vatRate?: number;
  costPrice?: number;
  sortOrder?: number;
  startDateOverride?: string;
  endDateOverride?: string;
  leafletTheme?: LeafletTheme;
}

export interface Promotion {
  id: string;
  promotionName: string;
  promotionType: PromotionType;
  startDate: string;
  endDate: string;
  /** Campaign-level open-ended period */
  untilFurtherNotice?: boolean;
  status: PromotionStatus;
  stores: string[]; // store codes or IDs
  createdBy: string;
  approvedBy?: string;
  createdAt: string;
  updatedAt?: string;
  notes?: string;
  /** When true, date-based Scheduled/Active/Expired applies instead of Draft */
  published?: boolean;
  leafletTheme?: LeafletTheme;
  items: PromotionItem[];
}

export interface DeliProduct {
  id: string;
  itemCode: string;
  PLU: string;
  barcode: string;
  productName: string;
  brand: string;
  category: string;
  pricePerKg: number;
  countryOfOrigin: string;
  ingredients: string;
  allergens: string[];
  storageInstructions: string;
  shelfLife: string;
  useByRules: string;
  supplierId?: string;
  active: boolean;
}

export interface DeliLabel {
  id: string;
  storeId: string;
  productId: string;
  productName: string;
  weight: number;
  pricePerKg: number;
  totalPrice: number;
  packedDate: string;
  useByDate: string;
  generatedAt: string;
  generatedBy: string;
  pdfUrl?: string;
}

export interface WastageStoreResult {
  storeId: string;
  storeName: string;
  sales: number;
  wastage: number;
  wastagePercent: number;
  rtcRetail: number;
  rtcChangedRetail: number;
  rtcDifference: number;
  deliSales: number;
  freshFoodSales: number;
  rank: number;
  prevWeekWastagePercent?: number;
}

export interface WastageReport {
  id: string;
  week: string; // e.g. "03/08/2026 - 09/08/2026"
  year: number;
  totalSales: number;
  totalWastage: number;
  wastagePercent: number;
  rtcTotal: number;
  deliSales: number;
  freshFoodSales: number;
  freshMeatSales: number;
  deliCounterSales: number;
  processedAt: string;
  processedBy: string;
  storeResults: WastageStoreResult[];
}

export type InvoiceStatus = 
  | 'UPLOADED'
  | 'PROCESSING'
  | 'REVIEW_REQUIRED'
  | 'APPROVED'
  | 'BOOKED'
  | 'CLAIM_REQUIRED'
  | 'COMPLETED';

export type PaymentBookStatus =
  | 'RECEIVED'
  | 'BOOKED'
  | 'SCANNING_REQUIRED'
  | 'SCANNED'
  | 'VALUE_MISMATCH'
  | 'CHECKING'
  | 'CLAIM_REQUIRED'
  | 'CLAIM_SENT'
  | 'CREDIT_PENDING'
  | 'VERIFIED'
  | 'ON_HOLD'
  | 'READY_TO_POST'
  | 'POSTED'
  | 'PAID';

export type HoldReason =
  | 'CLAIM_PENDING'
  | 'INVOICE_VALUE_INCORRECT'
  | 'MISSING_GOODS'
  | 'COST_DIFFERENCE'
  | 'DUPLICATE_INVOICE'
  | 'SUPPLIER_DISPUTE'
  | 'AWAITING_MANAGER_APPROVAL'
  | 'MISSING_DELIVERY'
  | 'MISSING_DOCUMENT'
  | 'OTHER';

export type InvoiceExceptionType =
  | 'BOOKING_DIFFERENCE'
  | 'SCAN_DIFFERENCE'
  | 'QUANTITY_DIFFERENCE'
  | 'COST_DIFFERENCE'
  | 'RETAIL_DIFFERENCE'
  | 'VAT_DIFFERENCE'
  | 'MISSING_PRODUCT'
  | 'MISSING_DELIVERY'
  | 'DUPLICATE_INVOICE'
  | 'LOW_MARGIN'
  | 'CLAIM_PENDING'
  | 'CREDIT_PENDING';

export interface InvoiceActivity {
  id: string;
  at: string;
  user: string;
  action: string;
  comment?: string;
}

export interface InvoiceAttachment {
  id: string;
  kind: 'ORIGINAL' | 'SCAN' | 'DELIVERY_NOTE' | 'CLAIM' | 'CLAIM_EVIDENCE' | 'CREDIT_NOTE' | 'SUPPLIER_EMAIL' | 'OTHER';
  name: string;
  url: string;
  uploadedAt: string;
}

export interface MarginRule {
  id: string;
  name: string;
  supplierId?: string;
  storeId?: string;
  department?: string;
  category?: string;
  goodMin: number;
  reviewMin: number;
}

export interface InvoiceItem {
  id: string;
  itemCode: string;
  supplierCode: string;
  barcode: string;
  description: string;
  quantity: number;
  caseSize: number;
  unitCost: number;
  netAmount: number;
  vatRate: number;
  vatAmount: number;
  grossAmount: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  supplierId: string;
  storeId: string;
  invoiceDate: string;
  deliveryDate: string;
  purchaseOrder: string;
  netAmount: number;
  vatAmount: number;
  grossAmount: number;
  currency: string;
  status: InvoiceStatus;
  uploadedFile?: string;
  items: InvoiceItem[];
  createdAt: string;
  createdBy: string;
  /** Payment book / invoice control fields */
  internalInvoiceNumber?: string;
  bookingValue?: number;
  scanValue?: number;
  supplierInvoiceValue?: number;
  scannedBy?: string;
  scannedAt?: string;
  bookedBy?: string;
  bookedAt?: string;
  checkedBy?: string;
  checkedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  invoiceLineCount?: number;
  linesScanned?: number;
  linesChecked?: number;
  actualNetCost?: number;
  actualRetailValue?: number;
  dontPost?: boolean;
  holdReason?: HoldReason;
  paymentBookStatus?: PaymentBookStatus;
  scanningInvoiceStatus?: string;
  comments?: string;
  documentLink?: string;
  creditIssue?: string;
  duplicateConfirmed?: boolean;
  activity?: InvoiceActivity[];
  attachments?: InvoiceAttachment[];
}

export type DiscrepancyType = 
  | 'MISSING_ITEM'
  | 'WRONG_QUANTITY'
  | 'SHORT_DELIVERY'
  | 'WRONG_COST'
  | 'INCORRECT_VAT'
  | 'UNKNOWN_PRODUCT'
  | 'TOTAL_MISMATCH';

export interface InvoiceDiscrepancy {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  supplierId: string;
  storeId: string;
  type: DiscrepancyType;
  discrepancyType?: string;
  description: string;
  amount: number;
  itemCode?: string;
  expectedQty?: number;
  deliveredQty?: number;
  status: 'OPEN' | 'RESOLVED' | 'CLAIM_CREATED';
  claimId?: string;
  createdAt: string;
}

export type ClaimType = 
  | 'MISSING_ITEM'
  | 'SHORT_DELIVERY'
  | 'DAMAGED_ITEM'
  | 'POOR_QUALITY'
  | 'WRONG_PRODUCT'
  | 'WRONG_PRICE'
  | 'EXPIRED_PRODUCT'
  | 'INVOICE_DIFFERENCE'
  | 'OTHER';

export type ClaimStatus = 
  | 'DRAFT'
  | 'WAITING_APPROVAL'
  | 'APPROVED'
  | 'SENT'
  | 'ACKNOWLEDGED'
  | 'CREDIT_RECEIVED'
  | 'REJECTED'
  | 'CLOSED';

export interface ClaimItem {
  id: string;
  itemCode: string;
  supplierCode: string;
  barcode: string;
  description: string;
  orderedQty: number;
  deliveredQty: number;
  receivedQty: number;
  missingQty: number;
  unitCost: number;
  grossValue: number;
  claimQuantity: number;
  claimValue: number;
  reason: string;
  notes?: string;
  photos?: string[];
  unit?: string;
  selected?: boolean;
}

export interface Claim {
  id: string;
  claimNumber: string;
  supplierId: string;
  storeId: string;
  invoiceId?: string;
  invoiceNumber: string;
  invoiceDate: string;
  deliveryDate: string;
  claimDate: string;
  claimType: ClaimType;
  status: ClaimStatus;
  description: string;
  createdBy: string;
  approvedBy?: string;
  sentDate?: string;
  items: ClaimItem[];
  totalClaimValue: number;
  pdfUrl?: string;
  attachments?: string[];
}

export type ProductStatus = 
  | 'DRAFT'
  | 'BUYER_REVIEW'
  | 'PRICE_REVIEW'
  | 'BARCODE_REVIEW'
  | 'WAITING_APPROVAL'
  | 'APPROVED'
  | 'ACTIVE'
  | 'REJECTED'
  | 'ARCHIVED';

export interface Product {
  id: string;
  itemCode: string;
  supplierId: string;
  supplierProductCode: string;
  productName: string;
  brand: string;
  category: string;
  department: string;
  countryOfOrigin: string;
  itemSize: string;
  unitMeasure: string;
  caseSize: number;
  innerEan: string;
  outerEan: string;
  costPrice: number;
  vatRate: number;
  vatAmount: number;
  costIncVat: number;
  retailPrice: number;
  marginAmount: number;
  marginPercent: number;
  recommendedRetail: number;
  ingredients?: string;
  allergens?: string;
  storage?: string;
  image?: string;
  notes?: string;
  status: ProductStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmailTemplate {
  id: string;
  name: string;
  code: string;
  subject: string;
  bodyHtml: string;
  variables: string[];
  createdBy: string;
  updatedAt: string;
}

export interface EmailContact {
  id: string;
  name: string;
  email: string;
  category: 'Stores' | 'Suppliers' | 'Managers' | 'Head Office' | 'Accounts' | 'Other';
  phone?: string;
  company?: string;
  notes?: string;
}

export interface EmailGroup {
  id: string;
  name: string;
  description: string;
  memberEmails: string[];
}

export type EmailLogStatus = 'DRAFT' | 'QUEUED' | 'SENDING' | 'SENT' | 'FAILED';

export interface EmailLog {
  id: string;
  subject: string;
  from: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  bodyHtml: string;
  attachmentMetadata?: { name: string; size?: number }[];
  relatedEntityType?: string;
  relatedEntityId?: string;
  sentBy: string;
  sentAt: string;
  status: EmailLogStatus;
  errorMessage?: string;
}

export interface AutomationRule {
  id: string;
  name: string;
  ruleName?: string;
  description: string;
  triggerWhen: string;
  eventType?: string;
  ifConditions: string;
  thenActions: string;
  actions?: string;
  enabled: boolean;
  autoSend: boolean;
  lastRunAt?: string;
  lastTriggeredAt?: string;
  runCount: number;
}

export interface AutomationRun {
  id: string;
  ruleId: string;
  ruleName: string;
  triggerEvent: string;
  status: 'SUCCESS' | 'FAILED' | 'SKIPPED';
  executedAt: string;
  details: string;
  error?: string;
}

export type NotificationType = 
  | 'URGENT'
  | 'OVERDUE'
  | 'WAITING_APPROVAL'
  | 'AUTOMATION_FAILED'
  | 'INVOICE_DIFFERENCE'
  | 'EMAIL_FAILED'
  | 'CLAIM_RESPONSE_REQUIRED'
  | 'INFO';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  recipientId?: string;
  isRead: boolean;
  link?: string;
  createdAt: string;
  storeCode?: string;
  supplierCode?: string;
  owner?: string;
  requiredAction?: string;
}

export interface AuditLogEntry {
  id: string;
  user: string;
  action: string;
  entityType: string;
  entityId: string;
  oldValue?: string;
  newValue?: string;
  date: string;
  timestamp?: string;
  module?: string;
  details?: string;
  status?: string;
  ipAddress?: string;
}

export type AuditLog = AuditLogEntry;

export type UserRole = 
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'HEAD_OFFICE'
  | 'BUYER'
  | 'ACCOUNTS'
  | 'STORE_MANAGER'
  | 'USER'
  | 'VIEWER';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  storeId?: string;
  status: 'ACTIVE' | 'INACTIVE';
  lastLogin?: string;
  createdAt: string;
}

export interface MicrosoftConnectionStatus {
  connected: boolean;
  configured: boolean;
  userEmail?: string;
  displayName?: string;
  connectedAt?: string;
  expiresAt?: string;
  scopes?: string[];
  message?: string;
  configDetails?: {
    clientIdSet: boolean;
    clientSecretSet: boolean;
    tenantId: string;
    redirectUri: string;
  };
}
