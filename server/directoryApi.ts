import type { Express, Request, Response } from 'express';
import { dbReady } from './db/pool';
import {
  createStore,
  createSupplier,
  listStores,
  listSuppliers,
  paymentBookSupplierNames,
  replaceSuppliersFromNames,
  deleteSupplier,
  updateStore,
  updateSupplier,
} from './directoryDb';
import { getCachedPaymentBook } from './paymentBookSync';

async function requireDb(res: Response): Promise<boolean> {
  if (await dbReady()) return true;
  res.status(503).json({
    success: false,
    error: 'PostgreSQL is not available. Start it with docker compose up -d.',
  });
  return false;
}

function fail(res: Response, err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  const conflict = /duplicate|unique/i.test(message);
  res.status(conflict ? 409 : 400).json({ success: false, error: message });
}

export function registerDirectoryRoutes(app: Express) {
  app.get('/api/directory/stores', async (_req, res) => {
    if (!(await requireDb(res))) return;
    res.json({ success: true, stores: await listStores() });
  });

  app.post('/api/directory/stores', async (req: Request, res: Response) => {
    if (!(await requireDb(res))) return;
    try {
      res.json({ success: true, store: await createStore(req.body || {}) });
    } catch (err) {
      fail(res, err);
    }
  });

  app.patch('/api/directory/stores/:id', async (req, res) => {
    if (!(await requireDb(res))) return;
    try {
      res.json({ success: true, store: await updateStore(req.params.id, req.body || {}) });
    } catch (err) {
      fail(res, err);
    }
  });

  app.get('/api/directory/suppliers', async (_req, res) => {
    if (!(await requireDb(res))) return;
    res.json({ success: true, suppliers: await listSuppliers() });
  });

  app.post('/api/directory/suppliers', async (req, res) => {
    if (!(await requireDb(res))) return;
    try {
      res.json({ success: true, supplier: await createSupplier(req.body || {}) });
    } catch (err) {
      fail(res, err);
    }
  });

  app.patch('/api/directory/suppliers/:id', async (req, res) => {
    if (!(await requireDb(res))) return;
    try {
      res.json({ success: true, supplier: await updateSupplier(req.params.id, req.body || {}) });
    } catch (err) {
      fail(res, err);
    }
  });

  app.delete('/api/directory/suppliers/:id', async (req, res) => {
    if (!(await requireDb(res))) return;
    try {
      await deleteSupplier(req.params.id);
      res.json({ success: true });
    } catch (err) {
      fail(res, err);
    }
  });

  app.post('/api/directory/suppliers/import-payment-book', async (_req, res) => {
    if (!(await requireDb(res))) return;
    try {
      const fromDb = await paymentBookSupplierNames();
      const fromCache = (getCachedPaymentBook().rows || []).map((r) => (r.supplierName || '').trim()).filter(Boolean);
      const names = [...new Set([...fromDb, ...fromCache])];
      if (!names.length) {
        return res.status(400).json({
          success: false,
          error: 'No Payment Book suppliers found. Sync Payment Book first, then import again.',
        });
      }
      const result = await replaceSuppliersFromNames(names);
      res.json({
        success: true,
        deleted: result.deleted,
        inserted: result.inserted,
        totalNames: names.length,
        suppliers: await listSuppliers(),
      });
    } catch (err) {
      fail(res, err);
    }
  });
}
