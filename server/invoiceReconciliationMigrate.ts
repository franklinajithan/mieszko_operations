import fs from 'fs';
import path from 'path';
import { getPool } from './db/pool';
import { writeAudit } from './invoiceReconciliationDb';

export async function migrateJsonReconciliation() {
  const pool = getPool();
  const done = await pool.query(`SELECT value FROM app_meta WHERE key = 'json_reconciliation_migrated'`);
  if (done.rows[0]?.value === 'true') return { migrated: 0, skipped: true };

  const file = path.join(process.cwd(), 'data', 'invoice-reconciliation.json');
  if (!fs.existsSync(file)) {
    await pool.query(`INSERT INTO app_meta (key, value) VALUES ('json_reconciliation_migrated', 'true') ON CONFLICT (key) DO UPDATE SET value = 'true', updated_at = NOW()`);
    return { migrated: 0, skipped: true };
  }

  let parsed: { records?: Record<string, any>; audit?: any[] } = {};
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return { migrated: 0, skipped: true };
  }

  let migrated = 0;
  for (const rec of Object.values(parsed.records || {})) {
    if (!rec?.reviewedAt && rec?.reconciliationStatus === 'UNREVIEWED') continue;
    const found = await pool.query(
      `SELECT r.id, s.id AS source_id FROM invoice_reconciliation r
       JOIN payment_book_source s ON s.id = r.payment_book_source_id
       WHERE s.source_key = $1 OR (s.source_sheet = $2 AND s.source_row_number = $3)`,
      [rec.paymentBookId, rec.sourceSheet || '', rec.sourceRowNumber || 0]
    );
    if (!found.rows[0]) continue;
    await pool.query(
      `UPDATE invoice_reconciliation SET
        status = $2,
        include_in_calculation = $3,
        manual_missing_value = $4,
        manual_loss_value = $5,
        review_notes = $6,
        reviewed_by = $7,
        reviewed_at = $8,
        source_hash_at_review = COALESCE($9, source_hash_at_review),
        source_changed_after_review = COALESCE($10, FALSE),
        updated_at = NOW()
       WHERE id = $1 AND reviewed_at IS NULL`,
      [
        found.rows[0].id,
        rec.reconciliationStatus || 'UNREVIEWED',
        rec.includeInCalculation !== false,
        rec.manualMissingValue ?? null,
        rec.manualLossValue ?? null,
        rec.reviewNotes || null,
        rec.reviewedBy || null,
        rec.reviewedAt || null,
        rec.sourceFingerprint || null,
        Boolean(rec.sourceChanged),
      ]
    );
    migrated += 1;
  }

  for (const entry of parsed.audit || []) {
    const src = await pool.query(`SELECT id FROM payment_book_source WHERE source_key = $1`, [entry.paymentBookId]);
    await writeAudit({
      actor: entry.user || 'Office',
      sourceId: src.rows[0]?.id,
      action: entry.action || 'MIGRATED',
      oldValue: entry.oldStatus || null,
      newValue: entry.newStatus || null,
      reason: entry.notes || 'Migrated from local JSON',
    });
  }

  await pool.query(
    `INSERT INTO app_meta (key, value) VALUES ('json_reconciliation_migrated', 'true')
     ON CONFLICT (key) DO UPDATE SET value = 'true', updated_at = NOW()`
  );
  return { migrated, skipped: false };
}
