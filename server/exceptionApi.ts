import type { Express, Request, Response } from 'express';
import { dbReady } from './db/pool';
import { runInvoiceDeliveryMatching } from './exceptionMatchingEngine';
import {
  confirmManualMatch,
  controlDashboard,
  exceptionSummary,
  getExceptionDetail,
  importDeliveries,
  listExceptions,
  patchException,
  rejectMatch,
  storeDashboard,
  unmatchPair,
} from './exceptionDb';

async function requireDb(res: Response): Promise<boolean> {
  if (await dbReady()) return true;
  res.status(503).json({
    success: false,
    error: 'PostgreSQL is not available. Start docker compose and set DATABASE_URL.',
  });
  return false;
}

function q(req: Request) {
  return {
    store: String(req.query.store || ''),
    supplier: String(req.query.supplier || ''),
    type: String(req.query.type || ''),
    priority: String(req.query.priority || ''),
    status: String(req.query.status || ''),
    assignedTo: String(req.query.assignedTo || ''),
    startDate: String(req.query.startDate || ''),
    endDate: String(req.query.endDate || ''),
    search: String(req.query.search || ''),
    page: Number(req.query.page || 1),
    pageSize: Number(req.query.pageSize || 80),
    mine: String(req.query.mine || ''),
    currentUser: String(req.query.currentUser || ''),
  };
}

export function registerExceptionRoutes(app: Express) {
  app.get('/api/exceptions/summary', async (req, res) => {
    if (!(await requireDb(res))) return;
    try {
      res.json({ success: true, summary: await exceptionSummary(q(req)), dashboard: await controlDashboard() });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/api/exceptions/stores', async (_req, res) => {
    if (!(await requireDb(res))) return;
    try {
      res.json({ success: true, stores: await storeDashboard() });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/api/exceptions', async (req, res) => {
    if (!(await requireDb(res))) return;
    try {
      const list = await listExceptions(q(req));
      const summary = await exceptionSummary(q(req));
      const dashboard = await controlDashboard();
      res.json({ success: true, googleSheetWrites: 'NONE', summary, dashboard, ...list });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/api/exceptions/:id', async (req, res) => {
    if (!(await requireDb(res))) return;
    try {
      const detail = await getExceptionDetail(req.params.id);
      if (!detail) return res.status(404).json({ success: false, error: 'Not found' });
      res.json({ success: true, ...detail });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.patch('/api/exceptions/:id', async (req, res) => {
    if (!(await requireDb(res))) return;
    try {
      const row = await patchException(req.params.id, req.body || {});
      res.json({ success: true, exception: row });
    } catch (err) {
      res.status(400).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/exceptions/recalculate', async (req, res) => {
    if (!(await requireDb(res))) return;
    try {
      const actor = String(req.body?.actor || 'system');
      const result = await runInvoiceDeliveryMatching(actor);
      res.json({ success: true, googleSheetWrites: 'NONE', ...result });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/exceptions/match/confirm', async (req, res) => {
    if (!(await requireDb(res))) return;
    try {
      const { deliveryId, reconciliationId, actor } = req.body || {};
      if (!deliveryId || !reconciliationId) throw new Error('deliveryId and reconciliationId required');
      await confirmManualMatch(String(deliveryId), String(reconciliationId), String(actor || 'user'));
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/exceptions/match/reject', async (req, res) => {
    if (!(await requireDb(res))) return;
    try {
      const { deliveryId, reconciliationId, actor, reason } = req.body || {};
      await rejectMatch(String(deliveryId), String(reconciliationId), String(actor || 'user'), String(reason || ''));
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/exceptions/match/unmatch', async (req, res) => {
    if (!(await requireDb(res))) return;
    try {
      const { deliveryId, reconciliationId, actor, reason } = req.body || {};
      await unmatchPair(String(deliveryId), String(reconciliationId), String(actor || 'user'), String(reason || ''));
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/exceptions/bulk', async (req, res) => {
    if (!(await requireDb(res))) return;
    try {
      const { ids, action, assignedTo, actor } = req.body || {};
      if (!Array.isArray(ids) || !ids.length) throw new Error('ids required');
      if (action === 'ASSIGN') {
        for (const id of ids) await patchException(String(id), { assignedTo: String(assignedTo || ''), actor });
      } else if (action === 'IN_REVIEW') {
        for (const id of ids) await patchException(String(id), { status: 'IN_REVIEW', actor });
      } else if (action === 'RESOLVE_MISSING_IMAGES') {
        for (const id of ids) {
          const detail = await getExceptionDetail(String(id));
          if (detail?.exception?.exception_type === 'MISSING_IMAGE') {
            await patchException(String(id), {
              status: 'RESOLVED',
              resolution: 'Bulk resolved missing image',
              actor,
            });
          }
        }
      } else {
        throw new Error('Unsupported bulk action');
      }
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/deliveries/import', async (req, res) => {
    if (!(await requireDb(res))) return;
    try {
      const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
      const sourceFile = String(req.body?.sourceFile || 'upload.csv');
      const result = await importDeliveries(rows, sourceFile);
      const match = await runInvoiceDeliveryMatching(String(req.body?.actor || 'import'));
      res.json({ success: true, googleSheetWrites: 'NONE', ...result, matching: match });
    } catch (err) {
      res.status(400).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });
}
