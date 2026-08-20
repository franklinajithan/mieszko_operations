import { PaymentBookRow } from './paymentBookTypes';
import { dateIsoDay } from './paymentBookParse';
import { sourceFingerprint } from './invoiceReconciliationEngine';
import { getPool } from './db/pool';

export interface SourceSyncStats {
  rowsRead: number;
  rowsInserted: number;
  rowsUpdated: number;
  rowsUnchanged: number;
  rowsMarkedInactive: number;
  recordsRequiringReReview: number;
}

function money(value: number | null | undefined): string | null {
  if (value == null || !Number.isFinite(Number(value))) return null;
  const n = Number(value);
  if (Math.abs(n) >= 1e15) return null;
  return n.toFixed(4);
}

function intCount(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(Number(value))) return null;
  const n = Number(value);
  if (Math.abs(n - Math.round(n)) > 0.001) return null;
  const i = Math.round(n);
  if (i < 0 || i > 100000) return null;
  return i;
}

function intRow(value: number | null | undefined): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

function dateOrNull(value?: string | null): string | null {
  const iso = dateIsoDay(value);
  if (!iso || !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(iso)) return null;
  return iso;
}

export const RECONCILIATION_SOURCE_FROM = '2025-01-01';

function rowInReconciliationScope(row: PaymentBookRow): boolean {
  const invoice = dateOrNull(row.invoiceDate) || dateOrNull(row.invoiceDateOriginal);
  const paymentBook = dateOrNull(row.dateTime);
  if (invoice && invoice >= RECONCILIATION_SOURCE_FROM) return true;
  if (paymentBook && paymentBook >= RECONCILIATION_SOURCE_FROM) return true;
  return false;
}

export function rowToSource(row: PaymentBookRow) {
  return {
    source_sheet: row.sourceSheet || row.sheetName,
    source_row_number: intRow(row.sourceRowNumber || row.rowNumber),
    source_key: row.id,
    store: row.store,
    payment_book_date: dateOrNull(row.dateTime),
    invoice_date: dateOrNull(row.invoiceDate) || dateOrNull(row.invoiceDateOriginal),
    invoice_date_original: row.invoiceDateOriginal || null,
    payment_book_datetime: row.dateTime || null,
    supplier: row.supplierName || null,
    supplier_invoice_number: row.supplierInvoiceNumber || null,
    internal_invoice_number: row.internalInvoiceNumber || null,
    booking_value: money(row.bookingValue),
    scan_value: money(row.scanValue),
    claim_value: money(row.claimValue),
    difference: money(row.difference ?? null),
    match_status: row.matchStatus || null,
    scanned_by: row.scannedBy || null,
    booked_by: row.bookedBy || null,
    checked_by: row.checkedBy || null,
    lines_checked: intCount(row.linesChecked),
    invoice_lines: intCount(row.invoiceLines),
    line_check_status: row.lineCheckStatus || null,
    derived_status: row.derivedStatus || null,
    actual_net_cost: money(row.actualNetCost ?? null),
    actual_retail_value: money(row.actualRetailValue ?? null),
    actual_margin: money(row.actualNetMargin ?? null),
    actual_margin_percent: money(row.actualMarginPercent ?? null),
    dont_post: row.dontPost ?? null,
    scanning_status: row.scanningInvoiceStatus || null,
    comments: row.comments || null,
    invoice_link: row.invoiceLink || null,
    invoice_image_urls: row.invoiceImageUrls || [],
    google_source_hash: sourceFingerprint(row),
  };
}

const UPSERT_SQL = `
INSERT INTO payment_book_source (
  source_sheet, source_row_number, source_key, store, payment_book_date, invoice_date,
  invoice_date_original, payment_book_datetime, supplier, supplier_invoice_number, internal_invoice_number,
  booking_value, scan_value, claim_value, difference, match_status, scanned_by, booked_by, checked_by,
  lines_checked, invoice_lines, line_check_status, derived_status, actual_net_cost, actual_retail_value,
  actual_margin, actual_margin_percent, dont_post, scanning_status, comments, invoice_link, invoice_image_urls,
  source_active, source_deleted_at, google_source_hash, last_synced_at, updated_at
) VALUES (
  $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,
  TRUE, NULL, $33, NOW(), NOW()
)
ON CONFLICT (source_sheet, source_row_number) DO UPDATE SET
  source_key = EXCLUDED.source_key,
  store = EXCLUDED.store,
  payment_book_date = EXCLUDED.payment_book_date,
  invoice_date = EXCLUDED.invoice_date,
  invoice_date_original = EXCLUDED.invoice_date_original,
  payment_book_datetime = EXCLUDED.payment_book_datetime,
  supplier = EXCLUDED.supplier,
  supplier_invoice_number = EXCLUDED.supplier_invoice_number,
  internal_invoice_number = EXCLUDED.internal_invoice_number,
  booking_value = EXCLUDED.booking_value,
  scan_value = EXCLUDED.scan_value,
  claim_value = EXCLUDED.claim_value,
  difference = EXCLUDED.difference,
  match_status = EXCLUDED.match_status,
  scanned_by = EXCLUDED.scanned_by,
  booked_by = EXCLUDED.booked_by,
  checked_by = EXCLUDED.checked_by,
  lines_checked = EXCLUDED.lines_checked,
  invoice_lines = EXCLUDED.invoice_lines,
  line_check_status = EXCLUDED.line_check_status,
  derived_status = EXCLUDED.derived_status,
  actual_net_cost = EXCLUDED.actual_net_cost,
  actual_retail_value = EXCLUDED.actual_retail_value,
  actual_margin = EXCLUDED.actual_margin,
  actual_margin_percent = EXCLUDED.actual_margin_percent,
  dont_post = EXCLUDED.dont_post,
  scanning_status = EXCLUDED.scanning_status,
  comments = EXCLUDED.comments,
  invoice_link = EXCLUDED.invoice_link,
  invoice_image_urls = EXCLUDED.invoice_image_urls,
  source_active = TRUE,
  source_deleted_at = NULL,
  google_source_hash = EXCLUDED.google_source_hash,
  last_synced_at = NOW(),
  updated_at = NOW()
RETURNING id, (xmax = 0) AS inserted, google_source_hash
`;

export async function upsertPaymentBookSource(rows: PaymentBookRow[]): Promise<SourceSyncStats> {
  const pool = getPool();
  const scoped = rows.filter(rowInReconciliationScope);
  console.log(`[PaymentBookDb] Ignoring ${rows.length - scoped.length} rows before ${RECONCILIATION_SOURCE_FROM}; syncing ${scoped.length}`);
  const stats: SourceSyncStats = {
    rowsRead: scoped.length,
    rowsInserted: 0,
    rowsUpdated: 0,
    rowsUnchanged: 0,
    rowsMarkedInactive: 0,
    recordsRequiringReReview: 0,
  };
  const keys = scoped.map((r) => r.id);
  const existing = new Map<string, string>();
  for (let i = 0; i < keys.length; i += 500) {
    const chunk = keys.slice(i, i + 500);
    const res = await pool.query('SELECT source_key, google_source_hash FROM payment_book_source WHERE source_key = ANY($1)', [chunk]);
    for (const row of res.rows) existing.set(row.source_key, row.google_source_hash);
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let n = 0;
    for (const row of scoped) {
      const mapped = rowToSource(row);
      const prevHash = existing.get(mapped.source_key);
      let res;
      try {
        await client.query('SAVEPOINT row_upsert');
        res = await client.query(UPSERT_SQL, [
        mapped.source_sheet,
        mapped.source_row_number,
        mapped.source_key,
        mapped.store,
        mapped.payment_book_date,
        mapped.invoice_date,
        mapped.invoice_date_original,
        mapped.payment_book_datetime,
        mapped.supplier,
        mapped.supplier_invoice_number,
        mapped.internal_invoice_number,
        mapped.booking_value,
        mapped.scan_value,
        mapped.claim_value,
        mapped.difference,
        mapped.match_status,
        mapped.scanned_by,
        mapped.booked_by,
        mapped.checked_by,
        mapped.lines_checked,
        mapped.invoice_lines,
        mapped.line_check_status,
        mapped.derived_status,
        mapped.actual_net_cost,
        mapped.actual_retail_value,
        mapped.actual_margin,
        mapped.actual_margin_percent,
        mapped.dont_post,
        mapped.scanning_status,
        mapped.comments,
        mapped.invoice_link,
        mapped.invoice_image_urls,
        mapped.google_source_hash,
      ]);
        await client.query('RELEASE SAVEPOINT row_upsert');
      } catch (err) {
        await client.query('ROLLBACK TO SAVEPOINT row_upsert');
        console.warn('[PaymentBookDb] skip row', mapped.source_key, err instanceof Error ? err.message : err);
        n += 1;
        if (n % 1000 === 0) {
          await client.query('COMMIT');
          await client.query('BEGIN');
        }
        continue;
      }
      if (res.rows[0]?.inserted) stats.rowsInserted += 1;
      else if (prevHash === mapped.google_source_hash) stats.rowsUnchanged += 1;
      else stats.rowsUpdated += 1;
      n += 1;
      if (n % 1000 === 0) {
        await client.query('COMMIT');
        await client.query('BEGIN');
      }
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  if (keys.length) {
    const inactive = await pool.query(
      `UPDATE payment_book_source SET source_active = FALSE, source_deleted_at = COALESCE(source_deleted_at, NOW()), updated_at = NOW()
       WHERE source_active = TRUE
         AND NOT (source_key = ANY($1))
         AND (invoice_date >= $2::date OR payment_book_date >= $2::date)
       RETURNING id`,
      [keys, RECONCILIATION_SOURCE_FROM]
    );
    stats.rowsMarkedInactive = inactive.rowCount || 0;
  }

  await pool.query(`
    INSERT INTO invoice_reconciliation (payment_book_source_id, status, include_in_calculation)
    SELECT s.id, 'UNREVIEWED', TRUE
    FROM payment_book_source s
    LEFT JOIN invoice_reconciliation r ON r.payment_book_source_id = s.id
    WHERE r.id IS NULL
  `);

  const rereview = await pool.query(`
    UPDATE invoice_reconciliation r
    SET source_changed_after_review = TRUE,
        status = 'RE_REVIEW_REQUIRED',
        updated_at = NOW()
    FROM payment_book_source s
    WHERE r.payment_book_source_id = s.id
      AND r.reviewed_at IS NOT NULL
      AND r.source_hash_at_review IS NOT NULL
      AND r.source_hash_at_review IS DISTINCT FROM s.google_source_hash
      AND r.status IS DISTINCT FROM 'RE_REVIEW_REQUIRED'
    RETURNING r.id
  `);
  stats.recordsRequiringReReview = rereview.rowCount || 0;

  await pool.query(`
    UPDATE invoice_reconciliation r
    SET status = 'INCOMPLETE', updated_at = NOW()
    FROM payment_book_source s
    WHERE r.payment_book_source_id = s.id
      AND r.reviewed_at IS NULL
      AND r.status = 'UNREVIEWED'
      AND (
        s.booking_value IS NULL OR s.scan_value IS NULL OR COALESCE(s.supplier, '') = '' OR COALESCE(s.supplier_invoice_number, '') = ''
        OR (s.invoice_lines IS NOT NULL AND s.lines_checked IS NOT NULL AND s.lines_checked <> s.invoice_lines)
      )
  `);

  await pool.query(`
    UPDATE invoice_reconciliation r
    SET status = 'CLAIM_REQUIRED', updated_at = NOW()
    FROM payment_book_source s
    WHERE r.payment_book_source_id = s.id
      AND r.reviewed_at IS NULL
      AND r.status IN ('UNREVIEWED', 'INCOMPLETE')
      AND COALESCE(s.claim_value, 0) > 0
  `);

  return stats;
}
