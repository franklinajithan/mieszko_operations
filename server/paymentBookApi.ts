import type { Express, Request, Response } from 'express';
import { PAYMENT_BOOK_STORES } from './paymentBookTypes';
import { configuredStoreTabs } from './paymentBookReader';
import { fetchDriveFile, getConfiguredServiceAccountEmail, getSpreadsheetTitle, isGoogleSheetsConfigured, isSafeDriveFileId, listSheetTitles } from './googleSheetsService';
import { deriveRowFields } from './paymentBookReader';
import { sourceKey } from './paymentBookParse';
import {
  appendPaymentBookSheetRow,
  applyPatchToRow,
  updatePaymentBookSheetRow,
  type WritableField,
} from './paymentBookWrite';
import { getInvoiceMediaForRow } from './paymentBookMedia';
import { cacheIsFresh, filterPaymentBookRows, getCachedPaymentBook, syncPaymentBookFromGoogle, upsertCachedRow } from './paymentBookSync';

function requireSyncAuth(req: Request, res: Response): boolean {
  const token = process.env.PAYMENT_BOOK_SYNC_TOKEN;
  if (!token) return true;
  const header = String(req.headers.authorization || '');
  const ok = header === `Bearer ${token}` || req.headers['x-sync-token'] === token;
  if (!ok) {
    res.status(401).json({ success: false, error: 'Unauthorised. Provide PAYMENT_BOOK_SYNC_TOKEN.' });
    return false;
  }
  return true;
}

function summarise(rows: ReturnType<typeof filterPaymentBookRows>) {
  const bookingTotal = rows.reduce((s, r) => s + (r.bookingValue || 0), 0);
  const claimsTotal = rows.reduce((s, r) => s + (r.claimValue || 0), 0);
  return {
    totalInvoices: rows.length,
    bookingTotal: Number(bookingTotal.toFixed(4)),
    totalClaims: Number(claimsTotal.toFixed(4)),
    valueMismatches: rows.filter((r) => r.matchStatus === 'MISMATCH').length,
    invoicesNotFullyChecked: rows.filter((r) => r.lineCheckStatus !== 'COMPLETE' && r.lineCheckStatus !== 'NOT AVAILABLE').length,
    dontPost: rows.filter((r) => r.dontPost).length,
  };
}

export function registerPaymentBookRoutes(app: Express) {
  app.get('/api/payment-book/media/:fileId', async (req, res) => {
    try {
      const fileId = String(req.params.fileId || '');
      if (!isSafeDriveFileId(fileId)) return res.status(400).json({ success: false, error: 'Invalid image id' });
      const file = await fetchDriveFile(fileId);
      const download = String(req.query.download || '') === '1';
      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('Cache-Control', 'private, max-age=300');
      if (download) {
        res.setHeader('Content-Disposition', `attachment; filename="${file.fileName.replace(/"/g, '')}"`);
      } else {
        res.setHeader('Content-Disposition', `inline; filename="${file.fileName.replace(/"/g, '')}"`);
      }
      res.send(file.buffer);
    } catch (err) {
      res.status(403).json({
        success: false,
        error: err instanceof Error ? err.message : 'Image not found',
        serviceAccountEmail: getConfiguredServiceAccountEmail(),
        hint: 'Share the Google Drive folder that stores invoice images with this service account as Viewer, and enable the Google Drive API in the same Cloud project.',
      });
    }
  });

  app.get('/api/payment-book/print', async (req, res) => {
    const ids = String(req.query.ids || '')
      .split(',')
      .map((s) => s.trim())
      .filter(isSafeDriveFileId)
      .slice(0, 20);
    const images: string[] = [];
    let error: string | null = null;
    for (const id of ids) {
      try {
        const file = await fetchDriveFile(id);
        images.push(`data:${file.mimeType};base64,${file.buffer.toString('base64')}`);
      } catch (err) {
        error = err instanceof Error ? err.message : String(err);
      }
    }
    const body = images.length
      ? images.map((src) => `<img src="${src}" style="max-width:100%;page-break-after:always;display:block;margin:0 auto 16px" />`).join('')
      : `<p>Could not load invoice images. ${error || ''} Share the Drive folder with ${getConfiguredServiceAccountEmail()} as Viewer.</p>`;
    res.type('html').send(`<!DOCTYPE html><html><head><title>Print invoice images</title></head>
      <body onload="setTimeout(function(){window.print()}, 400)">${body}</body></html>`);
  });
  app.get('/api/payment-book/status', async (_req, res) => {
    const cache = getCachedPaymentBook();
    res.json({
      configured: isGoogleSheetsConfigured(),
      connected: isGoogleSheetsConfigured() && !cache.lastError,
      lastSuccessfulSync: cache.lastSuccessfulSync,
      lastError: cache.lastError,
      storesFound: cache.storesFound.length,
      storeNames: cache.storesFound,
      missingTabs: cache.missingTabs,
      rowsLoaded: cache.rows.filter((r) => r.sourceActive !== false).length,
      cacheFresh: cacheIsFresh(),
      lastSyncLog: cache.lastSyncLog,
      serviceAccountEmail: getConfiguredServiceAccountEmail(),
    });
  });

  app.get('/api/payment-book/stores', async (_req, res) => {
    const wanted = configuredStoreTabs();
    let available: string[] = [];
    let error: string | null = null;
    try {
      if (isGoogleSheetsConfigured()) available = await listSheetTitles();
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }
    const stores = wanted.map((name) => ({
      name,
      tabExists: available.some((t) => t.toLowerCase() === name.toLowerCase()),
    }));
    res.json({
      success: !error,
      configured: isGoogleSheetsConfigured(),
      error,
      stores,
      availableTabs: available,
    });
  });

  app.get('/api/payment-book', async (req, res) => {
    const force = String(req.query.refresh || '') === '1';
    const cache = await syncPaymentBookFromGoogle(force).catch(() => getCachedPaymentBook());
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(2000, Math.max(1, Number(req.query.pageSize || 200)));
    const filtered = filterPaymentBookRows(cache.rows, req.query as Record<string, string>).sort(
      (a, b) => (b.rowNumber || 0) - (a.rowNumber || 0)
    );
    const start = (page - 1) * pageSize;
    const paged = filtered.slice(start, start + pageSize);

    res.json({
      success: !cache.lastError || cache.rows.length > 0,
      configured: isGoogleSheetsConfigured(),
      stale: Boolean(cache.lastError && cache.rows.length),
      lastSuccessfulSync: cache.lastSuccessfulSync,
      lastError: cache.lastError,
      summary: summarise(filtered),
      page,
      pageSize,
      total: filtered.length,
      rows: paged,
    });
  });

  app.get('/api/payment-book/store/:store', async (req, res) => {
    const cache = await syncPaymentBookFromGoogle(false).catch(() => getCachedPaymentBook());
    const filtered = filterPaymentBookRows(cache.rows, { ...(req.query as Record<string, string>), store: req.params.store });
    res.json({
      success: !cache.lastError || cache.rows.length > 0,
      store: req.params.store,
      lastSuccessfulSync: cache.lastSuccessfulSync,
      lastError: cache.lastError,
      summary: summarise(filtered),
      total: filtered.length,
      rows: filtered,
    });
  });

  app.get('/api/payment-book/rows/:id/media', async (req, res) => {
    try {
      const cache = getCachedPaymentBook();
      const existing = cache.rows.find((r) => r.id === req.params.id);
      if (!existing) return res.status(404).json({ success: false, error: 'Row not found. Refresh first.' });
      const items = await getInvoiceMediaForRow(existing.sheetName, existing.rowNumber, existing.invoiceImageUrls || []);
      if (existing.invoiceLink && items.length === 0) {
        items.push({
          url: existing.invoiceLink,
          previewUrl: existing.invoiceLink,
          kind: /\.pdf($|\?)/i.test(existing.invoiceLink) ? 'pdf' : 'image',
        });
      }
      res.json({ success: true, items });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err), items: [] });
    }
  });

  app.patch('/api/payment-book/rows/:id', async (req, res) => {
    try {
      const cache = getCachedPaymentBook();
      const existing = cache.rows.find((r) => r.id === req.params.id);
      if (!existing) return res.status(404).json({ success: false, error: 'Row not found in Payment Book cache. Refresh first.' });
      const patch = { ...(req.body || {}) } as Partial<Record<WritableField, unknown>>;
      delete patch.dateTime;
      delete patch.invoiceDate;
      delete patch.supplierName;
      delete patch.supplierInvoiceNumber;
      delete patch.creditIssue;
      await updatePaymentBookSheetRow(existing.sheetName, existing.rowNumber, patch);
      const updated = deriveRowFields(applyPatchToRow(existing, patch));
      upsertCachedRow(updated);
      res.json({ success: true, message: 'Saved to Google Sheets', row: updated });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/payment-book/rows', async (req, res) => {
    try {
      const store = String(req.body?.store || '');
      if (!store) return res.status(400).json({ success: false, error: 'Store is required' });
      const fields = (req.body || {}) as Partial<Record<WritableField, unknown>>;
      const written = await appendPaymentBookSheetRow(store, fields);
      const row = deriveRowFields({
        id: sourceKey(written.sheetName, written.rowNumber),
        businessKey: `${store}|${fields.supplierName || ''}|${fields.supplierInvoiceNumber || ''}|`,
        sheetName: written.sheetName,
        store,
        rowNumber: written.rowNumber,
        dateTime: fields.dateTime != null ? String(fields.dateTime) : new Date().toISOString(),
        supplierName: fields.supplierName != null ? String(fields.supplierName) : null,
        supplierInvoiceNumber: fields.supplierInvoiceNumber != null ? String(fields.supplierInvoiceNumber) : null,
        invoiceDate: fields.invoiceDate != null ? String(fields.invoiceDate) : null,
        creditIssue: fields.creditIssue != null ? String(fields.creditIssue) : null,
        internalInvoiceNumber: fields.internalInvoiceNumber != null ? String(fields.internalInvoiceNumber) : null,
        bookingValue: fields.bookingValue != null ? Number(fields.bookingValue) : null,
        claimValue: fields.claimValue != null ? Number(fields.claimValue) : null,
        scannedBy: fields.scannedBy != null ? String(fields.scannedBy) : null,
        scanValue: fields.scanValue != null ? Number(fields.scanValue) : null,
        linesChecked: fields.linesChecked != null ? Number(fields.linesChecked) : null,
        invoiceLines: fields.invoiceLines != null ? Number(fields.invoiceLines) : null,
        checkedBy: fields.checkedBy != null ? String(fields.checkedBy) : null,
        bookedBy: fields.bookedBy != null ? String(fields.bookedBy) : null,
        dontPost: fields.dontPost === true || String(fields.dontPost).toLowerCase() === 'yes',
        comments: fields.comments != null ? String(fields.comments) : null,
        sourceSheet: written.sheetName,
        sourceRowNumber: written.rowNumber,
        sourceStore: store,
        sourceLastSyncedAt: new Date().toISOString(),
        sourceActive: true,
        syncSource: 'google_sheets',
      });
      upsertCachedRow(row);
      res.json({ success: true, message: `Added to ${written.sheetName} row ${written.rowNumber}`, row });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/payment-book/sync', async (req, res) => {
    if (!requireSyncAuth(req, res)) return;
    const { syncPaymentBookIntoDatabase } = await import('./invoiceReconciliationApi');
    const { dbReady } = await import('./db/pool');
    if (await dbReady()) {
      const result = await syncPaymentBookIntoDatabase(true);
      const active = result.google.rows.filter((r) => r.sourceActive !== false);
      return res.json({
        success: result.success,
        googleSheetWrites: 'NONE',
        message: result.success
          ? `Payment Book synced into the application database. Read ${result.db?.rowsRead}, inserted ${result.db?.rowsInserted}, updated ${result.db?.rowsUpdated}, unchanged ${result.db?.rowsUnchanged}, inactive ${result.db?.rowsMarkedInactive}, re-review ${result.db?.recordsRequiringReReview}.`
          : result.google.lastError,
        lastSuccessfulSync: result.google.lastSuccessfulSync,
        lastError: result.google.lastError,
        storesFound: result.google.storesFound.length,
        rowsLoaded: active.length,
        lastSyncLog: result.google.lastSyncLog,
        db: result.db,
      });
    }
    const cache = await syncPaymentBookFromGoogle(true);
    const active = cache.rows.filter((r) => r.sourceActive !== false);
    res.json({
      success: cache.lastSyncLog?.success === true,
      message: cache.lastSyncLog?.success
        ? `Payment Book refreshed successfully. ${active.length} rows loaded from ${cache.storesFound.length} stores.`
        : `Unable to refresh Payment Book from Google Sheets.${cache.lastSuccessfulSync ? ` Last successful data: ${cache.lastSuccessfulSync}` : ''}`,
      lastSuccessfulSync: cache.lastSuccessfulSync,
      lastError: cache.lastError,
      storesFound: cache.storesFound.length,
      rowsLoaded: active.length,
      lastSyncLog: cache.lastSyncLog,
    });
  });

  app.get('/api/payment-book/test', async (_req, res) => {
    if (!isGoogleSheetsConfigured()) {
      return res.json({
        success: false,
        checks: ['✗ Credentials not loaded — set GOOGLE_SHEETS_SPREADSHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY'],
      });
    }
    const checks: string[] = ['✓ Credentials loaded'];
    try {
      const title = await getSpreadsheetTitle();
      checks.push('✓ Google authentication successful');
      checks.push(`✓ Payment Book spreadsheet found: ${title}`);
      const tabs = await listSheetTitles();
      const wanted = configuredStoreTabs();
      const found = wanted.filter((s) => tabs.some((t) => t.toLowerCase() === s.toLowerCase()));
      checks.push(`✓ ${found.length} store tabs found (${found.join(', ') || 'none'})`);
      const cache = await syncPaymentBookFromGoogle(true);
      for (const store of found) {
        const n = cache.rows.filter((r) => r.store === store && r.sourceActive !== false).length;
        checks.push(`✓ ${store}: ${n} records`);
      }
      res.json({ success: cache.lastSyncLog?.success === true, checks, lastError: cache.lastError });
    } catch (err) {
      checks.push(`✗ ${err instanceof Error ? err.message : String(err)}`);
      res.json({ success: false, checks });
    }
  });

  void PAYMENT_BOOK_STORES;
}
