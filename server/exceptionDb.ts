import { getPool } from './db/pool';

function n(v: unknown): number | null {
  if (v == null || v === '') return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
}

export type ExceptionQuery = {
  store?: string;
  supplier?: string;
  type?: string;
  priority?: string;
  status?: string;
  assignedTo?: string;
  startDate?: string;
  endDate?: string;
  search?: string;
  page?: number;
  pageSize?: number;
  mine?: string;
  currentUser?: string;
};

export async function listExceptions(q: ExceptionQuery) {
  const pool = getPool();
  const where: string[] = ['1=1'];
  const params: unknown[] = [];
  const p = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };
  if (q.store) where.push(`e.store = ${p(q.store)}`);
  if (q.supplier) where.push(`lower(coalesce(e.supplier,'')) = lower(${p(q.supplier)})`);
  if (q.type) where.push(`e.exception_type = ${p(q.type)}`);
  if (q.priority) where.push(`e.priority = ${p(q.priority)}`);
  if (q.status) where.push(`e.status = ${p(q.status)}`);
  else where.push(`e.status IN ('OPEN','IN_REVIEW','WAITING')`);
  if (q.assignedTo) where.push(`e.assigned_to = ${p(q.assignedTo)}`);
  if (q.mine === '1' && q.currentUser) where.push(`e.assigned_to = ${p(q.currentUser)}`);
  if (q.startDate) where.push(`e.opened_at::date >= ${p(q.startDate)}::date`);
  if (q.endDate) where.push(`e.opened_at::date <= ${p(q.endDate)}::date`);
  if (q.search) {
    where.push(
      `(e.title ILIKE ${p(`%${q.search}%`)} OR coalesce(e.supplier,'') ILIKE ${p(`%${q.search}%`)} OR coalesce(e.description,'') ILIKE ${p(`%${q.search}%`)})`
    );
  }
  const page = Math.max(1, Number(q.page || 1));
  const pageSize = Math.min(200, Math.max(1, Number(q.pageSize || 80)));
  const offset = (page - 1) * pageSize;
  const whereSql = where.join(' AND ');
  const total = await pool.query(`SELECT count(*)::int AS n FROM invoice_exceptions e WHERE ${whereSql}`, params);
  const rows = await pool.query(
    `SELECT e.*,
       d.delivery_date, d.delivery_reference, d.delivery_value,
       s.supplier_invoice_number, s.invoice_date, s.booking_value, s.scan_value,
       m.match_confidence, m.match_status AS delivery_match_status
     FROM invoice_exceptions e
     LEFT JOIN delivery_source d ON d.id = e.delivery_id
     LEFT JOIN invoice_reconciliation r ON r.id = e.reconciliation_id
     LEFT JOIN payment_book_source s ON s.id = COALESCE(e.payment_book_source_id, r.payment_book_source_id)
     LEFT JOIN LATERAL (
       SELECT match_confidence, match_status FROM invoice_delivery_matches
       WHERE delivery_id = e.delivery_id OR reconciliation_id = e.reconciliation_id
       ORDER BY match_confidence DESC NULLS LAST LIMIT 1
     ) m ON TRUE
     WHERE ${whereSql}
     ORDER BY
       CASE e.priority WHEN 'CRITICAL' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'MEDIUM' THEN 3 ELSE 4 END,
       e.opened_at DESC
     LIMIT ${pageSize} OFFSET ${offset}`,
    params
  );
  return {
    total: Number(total.rows[0]?.n || 0),
    page,
    pageSize,
    rows: rows.rows.map((row) => ({
      id: row.id,
      exceptionKey: row.exception_key,
      exceptionType: row.exception_type,
      priority: row.priority,
      store: row.store,
      supplier: row.supplier,
      deliveryId: row.delivery_id,
      reconciliationId: row.reconciliation_id,
      paymentBookSourceId: row.payment_book_source_id,
      duplicateCandidateId: row.duplicate_candidate_id,
      claimId: row.claim_id,
      title: row.title,
      description: row.description,
      financialImpact: n(row.financial_impact),
      status: row.status,
      assignedTo: row.assigned_to,
      openedAt: row.opened_at,
      dueAt: row.due_at,
      resolvedAt: row.resolved_at,
      resolution: row.resolution,
      resolutionNotes: row.resolution_notes,
      ageDays: row.opened_at
        ? Math.max(0, Math.floor((Date.now() - new Date(row.opened_at).getTime()) / 86400000))
        : 0,
      deliveryDate: row.delivery_date ? String(row.delivery_date).slice(0, 10) : null,
      deliveryReference: row.delivery_reference,
      deliveryValue: n(row.delivery_value),
      invoiceNumber: row.supplier_invoice_number,
      invoiceDate: row.invoice_date ? String(row.invoice_date).slice(0, 10) : null,
      bookingValue: n(row.booking_value),
      scanValue: n(row.scan_value),
      matchConfidence: n(row.match_confidence),
      deliveryMatchStatus: row.delivery_match_status,
    })),
  };
}

export async function exceptionSummary(q: ExceptionQuery = {}) {
  const pool = getPool();
  const params: unknown[] = [];
  const where: string[] = [`status IN ('OPEN','IN_REVIEW','WAITING')`];
  if (q.store) {
    params.push(q.store);
    where.push(`store = $${params.length}`);
  }
  if (q.supplier) {
    params.push(q.supplier);
    where.push(`lower(coalesce(supplier,'')) = lower($${params.length})`);
  }
  const sqlWhere = where.join(' AND ');
  const { rows } = await pool.query(
    `SELECT
       count(*)::int AS open_exceptions,
       count(*) FILTER (WHERE exception_type = 'MISSING_INVOICE')::int AS possible_missing,
       count(*) FILTER (WHERE exception_type = 'LATE_INVOICE')::int AS late_invoices,
       count(*) FILTER (WHERE exception_type IN ('POSSIBLE_DUPLICATE','CONFIRMED_DUPLICATE'))::int AS duplicates,
       count(*) FILTER (WHERE exception_type = 'VALUE_MISMATCH')::int AS value_mismatches,
       count(*) FILTER (WHERE exception_type = 'MISSING_IMAGE')::int AS missing_images,
       count(*) FILTER (WHERE exception_type IN ('CLAIM_REQUIRED','CLAIM_PENDING'))::int AS claims_pending,
       count(*) FILTER (WHERE priority IN ('CRITICAL','HIGH'))::int AS high_priority,
       coalesce(sum(abs(coalesce(financial_impact,0))) FILTER (WHERE exception_type NOT IN ('POSSIBLE_DUPLICATE','CONFIRMED_DUPLICATE') OR include_once),0) AS financial_risk
     FROM (
       SELECT *, TRUE AS include_once FROM invoice_exceptions WHERE ${sqlWhere}
     ) x`,
    params
  );
  const r = rows[0] || {};
  return {
    openExceptions: Number(r.open_exceptions || 0),
    possibleMissing: Number(r.possible_missing || 0),
    lateInvoices: Number(r.late_invoices || 0),
    duplicates: Number(r.duplicates || 0),
    valueMismatches: Number(r.value_mismatches || 0),
    missingImages: Number(r.missing_images || 0),
    claimsPending: Number(r.claims_pending || 0),
    highPriority: Number(r.high_priority || 0),
    financialRisk: Number(r.financial_risk || 0),
  };
}

export async function getExceptionDetail(id: string) {
  const pool = getPool();
  const ex = await pool.query(`SELECT * FROM invoice_exceptions WHERE id = $1`, [id]);
  if (!ex.rows[0]) return null;
  const e = ex.rows[0];
  const delivery = e.delivery_id
    ? (await pool.query(`SELECT * FROM delivery_source WHERE id = $1`, [e.delivery_id])).rows[0]
    : null;
  const recon = e.reconciliation_id
    ? (
        await pool.query(
          `SELECT r.*, s.* FROM invoice_reconciliation r
           JOIN payment_book_source s ON s.id = r.payment_book_source_id
           WHERE r.id = $1`,
          [e.reconciliation_id]
        )
      ).rows[0]
    : e.payment_book_source_id
      ? (await pool.query(`SELECT * FROM payment_book_source WHERE id = $1`, [e.payment_book_source_id])).rows[0]
      : null;
  const match = await pool.query(
    `SELECT * FROM invoice_delivery_matches
     WHERE ($1::uuid IS NOT NULL AND delivery_id = $1)
        OR ($2::uuid IS NOT NULL AND reconciliation_id = $2)
     ORDER BY match_confidence DESC NULLS LAST LIMIT 5`,
    [e.delivery_id, e.reconciliation_id]
  );
  const audit = await pool.query(
    `SELECT * FROM invoice_reconciliation_audit
     WHERE reconciliation_id = $1 OR payment_book_source_id = $2
     ORDER BY created_at DESC LIMIT 40`,
    [e.reconciliation_id, e.payment_book_source_id]
  );
  return { exception: e, delivery, invoice: recon, matches: match.rows, audit: audit.rows };
}

export async function patchException(
  id: string,
  body: {
    status?: string;
    assignedTo?: string;
    resolution?: string;
    resolutionNotes?: string;
    priority?: string;
    actor?: string;
  }
) {
  const pool = getPool();
  const existing = await pool.query(`SELECT * FROM invoice_exceptions WHERE id = $1`, [id]);
  if (!existing.rows[0]) throw new Error('Exception not found');
  const prev = existing.rows[0];
  const result = await pool.query(
    `UPDATE invoice_exceptions SET
      status = COALESCE($2, status),
      assigned_to = COALESCE($3, assigned_to),
      assigned_at = CASE WHEN $3 IS NOT NULL THEN NOW() ELSE assigned_at END,
      resolution = COALESCE($4, resolution),
      resolution_notes = COALESCE($5, resolution_notes),
      priority = COALESCE($6, priority),
      resolved_at = CASE WHEN $2 IN ('RESOLVED','IGNORED') THEN COALESCE(resolved_at, NOW()) ELSE resolved_at END,
      updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [id, body.status || null, body.assignedTo || null, body.resolution || null, body.resolutionNotes || null, body.priority || null]
  );
  await pool.query(
    `INSERT INTO invoice_reconciliation_audit (actor, action, reconciliation_id, payment_book_source_id, field_name, old_value, new_value, reason)
     VALUES ($1,$2,$3,$4,'status',$5,$6,$7)`,
    [
      body.actor || 'user',
      body.status === 'IGNORED' ? 'EXCEPTION_IGNORED' : body.assignedTo ? 'EXCEPTION_ASSIGNED' : 'EXCEPTION_RESOLVED',
      prev.reconciliation_id,
      prev.payment_book_source_id,
      prev.status,
      result.rows[0].status,
      body.resolutionNotes || body.resolution || null,
    ]
  );
  return result.rows[0];
}

export async function confirmManualMatch(deliveryId: string, reconciliationId: string, actor: string) {
  const pool = getPool();
  const detail = await getExceptionDetailByPair(deliveryId, reconciliationId);
  await pool.query(
    `INSERT INTO invoice_delivery_matches (
      delivery_id, reconciliation_id, match_status, match_confidence, store_match, supplier_match,
      date_match, value_match, reference_match, matched_by, matched_at, match_method
    ) VALUES ($1,$2,'MANUALLY_MATCHED',100,TRUE,TRUE,TRUE,TRUE,FALSE,$3,NOW(),'MANUAL')
    ON CONFLICT (delivery_id, reconciliation_id) DO UPDATE SET
      match_status = 'MANUALLY_MATCHED', match_method = 'MANUAL', match_confidence = 100,
      matched_by = $3, matched_at = NOW(), updated_at = NOW()`,
    [deliveryId, reconciliationId, actor]
  );
  await pool.query(
    `UPDATE invoice_exceptions SET status = 'RESOLVED', resolution = 'Manual match confirmed', resolved_at = NOW(), updated_at = NOW()
     WHERE delivery_id = $1 AND reconciliation_id = $2 AND status IN ('OPEN','IN_REVIEW','WAITING')`,
    [deliveryId, reconciliationId]
  );
  await pool.query(
    `INSERT INTO invoice_reconciliation_audit (actor, action, reconciliation_id, reason)
     VALUES ($1,'MANUAL_MATCH_CONFIRMED',$2,$3)`,
    [actor, reconciliationId, `delivery ${deliveryId}`]
  );
  return detail;
}

async function getExceptionDetailByPair(deliveryId: string, reconciliationId: string) {
  return { deliveryId, reconciliationId };
}

export async function rejectMatch(deliveryId: string, reconciliationId: string, actor: string, reason: string) {
  const pool = getPool();
  await pool.query(
    `UPDATE invoice_delivery_matches SET match_status = 'REJECTED', unmatch_reason = $3, updated_at = NOW()
     WHERE delivery_id = $1 AND reconciliation_id = $2`,
    [deliveryId, reconciliationId, reason]
  );
  await pool.query(
    `INSERT INTO invoice_reconciliation_audit (actor, action, reconciliation_id, reason)
     VALUES ($1,'MATCH_REJECTED',$2,$3)`,
    [actor, reconciliationId, reason]
  );
}

export async function unmatchPair(deliveryId: string, reconciliationId: string, actor: string, reason: string) {
  const pool = getPool();
  await pool.query(
    `UPDATE invoice_delivery_matches SET match_status = 'UNMATCHED', unmatch_reason = $3, updated_at = NOW()
     WHERE delivery_id = $1 AND reconciliation_id = $2`,
    [deliveryId, reconciliationId, reason]
  );
  await pool.query(
    `INSERT INTO invoice_reconciliation_audit (actor, action, reconciliation_id, reason)
     VALUES ($1,'MATCH_UNMATCHED',$2,$3)`,
    [actor, reconciliationId, reason]
  );
}

export async function importDeliveries(
  rows: Array<Record<string, unknown>>,
  sourceFile: string
): Promise<{ inserted: number }> {
  const pool = getPool();
  let inserted = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const store = String(r.store || '').trim();
    if (!store) continue;
    await pool.query(
      `INSERT INTO delivery_source (
        source_system, source_reference, store, supplier, delivery_date, delivery_reference,
        purchase_order_reference, delivery_value, currency, source_file, source_row
      ) VALUES ('IMPORT',$1,$2,$3,$4,$5,$6,$7,'GBP',$8,$9)`,
      [
        r.sourceReference || r.deliveryReference || null,
        store,
        r.supplier || null,
        r.deliveryDate || null,
        r.deliveryReference || null,
        r.purchaseOrderReference || null,
        r.deliveryValue != null && r.deliveryValue !== '' ? Number(r.deliveryValue) : null,
        sourceFile,
        i + 2,
      ]
    );
    inserted += 1;
  }
  return { inserted };
}

export async function controlDashboard() {
  const pool = getPool();
  const deliveries = await pool.query(`SELECT count(*)::int AS n FROM delivery_source WHERE source_active`);
  const invoices = await pool.query(`SELECT count(*)::int AS n FROM payment_book_source WHERE source_active`);
  const matched = await pool.query(
    `SELECT count(*)::int AS n FROM invoice_delivery_matches WHERE match_status IN ('AUTO_MATCHED','MANUALLY_MATCHED')`
  );
  const summary = await exceptionSummary();
  return {
    deliveries: Number(deliveries.rows[0]?.n || 0),
    invoices: Number(invoices.rows[0]?.n || 0),
    matched: Number(matched.rows[0]?.n || 0),
    needsReview: summary.openExceptions,
    ...summary,
  };
}

export async function storeDashboard() {
  const pool = getPool();
  const { rows } = await pool.query(
    `WITH stores AS (
       SELECT store FROM payment_book_source WHERE source_active AND store IS NOT NULL
       UNION
       SELECT store FROM delivery_source WHERE source_active AND store IS NOT NULL
     )
     SELECT
       st.store,
       (SELECT count(*)::int FROM delivery_source d WHERE d.source_active AND d.store = st.store) AS deliveries,
       (SELECT count(*)::int FROM payment_book_source s WHERE s.source_active AND s.store = st.store) AS invoices,
       (SELECT count(*)::int FROM invoice_delivery_matches m
          JOIN delivery_source d ON d.id = m.delivery_id
         WHERE d.store = st.store AND m.match_status IN ('AUTO_MATCHED','MANUALLY_MATCHED')) AS matched,
       (SELECT count(*)::int FROM invoice_exceptions e
         WHERE e.store = st.store AND e.exception_type = 'MISSING_INVOICE'
           AND e.status IN ('OPEN','IN_REVIEW','WAITING')) AS possible_missing,
       (SELECT count(*)::int FROM invoice_exceptions e
         WHERE e.store = st.store AND e.exception_type IN ('POSSIBLE_DUPLICATE','CONFIRMED_DUPLICATE')
           AND e.status IN ('OPEN','IN_REVIEW','WAITING')) AS duplicates,
       (SELECT count(*)::int FROM invoice_exceptions e
         WHERE e.store = st.store AND e.exception_type = 'VALUE_MISMATCH'
           AND e.status IN ('OPEN','IN_REVIEW','WAITING')) AS value_mismatch,
       (SELECT coalesce(sum(s.claim_value),0) FROM payment_book_source s WHERE s.source_active AND s.store = st.store) AS claims
     FROM stores st
     ORDER BY st.store`
  );
  return rows.map((r) => ({
    store: r.store,
    deliveries: Number(r.deliveries || 0),
    invoices: Number(r.invoices || 0),
    matched: Number(r.matched || 0),
    possibleMissing: Number(r.possible_missing || 0),
    duplicates: Number(r.duplicates || 0),
    valueMismatch: Number(r.value_mismatch || 0),
    claims: Number(r.claims || 0),
  }));
}
