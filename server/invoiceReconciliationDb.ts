import { getPool } from './db/pool';
import { duplicateScore } from './invoiceReconciliationEngine';
import { PaymentBookRow } from './paymentBookTypes';
import type { ReconciliationStatus } from './invoiceReconciliationTypes';

function n(v: unknown): number | null {
  if (v == null || v === '') return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
}

function pgDay(value: unknown): string | null {
  if (value == null || value === '') return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, '0');
    const d = String(value.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const text = String(value);
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : text.slice(0, 10);
}

function sourceFromDb(row: Record<string, unknown>): PaymentBookRow {
  return {
    id: String(row.source_key),
    businessKey: `${row.store}|${row.supplier}|${row.supplier_invoice_number}|`,
    sheetName: String(row.source_sheet),
    store: String(row.store),
    rowNumber: Number(row.source_row_number),
    dateTime: row.payment_book_datetime ? String(row.payment_book_datetime) : pgDay(row.payment_book_date),
    supplierName: row.supplier ? String(row.supplier) : null,
    supplierInvoiceNumber: row.supplier_invoice_number ? String(row.supplier_invoice_number) : null,
    invoiceDate: pgDay(row.invoice_date),
    invoiceDateOriginal: row.invoice_date_original ? String(row.invoice_date_original) : null,
    internalInvoiceNumber: row.internal_invoice_number ? String(row.internal_invoice_number) : null,
    bookingValue: n(row.booking_value),
    scanValue: n(row.scan_value),
    claimValue: n(row.claim_value),
    difference: n(row.difference),
    matchStatus: (row.match_status as PaymentBookRow['matchStatus']) || undefined,
    scannedBy: row.scanned_by ? String(row.scanned_by) : null,
    bookedBy: row.booked_by ? String(row.booked_by) : null,
    checkedBy: row.checked_by ? String(row.checked_by) : null,
    linesChecked: row.lines_checked != null ? Number(row.lines_checked) : null,
    invoiceLines: row.invoice_lines != null ? Number(row.invoice_lines) : null,
    lineCheckStatus: row.line_check_status ? String(row.line_check_status) : undefined,
    derivedStatus: row.derived_status ? String(row.derived_status) : undefined,
    comments: row.comments ? String(row.comments) : null,
    invoiceLink: row.invoice_link ? String(row.invoice_link) : null,
    invoiceImageUrls: Array.isArray(row.invoice_image_urls) ? (row.invoice_image_urls as string[]) : [],
    sourceSheet: String(row.source_sheet),
    sourceRowNumber: Number(row.source_row_number),
    sourceStore: String(row.store),
    sourceLastSyncedAt: row.last_synced_at ? String(row.last_synced_at) : new Date().toISOString(),
    sourceActive: row.source_active !== false,
    syncSource: 'google_sheets',
  };
}

export async function scanDuplicateCandidates(): Promise<number> {
  const pool = getPool();
  const groups = await pool.query(`
    SELECT array_agg(id::text) AS ids
    FROM payment_book_source
    WHERE source_active = TRUE AND COALESCE(supplier_invoice_number, '') <> ''
    GROUP BY lower(trim(supplier)), lower(trim(supplier_invoice_number))
    HAVING count(*) > 1
  `);
  let written = 0;
  for (const g of groups.rows) {
    const ids: string[] = g.ids || [];
    if (ids.length < 2 || ids.length > 40) continue;
    const rows = await pool.query(`SELECT * FROM payment_book_source WHERE id = ANY($1::uuid[])`, [ids]);
    const mapped = rows.rows.map((r) => ({ id: r.id as string, row: sourceFromDb(r) }));
    for (let i = 0; i < mapped.length; i++) {
      for (let j = i + 1; j < mapped.length; j++) {
        const a = mapped[i];
        const b = mapped[j];
        const { score, reasons } = duplicateScore(a.row, b.row);
        if (score < 45 || reasons.length < 2) continue;
        const [left, right] = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
        await pool.query(
          `INSERT INTO invoice_duplicate_candidates (source_record_a, source_record_b, score, matched_fields, status)
           VALUES ($1,$2,$3,$4,'PENDING')
           ON CONFLICT (source_record_a, source_record_b) DO UPDATE SET
             score = EXCLUDED.score,
             matched_fields = EXCLUDED.matched_fields
           WHERE invoice_duplicate_candidates.status = 'PENDING'`,
          [left, right, score, reasons]
        );
        written += 1;
      }
    }
  }

  await pool.query(`
    UPDATE invoice_reconciliation r
    SET status = 'POSSIBLE_DUPLICATE',
        possible_duplicate_score = d.score,
        updated_at = NOW()
    FROM (
      SELECT s.id AS source_id, MAX(c.score) AS score
      FROM invoice_duplicate_candidates c
      JOIN payment_book_source s ON s.id IN (c.source_record_a, c.source_record_b)
      WHERE c.status = 'PENDING'
      GROUP BY s.id
    ) d
    WHERE r.payment_book_source_id = d.source_id
      AND r.reviewed_at IS NULL
      AND r.status IN ('UNREVIEWED', 'INCOMPLETE', 'CLAIM_REQUIRED', 'POSSIBLE_DUPLICATE')
      AND d.score >= 60
  `);
  return written;
}

export interface ListQuery {
  view?: string;
  store?: string;
  supplier?: string;
  invoiceStart?: string;
  invoiceEnd?: string;
  pbStart?: string;
  pbEnd?: string;
  status?: string;
  duplicate?: string;
  claim?: string;
  image?: string;
  search?: string;
  sort?: string;
  dir?: string;
  page?: number;
  pageSize?: number;
  registerOnly?: boolean;
}

function listWhere(q: ListQuery) {
  const where: string[] = ['w.source_active = TRUE'];
  const params: unknown[] = [];
  const p = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };
  if (q.store) where.push(`lower(w.store) = lower(${p(q.store)})`);
  if (q.supplier) where.push(`lower(coalesce(w.supplier,'')) LIKE lower(${p('%' + q.supplier + '%')})`);
  const invoiceParts: string[] = [];
  if (q.invoiceStart) invoiceParts.push(`w.invoice_date >= ${p(q.invoiceStart)}::date`);
  if (q.invoiceEnd) invoiceParts.push(`w.invoice_date <= ${p(q.invoiceEnd)}::date`);
  const pbParts: string[] = [];
  if (q.pbStart) pbParts.push(`w.payment_book_date >= ${p(q.pbStart)}::date`);
  if (q.pbEnd) pbParts.push(`w.payment_book_date <= ${p(q.pbEnd)}::date`);
  if (invoiceParts.length && pbParts.length) {
    where.push(
      `((w.invoice_date IS NOT NULL AND ${invoiceParts.join(' AND ')}) OR (w.payment_book_date IS NOT NULL AND ${pbParts.join(' AND ')}))`
    );
  } else if (invoiceParts.length) {
    where.push(invoiceParts.join(' AND '));
  } else if (pbParts.length) {
    where.push(pbParts.join(' AND '));
  }
  if (q.status) where.push(`w.status = ${p(q.status)}`);
  if (q.duplicate === 'possible') where.push(`w.status = 'POSSIBLE_DUPLICATE'`);
  if (q.duplicate === 'confirmed') where.push(`w.status = 'DUPLICATE'`);
  if (q.claim === 'claim') where.push(`coalesce(w.claim_value,0) > 0`);
  if (q.claim === 'noclaim') where.push(`coalesce(w.claim_value,0) = 0`);
  if (q.image === 'yes') where.push(`(coalesce(array_length(w.invoice_image_urls,1),0) > 0 OR coalesce(w.invoice_link,'') <> '')`);
  if (q.image === 'no') where.push(`coalesce(array_length(w.invoice_image_urls,1),0) = 0 AND coalesce(w.invoice_link,'') = ''`);
  if (q.view === 'register' || q.registerOnly) {
    where.push(`w.include_in_calculation = TRUE AND w.status NOT IN ('DUPLICATE','IGNORED')`);
  }
  if (q.view === 'queue') {
    where.push(`(w.source_changed_after_review = TRUE OR w.reviewed_at IS NULL)`);
  }
  if (q.search) {
    const s = p('%' + q.search + '%');
    where.push(`(
      lower(coalesce(w.supplier,'')) LIKE lower(${s})
      OR lower(coalesce(w.supplier_invoice_number,'')) LIKE lower(${s})
      OR lower(coalesce(w.internal_invoice_number,'')) LIKE lower(${s})
      OR lower(coalesce(w.store,'')) LIKE lower(${s})
      OR lower(coalesce(w.comments,'')) LIKE lower(${s})
      OR lower(coalesce(w.review_notes,'')) LIKE lower(${s})
    )`);
  }
  return { where: where.join(' AND '), params };
}

function sortSql(sort?: string, dir?: string) {
  const d = dir === 'asc' ? 'ASC' : 'DESC';
  const map: Record<string, string> = {
    invoiceDate: 'w.invoice_date',
    supplier: 'w.supplier',
    invoiceNumber: 'w.supplier_invoice_number',
    bookingValue: 'w.effective_booking_value',
    scanValue: 'w.effective_scan_value',
    claimValue: 'w.claim_value',
    status: 'w.status',
    paymentBookDate: 'w.payment_book_date',
  };
  return `${map[sort || ''] || 'w.payment_book_date'} ${d} NULLS LAST, w.source_row_number DESC`;
}

export async function summariseWorkbench(q: ListQuery) {
  const pool = getPool();
  const { where, params } = listWhere(q);
  const res = await pool.query(
    `SELECT
      count(*)::int AS raw_rows,
      count(*) FILTER (WHERE status IN ('VALID','RESOLVED'))::int AS valid,
      count(*) FILTER (WHERE status = 'POSSIBLE_DUPLICATE')::int AS possible_duplicates,
      count(*) FILTER (WHERE status = 'DUPLICATE')::int AS confirmed_duplicates,
      count(*) FILTER (WHERE status = 'INCOMPLETE')::int AS incomplete,
      count(*) FILTER (WHERE status = 'CLAIM_REQUIRED' OR coalesce(claim_value,0) > 0)::int AS claims,
      count(*) FILTER (WHERE status = 'MISSING')::int AS missing,
      count(*) FILTER (WHERE status = 'POSSIBLE_MISSING')::int AS possible_missing,
      count(*) FILTER (WHERE include_in_calculation)::int AS included,
      count(*) FILTER (WHERE NOT include_in_calculation)::int AS excluded,
      coalesce(sum(booking_value),0) AS raw_booking_total,
      coalesce(sum(effective_booking_value) FILTER (WHERE include_in_calculation),0) AS valid_included_invoice_value,
      coalesce(sum(booking_value) - sum(effective_booking_value) FILTER (WHERE include_in_calculation),0) AS duplicate_value_excluded,
      coalesce(sum(claim_value),0) AS total_claim_value,
      coalesce(sum(coalesce(manual_loss_value,0) + coalesce(manual_missing_value,0)),0) AS manual_missing_loss_value,
      count(*) FILTER (WHERE reviewed_at IS NULL OR source_changed_after_review)::int AS needs_review,
      count(*) FILTER (WHERE reviewed_at IS NOT NULL AND status <> 'UNREVIEWED')::int AS corrections
     FROM v_invoice_workbench w WHERE ${where}`,
    params
  );
  const r = res.rows[0];
  const raw = Number(r.raw_rows);
  const accuracy = raw ? Math.round(((raw - Number(r.corrections)) / raw) * 100) : 0;
  return {
    rawRows: raw,
    valid: Number(r.valid),
    possibleDuplicates: Number(r.possible_duplicates),
    confirmedDuplicates: Number(r.confirmed_duplicates),
    incomplete: Number(r.incomplete),
    claims: Number(r.claims),
    missing: Number(r.missing),
    possibleMissing: Number(r.possible_missing),
    included: Number(r.included),
    excluded: Number(r.excluded),
    rawBookingTotal: Number(r.raw_booking_total),
    duplicateValueExcluded: Number(r.duplicate_value_excluded),
    validIncludedInvoiceValue: Number(r.valid_included_invoice_value),
    totalClaimValue: Number(r.total_claim_value),
    manualMissingLossValue: Number(r.manual_missing_loss_value),
    netReconciledValue: Number(r.valid_included_invoice_value),
    paymentBookAccuracyPercent: accuracy,
    needsReview: Number(r.needs_review),
  };
}

export async function listWorkbench(q: ListQuery) {
  const pool = getPool();
  const page = Math.max(1, q.page || 1);
  const pageSize = Math.min(200, Math.max(1, q.pageSize || 80));
  const { where, params } = listWhere(q);
  const total = Number((await pool.query(`SELECT count(*)::int AS n FROM v_invoice_workbench w WHERE ${where}`, params)).rows[0].n);
  params.push(pageSize, (page - 1) * pageSize);
  const rows = await pool.query(
    `SELECT w.*,
       m.delivery_match_status,
       m.match_confidence AS delivery_match_confidence,
       m.delivery_date AS matched_delivery_date,
       m.delivery_value AS matched_delivery_value
     FROM v_invoice_workbench w
     LEFT JOIN LATERAL (
       SELECT idm.match_status AS delivery_match_status,
              idm.match_confidence,
              d.delivery_date,
              d.delivery_value
       FROM invoice_delivery_matches idm
       LEFT JOIN delivery_source d ON d.id = idm.delivery_id
       WHERE idm.reconciliation_id = w.reconciliation_id
         AND idm.match_status IN ('AUTO_MATCHED','MANUALLY_MATCHED','POSSIBLE_MATCH')
       ORDER BY
         CASE idm.match_status
           WHEN 'AUTO_MATCHED' THEN 1
           WHEN 'MANUALLY_MATCHED' THEN 2
           ELSE 3
         END,
         idm.match_confidence DESC NULLS LAST
       LIMIT 1
     ) m ON TRUE
     WHERE ${where}
     ORDER BY ${sortSql(q.sort, q.dir)}
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  const ids = rows.rows.map((r) => r.source_id);
  const dups = ids.length
    ? await pool.query(
        `SELECT c.*, a.source_key AS a_key, b.source_key AS b_key
         FROM invoice_duplicate_candidates c
         JOIN payment_book_source a ON a.id = c.source_record_a
         JOIN payment_book_source b ON b.id = c.source_record_b
         WHERE c.status = 'PENDING' AND (c.source_record_a = ANY($1::uuid[]) OR c.source_record_b = ANY($1::uuid[]))`,
        [ids]
      )
    : { rows: [] as Record<string, unknown>[] };
  return { total, page, pageSize, rows: rows.rows.map((row) => toClient(row, dups.rows)) };
}

function toClient(row: Record<string, unknown>, dups: Record<string, unknown>[]) {
  const source = sourceFromDb(row);
  const candidates = dups
    .filter((d) => d.source_record_a === row.source_id || d.source_record_b === row.source_id)
    .map((d) => {
      const otherKey = d.source_record_a === row.source_id ? d.b_key : d.a_key;
      const otherId = d.source_record_a === row.source_id ? d.source_record_b : d.source_record_a;
      return {
        otherPaymentBookId: String(otherKey),
        otherSourceId: String(otherId),
        score: Number(d.score),
        reasons: d.matched_fields || [],
        strength: Number(d.score) >= 80 ? 'strong' : 'possible',
      };
    });
  const incomplete: string[] = [];
  if (source.bookingValue == null) incomplete.push('Booking value missing');
  if (source.scanValue == null) incomplete.push('Scan value missing');
  if (!source.supplierName) incomplete.push('Supplier missing');
  if (!source.supplierInvoiceNumber) incomplete.push('Invoice number missing');
  const imageOk = (source.invoiceImageUrls || []).length > 0 || Boolean(source.invoiceLink);
  const days = source.dateTime ? Math.max(0, Math.floor((Date.now() - new Date(String(source.dateTime)).getTime()) / 86400000)) : null;
  return {
    source: {
      id: source.id,
      sourceUuid: row.source_id,
      store: source.store,
      sheetName: source.sheetName,
      rowNumber: source.rowNumber,
      dateTime: source.dateTime,
      invoiceDate: source.invoiceDate,
      invoiceDateOriginal: source.invoiceDateOriginal,
      supplierName: source.supplierName,
      supplierInvoiceNumber: source.supplierInvoiceNumber,
      internalInvoiceNumber: source.internalInvoiceNumber,
      bookingValue: source.bookingValue,
      scanValue: source.scanValue,
      difference: source.difference,
      matchStatus: source.matchStatus,
      claimValue: source.claimValue,
      linesChecked: source.linesChecked,
      invoiceLines: source.invoiceLines,
      lineCheckStatus: source.lineCheckStatus,
      bookedBy: source.bookedBy,
      checkedBy: source.checkedBy,
      comments: source.comments,
      derivedStatus: source.derivedStatus,
      invoiceLink: source.invoiceLink,
      invoiceImageUrls: source.invoiceImageUrls,
      effectiveBookingValue: n(row.effective_booking_value),
      effectiveScanValue: n(row.effective_scan_value),
      adjustedBookingValue: n(row.adjusted_booking_value),
      bookingAdjustmentReason: row.booking_adjustment_reason || null,
    },
    reconciliation: {
      id: row.reconciliation_id,
      paymentBookId: source.id,
      reconciliationStatus: row.status,
      includeInCalculation: row.include_in_calculation,
      duplicateOfId: row.duplicate_of_reconciliation_id,
      duplicateScore: n(row.possible_duplicate_score),
      manualMissingValue: n(row.manual_missing_value),
      manualLossValue: n(row.manual_loss_value),
      reviewNotes: row.review_notes,
      reviewedBy: row.reviewed_by,
      reviewedAt: row.reviewed_at,
      sourceChanged: Boolean(row.source_changed_after_review),
      invoiceImageAvailable: imageOk,
    },
    incompleteReasons: incomplete,
    duplicateCandidates: candidates,
    daysSinceEntry: Number.isFinite(Number(days)) ? days : null,
    needsReview: Boolean(row.source_changed_after_review) || !row.reviewed_at,
    deliveryMatch: {
      status: row.delivery_match_status ? String(row.delivery_match_status) : null,
      confidence: n(row.delivery_match_confidence),
      deliveryDate: row.matched_delivery_date ? String(row.matched_delivery_date).slice(0, 10) : null,
      deliveryValue: n(row.matched_delivery_value),
    },
  };
}

export async function storeSummaries(q: ListQuery) {
  const pool = getPool();
  const { where, params } = listWhere(q);
  const res = await pool.query(
    `SELECT w.store,
      count(*)::int AS raw_rows,
      count(*) FILTER (WHERE status IN ('VALID','RESOLVED'))::int AS valid,
      count(*) FILTER (WHERE status = 'DUPLICATE')::int AS confirmed_duplicates,
      count(*) FILTER (WHERE status = 'INCOMPLETE')::int AS incomplete,
      count(*) FILTER (WHERE status = 'POSSIBLE_MISSING')::int AS possible_missing,
      count(*) FILTER (WHERE status = 'CLAIM_REQUIRED' OR coalesce(claim_value,0) > 0)::int AS claims,
      coalesce(sum(effective_booking_value) FILTER (WHERE include_in_calculation),0) AS valid_included_invoice_value
     FROM v_invoice_workbench w WHERE ${where}
     GROUP BY w.store ORDER BY w.store`,
    params
  );
  return res.rows.map((r) => ({
    store: r.store,
    rawRows: Number(r.raw_rows),
    valid: Number(r.valid),
    confirmedDuplicates: Number(r.confirmed_duplicates),
    incomplete: Number(r.incomplete),
    possibleMissing: Number(r.possible_missing),
    claims: Number(r.claims),
    validIncludedInvoiceValue: Number(r.valid_included_invoice_value),
  }));
}

export async function supplierSummaries(q: ListQuery) {
  const pool = getPool();
  const { where, params } = listWhere(q);
  const res = await pool.query(
    `SELECT w.store, coalesce(w.supplier,'Unknown') AS supplier,
      count(*)::int AS raw_rows,
      count(*) FILTER (WHERE status IN ('VALID','RESOLVED'))::int AS valid,
      count(*) FILTER (WHERE status = 'DUPLICATE')::int AS confirmed_duplicates,
      count(*) FILTER (WHERE status = 'INCOMPLETE')::int AS incomplete,
      coalesce(sum(effective_booking_value) FILTER (WHERE include_in_calculation),0) AS valid_included_invoice_value
     FROM v_invoice_workbench w WHERE ${where}
     GROUP BY w.store, coalesce(w.supplier,'Unknown')
     ORDER BY 2
     LIMIT 200`,
    params
  );
  return res.rows.map((r) => ({
    store: r.store,
    supplier: r.supplier,
    rawRows: Number(r.raw_rows),
    valid: Number(r.valid),
    confirmedDuplicates: Number(r.confirmed_duplicates),
    incomplete: Number(r.incomplete),
    validIncludedInvoiceValue: Number(r.valid_included_invoice_value),
  }));
}

export async function listSupplierNames(q: ListQuery) {
  const pool = getPool();
  const { where, params } = listWhere({ ...q, supplier: '', view: 'work' });
  const res = await pool.query(
    `SELECT DISTINCT w.supplier FROM v_invoice_workbench w
     WHERE ${where} AND coalesce(trim(w.supplier), '') <> ''
     ORDER BY 1 LIMIT 500`,
    params
  );
  return res.rows.map((r) => String(r.supplier));
}

export async function getWorkbenchRow(sourceKey: string) {
  const pool = getPool();
  const res = await pool.query(`SELECT * FROM v_invoice_workbench w WHERE w.source_key = $1 LIMIT 1`, [sourceKey]);
  if (!res.rows[0]) return null;
  const dups = await pool.query(
    `SELECT c.*, a.source_key AS a_key, b.source_key AS b_key
     FROM invoice_duplicate_candidates c
     JOIN payment_book_source a ON a.id = c.source_record_a
     JOIN payment_book_source b ON b.id = c.source_record_b
     WHERE c.status = 'PENDING' AND (a.source_key = $1 OR b.source_key = $1)`,
    [sourceKey]
  );
  return toClient(res.rows[0], dups.rows);
}

export async function writeAudit(input: {
  actor: string;
  sourceId?: string;
  reconciliationId?: string;
  action: string;
  fieldName?: string;
  oldValue?: string | null;
  newValue?: string | null;
  reason?: string | null;
}) {
  await getPool().query(
    `INSERT INTO invoice_reconciliation_audit (actor, payment_book_source_id, reconciliation_id, action, field_name, old_value, new_value, reason)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [input.actor, input.sourceId || null, input.reconciliationId || null, input.action, input.fieldName || null, input.oldValue ?? null, input.newValue ?? null, input.reason || null]
  );
}

export async function applyReconciliationAction(sourceKey: string, action: string, body: Record<string, unknown>) {
  const pool = getPool();
  const found = await pool.query(
    `SELECT r.*, s.id AS source_id, s.google_source_hash, s.source_key
     FROM invoice_reconciliation r
     JOIN payment_book_source s ON s.id = r.payment_book_source_id
     WHERE s.source_key = $1`,
    [sourceKey]
  );
  if (!found.rows[0]) throw new Error('Payment Book source row not found. Sync Payment Book first.');
  const rec = found.rows[0];
  const user = String(body.reviewedBy || body.user || 'Office');
  const notes = body.notes != null ? String(body.notes) : rec.review_notes;
  let status: ReconciliationStatus = rec.status;
  let include = rec.include_in_calculation as boolean;
  let duplicateOf = rec.duplicate_of_reconciliation_id;
  if (action === 'VALID' || action === 'NOT_DUPLICATE') {
    status = 'VALID';
    include = true;
    if (action === 'NOT_DUPLICATE') duplicateOf = null;
  } else if (action === 'DUPLICATE') {
    status = 'DUPLICATE';
    include = false;
    if (body.duplicateOfId) {
      const other = await pool.query(
        `SELECT r.id FROM invoice_reconciliation r JOIN payment_book_source s ON s.id = r.payment_book_source_id WHERE s.source_key = $1 OR r.id::text = $1`,
        [String(body.duplicateOfId)]
      );
      duplicateOf = other.rows[0]?.id || duplicateOf;
    }
  } else if (action === 'INCOMPLETE') status = 'INCOMPLETE';
  else if (action === 'POSSIBLE_MISSING') status = 'POSSIBLE_MISSING';
  else if (action === 'MISSING') status = 'MISSING';
  else if (action === 'CLAIM_REQUIRED') status = 'CLAIM_REQUIRED';
  else if (action === 'RESOLVED') {
    status = 'RESOLVED';
    include = true;
  } else if (action === 'IGNORE') {
    status = 'IGNORED';
    include = false;
  } else if (action === 'KEEP_ORIGINAL') {
    status = 'VALID';
    include = true;
    duplicateOf = null;
  } else if (action === 'REOPEN_REVIEW') {
    status = 'UNREVIEWED';
  }
  if (body.includeInCalculation === true || body.includeInCalculation === false) include = Boolean(body.includeInCalculation);
  const manualLoss = body.manualLossValue != null && body.manualLossValue !== '' ? String(body.manualLossValue) : rec.manual_loss_value;
  const manualMissing = body.manualMissingValue != null && body.manualMissingValue !== '' ? String(body.manualMissingValue) : rec.manual_missing_value;

  await pool.query(
    `UPDATE invoice_reconciliation SET
      status = $2, include_in_calculation = $3, duplicate_of_reconciliation_id = $4,
      manual_loss_value = $5, manual_missing_value = $6, review_notes = $7, reviewed_by = $8, reviewed_at = NOW(),
      source_hash_at_review = $9, source_changed_after_review = FALSE, updated_at = NOW()
     WHERE id = $1`,
    [rec.id, status, include, duplicateOf, manualLoss, manualMissing, notes, user, rec.google_source_hash]
  );

  if (action === 'NOT_DUPLICATE' || action === 'DUPLICATE') {
    await pool.query(
      `UPDATE invoice_duplicate_candidates SET status = $2, reviewed_at = NOW()
       WHERE (source_record_a = $1 OR source_record_b = $1) AND status = 'PENDING'`,
      [rec.source_id, action === 'DUPLICATE' ? 'CONFIRMED' : 'REJECTED']
    );
  }

  await writeAudit({
    actor: user,
    sourceId: rec.source_id,
    reconciliationId: rec.id,
    action: action === 'VALID' ? 'MARK_VALID' : action === 'DUPLICATE' ? 'MARK_DUPLICATE' : action === 'MISSING' ? 'MARK_MISSING' : action === 'REOPEN_REVIEW' ? 'REOPEN_REVIEW' : action,
    oldValue: rec.status,
    newValue: status,
    reason: notes,
  });
  if (String(manualLoss) !== String(rec.manual_loss_value || '')) {
    await writeAudit({
      actor: user,
      sourceId: rec.source_id,
      reconciliationId: rec.id,
      action: 'SET_MANUAL_LOSS',
      oldValue: rec.manual_loss_value != null ? String(rec.manual_loss_value) : null,
      newValue: manualLoss != null ? String(manualLoss) : null,
      reason: notes,
    });
  }
  return getWorkbenchRow(sourceKey);
}

export async function addAdjustment(sourceKey: string, fieldName: string, adjustedValue: string, reason: string, createdBy: string) {
  if (fieldName !== 'booking_value' && fieldName !== 'scan_value' && fieldName !== 'claim_value') {
    throw new Error('Only booking_value, scan_value and claim_value can be adjusted');
  }
  const pool = getPool();
  const rec = await pool.query(
    `SELECT r.id, s.id AS source_id, s.booking_value, s.scan_value, s.claim_value
     FROM invoice_reconciliation r JOIN payment_book_source s ON s.id = r.payment_book_source_id WHERE s.source_key = $1`,
    [sourceKey]
  );
  if (!rec.rows[0]) throw new Error('Row not found');
  const sourceValue = rec.rows[0][fieldName];
  await pool.query(
    `INSERT INTO invoice_reconciliation_adjustments (reconciliation_id, field_name, source_value, adjusted_value, reason, created_by)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [rec.rows[0].id, fieldName, sourceValue, adjustedValue, reason, createdBy]
  );
  await writeAudit({
    actor: createdBy,
    sourceId: rec.rows[0].source_id,
    reconciliationId: rec.rows[0].id,
    action: fieldName === 'booking_value' ? 'ADJUST_BOOKING_VALUE' : 'ADJUST_' + fieldName.toUpperCase(),
    fieldName,
    oldValue: sourceValue != null ? String(sourceValue) : null,
    newValue: adjustedValue,
    reason,
  });
  return getWorkbenchRow(sourceKey);
}

export async function listAudit(sourceKey: string) {
  const res = await getPool().query(
    `SELECT a.* FROM invoice_reconciliation_audit a
     JOIN payment_book_source s ON s.id = a.payment_book_source_id
     WHERE s.source_key = $1 ORDER BY a.created_at DESC LIMIT 100`,
    [sourceKey]
  );
  return res.rows;
}

export async function lastSyncRun() {
  const res = await getPool().query(`SELECT * FROM payment_book_sync_runs ORDER BY started_at DESC LIMIT 1`);
  return res.rows[0] || null;
}

export async function saveSyncRun(stats: {
  success: boolean;
  rowsRead: number;
  rowsInserted: number;
  rowsUpdated: number;
  rowsUnchanged: number;
  rowsMarkedInactive: number;
  recordsRequiringReReview: number;
  errorMessage?: string;
}) {
  await getPool().query(
    `INSERT INTO payment_book_sync_runs (completed_at, success, rows_read, rows_inserted, rows_updated, rows_unchanged, rows_marked_inactive, records_requiring_re_review, error_message)
     VALUES (NOW(), $1,$2,$3,$4,$5,$6,$7,$8)`,
    [stats.success, stats.rowsRead, stats.rowsInserted, stats.rowsUpdated, stats.rowsUnchanged, stats.rowsMarkedInactive, stats.recordsRequiringReReview, stats.errorMessage || null]
  );
}
