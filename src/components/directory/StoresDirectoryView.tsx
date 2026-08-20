import React, { useState } from 'react';
import { Plus, Save, Store as StoreIcon } from 'lucide-react';
import { Store } from '../../types';
import { PAYMENT_BOOK_STORES } from '../../lib/googlePaymentBookApi';
import { saveDirectoryStore, updateDirectoryStore } from '../../lib/directoryApi';

const empty: Omit<Store, 'id' | 'createdAt' | 'updatedAt'> = {
  storeCode: '',
  storeName: '',
  companyName: 'Mieszko Retail Ltd',
  addressLine1: '',
  addressLine2: '',
  city: '',
  postcode: '',
  country: 'United Kingdom',
  telephone: '',
  email: '',
  managerName: '',
  managerEmail: '',
  status: 'ACTIVE',
};

export function StoresDirectoryView({
  stores,
  onChange,
}: {
  stores: Store[];
  onChange: (stores: Store[]) => void;
}) {
  const [form, setForm] = useState({ ...empty, paymentBookTab: '' as string });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (key: string, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const startEdit = (store: Store) => {
    setEditingId(store.id);
    setForm({
      ...store,
      paymentBookTab: (store as Store & { paymentBookTab?: string }).paymentBookTab || '',
    });
    setError('');
  };

  const reset = () => {
    setEditingId(null);
    setForm({ ...empty, paymentBookTab: '' });
    setError('');
  };

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const payload = { ...form, paymentBookTab: form.paymentBookTab };
      const result = editingId
        ? await updateDirectoryStore(editingId, payload)
        : await saveDirectoryStore(payload as Store);
      if (!result.success || !result.store) throw new Error(result.error || 'Could not save store.');
      const next = editingId ? stores.map((s) => (s.id === editingId ? result.store! : s)) : [...stores, result.store];
      onChange(next.sort((a, b) => a.storeName.localeCompare(b.storeName)));
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-slate-900 inline-flex items-center gap-2">
          <StoreIcon className="w-5 h-5 text-sky-700" /> Stores
        </h2>
        <p className="text-sm text-slate-500 mt-1">Saved in PostgreSQL. Link each store to a Payment Book tab.</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <h3 className="text-sm font-bold">{editingId ? 'Edit store' : 'Add store'}</h3>
        {error && <p className="text-sm text-rose-700 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">{error}</p>}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Field label="Store code *" value={form.storeCode} onChange={(v) => set('storeCode', v)} />
          <Field label="Store name *" value={form.storeName} onChange={(v) => set('storeName', v)} />
          <label className="text-xs font-bold text-slate-600">
            Payment Book tab
            <select value={form.paymentBookTab} onChange={(e) => set('paymentBookTab', e.target.value)} className="mt-1 w-full border rounded-lg px-2 py-1.5 text-sm">
              <option value="">None</option>
              {PAYMENT_BOOK_STORES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-600">
            Status
            <select value={form.status} onChange={(e) => set('status', e.target.value)} className="mt-1 w-full border rounded-lg px-2 py-1.5 text-sm">
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
            </select>
          </label>
          <Field label="Company" value={form.companyName} onChange={(v) => set('companyName', v)} />
          <Field label="Address" value={form.addressLine1} onChange={(v) => set('addressLine1', v)} />
          <Field label="City" value={form.city} onChange={(v) => set('city', v)} />
          <Field label="Postcode" value={form.postcode} onChange={(v) => set('postcode', v)} />
          <Field label="Telephone" value={form.telephone} onChange={(v) => set('telephone', v)} />
          <Field label="Email" value={form.email} onChange={(v) => set('email', v)} />
          <Field label="Manager" value={form.managerName} onChange={(v) => set('managerName', v)} />
          <Field label="Manager email" value={form.managerEmail} onChange={(v) => set('managerEmail', v)} />
        </div>
        <div className="flex gap-2">
          <button type="button" disabled={saving} onClick={() => void save()} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-sky-800 text-white text-sm font-bold disabled:opacity-60">
            {editingId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {saving ? 'Saving…' : editingId ? 'Save store' : 'Add store'}
          </button>
          {editingId && (
            <button type="button" onClick={reset} className="px-3 py-2 rounded-lg border text-sm font-semibold">Cancel</button>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="px-3 py-2">Code</th>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Payment Book</th>
              <th className="px-3 py-2">City</th>
              <th className="px-3 py-2">Manager</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {stores.map((s) => (
              <tr key={s.id} className="border-t">
                <td className="px-3 py-2 font-mono">{s.storeCode}</td>
                <td className="px-3 py-2 font-medium">{s.storeName}</td>
                <td className="px-3 py-2">{(s as Store & { paymentBookTab?: string }).paymentBookTab || '—'}</td>
                <td className="px-3 py-2">{s.city}</td>
                <td className="px-3 py-2">{s.managerName}</td>
                <td className="px-3 py-2">{s.status}</td>
                <td className="px-3 py-2">
                  <button type="button" className="text-teal-700 font-semibold text-xs" onClick={() => startEdit(s)}>Edit</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {stores.length === 0 && <p className="p-4 text-sm text-slate-500">No stores yet. Add one above.</p>}
      </div>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="text-xs font-bold text-slate-600">
      {label}
      <input value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 w-full border rounded-lg px-2 py-1.5 text-sm" />
    </label>
  );
}
