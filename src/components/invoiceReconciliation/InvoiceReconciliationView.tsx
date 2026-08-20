import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, MoreHorizontal, RefreshCw, Scale, Search } from 'lucide-react';
import { Badge } from '../common/Badge';
import { DateField } from '../common/DateField';
import { InvoiceImageThumb, InvoiceImageViewer, invoiceImageUrlsFromSource } from '../common/InvoiceImageViewer';
import { Modal } from '../common/Modal';
import { exportToExcel } from '../../lib/excelParser';
import { formatGbp, formatPaymentBookDate, PAYMENT_BOOK_STORES, isSafeHttpUrl } from '../../lib/googlePaymentBookApi';
import {
  addReconciliationAdjustment,
  bulkReconciliation,
  fetchReconciliation,
  fetchReconciliationCompare,
  fetchReconciliationStores,
  fetchReconciliationSupplierNames,
  fetchReconciliationSuppliers,
  keepOriginalInCluster,
  patchReconciliation,
  syncInvoiceReconciliation,
} from '../../lib/invoiceReconciliationApi';

function currentMonthRange() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const start = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
  const end = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return { start, end };
}

function statusBadge(status: string) {
  const map: Record<string, 'slate' | 'green' | 'amber' | 'red' | 'purple' | 'blue'> = {
    UNREVIEWED: 'slate',
    VALID: 'green',
    RESOLVED: 'green',
    POSSIBLE_DUPLICATE: 'amber',
    DUPLICATE: 'red',
    INCOMPLETE: 'purple',
    POSSIBLE_MISSING: 'amber',
    MISSING: 'red',
    CLAIM_REQUIRED: 'amber',
    IGNORED: 'slate',
    RE_REVIEW_REQUIRED: 'red',
  };
  return <Badge variant={map[status] || 'slate'}>{status.replace(/_/g, ' ')}</Badge>;
}

export function InvoiceReconciliationView({ currentUser, subTab = 'work' }: { currentUser: string; subTab?: string }) {
  const month = currentMonthRange();
  const [view, setView] = useState(subTab === 'register' || subTab === 'queue' || subTab === 'stores' ? subTab : 'work');
  const [store, setStore] = useState('');
  const [supplier, setSupplier] = useState('');
  const [invoiceStart, setInvoiceStart] = useState(month.start);
  const [invoiceEnd, setInvoiceEnd] = useState(month.end);
  const [pbStart, setPbStart] = useState(month.start);
  const [pbEnd, setPbEnd] = useState(month.end);
  const [status, setStatus] = useState('');
  const [duplicate, setDuplicate] = useState('');
  const [claim, setClaim] = useState('');
  const [image, setImage] = useState('');
  const [search, setSearch] = useState('');
  const [searchDebounced, setSearchDebounced] = useState('');
  const [sort, setSort] = useState('paymentBookDate');
  const [data, setData] = useState<any>(null);
  const [storeSummary, setStoreSummary] = useState<any>(null);
  const [supplierSummary, setSupplierSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);
  const [compare, setCompare] = useState<{ left: any; right: any } | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [loss, setLoss] = useState('');
  const [page, setPage] = useState(1);
  const [syncing, setSyncing] = useState(false);
  const [syncReport, setSyncReport] = useState<any>(null);
  const [adjustValue, setAdjustValue] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [supplierNames, setSupplierNames] = useState<string[]>([]);

  useEffect(() => {
    if (subTab === 'register' || subTab === 'queue' || subTab === 'stores' || subTab === 'work') setView(subTab);
  }, [subTab]);

  useEffect(() => {
    const t = window.setTimeout(() => setSearchDebounced(search), 400);
    return () => window.clearTimeout(t);
  }, [search]);

  useEffect(() => {
    void fetchReconciliationSupplierNames({ store, invoiceStart, invoiceEnd, pbStart, pbEnd }).then((r) => {
      const names: string[] = r?.suppliers || [];
      setSupplierNames(names);
      if (supplier && !names.includes(supplier)) setSupplier('');
    });
  }, [store, invoiceStart, invoiceEnd, pbStart, pbEnd]);

  const params = useMemo(
    () => ({
      view,
      store,
      supplier,
      invoiceStart,
      invoiceEnd,
      pbStart,
      pbEnd,
      status,
      duplicate,
      claim,
      image,
      search: searchDebounced,
      sort,
      page: String(page),
      pageSize: '80',
    }),
    [view, store, supplier, invoiceStart, invoiceEnd, pbStart, pbEnd, status, duplicate, claim, image, searchDebounced, sort, page]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const requests: Promise<any>[] = [fetchReconciliation(params)];
      if (view === 'stores') requests.push(fetchReconciliationStores({ store, invoiceStart, invoiceEnd, pbStart, pbEnd }));
      else requests.push(Promise.resolve(null));
      if (view !== 'stores' && store) requests.push(fetchReconciliationSuppliers({ store, invoiceStart, invoiceEnd, pbStart, pbEnd, search: searchDebounced }));
      else requests.push(Promise.resolve(null));
      const [list, stores, suppliers] = await Promise.all(requests);
      setData(list);
      if (stores) setStoreSummary(stores);
      if (suppliers) setSupplierSummary(suppliers);
    } finally {
      setLoading(false);
    }
  }, [params, view, store, invoiceStart, invoiceEnd, pbStart, pbEnd, searchDebounced]);

  useEffect(() => {
    setPage(1);
  }, [store, supplier, invoiceStart, invoiceEnd, status, duplicate, claim, image, searchDebounced, view]);

  useEffect(() => {
    void load();
  }, [load]);

  const runSync = async () => {
    setSyncing(true);
    try {
      const report = await syncInvoiceReconciliation();
      setSyncReport(report);
      await load();
    } finally {
      setSyncing(false);
    }
  };

  const act = async (id: string, action: string, extra: Record<string, unknown> = {}) => {
    await patchReconciliation(id, { action, reviewedBy: currentUser, notes, ...extra, manualLossValue: loss === '' ? undefined : Number(loss) });
    setNotes('');
    setLoss('');
    await load();
    setSelected(null);
    setCompare(null);
  };

  const summary = data?.summary || {};
  const rows: any[] = data?.rows || [];

  const duplicateInvoiceKeys = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of rows) {
      const invoice = String(row.source?.supplierInvoiceNumber || '')
        .trim()
        .replace(/\.0+$/, '')
        .toLowerCase();
      if (!invoice) continue;
      const key = `${row.source.store}|${String(row.source.supplierName || '').toLowerCase()}|${invoice}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return new Set([...counts.entries()].filter(([, n]) => n > 1).map(([k]) => k));
  }, [rows]);

  const isDuplicateSupplierInvoice = (row: any) => {
    const invoice = String(row.source?.supplierInvoiceNumber || '')
      .trim()
      .replace(/\.0+$/, '')
      .toLowerCase();
    const key = `${row.source.store}|${String(row.source.supplierName || '').toLowerCase()}|${invoice}`;
    const status = row.reconciliation?.reconciliationStatus;
    return Boolean(
      (invoice && duplicateInvoiceKeys.has(key)) ||
        status === 'DUPLICATE' ||
        status === 'POSSIBLE_DUPLICATE' ||
        row.duplicateCandidates?.length
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight inline-flex items-center gap-2">
            <Scale className="w-6 h-6 text-teal-700" /> Invoice Reconciliation
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Clean, verify and classify Payment Book invoices before using them for financial reporting. Google Payment Book is raw source data and is never changed here.
          </p>
          <p className={`text-xs font-semibold mt-1 ${data?.error ? 'text-rose-700' : data ? 'text-emerald-700' : 'text-slate-500'}`}>
            {data?.error ? 'PostgreSQL unavailable' : data ? 'PostgreSQL: Connected' : 'PostgreSQL: checking…'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(['work', 'queue', 'register', 'stores'] as const).map((id) => (
            <button
              key={id}
              onClick={() => setView(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${view === id ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-slate-600 border-slate-200'}`}
            >
              {id === 'work' ? 'Workbench' : id === 'queue' ? 'Needs Review' : id === 'register' ? 'Reconciled Register' : 'Store Summary'}
            </button>
          ))}
          <button onClick={() => void runSync()} className="px-3 py-1.5 rounded-lg text-xs font-semibold border bg-teal-50 text-teal-800 inline-flex items-center gap-1">
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} /> Sync Payment Book
          </button>
          <button onClick={() => void load()} className="px-3 py-1.5 rounded-lg text-xs font-semibold border bg-white inline-flex items-center gap-1">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            onClick={() =>
              exportToExcel(
                rows.map((r) => ({
                  Store: r.source.store,
                  Supplier: r.source.supplierName,
                  'Invoice Number': r.source.supplierInvoiceNumber,
                  'Invoice Date': formatPaymentBookDate(r.source.invoiceDate || r.source.invoiceDateOriginal),
                  'Payment Book Date': formatPaymentBookDate(r.source.dateTime, true),
                  'Booking Value': r.source.bookingValue,
                  'Scan Value': r.source.scanValue,
                  'Claim Value': r.source.claimValue,
                  'Reconciliation Status': r.reconciliation.reconciliationStatus,
                  Included: r.reconciliation.includeInCalculation ? 'Yes' : 'No',
                  'Duplicate Of': r.reconciliation.duplicateOfId || '',
                  'Manual Loss': r.reconciliation.manualLossValue || r.reconciliation.manualMissingValue || '',
                  Notes: r.reconciliation.reviewNotes || '',
                  'Reviewed By': r.reconciliation.reviewedBy || '',
                  'Reviewed At': r.reconciliation.reviewedAt || '',
                })),
                `invoice-reconciliation-${store || 'all'}`,
                'Reconciled'
              )
            }
            className="px-3 py-1.5 rounded-lg text-xs font-semibold border bg-white inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> Export Reconciled Excel
          </button>
        </div>
      </div>

      {data?.error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{data.error}</div>
      )}
      {syncReport && (
        <div className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-900">
          Sync: read {syncReport.rowsRead ?? '—'} · inserted {syncReport.rowsInserted ?? '—'} · updated {syncReport.rowsUpdated ?? '—'} · unchanged {syncReport.rowsUnchanged ?? '—'} · inactive {syncReport.rowsMarkedInactive ?? '—'} · re-review {syncReport.recordsRequiringReReview ?? '—'}
          {syncReport.error ? <> · {syncReport.error}</> : null}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap gap-2 items-end">
        <label className="text-xs text-slate-500 font-semibold">
          Store
          <select value={store} onChange={(e) => setStore(e.target.value)} className="block mt-1 border rounded-lg px-2 py-1.5 text-sm min-w-40">
            <option value="">All Stores</option>
            {PAYMENT_BOOK_STORES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-500 font-semibold">
          Supplier
          <select value={supplier} onChange={(e) => setSupplier(e.target.value)} className="block mt-1 border rounded-lg px-2 py-1.5 text-sm min-w-40">
            <option value="">All suppliers</option>
            {supplierNames.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-500 font-semibold">
          Invoice from
          <DateField value={invoiceStart} onChange={setInvoiceStart} className="mt-1" />
        </label>
        <label className="text-xs text-slate-500 font-semibold">
          Invoice to
          <DateField value={invoiceEnd} onChange={setInvoiceEnd} className="mt-1" />
        </label>
        <label className="text-xs text-slate-500 font-semibold">
          Payment Book from
          <DateField value={pbStart} onChange={setPbStart} className="mt-1" />
        </label>
        <label className="text-xs text-slate-500 font-semibold">
          Payment Book to
          <DateField value={pbEnd} onChange={setPbEnd} className="mt-1" />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="border rounded-lg px-2 py-1.5 text-sm">
          <option value="">All statuses</option>
          {['UNREVIEWED', 'VALID', 'POSSIBLE_DUPLICATE', 'DUPLICATE', 'INCOMPLETE', 'POSSIBLE_MISSING', 'MISSING', 'CLAIM_REQUIRED', 'RESOLVED', 'IGNORED', 'RE_REVIEW_REQUIRED'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select value={duplicate} onChange={(e) => setDuplicate(e.target.value)} className="border rounded-lg px-2 py-1.5 text-sm">
          <option value="">Duplicate status</option>
          <option value="possible">Possible duplicates</option>
          <option value="confirmed">Confirmed duplicates</option>
        </select>
        <select value={claim} onChange={(e) => setClaim(e.target.value)} className="border rounded-lg px-2 py-1.5 text-sm">
          <option value="">Claim status</option>
          <option value="claim">Has claim</option>
          <option value="noclaim">No claim</option>
        </select>
        <select value={image} onChange={(e) => setImage(e.target.value)} className="border rounded-lg px-2 py-1.5 text-sm">
          <option value="">Image status</option>
          <option value="yes">Image ✓</option>
          <option value="no">No image</option>
        </select>
        <div className="relative flex-1 min-w-52">
          <Search className="w-4 h-4 text-slate-400 absolute left-2 top-2.5" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search supplier, invoice, store, notes, reviewer" className="w-full border rounded-lg pl-8 pr-2 py-1.5 text-sm" />
        </div>
      </div>

      {view === 'stores' && (
        <div className="bg-white border rounded-xl overflow-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                {['Store', 'Raw', 'Valid', 'Duplicates', 'Incomplete', 'Possible missing', 'Claims', 'Included value'].map((h) => (
                  <th key={h} className="text-left px-3 py-2">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(storeSummary?.stores || []).map((s: any) => (
                <tr key={s.store} className="border-t cursor-pointer hover:bg-slate-50" onClick={() => { setStore(s.store); setView('work'); }}>
                  <td className="px-3 py-2 font-semibold">{s.store}</td>
                  <td className="px-3 py-2">{s.rawRows}</td>
                  <td className="px-3 py-2">{s.valid}</td>
                  <td className="px-3 py-2">{s.confirmedDuplicates}</td>
                  <td className="px-3 py-2">{s.incomplete}</td>
                  <td className="px-3 py-2">{s.possibleMissing}</td>
                  <td className="px-3 py-2">{s.claims}</td>
                  <td className="px-3 py-2">{formatGbp(s.validIncludedInvoiceValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {view !== 'stores' && (
        <>
          <div className="text-sm text-slate-600">
            <span className="font-bold text-slate-900">{store || 'All Stores'}</span>
            {supplier ? <> · <span className="font-bold">{supplier}</span></> : ' · All suppliers'}
            {' · '}
            {formatPaymentBookDate(invoiceStart)} – {formatPaymentBookDate(invoiceEnd)}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2">
            {[
              ['Raw rows', summary.rawRows],
              ['Valid invoices', summary.valid],
              ['Possible duplicates', summary.possibleDuplicates],
              ['Confirmed duplicates', summary.confirmedDuplicates],
              ['Incomplete', summary.incomplete],
              ['Claims', summary.claims],
              ['Missing / possible', `${summary.missing || 0} / ${summary.possibleMissing || 0}`],
              ['Included value', formatGbp(summary.validIncludedInvoiceValue)],
              ['Excluded value', formatGbp(summary.duplicateValueExcluded)],
              ['Claims value', formatGbp(summary.totalClaimValue)],
              ['Manual loss', formatGbp(summary.manualMissingLossValue)],
              ['Accuracy (data quality)', `${summary.paymentBookAccuracyPercent ?? '—'}%`],
            ].map(([label, value]) => (
              <div key={String(label)} className="bg-white border rounded-xl px-3 py-2.5">
                <div className="text-[10px] uppercase tracking-wide text-slate-400 font-bold">{label}</div>
                <div className="text-lg font-bold text-slate-800 mt-0.5">{value}</div>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            Reconciled invoice value = sum of booking values where Include in calculation is yes. Claims and manual missing/loss are shown separately and are not mixed into that total.
          </p>

          {store && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {(supplierSummary?.suppliers || []).filter((s: any) => !supplier || String(s.supplier).toLowerCase().includes(supplier.toLowerCase())).slice(0, 12).map((s: any) => (
                <button key={`${s.store}-${s.supplier}`} onClick={() => setSupplier(s.supplier)} className="text-left bg-white border rounded-xl p-3 hover:border-teal-300">
                  <div className="font-bold text-slate-800">{s.supplier}</div>
                  <div className="text-xs text-slate-500">{s.store}</div>
                  <div className="text-xs mt-1 text-slate-600">Raw {s.rawRows} · Valid {s.valid} · Dup {s.confirmedDuplicates} · Incomplete {s.incomplete}</div>
                  <div className="text-sm font-semibold mt-1">{formatGbp(s.validIncludedInvoiceValue)}</div>
                </button>
              ))}
            </div>
          )}

          {checked.length > 0 && (
            <div className="flex gap-2 text-xs">
              <button className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg font-semibold" onClick={() => void bulkReconciliation(checked, 'VALID', currentUser, notes).then(load)}>
                Mark selected valid
              </button>
              <button className="px-3 py-1.5 bg-slate-700 text-white rounded-lg font-semibold" onClick={() => void bulkReconciliation(checked, 'IGNORE', currentUser, notes).then(load)}>
                Ignore selected
              </button>
            </div>
          )}

          <div className="bg-white border rounded-xl overflow-auto max-h-[62vh]">
            <table className="w-full text-[12px] min-w-[1800px]">
              <thead className="sticky top-0 bg-slate-50 z-10 text-left text-slate-500">
                <tr>
                  <th className="px-2 py-2"><input type="checkbox" onChange={(e) => setChecked(e.target.checked ? rows.map((r) => r.source.id) : [])} /></th>
                  {[
                    ['paymentBookDate', 'Payment Book Date'],
                    ['invoiceDate', 'Invoice Date'],
                    ['store', 'Store'],
                    ['supplier', 'Supplier'],
                    ['invoiceNumber', 'Supplier Invoice No'],
                    ['internal', 'Internal Invoice'],
                    ['bookingValue', 'Booking'],
                    ['scanValue', 'Scan'],
                    ['diff', 'Difference'],
                    ['deliveryMatch', 'Delivery Match'],
                    ['deliveryDate', 'Delivery Date'],
                    ['deliveryValue', 'Delivery Value'],
                    ['claimValue', 'Claim'],
                    ['image', 'Image'],
                    ['lines', 'Lines'],
                    ['pb', 'Payment Book status'],
                    ['status', 'Reconciliation'],
                    ['inc', 'Included?'],
                    ['reason', 'Reason'],
                    ['days', 'Days since entry'],
                    ['act', 'Actions'],
                  ].map(([key, label]) => (
                    <th key={key} className="px-2 py-2 whitespace-nowrap cursor-pointer" onClick={() => setSort(key)}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.source.id} className={`border-t ${row.reconciliation.sourceChanged ? 'bg-amber-50' : ''} ${row.needsReview ? 'bg-slate-50/80' : ''}`}>
                    <td className="px-2 py-1.5">
                      <input type="checkbox" checked={checked.includes(row.source.id)} onChange={(e) => setChecked((prev) => (e.target.checked ? [...prev, row.source.id] : prev.filter((id) => id !== row.source.id)))} />
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap">{formatPaymentBookDate(row.source.dateTime, true)}</td>
                    <td className="px-2 py-1.5 whitespace-nowrap">{formatPaymentBookDate(row.source.invoiceDate || row.source.invoiceDateOriginal)}</td>
                    <td className="px-2 py-1.5">{row.source.store}</td>
                    <td className="px-2 py-1.5 font-medium sticky left-0 bg-inherit">{row.source.supplierName || '—'}</td>
                    <td className={`px-2 py-1.5 ${isDuplicateSupplierInvoice(row) ? 'bg-red-600 text-white font-bold' : ''}`}>
                      {row.source.supplierInvoiceNumber || '—'}
                    </td>
                    <td className="px-2 py-1.5">{row.source.internalInvoiceNumber || '—'}</td>
                    <td className="px-2 py-1.5">
                      {formatGbp(row.source.bookingValue)}
                      {row.source.adjustedBookingValue != null ? (
                        <div className="text-[10px] text-teal-800">Reconciled {formatGbp(row.source.effectiveBookingValue)}</div>
                      ) : null}
                    </td>
                    <td className="px-2 py-1.5">{formatGbp(row.source.effectiveScanValue ?? row.source.scanValue)}</td>
                    <td className={`px-2 py-1.5 ${row.source.matchStatus === 'MISMATCH' ? 'text-rose-700 font-semibold' : 'text-emerald-700'}`}>
                      {formatGbp(row.source.difference)} {row.source.matchStatus === 'MATCHED' ? 'MATCHED' : row.source.matchStatus === 'MISMATCH' ? 'VALUE MISMATCH' : ''}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      {row.deliveryMatch?.status === 'AUTO_MATCHED' || row.deliveryMatch?.status === 'MANUALLY_MATCHED'
                        ? `MATCHED ${row.deliveryMatch.confidence != null ? `${Math.round(Number(row.deliveryMatch.confidence))}%` : ''}`.trim()
                        : row.deliveryMatch?.status === 'POSSIBLE_MATCH'
                          ? `POSSIBLE MATCH ${row.deliveryMatch.confidence != null ? `${Math.round(Number(row.deliveryMatch.confidence))}%` : ''}`.trim()
                          : 'NO DELIVERY'}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap">{formatPaymentBookDate(row.deliveryMatch?.deliveryDate)}</td>
                    <td className="px-2 py-1.5">{formatGbp(row.deliveryMatch?.deliveryValue)}</td>
                    <td className="px-2 py-1.5">{(row.source.claimValue || 0) > 0 ? formatGbp(row.source.claimValue) : '—'}</td>
                    <td className="px-2 py-1.5">
                      <InvoiceImageThumb
                        urls={invoiceImageUrlsFromSource(row.source)}
                        onClick={() => setSelected(row)}
                      />
                    </td>
                    <td className="px-2 py-1.5">{row.source.linesChecked ?? '—'} / {row.source.invoiceLines ?? '—'}</td>
                    <td className="px-2 py-1.5">{row.source.derivedStatus}</td>
                    <td className="px-2 py-1.5">
                      {statusBadge(row.reconciliation.reconciliationStatus)}
                      {row.duplicateCandidates?.[0] ? <div className="text-[10px] text-amber-700 mt-0.5">{row.duplicateCandidates[0].score}% possible duplicate</div> : null}
                      {row.reconciliation.sourceChanged ? <div className="text-[10px] text-rose-700">Source changed after review</div> : null}
                    </td>
                    <td className="px-2 py-1.5">{row.reconciliation.includeInCalculation ? 'Yes' : 'No'}</td>
                    <td className="px-2 py-1.5 max-w-40 truncate">{row.incompleteReasons?.[0] || row.reconciliation.reviewNotes || '—'}</td>
                    <td className="px-2 py-1.5">{row.daysSinceEntry ?? '—'}</td>
                    <td className="px-2 py-1.5">
                      <button className="inline-flex items-center gap-1 text-teal-700 font-semibold" onClick={() => setSelected(row)}>
                        <MoreHorizontal className="w-4 h-4" /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {loading && <p className="p-4 text-sm text-slate-500">Loading reconciliation…</p>}
            {!loading && rows.length === 0 && <p className="p-4 text-sm text-slate-500">No invoices match the current filters. If this is the first time, use Sync Payment Book to copy Google rows into the database.</p>}
          </div>
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>{data?.total || 0} invoices in database for these filters</span>
            <div className="flex gap-2">
              <button disabled={page <= 1} className="px-2 py-1 border rounded disabled:opacity-40" onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</button>
              <span>Page {page} / {Math.max(1, Math.ceil((data?.total || 0) / 80))}</span>
              <button disabled={page >= Math.ceil((data?.total || 0) / 80)} className="px-2 py-1 border rounded disabled:opacity-40" onClick={() => setPage((p) => p + 1)}>Next</button>
            </div>
          </div>
        </>
      )}

      {selected && (
        <Modal isOpen onClose={() => setSelected(null)} title="Invoice Reconciliation Detail" subtitle={`${selected.source.store} · ${selected.source.supplierName || ''} · ${selected.source.supplierInvoiceNumber || ''}`} maxWidth="6xl">
          {selected.reconciliation.sourceChanged && (
            <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Source changed after reconciliation. Re-review is required.</div>
          )}
          <div className="grid lg:grid-cols-2 gap-4">
            <InvoiceImageViewer rowId={selected.source.id} urls={invoiceImageUrlsFromSource(selected.source)} />
            <div className="text-sm space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <h3 className="text-[10px] uppercase font-bold text-slate-400 mb-1">Source information</h3>
                  <p>Source: Google Payment Book</p>
                  <p>Store tab: {selected.source.sheetName}</p>
                  <p>Google row: {selected.source.rowNumber}</p>
                  <p>Payment Book date: {formatPaymentBookDate(selected.source.dateTime, true)}</p>
                  <p>Invoice date: {formatPaymentBookDate(selected.source.invoiceDate || selected.source.invoiceDateOriginal)}</p>
                  <p>Priority: {selected.priority}</p>
                </div>
                <div>
                  <h3 className="text-[10px] uppercase font-bold text-slate-400 mb-1">Financial information</h3>
                  <p>Booking (Google Payment Book): {formatGbp(selected.source.bookingValue)}</p>
                  {selected.source.adjustedBookingValue != null && (
                    <>
                      <p>Reconciled booking: {formatGbp(selected.source.effectiveBookingValue)}</p>
                      <p>Adjustment: {formatGbp((selected.source.effectiveBookingValue || 0) - (selected.source.bookingValue || 0))}</p>
                      <p>Reason: {selected.source.bookingAdjustmentReason || '—'}</p>
                    </>
                  )}
                  <p>Scan: {formatGbp(selected.source.scanValue)}</p>
                  <p>Difference: {formatGbp(selected.source.difference)} {selected.source.matchStatus}</p>
                  <p>Claim: {formatGbp(selected.source.claimValue)}</p>
                  <p>Included: {selected.reconciliation.includeInCalculation ? 'Yes' : 'No'}</p>
                </div>
              </div>
              {isSafeHttpUrl(selected.source.invoiceLink) && (
                <a href={selected.source.invoiceLink} target="_blank" rel="noopener noreferrer" className="text-teal-700 font-semibold inline-flex items-center gap-1">
                  <ExternalLink className="w-3.5 h-3.5" /> Open source invoice
                </a>
              )}
              {selected.duplicateCandidates?.length > 0 && (
                <div>
                  <h3 className="text-[10px] uppercase font-bold text-slate-400 mb-1">Possible duplicate matches</h3>
                  {selected.duplicateCandidates.map((c: any) => (
                    <button key={c.otherPaymentBookId} className="block text-left text-sm text-teal-800 underline" onClick={() => void fetchReconciliationCompare(selected.source.id, c.otherPaymentBookId).then((r) => setCompare({ left: r.left, right: r.right }))}>
                      {c.score}% likely duplicate — {c.reasons.join(', ')}
                    </button>
                  ))}
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-2">
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Reason / notes" className="border rounded-lg p-2 text-sm sm:col-span-2" />
                <input value={loss} onChange={(e) => setLoss(e.target.value)} placeholder="Manual missing / loss value" className="border rounded-lg px-2 py-1.5 text-sm" />
                <input value={adjustValue} onChange={(e) => setAdjustValue(e.target.value)} placeholder="Adjusted booking value" className="border rounded-lg px-2 py-1.5 text-sm" />
                <input value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} placeholder="Adjustment reason" className="border rounded-lg px-2 py-1.5 text-sm sm:col-span-2" />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  ['VALID', 'Mark Valid'],
                  ['DUPLICATE', 'Mark Duplicate'],
                  ['NOT_DUPLICATE', 'Not Duplicate'],
                  ['INCOMPLETE', 'Mark Incomplete'],
                  ['POSSIBLE_MISSING', 'Possible Missing'],
                  ['MISSING', 'Mark Missing'],
                  ['CLAIM_REQUIRED', 'Claim Required'],
                  ['RESOLVED', 'Resolve'],
                  ['IGNORE', 'Ignore'],
                ].map(([action, label]) => (
                  <button key={action} onClick={() => void act(selected.source.id, action)} className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border bg-white hover:bg-slate-50">
                    {label}
                  </button>
                ))}
                <button
                  className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border bg-white hover:bg-slate-50"
                  onClick={() =>
                    void addReconciliationAdjustment(selected.source.id, {
                      fieldName: 'booking_value',
                      adjustedValue: adjustValue,
                      reason: adjustReason || notes,
                      createdBy: currentUser,
                    }).then((r) => {
                      setSelected(r.row);
                      setAdjustValue('');
                      setAdjustReason('');
                      return load();
                    })
                  }
                >
                  Save booking adjustment
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {compare && (
        <Modal isOpen onClose={() => setCompare(null)} title="Duplicate comparison" maxWidth="4xl">
          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            {[compare.left, compare.right].map((side, i) => (
              <div key={side.source.id} className="border rounded-xl p-3">
                <div className="font-bold mb-2">{i === 0 ? 'Original' : 'Possible duplicate'}</div>
                <p>Store: {side.source.store}</p>
                <p>Supplier: {side.source.supplierName}</p>
                <p>Invoice: {side.source.supplierInvoiceNumber}</p>
                <p>Invoice date: {formatPaymentBookDate(side.source.invoiceDate || side.source.invoiceDateOriginal)}</p>
                <p>Booking: {formatGbp(side.source.bookingValue)}</p>
                <p>Scan: {formatGbp(side.source.scanValue)}</p>
                <p>Google row: {side.source.rowNumber}</p>
                <div className="mt-2">
                  <InvoiceImageViewer compact rowId={side.source.id} urls={invoiceImageUrlsFromSource(side.source)} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="px-3 py-2 bg-rose-600 text-white rounded-lg text-sm font-semibold" onClick={() => void act(compare.right.source.id, 'DUPLICATE', { duplicateOfId: compare.left.source.id })}>
              Confirm duplicate
            </button>
            <button className="px-3 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold" onClick={() => void act(compare.right.source.id, 'NOT_DUPLICATE')}>
              Not duplicate
            </button>
            <button className="px-3 py-2 border rounded-lg text-sm font-semibold" onClick={() => void keepOriginalInCluster(compare.left.source.id, [compare.left.source.id, compare.right.source.id], currentUser, notes).then(load).then(() => setCompare(null))}>
              Keep left as valid original
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
