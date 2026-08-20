-- Invoice Exception Inbox + three-way matching (Phase 1)
-- Google Sheets remains read-only source. No write-back.

CREATE TABLE IF NOT EXISTS delivery_source (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_system TEXT NOT NULL DEFAULT 'IMPORT',
  source_reference TEXT,
  store TEXT NOT NULL,
  supplier TEXT,
  delivery_date DATE,
  delivery_reference TEXT,
  purchase_order_reference TEXT,
  delivery_value NUMERIC(20, 4),
  currency TEXT NOT NULL DEFAULT 'GBP',
  product_count INTEGER,
  total_quantity NUMERIC(20, 4),
  source_file TEXT,
  source_row INTEGER,
  source_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delivery_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id UUID NOT NULL REFERENCES delivery_source(id) ON DELETE CASCADE,
  product_code TEXT,
  barcode TEXT,
  description TEXT,
  quantity NUMERIC(20, 4),
  unit TEXT,
  unit_price NUMERIC(20, 4),
  line_value NUMERIC(20, 4),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoice_delivery_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id UUID NOT NULL REFERENCES delivery_source(id) ON DELETE CASCADE,
  reconciliation_id UUID NOT NULL REFERENCES invoice_reconciliation(id) ON DELETE CASCADE,
  match_status TEXT NOT NULL DEFAULT 'POSSIBLE_MATCH',
  match_confidence NUMERIC(8, 2) NOT NULL DEFAULT 0,
  store_match BOOLEAN NOT NULL DEFAULT FALSE,
  supplier_match BOOLEAN NOT NULL DEFAULT FALSE,
  date_match BOOLEAN NOT NULL DEFAULT FALSE,
  value_match BOOLEAN NOT NULL DEFAULT FALSE,
  reference_match BOOLEAN NOT NULL DEFAULT FALSE,
  date_difference_days INTEGER,
  value_difference NUMERIC(20, 4),
  matched_by TEXT,
  matched_at TIMESTAMPTZ,
  match_method TEXT NOT NULL DEFAULT 'AUTO',
  score_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  unmatch_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (delivery_id, reconciliation_id)
);

CREATE TABLE IF NOT EXISTS invoice_exceptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exception_key TEXT NOT NULL UNIQUE,
  exception_type TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'MEDIUM',
  store TEXT,
  supplier TEXT,
  delivery_id UUID REFERENCES delivery_source(id) ON DELETE SET NULL,
  reconciliation_id UUID REFERENCES invoice_reconciliation(id) ON DELETE SET NULL,
  payment_book_source_id UUID REFERENCES payment_book_source(id) ON DELETE SET NULL,
  duplicate_candidate_id UUID REFERENCES invoice_duplicate_candidates(id) ON DELETE SET NULL,
  claim_id TEXT,
  title TEXT NOT NULL,
  description TEXT,
  financial_impact NUMERIC(20, 4),
  status TEXT NOT NULL DEFAULT 'OPEN',
  assigned_to TEXT,
  assigned_at TIMESTAMPTZ,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  due_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  resolution TEXT,
  resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS supplier_reconciliation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier TEXT NOT NULL UNIQUE,
  grace_period_days INTEGER NOT NULL DEFAULT 2,
  late_after_days INTEGER NOT NULL DEFAULT 3,
  missing_after_days INTEGER NOT NULL DEFAULT 7,
  date_tolerance_days INTEGER NOT NULL DEFAULT 3,
  value_tolerance NUMERIC(20, 4) NOT NULL DEFAULT 0.02,
  auto_match_threshold INTEGER NOT NULL DEFAULT 90,
  possible_match_threshold INTEGER NOT NULL DEFAULT 70,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS matching_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO matching_config (key, value) VALUES
  ('value_tolerance', '0.02'),
  ('date_tolerance_days', '3'),
  ('grace_period_days', '2'),
  ('late_after_days', '3'),
  ('missing_after_days', '7'),
  ('auto_match_threshold', '90'),
  ('possible_match_threshold', '70'),
  ('critical_amount', '1000'),
  ('high_amount', '500'),
  ('medium_amount', '250')
ON CONFLICT (key) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_delivery_store_supplier_date
  ON delivery_source (store, supplier, delivery_date);
CREATE INDEX IF NOT EXISTS idx_delivery_active ON delivery_source (source_active);
CREATE INDEX IF NOT EXISTS idx_delivery_items_delivery ON delivery_items (delivery_id);
CREATE INDEX IF NOT EXISTS idx_idm_status ON invoice_delivery_matches (match_status);
CREATE INDEX IF NOT EXISTS idx_idm_delivery ON invoice_delivery_matches (delivery_id);
CREATE INDEX IF NOT EXISTS idx_idm_recon ON invoice_delivery_matches (reconciliation_id);
CREATE INDEX IF NOT EXISTS idx_exceptions_status_priority ON invoice_exceptions (status, priority);
CREATE INDEX IF NOT EXISTS idx_exceptions_store_supplier ON invoice_exceptions (store, supplier);
CREATE INDEX IF NOT EXISTS idx_exceptions_type ON invoice_exceptions (exception_type);
CREATE INDEX IF NOT EXISTS idx_exceptions_assigned ON invoice_exceptions (assigned_to);
CREATE INDEX IF NOT EXISTS idx_exceptions_opened ON invoice_exceptions (opened_at DESC);
