import { Store, Supplier } from '../types';
import { readJson } from './readJson';

export async function fetchDirectoryStores(): Promise<{ success: boolean; stores: Store[]; error?: string }> {
  const res = await fetch('/api/directory/stores');
  return readJson(res, { success: false, stores: [] });
}

export async function saveDirectoryStore(payload: Partial<Store> & { storeCode: string; storeName: string }) {
  const res = await fetch('/api/directory/stores', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJson<{ success: boolean; store?: Store; error?: string }>(res, { success: false });
}

export async function updateDirectoryStore(id: string, payload: Partial<Store>) {
  const res = await fetch(`/api/directory/stores/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJson<{ success: boolean; store?: Store; error?: string }>(res, { success: false });
}

export async function fetchDirectorySuppliers(): Promise<{ success: boolean; suppliers: Supplier[]; error?: string }> {
  const res = await fetch('/api/directory/suppliers');
  return readJson(res, { success: false, suppliers: [] });
}

export async function saveDirectorySupplier(payload: Partial<Supplier> & { supplierCode: string; supplierName: string }) {
  const res = await fetch('/api/directory/suppliers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJson<{ success: boolean; supplier?: Supplier; error?: string }>(res, { success: false });
}

export async function updateDirectorySupplier(id: string, payload: Partial<Supplier>) {
  const res = await fetch(`/api/directory/suppliers/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJson<{ success: boolean; supplier?: Supplier; error?: string }>(res, { success: false });
}

export async function deleteDirectorySupplier(id: string) {
  const res = await fetch(`/api/directory/suppliers/${encodeURIComponent(id)}`, { method: 'DELETE' });
  return readJson<{ success: boolean; error?: string }>(res, { success: false });
}

export async function importPaymentBookSuppliers() {
  const res = await fetch('/api/directory/suppliers/import-payment-book', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  return readJson<{ success: boolean; inserted?: number; deleted?: number; totalNames?: number; suppliers?: Supplier[]; error?: string }>(
    res,
    { success: false }
  );
}
