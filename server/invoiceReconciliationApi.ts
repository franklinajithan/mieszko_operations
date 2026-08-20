import type { Express, Request, Response } from 'express';
import { dbReady } from './db/pool';
import { syncPaymentBookFromGoogle, getCachedPaymentBook } from './paymentBookSync';
import { runInvoiceDeliveryMatching } from './exceptionMatchingEngine';
import { upsertPaymentBookSource } from './paymentBookDb';
import {
  addAdjustment,
  applyReconciliationAction,
  getWorkbenchRow,
  listSupplierNames,
  lastSyncRun,
  listAudit,
  listWorkbench,
  saveSyncRun,
  scanDuplicateCandidates,
  storeSummaries,
  summariseWorkbench,
  supplierSummaries,
  writeAudit,
} from './invoiceReconciliationDb';
import { migrateJsonReconciliation } from './invoiceReconciliationMigrate';

function q(req: Request) {
  return {
    view: String(req.query.view || 'work'),
    store: String(req.query.store || ''),
    supplier: String(req.query.supplier || ''),
    invoiceStart: String(req.query.invoiceStart || req.query.startDate || ''),
    invoiceEnd: String(req.query.invoiceEnd || req.query.endDate || ''),
    pbStart: String(req.query.pbStart || ''),
    pbEnd: String(req.query.pbEnd || ''),
    status: String(req.query.status || ''),
    duplicate: String(req.query.duplicate || ''),
    claim: String(req.query.claim || ''),
    image: String(req.query.image || ''),
    search: String(req.query.search || ''),
    sort: String(req.query.sort || 'paymentBookDate'),
    dir: String(req.query.dir || 'desc'),
    page: Number(req.query.page || 1),
    pageSize: Number(req.query.pageSize || 80),
  };
}

async function requireDb(res: Response): Promise<boolean> {
  if (await dbReady()) return true;
  res.status(503).json({
    success: false,
    error: 'PostgreSQL is not available. Start it with docker compose up -d and set DATABASE_URL.',
  });
  return false;
}

/** Google Payment Book is read-only. This path only reads Sheets then writes PostgreSQL. */
export async function syncPaymentBookIntoDatabase(forceGoogle = true) {
  const cache = await syncPaymentBookFromGoogle(forceGoogle);
  if (!cache.lastSyncLog?.success && !cache.rows.length) {
    return { success: false, google: cache, db: null as null };
  }
  const stats = await upsertPaymentBookSource(cache.rows.filter((r) => r.sourceActive !== false));
  await migrateJsonReconciliation();
  await scanDuplicateCandidates();
  await saveSyncRun({ success: true, ...stats });
  let matching: Awaited<ReturnType<typeof runInvoiceDeliveryMatching>> | null = null;
  try {
    matching = await runInvoiceDeliveryMatching('payment-book-sync');
  } catch {
    matching = null;
  }
  return { success: true, google: cache, db: stats, matching };
}

export function registerInvoiceReconciliationRoutes(app: Express) {
  app.post('/api/invoice-reconciliation/sync', async (_req, res) => {
    if (!(await requireDb(res))) return;
    try {
      const result = await syncPaymentBookIntoDatabase(true);
      res.json({
        success: result.success,
        googleSheetWrites: 'NONE',
        lastSuccessfulSync: result.google.lastSuccessfulSync,
        lastError: result.google.lastError,
        rowsRead: result.db?.rowsRead,
        rowsInserted: result.db?.rowsInserted,
        rowsUpdated: result.db?.rowsUpdated,
        rowsUnchanged: result.db?.rowsUnchanged,
        rowsMarkedInactive: result.db?.rowsMarkedInactive,
        recordsRequiringReReview: result.db?.recordsRequiringReReview,
        matching: (result as { matching?: unknown }).matching ?? null,
        lastSync: await lastSyncRun(),
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/api/invoice-reconciliation/sync/status', async (_req, res) => {
    if (!(await requireDb(res))) return;
    res.json({ success: true, lastSync: await lastSyncRun(), google: getCachedPaymentBook().lastSyncLog });
  });

  app.get('/api/invoice-reconciliation', async (req, res) => {
    if (!(await requireDb(res))) return;
    try {
      const query = q(req);
      const [summary, list] = await Promise.all([summariseWorkbench(query), listWorkbench(query)]);
      res.json({ success: true, postgres: 'Connected', googleSheetWrites: 'NONE', summary, ...list });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/api/invoice-reconciliation/stores', async (req, res) => {
    if (!(await requireDb(res))) return;
    const stores = await storeSummaries(q(req));
    res.json({ success: true, stores });
  });

  app.get('/api/invoice-reconciliation/supplier-names', async (req, res) => {
    if (!(await requireDb(res))) return;
    const names = await listSupplierNames(q(req));
    res.json({ success: true, suppliers: names });
  });

  app.get('/api/invoice-reconciliation/suppliers', async (req, res) => {
    if (!(await requireDb(res))) return;
    const suppliers = await supplierSummaries(q(req));
    res.json({ success: true, suppliers });
  });

  app.get('/api/invoice-reconciliation/compare', async (req, res) => {
    if (!(await requireDb(res))) return;
    const left = await getWorkbenchRow(String(req.query.a || ''));
    const right = await getWorkbenchRow(String(req.query.b || ''));
    if (!left || !right) return res.status(404).json({ success: false, error: 'Rows not found' });
    res.json({ success: true, left, right });
  });

  app.get('/api/invoice-reconciliation/audit/:id', async (req, res) => {
    if (!(await requireDb(res))) return;
    res.json({ success: true, audit: await listAudit(req.params.id) });
  });

  app.patch('/api/invoice-reconciliation/:id', async (req, res) => {
    if (!(await requireDb(res))) return;
    try {
      const row = await applyReconciliationAction(req.params.id, String(req.body?.action || 'VALID'), req.body || {});
      res.json({ success: true, googleSheetWrites: 'NONE', row });
    } catch (err) {
      res.status(404).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/invoice-reconciliation/:id/adjustments', async (req, res) => {
    if (!(await requireDb(res))) return;
    try {
      const row = await addAdjustment(
        req.params.id,
        String(req.body?.fieldName || 'booking_value'),
        String(req.body?.adjustedValue ?? ''),
        String(req.body?.reason || ''),
        String(req.body?.createdBy || req.body?.reviewedBy || 'Office')
      );
      res.json({ success: true, googleSheetWrites: 'NONE', row });
    } catch (err) {
      res.status(400).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/invoice-reconciliation/bulk', async (req, res) => {
    if (!(await requireDb(res))) return;
    const action = String(req.body?.action || '');
    if (action !== 'VALID' && action !== 'IGNORE') {
      return res.status(400).json({ success: false, error: 'Bulk confirm duplicate is not allowed. Only Mark Valid or Ignore.' });
    }
    const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids : [];
    let updated = 0;
    for (const id of ids.slice(0, 200)) {
      await applyReconciliationAction(id, action, req.body || {});
      updated += 1;
    }
    res.json({ success: true, googleSheetWrites: 'NONE', updated });
  });

  app.post('/api/invoice-reconciliation/cluster', async (req, res) => {
    if (!(await requireDb(res))) return;
    const keepId = String(req.body?.keepId || '');
    const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids : [];
    await applyReconciliationAction(keepId, 'KEEP_ORIGINAL', req.body || {});
    for (const id of ids) {
      if (id === keepId) continue;
      await applyReconciliationAction(id, 'DUPLICATE', { ...req.body, duplicateOfId: keepId });
    }
    await writeAudit({
      actor: String(req.body?.reviewedBy || 'Office'),
      action: 'KEEP_ORIGINAL_CLUSTER',
      reason: String(req.body?.notes || ''),
    });
    res.json({ success: true, googleSheetWrites: 'NONE' });
  });
}
