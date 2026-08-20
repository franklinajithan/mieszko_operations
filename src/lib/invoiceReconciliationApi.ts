import { PAYMENT_BOOK_STORES } from './googlePaymentBookApi';
import { readJson } from './readJson';

export const RECONCILIATION_STORES = PAYMENT_BOOK_STORES;

function qs(params: Record<string, string | undefined>) {
  const u = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v) u.set(k, v);
  });
  return u.toString();
}

async function apiJson(res: Response) {
  return readJson(res, { success: false, error: 'Empty response' });
}

export async function fetchReconciliation(params: Record<string, string | undefined> = {}) {
  const res = await fetch(`/api/invoice-reconciliation?${qs(params)}`);
  return apiJson(res);
}

export async function fetchReconciliationStores(params: Record<string, string | undefined> = {}) {
  const res = await fetch(`/api/invoice-reconciliation/stores?${qs(params)}`);
  return apiJson(res);
}

export async function fetchReconciliationSupplierNames(params: Record<string, string | undefined> = {}) {
  const res = await fetch(`/api/invoice-reconciliation/supplier-names?${qs(params)}`);
  return apiJson(res);
}

export async function fetchReconciliationSuppliers(params: Record<string, string | undefined> = {}) {
  const res = await fetch(`/api/invoice-reconciliation/suppliers?${qs(params)}`);
  return apiJson(res);
}

export async function fetchReconciliationCompare(a: string, b: string) {
  const res = await fetch(`/api/invoice-reconciliation/compare?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`);
  return apiJson(res);
}

export async function fetchReconciliationAudit(id: string) {
  const res = await fetch(`/api/invoice-reconciliation/audit/${encodeURIComponent(id)}`);
  return apiJson(res);
}

export async function patchReconciliation(id: string, body: Record<string, unknown>) {
  const res = await fetch(`/api/invoice-reconciliation/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return apiJson(res);
}

export async function bulkReconciliation(ids: string[], action: 'VALID' | 'IGNORE', reviewedBy: string, notes?: string) {
  const res = await fetch('/api/invoice-reconciliation/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, action, reviewedBy, notes }),
  });
  return apiJson(res);
}

export async function keepOriginalInCluster(keepId: string, ids: string[], reviewedBy: string, notes?: string) {
  const res = await fetch('/api/invoice-reconciliation/cluster', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keepId, ids, reviewedBy, notes }),
  });
  return apiJson(res);
}

export async function syncInvoiceReconciliation() {
  const res = await fetch('/api/invoice-reconciliation/sync', { method: 'POST' });
  return apiJson(res);
}

export async function addReconciliationAdjustment(
  id: string,
  body: { fieldName: string; adjustedValue: string; reason: string; createdBy: string }
) {
  const res = await fetch(`/api/invoice-reconciliation/${encodeURIComponent(id)}/adjustments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return apiJson(res);
}
