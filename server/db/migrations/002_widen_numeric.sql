DROP VIEW IF EXISTS v_reconciled_invoice_register;
DROP VIEW IF EXISTS v_invoice_workbench;

ALTER TABLE payment_book_source
  ALTER COLUMN booking_value TYPE NUMERIC(20, 4),
  ALTER COLUMN scan_value TYPE NUMERIC(20, 4),
  ALTER COLUMN claim_value TYPE NUMERIC(20, 4),
  ALTER COLUMN difference TYPE NUMERIC(20, 4),
  ALTER COLUMN actual_net_cost TYPE NUMERIC(20, 4),
  ALTER COLUMN actual_retail_value TYPE NUMERIC(20, 4),
  ALTER COLUMN actual_margin TYPE NUMERIC(20, 4),
  ALTER COLUMN actual_margin_percent TYPE NUMERIC(20, 4);

ALTER TABLE invoice_reconciliation
  ALTER COLUMN manual_missing_value TYPE NUMERIC(20, 4),
  ALTER COLUMN manual_loss_value TYPE NUMERIC(20, 4);

ALTER TABLE invoice_reconciliation_adjustments
  ALTER COLUMN source_value TYPE NUMERIC(20, 4),
  ALTER COLUMN adjusted_value TYPE NUMERIC(20, 4);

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
