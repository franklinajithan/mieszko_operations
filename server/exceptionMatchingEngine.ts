import { getPool } from './db/pool';

export type MatchStatus = 'AUTO_MATCHED' | 'POSSIBLE_MATCH' | 'MANUALLY_MATCHED' | 'REJECTED' | 'UNMATCHED';
export type ExceptionType =
  | 'MISSING_INVOICE'
  | 'LATE_INVOICE'
  | 'WAITING_FOR_INVOICE'
  | 'UNMATCHED_DELIVERY'
  | 'UNMATCHED_INVOICE'
  | 'POSSIBLE_DUPLICATE'
  | 'CONFIRMED_DUPLICATE'
  | 'VALUE_MISMATCH'
  | 'MISSING_IMAGE'
  | 'INCOMPLETE_INVOICE'
  | 'CLAIM_REQUIRED'
  | 'CLAIM_PENDING'
  | 'CREDIT_NOTE_PENDING'
  | 'SOURCE_CHANGED_AFTER_REVIEW'
  | 'MANUAL_REVIEW';

export type ExceptionStatus = 'OPEN' | 'IN_REVIEW' | 'WAITING' | 'RESOLVED' | 'IGNORED';
export type ExceptionPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type MatchingConfig = {
  valueTolerance: number;
  dateToleranceDays: number;
  gracePeriodDays: number;
  lateAfterDays: number;
  missingAfterDays: number;
  autoMatchThreshold: number;
  possibleMatchThreshold: number;
  criticalAmount: number;
  highAmount: number;
  mediumAmount: number;
};

const DEFAULT_CONFIG: MatchingConfig = {
  valueTolerance: 0.02,
  dateToleranceDays: 3,
  gracePeriodDays: 2,
  lateAfterDays: 3,
  missingAfterDays: 7,
  autoMatchThreshold: 90,
  possibleMatchThreshold: 70,
  criticalAmount: 1000,
  highAmount: 500,
  mediumAmount: 250,
};

export async function loadMatchingConfig(): Promise<MatchingConfig> {
  const pool = getPool();
  try {
    const { rows } = await pool.query('SELECT key, value FROM matching_config');
    const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    return {
      valueTolerance: Number(map.value_tolerance ?? DEFAULT_CONFIG.valueTolerance),
      dateToleranceDays: Number(map.date_tolerance_days ?? DEFAULT_CONFIG.dateToleranceDays),
      gracePeriodDays: Number(map.grace_period_days ?? DEFAULT_CONFIG.gracePeriodDays),
      lateAfterDays: Number(map.late_after_days ?? DEFAULT_CONFIG.lateAfterDays),
      missingAfterDays: Number(map.missing_after_days ?? DEFAULT_CONFIG.missingAfterDays),
      autoMatchThreshold: Number(map.auto_match_threshold ?? DEFAULT_CONFIG.autoMatchThreshold),
      possibleMatchThreshold: Number(map.possible_match_threshold ?? DEFAULT_CONFIG.possibleMatchThreshold),
      criticalAmount: Number(map.critical_amount ?? DEFAULT_CONFIG.criticalAmount),
      highAmount: Number(map.high_amount ?? DEFAULT_CONFIG.highAmount),
      mediumAmount: Number(map.medium_amount ?? DEFAULT_CONFIG.mediumAmount),
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function n(v: unknown): number | null {
  if (v == null || v === '') return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
}

function dayDiff(a?: string | null, b?: string | null): number | null {
  if (!a || !b) return null;
  const da = new Date(`${String(a).slice(0, 10)}T00:00:00Z`);
  const db = new Date(`${String(b).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(da.getTime()) || Number.isNaN(db.getTime())) return null;
  return Math.round((db.getTime() - da.getTime()) / 86400000);
}

function norm(s?: string | null) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function scoreDeliveryInvoice(
  delivery: {
    store: string;
    supplier?: string | null;
    delivery_date?: string | null;
    delivery_value?: number | null;
    delivery_reference?: string | null;
    purchase_order_reference?: string | null;
  },
  invoice: {
    store: string;
    supplier?: string | null;
    invoice_date?: string | null;
    payment_book_date?: string | null;
    effective_booking?: number | null;
    booking_value?: number | null;
    supplier_invoice_number?: string | null;
    internal_invoice_number?: string | null;
    has_image?: boolean;
  },
  cfg: MatchingConfig
) {
  let score = 0;
  const storeMatch = norm(delivery.store) === norm(invoice.store) && Boolean(delivery.store);
  const supplierMatch = Boolean(delivery.supplier && invoice.supplier && norm(delivery.supplier) === norm(invoice.supplier));
  if (storeMatch) score += 25;
  if (supplierMatch) score += 30;

  const invValue = n(invoice.effective_booking) ?? n(invoice.booking_value);
  const delValue = n(delivery.delivery_value);
  let valueMatch = false;
  let valueDifference: number | null = null;
  if (invValue != null && delValue != null) {
    valueDifference = Number((invValue - delValue).toFixed(4));
    const abs = Math.abs(valueDifference);
    if (abs <= 0.0001) {
      score += 20;
      valueMatch = true;
    } else if (abs <= cfg.valueTolerance) {
      score += 15;
      valueMatch = true;
    }
  }

  const invDate = invoice.invoice_date || invoice.payment_book_date;
  const dd = dayDiff(delivery.delivery_date ? String(delivery.delivery_date).slice(0, 10) : null, invDate ? String(invDate).slice(0, 10) : null);
  let dateMatch = false;
  if (dd != null) {
    const abs = Math.abs(dd);
    if (abs === 0) {
      score += 15;
      dateMatch = true;
    } else if (abs <= 1) {
      score += 12;
      dateMatch = true;
    } else if (abs <= cfg.dateToleranceDays) {
      score += 8;
      dateMatch = true;
    }
  }

  const refs = [delivery.delivery_reference, delivery.purchase_order_reference]
    .map((r) => norm(r))
    .filter(Boolean);
  const invRefs = [invoice.supplier_invoice_number, invoice.internal_invoice_number].map((r) => norm(r)).filter(Boolean);
  let referenceMatch = false;
  for (const r of refs) {
    if (invRefs.includes(r)) {
      referenceMatch = true;
      score += 20;
      break;
    }
  }
  if (invoice.has_image) score += 10;

  score = Math.min(100, score);
  return {
    score,
    storeMatch,
    supplierMatch,
    dateMatch,
    valueMatch,
    referenceMatch,
    dateDifferenceDays: dd,
    valueDifference,
  };
}

export function priorityFor(type: ExceptionType, amount: number | null, cfg: MatchingConfig): ExceptionPriority {
  const a = Math.abs(amount || 0);
  if (type === 'MISSING_INVOICE' && a >= cfg.criticalAmount) return 'CRITICAL';
  if ((type === 'CONFIRMED_DUPLICATE' || type === 'POSSIBLE_DUPLICATE') && a >= cfg.highAmount) return 'HIGH';
  if (type === 'VALUE_MISMATCH' && a >= cfg.mediumAmount) return 'HIGH';
  if (type === 'CLAIM_REQUIRED' || type === 'CLAIM_PENDING') return 'HIGH';
  if (type === 'LATE_INVOICE') return 'MEDIUM';
  if (type === 'MISSING_IMAGE' || type === 'INCOMPLETE_INVOICE') return 'LOW';
  if (a >= cfg.highAmount) return 'HIGH';
  if (a >= cfg.mediumAmount) return 'MEDIUM';
  return 'MEDIUM';
}

async function upsertException(row: {
  exceptionKey: string;
  exceptionType: ExceptionType;
  priority: ExceptionPriority;
  store?: string | null;
  supplier?: string | null;
  deliveryId?: string | null;
  reconciliationId?: string | null;
  paymentBookSourceId?: string | null;
  duplicateCandidateId?: string | null;
  title: string;
  description?: string;
  financialImpact?: number | null;
  status?: ExceptionStatus;
}) {
  const pool = getPool();
  await pool.query(
    `INSERT INTO invoice_exceptions (
      exception_key, exception_type, priority, store, supplier, delivery_id, reconciliation_id,
      payment_book_source_id, duplicate_candidate_id, title, description, financial_impact, status
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
    ON CONFLICT (exception_key) DO UPDATE SET
      priority = EXCLUDED.priority,
      title = EXCLUDED.title,
      description = EXCLUDED.description,
      financial_impact = EXCLUDED.financial_impact,
      status = CASE
        WHEN invoice_exceptions.status IN ('RESOLVED','IGNORED') AND EXCLUDED.status = 'OPEN' THEN invoice_exceptions.status
        WHEN EXCLUDED.status IS NOT NULL THEN EXCLUDED.status
        ELSE invoice_exceptions.status
      END,
      updated_at = NOW()
    WHERE invoice_exceptions.status NOT IN ('RESOLVED','IGNORED')
       OR EXCLUDED.status IN ('RESOLVED','IGNORED')`,
    [
      row.exceptionKey,
      row.exceptionType,
      row.priority,
      row.store || null,
      row.supplier || null,
      row.deliveryId || null,
      row.reconciliationId || null,
      row.paymentBookSourceId || null,
      row.duplicateCandidateId || null,
      row.title,
      row.description || null,
      row.financialImpact ?? null,
      row.status || 'OPEN',
    ]
  );
}

async function resolveExceptionKey(key: string, resolution: string) {
  const pool = getPool();
  await pool.query(
    `UPDATE invoice_exceptions
     SET status = 'RESOLVED', resolution = $2, resolved_at = COALESCE(resolved_at, NOW()), updated_at = NOW()
     WHERE exception_key = $1 AND status IN ('OPEN','IN_REVIEW','WAITING')`,
    [key, resolution]
  );
}

async function writeAudit(actor: string, action: string, extras: Record<string, unknown> = {}) {
  const pool = getPool();
  await pool.query(
    `INSERT INTO invoice_reconciliation_audit (actor, action, payment_book_source_id, reconciliation_id, field_name, old_value, new_value, reason)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      actor,
      action,
      extras.paymentBookSourceId || null,
      extras.reconciliationId || null,
      extras.fieldName || null,
      extras.oldValue != null ? String(extras.oldValue) : null,
      extras.newValue != null ? String(extras.newValue) : null,
      extras.reason || null,
    ]
  );
}

export async function runInvoiceDeliveryMatching(actor = 'system'): Promise<{
  deliveriesScanned: number;
  invoicesScanned: number;
  autoMatched: number;
  possibleMatches: number;
  exceptionsOpened: number;
  exceptionsResolved: number;
  deliveryDataPresent: boolean;
}> {
  const pool = getPool();
  const cfg = await loadMatchingConfig();

  const deliveries = await pool.query(
    `SELECT * FROM delivery_source WHERE source_active = TRUE ORDER BY delivery_date DESC NULLS LAST LIMIT 20000`
  );
  const invoices = await pool.query(
    `SELECT
       r.id AS reconciliation_id,
       s.id AS payment_book_source_id,
       s.store,
       s.supplier,
       s.invoice_date,
       s.payment_book_date,
       s.booking_value,
       s.scan_value,
       s.claim_value,
       s.supplier_invoice_number,
       s.internal_invoice_number,
       COALESCE(
         (SELECT a.adjusted_value FROM invoice_reconciliation_adjustments a
          WHERE a.reconciliation_id = r.id AND a.field_name = 'booking_value'
          ORDER BY a.created_at DESC LIMIT 1),
         s.booking_value
       ) AS effective_booking,
       (COALESCE(array_length(s.invoice_image_urls,1),0) > 0 OR COALESCE(s.invoice_link,'') <> '') AS has_image,
       r.status AS recon_status,
       r.include_in_calculation,
       r.source_changed_after_review
     FROM invoice_reconciliation r
     JOIN payment_book_source s ON s.id = r.payment_book_source_id
     WHERE s.source_active = TRUE
     LIMIT 50000`
  );

  let autoMatched = 0;
  let possibleMatches = 0;
  let exceptionsOpened = 0;
  let exceptionsResolved = 0;

  const lockedMatches = await pool.query(
    `SELECT delivery_id, reconciliation_id FROM invoice_delivery_matches
     WHERE match_status IN ('AUTO_MATCHED','MANUALLY_MATCHED')`
  );
  const lockedDelivery = new Set(lockedMatches.rows.map((r) => String(r.delivery_id)));
  const lockedInvoice = new Set(lockedMatches.rows.map((r) => String(r.reconciliation_id)));

  // Clear soft auto possible matches for recompute (keep manual / confirmed)
  await pool.query(
    `DELETE FROM invoice_delivery_matches
     WHERE match_method = 'AUTO' AND match_status IN ('POSSIBLE_MATCH','UNMATCHED','REJECTED')`
  );

  for (const d of deliveries.rows) {
    if (lockedDelivery.has(String(d.id))) continue;
    const candidates: { inv: (typeof invoices.rows)[0]; scored: ReturnType<typeof scoreDeliveryInvoice> }[] = [];
    for (const inv of invoices.rows) {
      if (lockedInvoice.has(String(inv.reconciliation_id))) continue;
      if (norm(d.store) !== norm(inv.store)) continue;
      if (!d.supplier || !inv.supplier || norm(d.supplier) !== norm(inv.supplier)) continue;
      const scored = scoreDeliveryInvoice(
        {
          store: d.store,
          supplier: d.supplier,
          delivery_date: d.delivery_date ? String(d.delivery_date).slice(0, 10) : null,
          delivery_value: n(d.delivery_value),
          delivery_reference: d.delivery_reference,
          purchase_order_reference: d.purchase_order_reference,
        },
        {
          store: inv.store,
          supplier: inv.supplier,
          invoice_date: inv.invoice_date ? String(inv.invoice_date).slice(0, 10) : null,
          payment_book_date: inv.payment_book_date ? String(inv.payment_book_date).slice(0, 10) : null,
          effective_booking: n(inv.effective_booking),
          booking_value: n(inv.booking_value),
          supplier_invoice_number: inv.supplier_invoice_number,
          internal_invoice_number: inv.internal_invoice_number,
          has_image: Boolean(inv.has_image),
        },
        cfg
      );
      if (scored.score >= cfg.possibleMatchThreshold) candidates.push({ inv, scored });
    }
    candidates.sort((a, b) => b.scored.score - a.scored.score);
    const best = candidates[0];
    if (!best) {
      const age = dayDiff(d.delivery_date ? String(d.delivery_date).slice(0, 10) : null, new Date().toISOString().slice(0, 10));
      const impact = n(d.delivery_value);
      if (age == null) continue;
      if (age <= cfg.gracePeriodDays) {
        await upsertException({
          exceptionKey: `WAITING_FOR_INVOICE:delivery:${d.id}`,
          exceptionType: 'WAITING_FOR_INVOICE',
          priority: priorityFor('WAITING_FOR_INVOICE', impact, cfg),
          store: d.store,
          supplier: d.supplier,
          deliveryId: d.id,
          title: `Waiting for invoice · ${d.supplier || 'Supplier'} · ${d.store}`,
          description: `Delivery ${d.delivery_reference || d.id} has no matching invoice yet (${age} day(s) old).`,
          financialImpact: impact,
          status: 'WAITING',
        });
        exceptionsOpened += 1;
      } else if (age < cfg.missingAfterDays) {
        await upsertException({
          exceptionKey: `LATE_INVOICE:delivery:${d.id}`,
          exceptionType: 'LATE_INVOICE',
          priority: priorityFor('LATE_INVOICE', impact, cfg),
          store: d.store,
          supplier: d.supplier,
          deliveryId: d.id,
          title: `Late invoice · ${d.supplier || 'Supplier'} · ${d.store}`,
          description: `No invoice matched for delivery after ${age} day(s).`,
          financialImpact: impact,
          status: 'OPEN',
        });
        await resolveExceptionKey(`WAITING_FOR_INVOICE:delivery:${d.id}`, 'Escalated to late invoice');
        exceptionsOpened += 1;
        exceptionsResolved += 1;
      } else {
        await upsertException({
          exceptionKey: `MISSING_INVOICE:delivery:${d.id}`,
          exceptionType: 'MISSING_INVOICE',
          priority: priorityFor('MISSING_INVOICE', impact, cfg),
          store: d.store,
          supplier: d.supplier,
          deliveryId: d.id,
          title: `Possible missing invoice · ${d.supplier || 'Supplier'} · ${d.store}`,
          description: `Delivery ${d.delivery_reference || ''} still unmatched after ${age} day(s). Not inferred from invoice-number sequence.`,
          financialImpact: impact,
          status: 'OPEN',
        });
        await resolveExceptionKey(`WAITING_FOR_INVOICE:delivery:${d.id}`, 'Escalated to possible missing');
        await resolveExceptionKey(`LATE_INVOICE:delivery:${d.id}`, 'Escalated to possible missing');
        exceptionsOpened += 1;
        exceptionsResolved += 2;
      }
      continue;
    }

    const status: MatchStatus = best.scored.score >= cfg.autoMatchThreshold ? 'AUTO_MATCHED' : 'POSSIBLE_MATCH';
    await pool.query(
      `INSERT INTO invoice_delivery_matches (
        delivery_id, reconciliation_id, match_status, match_confidence,
        store_match, supplier_match, date_match, value_match, reference_match,
        date_difference_days, value_difference, matched_by, matched_at, match_method, score_breakdown
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'AUTO',$14)
      ON CONFLICT (delivery_id, reconciliation_id) DO UPDATE SET
        match_status = EXCLUDED.match_status,
        match_confidence = EXCLUDED.match_confidence,
        store_match = EXCLUDED.store_match,
        supplier_match = EXCLUDED.supplier_match,
        date_match = EXCLUDED.date_match,
        value_match = EXCLUDED.value_match,
        reference_match = EXCLUDED.reference_match,
        date_difference_days = EXCLUDED.date_difference_days,
        value_difference = EXCLUDED.value_difference,
        matched_by = EXCLUDED.matched_by,
        matched_at = EXCLUDED.matched_at,
        score_breakdown = EXCLUDED.score_breakdown,
        updated_at = NOW()`,
      [
        d.id,
        best.inv.reconciliation_id,
        status,
        best.scored.score,
        best.scored.storeMatch,
        best.scored.supplierMatch,
        best.scored.dateMatch,
        best.scored.valueMatch,
        best.scored.referenceMatch,
        best.scored.dateDifferenceDays,
        best.scored.valueDifference,
        status === 'AUTO_MATCHED' ? actor : null,
        status === 'AUTO_MATCHED' ? new Date().toISOString() : null,
        JSON.stringify(best.scored),
      ]
    );

    if (status === 'AUTO_MATCHED') {
      autoMatched += 1;
      lockedDelivery.add(String(d.id));
      lockedInvoice.add(String(best.inv.reconciliation_id));
      await writeAudit(actor, 'AUTO_MATCH_CREATED', {
        reconciliationId: best.inv.reconciliation_id,
        paymentBookSourceId: best.inv.payment_book_source_id,
        newValue: `${best.scored.score}%`,
        reason: `delivery ${d.id}`,
      });
      for (const key of [
        `WAITING_FOR_INVOICE:delivery:${d.id}`,
        `LATE_INVOICE:delivery:${d.id}`,
        `MISSING_INVOICE:delivery:${d.id}`,
        `UNMATCHED_DELIVERY:delivery:${d.id}`,
      ]) {
        await resolveExceptionKey(key, 'Invoice received and successfully matched.');
        exceptionsResolved += 1;
      }
      if (best.scored.valueDifference != null && Math.abs(best.scored.valueDifference) > cfg.valueTolerance) {
        await upsertException({
          exceptionKey: `VALUE_MISMATCH:match:${d.id}:${best.inv.reconciliation_id}`,
          exceptionType: 'VALUE_MISMATCH',
          priority: priorityFor('VALUE_MISMATCH', best.scored.valueDifference, cfg),
          store: d.store,
          supplier: d.supplier,
          deliveryId: d.id,
          reconciliationId: best.inv.reconciliation_id,
          paymentBookSourceId: best.inv.payment_book_source_id,
          title: `Value mismatch · ${d.supplier || ''} · ${d.store}`,
          description: `Delivery ${n(d.delivery_value)} vs invoice ${n(best.inv.effective_booking)}. Diff ${best.scored.valueDifference}.`,
          financialImpact: best.scored.valueDifference,
        });
        exceptionsOpened += 1;
      }
    } else {
      possibleMatches += 1;
      await upsertException({
        exceptionKey: `MANUAL_REVIEW:possible:${d.id}:${best.inv.reconciliation_id}`,
        exceptionType: 'MANUAL_REVIEW',
        priority: 'MEDIUM',
        store: d.store,
        supplier: d.supplier,
        deliveryId: d.id,
        reconciliationId: best.inv.reconciliation_id,
        paymentBookSourceId: best.inv.payment_book_source_id,
        title: `Possible match ${best.scored.score}% · ${d.supplier || ''} · ${d.store}`,
        description: 'Review side-by-side and confirm or reject.',
        financialImpact: best.scored.valueDifference,
      });
      exceptionsOpened += 1;
    }
  }

  // Invoice-side exceptions (no delivery data required)
  for (const inv of invoices.rows) {
    const booking = n(inv.effective_booking) ?? n(inv.booking_value);
    if (!inv.has_image) {
      await upsertException({
        exceptionKey: `MISSING_IMAGE:recon:${inv.reconciliation_id}`,
        exceptionType: 'MISSING_IMAGE',
        priority: priorityFor('MISSING_IMAGE', booking, cfg),
        store: inv.store,
        supplier: inv.supplier,
        reconciliationId: inv.reconciliation_id,
        paymentBookSourceId: inv.payment_book_source_id,
        title: `Missing invoice image · ${inv.supplier_invoice_number || inv.supplier || ''}`,
        description: 'Payment Book / reconciliation row has no Google Drive invoice image.',
        financialImpact: booking,
      });
      exceptionsOpened += 1;
    } else {
      await resolveExceptionKey(`MISSING_IMAGE:recon:${inv.reconciliation_id}`, 'Invoice image now available.');
      exceptionsResolved += 1;
    }

    const incomplete: string[] = [];
    if (n(inv.booking_value) == null) incomplete.push('Booking value missing');
    if (n(inv.scan_value) == null) incomplete.push('Scan value missing');
    if (!inv.supplier) incomplete.push('Supplier missing');
    if (!inv.supplier_invoice_number) incomplete.push('Invoice number missing');
    if (incomplete.length) {
      await upsertException({
        exceptionKey: `INCOMPLETE_INVOICE:recon:${inv.reconciliation_id}`,
        exceptionType: 'INCOMPLETE_INVOICE',
        priority: priorityFor('INCOMPLETE_INVOICE', booking, cfg),
        store: inv.store,
        supplier: inv.supplier,
        reconciliationId: inv.reconciliation_id,
        paymentBookSourceId: inv.payment_book_source_id,
        title: `Incomplete invoice · ${inv.supplier_invoice_number || ''}`,
        description: incomplete.join('; '),
        financialImpact: booking,
      });
      exceptionsOpened += 1;
    } else {
      await resolveExceptionKey(`INCOMPLETE_INVOICE:recon:${inv.reconciliation_id}`, 'Invoice fields complete.');
      exceptionsResolved += 1;
    }

    if (inv.recon_status === 'CLAIM_REQUIRED' || (n(inv.claim_value) || 0) > 0) {
      await upsertException({
        exceptionKey: `CLAIM_REQUIRED:recon:${inv.reconciliation_id}`,
        exceptionType: 'CLAIM_REQUIRED',
        priority: priorityFor('CLAIM_REQUIRED', n(inv.claim_value) || booking, cfg),
        store: inv.store,
        supplier: inv.supplier,
        reconciliationId: inv.reconciliation_id,
        paymentBookSourceId: inv.payment_book_source_id,
        title: `Claim required · ${inv.supplier_invoice_number || inv.supplier || ''}`,
        description: 'Reconciliation or Payment Book indicates a claim.',
        financialImpact: n(inv.claim_value) || booking,
      });
      exceptionsOpened += 1;
    }

    if (inv.source_changed_after_review) {
      await upsertException({
        exceptionKey: `SOURCE_CHANGED_AFTER_REVIEW:recon:${inv.reconciliation_id}`,
        exceptionType: 'SOURCE_CHANGED_AFTER_REVIEW',
        priority: 'HIGH',
        store: inv.store,
        supplier: inv.supplier,
        reconciliationId: inv.reconciliation_id,
        paymentBookSourceId: inv.payment_book_source_id,
        title: `Source changed after review · ${inv.supplier_invoice_number || ''}`,
        description: 'Google Payment Book source changed after a prior reconciliation review.',
        financialImpact: booking,
      });
      exceptionsOpened += 1;
    }
  }

  const dups = await pool.query(
    `SELECT c.id, c.score, c.status, c.source_record_a, c.source_record_b,
            a.store AS a_store, a.supplier AS a_supplier, a.booking_value AS a_booking, a.supplier_invoice_number AS a_inv,
            ra.id AS a_recon, rb.id AS b_recon
     FROM invoice_duplicate_candidates c
     JOIN payment_book_source a ON a.id = c.source_record_a
     JOIN payment_book_source b ON b.id = c.source_record_b
     LEFT JOIN invoice_reconciliation ra ON ra.payment_book_source_id = a.id
     LEFT JOIN invoice_reconciliation rb ON rb.payment_book_source_id = b.id
     WHERE c.status IN ('PENDING','CONFIRMED')
     LIMIT 5000`
  );
  for (const d of dups.rows) {
    const type: ExceptionType = d.status === 'CONFIRMED' ? 'CONFIRMED_DUPLICATE' : 'POSSIBLE_DUPLICATE';
    await upsertException({
      exceptionKey: `${type}:dup:${d.id}`,
      exceptionType: type,
      priority: priorityFor(type, n(d.a_booking), cfg),
      store: d.a_store,
      supplier: d.a_supplier,
      reconciliationId: d.a_recon,
      paymentBookSourceId: d.source_record_a,
      duplicateCandidateId: d.id,
      title: `${type === 'CONFIRMED_DUPLICATE' ? 'Confirmed' : 'Possible'} duplicate · ${d.a_inv || ''}`,
      description: `Duplicate candidate score ${d.score}.`,
      financialImpact: n(d.a_booking),
    });
    exceptionsOpened += 1;
  }

  return {
    deliveriesScanned: deliveries.rows.length,
    invoicesScanned: invoices.rows.length,
    autoMatched,
    possibleMatches,
    exceptionsOpened,
    exceptionsResolved,
    deliveryDataPresent: deliveries.rows.length > 0,
  };
}
