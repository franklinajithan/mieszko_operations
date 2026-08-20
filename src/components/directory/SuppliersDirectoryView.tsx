import React, { useState } from 'react';
import { Download, Plus, Save, Trash2, Truck } from 'lucide-react';
import { Supplier } from '../../types';
import { deleteDirectorySupplier, importPaymentBookSuppliers, saveDirectorySupplier, updateDirectorySupplier } from '../../lib/directoryApi';

const empty: Omit<Supplier, 'id' | 'createdAt' | 'updatedAt'> = {
  supplierCode: '',
  supplierName: '',
  contactName: '',
  email: '',
  claimEmail: '',
  accountsEmail: '',
  phone: '',
  address: '',
  paymentTerms: '',
  notes: '',
  active: true,
};

export function SuppliersDirectoryView({
  suppliers,
  onChange,
}: {
  suppliers: Supplier[];
  onChange: (suppliers: Supplier[]) => void;
}) {
  const [form, setForm] = useState({ ...empty });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const set = (key: string, value: string | boolean) => setForm((prev) => ({ ...prev, [key]: value }));

  const startEdit = (supplier: Supplier) => {
    setEditingId(supplier.id);
    setForm({ ...empty, ...supplier });
    setError('');
  };

  const reset = () => {
    setEditingId(null);
    setForm({ ...empty });
    setError('');
  };

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const result = editingId
        ? await updateDirectorySupplier(editingId, form)
        : await saveDirectorySupplier(form);
      if (!result.success || !result.supplier) throw new Error(result.error || 'Could not save supplier.');
      const next = editingId
        ? suppliers.map((s) => (s.id === editingId ? result.supplier! : s))
        : [...suppliers, result.supplier];
      onChange(next.sort((a, b) => a.supplierName.localeCompare(b.supplierName)));
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (supplier: Supplier) => {
    if (!window.confirm(`Delete supplier ${supplier.supplierName}?`)) return;
    setSaving(true);
    setError('');
    try {
      const result = await deleteDirectorySupplier(supplier.id);
      if (!result.success) throw new Error(result.error || 'Could not delete supplier.');
      onChange(suppliers.filter((s) => s.id !== supplier.id));
      if (editingId === supplier.id) reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const importFromPaymentBook = async () => {
    setSaving(true);
    setError('');
    try {
      const result = await importPaymentBookSuppliers();
      if (!result.success) throw new Error(result.error || 'Import failed. Sync Payment Book first.');
      if (result.suppliers) onChange(result.suppliers);
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const visible = suppliers.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${s.supplierCode} ${s.supplierName} ${s.email} ${s.claimEmail}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 inline-flex items-center gap-2">
            <Truck className="w-5 h-5 text-emerald-700" /> Suppliers
          </h2>
          <p className="text-sm text-slate-500 mt-1">Saved in PostgreSQL. Claim emails are used when sending complaints.</p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => {
            if (window.confirm('Delete all current suppliers and replace them with unique names from Payment Book?')) {
              void importFromPaymentBook();
            }
          }}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border bg-white text-sm font-semibold"
        >
          <Download className="w-4 h-4" /> Delete list and import Payment Book
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <h3 className="text-sm font-bold">{editingId ? 'Edit supplier' : 'Add supplier'}</h3>
        {error && <p className="text-sm text-rose-700 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">{error}</p>}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Field label="Supplier code *" value={form.supplierCode} onChange={(v) => set('supplierCode', v)} />
          <Field label="Supplier name *" value={form.supplierName} onChange={(v) => set('supplierName', v)} />
          <Field label="Contact name" value={form.contactName} onChange={(v) => set('contactName', v)} />
          <Field label="Phone" value={form.phone} onChange={(v) => set('phone', v)} />
          <Field label="Email" value={form.email} onChange={(v) => set('email', v)} />
          <Field label="Claim email" value={form.claimEmail} onChange={(v) => set('claimEmail', v)} />
          <Field label="Accounts email" value={form.accountsEmail} onChange={(v) => set('accountsEmail', v)} />
          <Field label="Payment terms" value={form.paymentTerms} onChange={(v) => set('paymentTerms', v)} />
          <label className="text-xs font-bold text-slate-600 sm:col-span-2">
            Address
            <input value={form.address} onChange={(e) => set('address', e.target.value)} className="mt-1 w-full border rounded-lg px-2 py-1.5 text-sm" />
          </label>
          <label className="text-xs font-bold text-slate-600 sm:col-span-2">
            Notes
            <input value={form.notes || ''} onChange={(e) => set('notes', e.target.value)} className="mt-1 w-full border rounded-lg px-2 py-1.5 text-sm" />
          </label>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-semibold">
          <input type="checkbox" checked={form.active} onChange={(e) => set('active', e.target.checked)} />
          Active
        </label>
        <div className="flex gap-2">
          <button type="button" disabled={saving} onClick={() => void save()} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-emerald-700 text-white text-sm font-bold disabled:opacity-60">
            {editingId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {saving ? 'Saving…' : editingId ? 'Save supplier' : 'Add supplier'}
          </button>
          {editingId && (
            <>
              <button type="button" onClick={reset} className="px-3 py-2 rounded-lg border text-sm font-semibold">Cancel</button>
              <button type="button" disabled={saving} onClick={() => void remove({ ...form, id: editingId } as Supplier)} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-red-600 text-white text-sm font-bold disabled:opacity-60">
                <Trash2 className="w-4 h-4" /> Delete
              </button>
            </>
          )}
        </div>
      </div>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search suppliers"
        className="w-full max-w-md border rounded-lg px-3 py-2 text-sm"
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="px-3 py-2">Code</th>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Contact</th>
              <th className="px-3 py-2">Claim email</th>
              <th className="px-3 py-2">Active</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {visible.map((s) => (
              <tr key={s.id} className="border-t">
                <td className="px-3 py-2 font-mono">{s.supplierCode}</td>
                <td className="px-3 py-2 font-medium">{s.supplierName}</td>
                <td className="px-3 py-2">{s.contactName}</td>
                <td className="px-3 py-2">{s.claimEmail || s.email || '—'}</td>
                <td className="px-3 py-2">{s.active ? 'Yes' : 'No'}</td>
                <td className="px-3 py-2 whitespace-nowrap">
                  <button type="button" className="text-teal-700 font-semibold text-xs mr-3" onClick={() => startEdit(s)}>Edit</button>
                  <button type="button" className="text-red-600 font-semibold text-xs inline-flex items-center gap-1" onClick={() => void remove(s)}>
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {visible.length === 0 && <p className="p-4 text-sm text-slate-500">No suppliers yet. Add one or import names from Payment Book.</p>}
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
