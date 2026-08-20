import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Inbox, RefreshCw, Upload } from 'lucide-react';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';
import { PAYMENT_BOOK_STORES, formatGbp, formatPaymentBookDate } from '../../lib/googlePaymentBookApi';
import {
  bulkExceptions,
  confirmExceptionMatch,
  fetchExceptionDetail,
  fetchExceptionStores,
  fetchExceptions,
  importDeliveryRows,
  patchException,
  recalculateExceptions,
  rejectExceptionMatch,
} from '../../lib/exceptionsApi';

const EXCEPTION_TYPES = [
  'MISSING_INVOICE',
  'LATE_INVOICE',
  'WAITING_FOR_INVOICE',
  'UNMATCHED_DELIVERY',
  'UNMATCHED_INVOICE',
  'POSSIBLE_DUPLICATE',
  'CONFIRMED_DUPLICATE',
  'VALUE_MISMATCH',
  'MISSING_IMAGE',
  'INCOMPLETE_INVOICE',
  'CLAIM_REQUIRED',
  'CLAIM_PENDING',
  'CREDIT_NOTE_PENDING',
  'SOURCE_CHANGED_AFTER_REVIEW',
  'MANUAL_REVIEW',
];

function priorityBadge(p: string) {
  const map: Record<string, 'red' | 'amber' | 'blue' | 'slate'> = {
    CRITICAL: 'red',
    HIGH: 'amber',
    MEDIUM: 'blue',
    LOW: 'slate',
  };
  return <Badge variant={map[p] || 'slate'}>{p}</Badge>;
}

function mapHeader(h: string): string | null {
  const n = h.trim().toLowerCase();
  if (['store', 'store name', 'branch'].includes(n)) return 'store';
  if (['supplier', 'supplier name', 'vendor'].includes(n)) return 'supplier';
  if (['delivery date', 'date', 'delivered'].includes(n)) return 'deliveryDate';
  if (['delivery reference', 'reference', 'ref', 'grn', 'delivery no'].includes(n)) return 'deliveryReference';
  if (['po', 'purchase order', 'purchase order reference', 'po number'].includes(n)) return 'purchaseOrderReference';
  if (['value', 'delivery value', 'amount', 'net', 'total'].includes(n)) return 'deliveryValue';
  return null;
}

export function ExceptionsView({
  currentUser,
  subTab = 'inbox',
  onCreateClaim,
}: {
  currentUser: string;
  subTab?: string;
  onCreateClaim?: (prefill: Record<string, unknown>) => void;
}) {
  const [view, setView] = useState(subTab);
  const [store, setStore] = useState('');
  const [supplier, setSupplier] = useState('');
  const [type, setType] = useState('');
  const [priority, setPriority] = useState('');
  const [status, setStatus] = useState('');
  const [mine, setMine] = useState(false);
  const [search, setSearch] = useState('');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);
  const [detail, setDetail] = useState<any>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<Record<string, unknown>[]>([]);
  const [importFileName, setImportFileName] = useState('');
  const [notes, setNotes] = useState('');
  const [storeRows, setStoreRows] = useState<any[]>([]);

  useEffect(() => setView(subTab || 'inbox'), [subTab]);

  useEffect(() => {
    if (view === 'stores') {
      void fetchExceptionStores().then((r) => setStoreRows(r?.stores || []));
    }
  }, [view]);

  const params = useMemo(
    () => ({
      store,
      supplier,
      type,
      priority,
      status,
      search,
      mine: mine || view === 'my' ? '1' : '',
      currentUser,
      page: '1',
      pageSize: '100',
    }),
    [store, supplier, type, priority, status, search, mine, view, currentUser]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchExceptions(params);
      setData(list);
    } finally {
      setLoading(false);
    }
  }, [params]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = async (row: any) => {
    setSelected(row);
    const d = await fetchExceptionDetail(row.id);
    setDetail(d);
  };

  const runMatching = async () => {
    setRunning(true);
    try {
      await recalculateExceptions(currentUser);
      await load();
    } finally {
      setRunning(false);
    }
  };

  const summary = data?.summary || {};
  const rows: any[] = data?.rows || [];

  const onCsv = async (file: File) => {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return;
    const headers = lines[0].split(',').map((h) => h.replace(/^"|"$/g, '').trim());
    const mapped = headers.map(mapHeader);
    const preview: Record<string, unknown>[] = [];
    for (let i = 1; i < Math.min(lines.length, 501); i++) {
      const cols = lines[i].match(/("([^"]|"")*"|[^,]*)/g)?.map((c) => c.replace(/^"|"$/g, '').replace(/""/g, '"').trim()) || [];
      const row: Record<string, unknown> = {};
      mapped.forEach((key, idx) => {
        if (!key) return;
        row[key] = cols[idx] || '';
      });
      if (row.store) preview.push(row);
    }
    setImportPreview(preview);
    setImportFileName(file.name);
    setImportOpen(true);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight inline-flex items-center gap-2">
            <Inbox className="w-6 h-6 text-rose-700" /> Exception Inbox
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Only uncertain, late, missing, duplicate, mismatched or claim-related records. Google Sheets stays read-only.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="px-3 py-2 rounded-lg border bg-white text-sm font-semibold cursor-pointer inline-flex items-center gap-1">
            <Upload className="w-4 h-4" /> Import deliveries
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && void onCsv(e.target.files[0])}
            />
          </label>
          <button
            type="button"
            disabled={running}
            onClick={() => void runMatching()}
            className="px-3 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold inline-flex items-center gap-1 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${running ? 'animate-spin' : ''}`} /> Recalculate matching
          </button>
        </div>
      </div>

      {(data?.dashboard?.deliveries ?? 0) === 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          No CRM delivery records yet. Import a delivery CSV to enable three-way matching. Invoice-side exceptions (missing image, incomplete, duplicates, claims) still run from Payment Book.
        </div>
      ) : null}

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-2">
        {[
          ['Open', summary.openExceptions],
          ['Possible missing', summary.possibleMissing],
          ['Late', summary.lateInvoices],
          ['Duplicates', summary.duplicates],
          ['Value mismatch', summary.valueMismatches],
          ['Missing image', summary.missingImages],
          ['Claims', summary.claimsPending],
          ['High priority', summary.highPriority],
        ].map(([label, value]) => (
          <div key={String(label)} className="bg-white border rounded-xl p-3">
            <div className="text-[10px] uppercase tracking-wide text-slate-400 font-bold">{label}</div>
            <div className="text-xl font-black text-slate-900 mt-1">{value ?? 0}</div>
          </div>
        ))}
      </div>

      {data?.dashboard && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-sm">
          {[
            ['Deliveries', data.dashboard.deliveries],
            ['Invoices', data.dashboard.invoices],
            ['Matched', data.dashboard.matched],
            ['Needs review', data.dashboard.needsReview],
            ['Financial risk', formatGbp(data.dashboard.financialRisk)],
          ].map(([label, value]) => (
            <div key={String(label)} className="rounded-lg border bg-slate-50 px-3 py-2">
              <div className="text-[10px] uppercase text-slate-400 font-bold">{label}</div>
              <div className="font-bold text-slate-800">{value ?? 0}</div>
            </div>
          ))}
        </div>
      )}

      {view === 'stores' && (
        <div className="bg-white border rounded-xl overflow-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                {['Store', 'Deliveries', 'Invoices', 'Matched', 'Possible Missing', 'Duplicates', 'Value Mismatch', 'Claims'].map((h) => (
                  <th key={h} className="px-3 py-2">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {storeRows.map((s) => (
                <tr key={s.store} className="border-t">
                  <td className="px-3 py-2 font-semibold">{s.store}</td>
                  <td className="px-3 py-2">{s.deliveries}</td>
                  <td className="px-3 py-2">{s.invoices}</td>
                  <td className="px-3 py-2">{s.matched}</td>
                  <td className="px-3 py-2">{s.possibleMissing}</td>
                  <td className="px-3 py-2">{s.duplicates}</td>
                  <td className="px-3 py-2">{s.valueMismatch}</td>
                  <td className="px-3 py-2">{formatGbp(s.claims)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {view !== 'stores' && (
      <>
      <div className="bg-white border rounded-xl p-3 flex flex-wrap gap-2 items-end">
        <label className="text-xs font-semibold text-slate-500">
          Store
          <select value={store} onChange={(e) => setStore(e.target.value)} className="block mt-1 border rounded-lg px-2 py-1.5 text-sm min-w-36">
            <option value="">All Stores</option>
            {PAYMENT_BOOK_STORES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-500">
          Type
          <select value={type} onChange={(e) => setType(e.target.value)} className="block mt-1 border rounded-lg px-2 py-1.5 text-sm">
            <option value="">All types</option>
            {EXCEPTION_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-500">
          Priority
          <select value={priority} onChange={(e) => setPriority(e.target.value)} className="block mt-1 border rounded-lg px-2 py-1.5 text-sm">
            <option value="">All</option>
            {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-500">
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="block mt-1 border rounded-lg px-2 py-1.5 text-sm">
            <option value="">Open / waiting</option>
            {['OPEN', 'IN_REVIEW', 'WAITING', 'RESOLVED', 'IGNORED'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-500">
          Supplier
          <input value={supplier} onChange={(e) => setSupplier(e.target.value)} className="block mt-1 border rounded-lg px-2 py-1.5 text-sm" placeholder="Filter supplier" />
        </label>
        <label className="text-xs font-semibold text-slate-500">
          Search
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="block mt-1 border rounded-lg px-2 py-1.5 text-sm min-w-48" />
        </label>
        <label className="text-xs font-semibold text-slate-600 inline-flex items-center gap-2 mb-1.5">
          <input type="checkbox" checked={mine || view === 'my'} onChange={(e) => setMine(e.target.checked)} />
          My exceptions
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="px-2.5 py-1.5 text-xs font-semibold border rounded-lg bg-white"
          onClick={() => void bulkExceptions({ ids: checked, action: 'IN_REVIEW', actor: currentUser }).then(load)}
        >
          Mark selected in review
        </button>
        <button
          type="button"
          className="px-2.5 py-1.5 text-xs font-semibold border rounded-lg bg-white"
          onClick={() => void bulkExceptions({ ids: checked, action: 'ASSIGN', assignedTo: currentUser, actor: currentUser }).then(load)}
        >
          Assign selected to me
        </button>
        <button
          type="button"
          className="px-2.5 py-1.5 text-xs font-semibold border rounded-lg bg-white"
          onClick={() => void bulkExceptions({ ids: checked, action: 'RESOLVE_MISSING_IMAGES', actor: currentUser }).then(load)}
        >
          Resolve selected missing images
        </button>
      </div>

      <div className="bg-white border rounded-xl overflow-auto max-h-[58vh]">
        <table className="w-full text-[12px] min-w-[1400px]">
          <thead className="sticky top-0 bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="px-2 py-2"><input type="checkbox" onChange={(e) => setChecked(e.target.checked ? rows.map((r) => r.id) : [])} /></th>
              {['Priority', 'Age', 'Store', 'Supplier', 'Exception', 'Invoice', 'Delivery', 'Invoice Date', 'Delivery Date', 'Booking', 'Delivery £', 'Diff', 'Owner', 'Status', 'Actions'].map((h) => (
                <th key={h} className="px-2 py-2 whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t hover:bg-slate-50/80">
                <td className="px-2 py-1.5">
                  <input type="checkbox" checked={checked.includes(row.id)} onChange={(e) => setChecked((prev) => (e.target.checked ? [...prev, row.id] : prev.filter((id) => id !== row.id)))} />
                </td>
                <td className="px-2 py-1.5">{priorityBadge(row.priority)}</td>
                <td className="px-2 py-1.5">{row.ageDays}d</td>
                <td className="px-2 py-1.5">{row.store || '—'}</td>
                <td className="px-2 py-1.5 font-medium">{row.supplier || '—'}</td>
                <td className="px-2 py-1.5">
                  <div className="font-semibold">{row.exceptionType.replace(/_/g, ' ')}</div>
                  <div className="text-[10px] text-slate-500 max-w-56 truncate">{row.title}</div>
                </td>
                <td className="px-2 py-1.5 font-mono">{row.invoiceNumber || '—'}</td>
                <td className="px-2 py-1.5">{row.deliveryReference || '—'}</td>
                <td className="px-2 py-1.5 whitespace-nowrap">{formatPaymentBookDate(row.invoiceDate)}</td>
                <td className="px-2 py-1.5 whitespace-nowrap">{formatPaymentBookDate(row.deliveryDate)}</td>
                <td className="px-2 py-1.5">{formatGbp(row.bookingValue)}</td>
                <td className="px-2 py-1.5">{formatGbp(row.deliveryValue)}</td>
                <td className={`px-2 py-1.5 ${(row.financialImpact || 0) ? 'text-rose-700 font-semibold' : ''}`}>{formatGbp(row.financialImpact)}</td>
                <td className="px-2 py-1.5">{row.assignedTo || '—'}</td>
                <td className="px-2 py-1.5"><Badge variant="slate">{row.status}</Badge></td>
                <td className="px-2 py-1.5">
                  <button type="button" className="text-teal-700 font-semibold" onClick={() => void openDetail(row)}>Review</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading && <p className="p-4 text-sm text-slate-500">Loading exceptions…</p>}
        {!loading && rows.length === 0 && (
          <p className="p-4 text-sm text-slate-500">No exceptions for these filters. Run Recalculate matching after syncing Payment Book or importing deliveries.</p>
        )}
      </div>
      </>
      )}

      {selected && detail && (
        <Modal
          isOpen
          onClose={() => { setSelected(null); setDetail(null); }}
          title={selected.title}
          subtitle={`${selected.exceptionType} · ${selected.store || ''} · ${selected.supplier || ''}`}
          maxWidth="6xl"
        >
          <div className="grid lg:grid-cols-2 gap-4 text-sm">
            <div className="space-y-3">
              <div className="rounded-xl border p-3">
                <h3 className="text-[10px] uppercase font-bold text-slate-400 mb-1">Exception</h3>
                <p>{selected.description}</p>
                <p className="mt-2">Priority: {selected.priority} · Status: {selected.status}</p>
                <p>Financial impact: {formatGbp(selected.financialImpact)}</p>
              </div>
              <div className="rounded-xl border p-3">
                <h3 className="text-[10px] uppercase font-bold text-slate-400 mb-1">Delivery</h3>
                {detail.delivery ? (
                  <>
                    <p>Store: {detail.delivery.store}</p>
                    <p>Supplier: {detail.delivery.supplier}</p>
                    <p>Date: {formatPaymentBookDate(detail.delivery.delivery_date)}</p>
                    <p>Reference: {detail.delivery.delivery_reference || '—'}</p>
                    <p>Value: {formatGbp(detail.delivery.delivery_value)}</p>
                  </>
                ) : (
                  <p className="text-slate-500">No delivery linked (invoice-side exception or deliveries not imported).</p>
                )}
              </div>
            </div>
            <div className="space-y-3">
              <div className="rounded-xl border p-3">
                <h3 className="text-[10px] uppercase font-bold text-slate-400 mb-1">Invoice / Payment Book</h3>
                {detail.invoice ? (
                  <>
                    <p>Store: {detail.invoice.store}</p>
                    <p>Supplier: {detail.invoice.supplier}</p>
                    <p>Invoice: {detail.invoice.supplier_invoice_number}</p>
                    <p>Invoice date: {formatPaymentBookDate(detail.invoice.invoice_date)}</p>
                    <p>Booking: {formatGbp(detail.invoice.booking_value)} · Scan: {formatGbp(detail.invoice.scan_value)}</p>
                  </>
                ) : (
                  <p className="text-slate-500">No invoice linked yet.</p>
                )}
              </div>
              {(detail.matches || []).length > 0 && (
                <div className="rounded-xl border p-3">
                  <h3 className="text-[10px] uppercase font-bold text-slate-400 mb-2">Matching evidence</h3>
                  {detail.matches.map((m: any) => (
                    <div key={m.id} className="mb-2 border-b pb-2 last:border-0">
                      <p className="font-semibold">{m.match_status} · {m.match_confidence}%</p>
                      <p className="text-xs text-slate-600">
                        Store {m.store_match ? '✓' : '✗'} · Supplier {m.supplier_match ? '✓' : '✗'} · Date {m.date_match ? '✓' : '✗'} · Value {m.value_match ? '✓' : '✗'}
                      </p>
                      <div className="flex flex-wrap gap-1 mt-2">
                        <button type="button" className="px-2 py-1 text-xs rounded bg-emerald-700 text-white font-semibold" onClick={() => void confirmExceptionMatch(m.delivery_id, m.reconciliation_id, currentUser).then(() => openDetail(selected)).then(load)}>Confirm match</button>
                        <button type="button" className="px-2 py-1 text-xs rounded border font-semibold" onClick={() => void rejectExceptionMatch(m.delivery_id, m.reconciliation_id, currentUser, notes || 'Rejected').then(() => openDetail(selected)).then(load)}>Reject</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Resolution notes" className="mt-4 w-full border rounded-lg p-2 text-sm" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="px-3 py-1.5 text-xs font-semibold border rounded-lg" onClick={() => void patchException(selected.id, { assignedTo: currentUser, actor: currentUser }).then(() => openDetail(selected)).then(load)}>Assign to me</button>
            <button type="button" className="px-3 py-1.5 text-xs font-semibold border rounded-lg" onClick={() => void patchException(selected.id, { status: 'IN_REVIEW', actor: currentUser }).then(load)}>In review</button>
            <button type="button" className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white" onClick={() => void patchException(selected.id, { status: 'RESOLVED', resolution: 'Resolved in inbox', resolutionNotes: notes, actor: currentUser }).then(() => { setSelected(null); return load(); })}>Resolve</button>
            <button type="button" className="px-3 py-1.5 text-xs font-semibold rounded-lg border" onClick={() => void patchException(selected.id, { status: 'IGNORED', resolutionNotes: notes, actor: currentUser }).then(() => { setSelected(null); return load(); })}>Ignore</button>
            {onCreateClaim && (
              <button
                type="button"
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 text-white"
                onClick={() =>
                  onCreateClaim({
                    store: selected.store,
                    supplier: selected.supplier,
                    invoiceNumber: selected.invoiceNumber,
                    invoiceDate: selected.invoiceDate,
                    deliveryDate: selected.deliveryDate,
                    bookingValue: selected.bookingValue,
                    scanValue: selected.scanValue,
                    claimAmount: selected.financialImpact,
                    exceptionId: selected.id,
                  })
                }
              >
                Create claim
              </button>
            )}
          </div>
        </Modal>
      )}

      {importOpen && (
        <Modal isOpen onClose={() => setImportOpen(false)} title="Import deliveries preview" subtitle={importFileName} maxWidth="4xl">
          <p className="text-sm text-slate-600 mb-3">{importPreview.length} rows mapped from CSV headers (Store, Supplier, Delivery Date, Reference, Value).</p>
          <div className="overflow-auto max-h-80 border rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-slate-50">
                <tr>
                  {['store', 'supplier', 'deliveryDate', 'deliveryReference', 'deliveryValue'].map((h) => (
                    <th key={h} className="px-2 py-1 text-left">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {importPreview.slice(0, 50).map((r, i) => (
                  <tr key={i} className="border-t">
                    <td className="px-2 py-1">{String(r.store || '')}</td>
                    <td className="px-2 py-1">{String(r.supplier || '')}</td>
                    <td className="px-2 py-1">{String(r.deliveryDate || '')}</td>
                    <td className="px-2 py-1">{String(r.deliveryReference || '')}</td>
                    <td className="px-2 py-1">{String(r.deliveryValue || '')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" className="px-3 py-2 border rounded-lg text-sm" onClick={() => setImportOpen(false)}>Cancel</button>
            <button
              type="button"
              className="px-3 py-2 rounded-lg bg-sky-900 text-white text-sm font-bold"
              onClick={() =>
                void importDeliveryRows(importPreview, importFileName, currentUser).then((r) => {
                  if (!r.success) alert(r.error || 'Import failed');
                  else {
                    setImportOpen(false);
                    void load();
                  }
                })
              }
            >
              Import and run matching
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
