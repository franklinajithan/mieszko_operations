CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS payment_book_source (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_sheet TEXT NOT NULL,
  source_row_number INTEGER NOT NULL,
  source_key TEXT NOT NULL UNIQUE,
  store TEXT NOT NULL,
  payment_book_date DATE,
  invoice_date DATE,
  invoice_date_original TEXT,
  payment_book_datetime TEXT,
  supplier TEXT,
  supplier_invoice_number TEXT,
  internal_invoice_number TEXT,
  booking_value NUMERIC(14, 4),
  scan_value NUMERIC(14, 4),
  claim_value NUMERIC(14, 4),
  difference NUMERIC(14, 4),
  match_status TEXT,
  scanned_by TEXT,
  booked_by TEXT,
  checked_by TEXT,
  lines_checked INTEGER,
  invoice_lines INTEGER,
  line_check_status TEXT,
  derived_status TEXT,
  actual_net_cost NUMERIC(14, 4),
  actual_retail_value NUMERIC(14, 4),
  actual_margin NUMERIC(14, 4),
  actual_margin_percent NUMERIC(14, 4),
  dont_post BOOLEAN,
  scanning_status TEXT,
  comments TEXT,
  invoice_link TEXT,
  invoice_image_urls TEXT[] NOT NULL DEFAULT '{}',
  source_active BOOLEAN NOT NULL DEFAULT TRUE,
  source_deleted_at TIMESTAMPTZ,
  google_source_hash TEXT NOT NULL,
  last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_sheet, source_row_number)
);

CREATE TABLE IF NOT EXISTS invoice_reconciliation (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_book_source_id UUID NOT NULL UNIQUE REFERENCES payment_book_source(id),
  status TEXT NOT NULL DEFAULT 'UNREVIEWED',
  include_in_calculation BOOLEAN NOT NULL DEFAULT TRUE,
  duplicate_of_reconciliation_id UUID REFERENCES invoice_reconciliation(id),
  possible_duplicate_score NUMERIC(8, 2),
  manual_missing_value NUMERIC(14, 4),
  manual_loss_value NUMERIC(14, 4),
  review_notes TEXT,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  source_hash_at_review TEXT,
  source_changed_after_review BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoice_reconciliation_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reconciliation_id UUID NOT NULL REFERENCES invoice_reconciliation(id) ON DELETE CASCADE,
  field_name TEXT NOT NULL,
  source_value NUMERIC(14, 4),
  adjusted_value NUMERIC(14, 4) NOT NULL,
  reason TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoice_duplicate_candidates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_record_a UUID NOT NULL REFERENCES payment_book_source(id) ON DELETE CASCADE,
  source_record_b UUID NOT NULL REFERENCES payment_book_source(id) ON DELETE CASCADE,
  score INTEGER NOT NULL,
  matched_fields TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  UNIQUE (source_record_a, source_record_b),
  CHECK (source_record_a < source_record_b)
);

CREATE TABLE IF NOT EXISTS invoice_reconciliation_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor TEXT NOT NULL,
  payment_book_source_id UUID REFERENCES payment_book_source(id),
  reconciliation_id UUID REFERENCES invoice_reconciliation(id),
  action TEXT NOT NULL,
  field_name TEXT,
  old_value TEXT,
  new_value TEXT,
  reason TEXT
);

CREATE TABLE IF NOT EXISTS payment_book_sync_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  success BOOLEAN NOT NULL DEFAULT FALSE,
  rows_read INTEGER NOT NULL DEFAULT 0,
  rows_inserted INTEGER NOT NULL DEFAULT 0,
  rows_updated INTEGER NOT NULL DEFAULT 0,
  rows_unchanged INTEGER NOT NULL DEFAULT 0,
  rows_marked_inactive INTEGER NOT NULL DEFAULT 0,
  records_requiring_re_review INTEGER NOT NULL DEFAULT 0,
  error_message TEXT
);

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pbs_store ON payment_book_source (store);
CREATE INDEX IF NOT EXISTS idx_pbs_supplier ON payment_book_source (lower(supplier));
CREATE INDEX IF NOT EXISTS idx_pbs_invoice_date ON payment_book_source (invoice_date);
CREATE INDEX IF NOT EXISTS idx_pbs_payment_book_date ON payment_book_source (payment_book_date);
CREATE INDEX IF NOT EXISTS idx_pbs_supplier_invoice_number ON payment_book_source (supplier_invoice_number);
CREATE INDEX IF NOT EXISTS idx_pbs_source_active ON payment_book_source (source_active);
CREATE INDEX IF NOT EXISTS supplier_invoice_lookup ON payment_book_source (store, supplier, supplier_invoice_number);
CREATE INDEX IF NOT EXISTS supplier_date_lookup ON payment_book_source (store, supplier, invoice_date);
CREATE INDEX IF NOT EXISTS idx_ir_status ON invoice_reconciliation (status);
CREATE INDEX IF NOT EXISTS idx_ir_include ON invoice_reconciliation (include_in_calculation);
CREATE INDEX IF NOT EXISTS idx_ir_reviewed_at ON invoice_reconciliation (reviewed_at);
CREATE INDEX IF NOT EXISTS idx_dup_pending ON invoice_duplicate_candidates (status);
CREATE INDEX IF NOT EXISTS idx_adj_recon ON invoice_reconciliation_adjustments (reconciliation_id, field_name, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_recon ON invoice_reconciliation_audit (reconciliation_id, created_at DESC);

CREATE OR REPLACE VIEW v_invoice_workbench AS
SELECT
  s.id AS source_id,
  s.source_key,
  s.source_sheet,
  s.source_row_number,
  s.store,
  s.payment_book_date,
  s.invoice_date,
  s.invoice_date_original,
  s.payment_book_datetime,
  s.supplier,
  s.supplier_invoice_number,
  s.internal_invoice_number,
  s.booking_value,
  s.scan_value,
  s.claim_value,
  s.difference,
  s.match_status,
  s.scanned_by,
  s.booked_by,
  s.checked_by,
  s.lines_checked,
  s.invoice_lines,
  s.line_check_status,
  s.derived_status,
  s.dont_post,
  s.scanning_status,
  s.comments,
  s.invoice_link,
  s.invoice_image_urls,
  s.source_active,
  s.google_source_hash,
  s.last_synced_at,
  r.id AS reconciliation_id,
  r.status,
  r.include_in_calculation,
  r.duplicate_of_reconciliation_id,
  r.possible_duplicate_score,
  r.manual_missing_value,
  r.manual_loss_value,
  r.review_notes,
  r.reviewed_by,
  r.reviewed_at,
  r.source_hash_at_review,
  r.source_changed_after_review,
  ba.adjusted_value AS adjusted_booking_value,
  ba.source_value AS booking_adjustment_source,
  ba.reason AS booking_adjustment_reason,
  sa.adjusted_value AS adjusted_scan_value,
  sa.reason AS scan_adjustment_reason,
  COALESCE(ba.adjusted_value, s.booking_value) AS effective_booking_value,
  COALESCE(sa.adjusted_value, s.scan_value) AS effective_scan_value
FROM payment_book_source s
JOIN invoice_reconciliation r ON r.payment_book_source_id = s.id
LEFT JOIN LATERAL (
  SELECT adjusted_value, source_value, reason
  FROM invoice_reconciliation_adjustments
  WHERE reconciliation_id = r.id AND field_name = 'booking_value'
  ORDER BY created_at DESC
  LIMIT 1
) ba ON TRUE
LEFT JOIN LATERAL (
  SELECT adjusted_value, reason
  FROM invoice_reconciliation_adjustments
  WHERE reconciliation_id = r.id AND field_name = 'scan_value'
  ORDER BY created_at DESC
  LIMIT 1
) sa ON TRUE;

CREATE OR REPLACE VIEW v_reconciled_invoice_register AS
SELECT *
FROM v_invoice_workbench
WHERE include_in_calculation = TRUE
  AND status NOT IN ('DUPLICATE', 'IGNORED');
