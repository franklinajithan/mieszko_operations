import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Download, ExternalLink, Plus, Printer, RefreshCw, Search } from 'lucide-react';
import { Badge } from '../common/Badge';
import { DateField } from '../common/DateField';
import { Modal } from '../common/Modal';
import { exportToExcel } from '../../lib/excelParser';
import {
  PAYMENT_BOOK_STORES,
  fetchPaymentBook,
  fetchPaymentBookStatus,
  formatGbp,
  formatPaymentBookDate,
  formatUkDateTime,
  isSafeHttpUrl,
  syncPaymentBook,
  updatePaymentBookRow,
  createPaymentBookRow,
  fetchPaymentBookRowMedia,
  type GooglePaymentBookRow,
  type PaymentBookListResponse,
  type PaymentBookStatusResponse,
} from '../../lib/googlePaymentBookApi';

const COLUMNS = [
  { key: 'dateTime', label: 'Date' },
  { key: 'store', label: 'Store' },
  { key: 'supplierName', label: 'Supplier' },
  { key: 'supplierInvoiceNumber', label: 'Supplier Invoice' },
  { key: 'invoiceDate', label: 'Invoice Date' },
  { key: 'internalInvoiceNumber', label: 'Internal Invoice' },
  { key: 'bookingValue', label: 'Booking Value' },
  { key: 'claimValue', label: 'Claim Value' },
  { key: 'scanValue', label: 'Scan Value' },
  { key: 'difference', label: 'Difference' },
  { key: 'linesChecked', label: 'Lines Checked' },
  { key: 'invoiceLines', label: 'Invoice Lines' },
  { key: 'bookedBy', label: 'Booked By' },
  { key: 'checkedBy', label: 'Checked By' },
  { key: 'actualNetCost', label: 'Net Cost' },
  { key: 'actualRetailValue', label: 'Retail' },
  { key: 'actualMarginPercent', label: 'Margin %' },
  { key: 'dontPost', label: "Don't Post" },
  { key: 'scanningInvoiceStatus', label: 'Scan Status' },
  { key: 'comments', label: 'Comments' },
  { key: 'status', label: 'Invoice Status' },
] as const;

function rowTint(row: GooglePaymentBookRow): string {
  if (row.dontPost || row.matchStatus === 'MISMATCH') return 'bg-rose-50';
  if ((row.claimValue || 0) > 0) return 'bg-amber-50';
  if (row.lineCheckStatus && row.lineCheckStatus !== 'COMPLETE' && row.lineCheckStatus !== 'NOT AVAILABLE') return 'bg-violet-50';
  if (row.matchStatus === 'MATCHED' && row.lineCheckStatus === 'COMPLETE') return 'bg-emerald-50/60';
  return 'bg-white';
}

function statusPills(row: GooglePaymentBookRow) {
  const pills: { text: string; variant: 'red' | 'green' | 'amber' | 'purple' | 'slate' | 'blue' }[] = [];
  if (row.dontPost) pills.push({ text: 'DO NOT POST', variant: 'red' });
  if ((row.claimValue || 0) > 0) pills.push({ text: 'CLAIM', variant: 'amber' });
  if (row.matchStatus === 'MISMATCH') pills.push({ text: 'VALUE MISMATCH', variant: 'red' });
  else if (row.matchStatus === 'MATCHED') pills.push({ text: 'MATCHED', variant: 'green' });
  if (row.lineCheckStatus === 'COMPLETE') pills.push({ text: 'COMPLETE', variant: 'green' });
  else if (row.lineCheckStatus && row.lineCheckStatus !== 'NOT AVAILABLE') pills.push({ text: 'CHECKING REQUIRED', variant: 'purple' });
  if (!pills.length) pills.push({ text: row.derivedStatus || 'RECEIVED', variant: 'blue' });
  return pills;
}

function lastThreeMonthsRange() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const startDate = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  const start = `${startDate.getFullYear()}-${pad(startDate.getMonth() + 1)}-01`;
  const end = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return { start, end };
}

export function GoogleSheetsPaymentBook() {
  const [store, setStore] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [supplier, setSupplier] = useState('');
  const [match, setMatch] = useState('');
  const [claim, setClaim] = useState('');
  const [checked, setChecked] = useState('');
  const [dontPost, setDontPost] = useState('');
  const [scanningStatus, setScanningStatus] = useState('');
  const month = lastThreeMonthsRange();
  const [startDate, setStartDate] = useState(month.start);
  const [endDate, setEndDate] = useState(month.end);
  const [hiddenCols, setHiddenCols] = useState<string[]>([]);
  const [data, setData] = useState<PaymentBookListResponse | null>(null);
  const [status, setStatus] = useState<PaymentBookStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState('');
  const [selected, setSelected] = useState<GooglePaymentBookRow | null>(null);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(searchInput), 350);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, st] = await Promise.all([
        fetchPaymentBook({
          store: store === 'all' ? undefined : store,
          search,
          supplier,
          match,
          claim,
          checked,
          dontPost,
          scanningStatus,
          startDate,
          endDate,
          pageSize: '800',
        }),
        fetchPaymentBookStatus(),
      ]);
      setData(list);
      setStatus(st);
    } catch {
      setStatus((prev) => prev || {
        configured: false,
        connected: false,
        lastSuccessfulSync: null,
        lastError: 'Network error',
        storesFound: 0,
        storeNames: [],
        missingTabs: [],
        rowsLoaded: 0,
        cacheFresh: false,
      });
    } finally {
      setLoading(false);
    }
  }, [store, search, supplier, match, claim, checked, dontPost, scanningStatus, startDate, endDate]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const id = window.setInterval(() => void load(), 5 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    const result = await syncPaymentBook();
    setToast(result.message);
    await load();
    setRefreshing(false);
  };

  const suppliers = useMemo(() => {
    const set = new Set((data?.rows || []).map((r) => r.supplierName).filter(Boolean) as string[]);
    return Array.from(set).sort();
  }, [data]);

  const visibleCols = COLUMNS.filter((c) => !hiddenCols.includes(c.key));

  if (status && !status.configured && !loading) {
    return (
      <div className="border border-amber-200 bg-amber-50 rounded-xl p-4 text-sm text-amber-900">
        Google Sheets is not configured on the server. Add credentials to <code>.env</code> and restart the backend.
      </div>
    );
  }

  const summary = data?.summary;

  const cellValue = (row: GooglePaymentBookRow, key: string): React.ReactNode => {
    if (key === 'dateTime') return formatPaymentBookDate(row.dateTime, true);
    if (key === 'store') return row.store;
    if (key === 'supplierName') return row.supplierName || '—';
    if (key === 'supplierInvoiceNumber') return row.supplierInvoiceNumber || '—';
    if (key === 'invoiceDate') return formatPaymentBookDate(row.invoiceDateOriginal || row.invoiceDate);
    if (key === 'internalInvoiceNumber') return row.internalInvoiceNumber || '—';
    if (key === 'bookingValue') return row.bookingValue == null ? '—' : formatGbp(row.bookingValue);
    if (key === 'claimValue') return row.claimValue == null ? '—' : formatGbp(row.claimValue);
    if (key === 'scanValue') return row.scanValue == null ? '—' : formatGbp(row.scanValue);
    if (key === 'difference') {
      if (row.difference == null) return '—';
      return (
        <span className={row.matchStatus === 'MISMATCH' ? 'text-rose-700 font-bold' : 'text-emerald-700 font-semibold'}>
          {formatGbp(row.difference)} {row.matchStatus === 'MATCHED' ? 'MATCHED' : row.matchStatus === 'MISMATCH' ? 'MISMATCH' : ''}
        </span>
      );
    }
    if (key === 'linesChecked') return row.linesChecked ?? '—';
    if (key === 'invoiceLines') {
      const remaining =
        row.invoiceLines != null && row.linesChecked != null
          ? Math.max(0, row.invoiceLines - row.linesChecked)
          : null;
      const complete = row.lineCheckStatus === 'COMPLETE' || remaining === 0;
      const label =
        row.invoiceLines == null && row.linesChecked == null
          ? row.lineCheckStatus || 'NOT AVAILABLE'
          : complete
            ? 'COMPLETE'
            : remaining != null
              ? `${remaining} remaining`
              : row.lineCheckStatus || '';
      return (
        <span>
          {row.invoiceLines ?? '—'}{' '}
          <span className={complete ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>{label}</span>
        </span>
      );
    }
    if (key === 'bookedBy') return row.bookedBy || '—';
    if (key === 'checkedBy') return row.checkedBy || '—';
    if (key === 'actualNetCost') return row.actualNetCost == null ? '—' : formatGbp(row.actualNetCost);
    if (key === 'actualRetailValue') return row.actualRetailValue == null ? '—' : formatGbp(row.actualRetailValue);
    if (key === 'actualMarginPercent') return row.actualMarginPercent == null ? '—' : `${row.actualMarginPercent}%`;
    if (key === 'dontPost') return row.dontPost ? 'Yes' : row.dontPost === false ? 'No' : '—';
    if (key === 'scanningInvoiceStatus') return row.scanningInvoiceStatus || '—';
    if (key === 'comments') return row.comments || '—';
    if (key === 'status') {
      return (
        <span className="inline-flex flex-wrap gap-1">
          {statusPills(row).map((p) => (
            <Badge key={p.text} variant={p.variant}>{p.text}</Badge>
          ))}
        </span>
      );
    }
    return '—';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs text-slate-500">
            Google Sheet is the source of truth. Add and edit write back to the store tab.
            {status?.lastSuccessfulSync ? ` Last sync: ${formatUkDateTime(status.lastSuccessfulSync)}` : ''}
            {data?.total != null ? ` · Showing ${data.rows.length} of ${data.total}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setAdding(true)} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold">
            <Plus className="w-3.5 h-3.5" /> Add invoice
          </button>
          <button
            onClick={() =>
              exportToExcel(
                (data?.rows || []).map((row) => ({
                  Date: formatPaymentBookDate(row.dateTime, true),
                  Store: row.store,
                  Supplier: row.supplierName,
                  'Supplier Invoice': row.supplierInvoiceNumber,
                  'Invoice Date': formatPaymentBookDate(row.invoiceDateOriginal || row.invoiceDate),
                  'Internal Invoice': row.internalInvoiceNumber,
                  'Booking Value': row.bookingValue,
                  'Claim Value': row.claimValue,
                  'Scan Value': row.scanValue,
                  Difference: row.difference,
                  'Lines Checked': row.linesChecked,
                  'Invoice Lines': row.invoiceLines,
                  'Booked By': row.bookedBy,
                  'Checked By': row.checkedBy,
                  Status: row.derivedStatus,
                  Comments: row.comments,
                })),
                `payment-book-${store}`,
                'Payment Book'
              )
            }
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" /> Export Excel
          </button>
          <button
            onClick={() => void refresh()}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh from Google Sheets
          </button>
        </div>
      </div>

      {data?.lastError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          <div className="font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> Unable to refresh Payment Book from Google Sheets.
          </div>
          <div>Last successful data: {formatUkDateTime(data.lastSuccessfulSync)}</div>
          {data.rows?.length ? <div>Showing last successfully loaded data.</div> : null}
        </div>
      )}
      {toast && !data?.lastError && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{toast}</div>
      )}

      <div className="flex flex-wrap gap-1.5">
        <button
          onClick={() => setStore('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${store === 'all' ? 'bg-teal-600 text-white border-teal-600' : 'bg-white border-slate-200 text-slate-700'}`}
        >
          All Stores
        </button>
        {PAYMENT_BOOK_STORES.map((name) => (
          <button
            key={name}
            onClick={() => setStore(name)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${store === name ? 'bg-teal-600 text-white border-teal-600' : 'bg-white border-slate-200 text-slate-700'}`}
          >
            {name}
          </button>
        ))}
      </div>

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {[
            ['Total Invoices', summary.totalInvoices, 'slate'],
            ['Booking Total', formatGbp(summary.bookingTotal), 'blue'],
            ['Total Claims', formatGbp(summary.totalClaims), 'amber'],
            ['Value Mismatches', summary.valueMismatches, 'red'],
            ['Not Fully Checked', summary.invoicesNotFullyChecked, 'purple'],
            ["Don't Post", summary.dontPost, 'red'],
          ].map(([label, value]) => (
            <div key={String(label)} className="bg-white border border-slate-200 rounded-xl px-3 py-2.5">
              <div className="text-[10px] uppercase tracking-wide text-slate-400 font-bold">{label}</div>
              <div className="text-xl font-bold text-slate-800 mt-0.5">{value}</div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search supplier, invoice, internal invoice, booked by, comments"
            className="w-full border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select value={supplier} onChange={(e) => setSupplier(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-2 text-sm bg-white">
          <option value="">Supplier</option>
          {suppliers.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          Start
          <DateField value={startDate} onChange={setStartDate} />
        </label>
        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          End
          <DateField value={endDate} onChange={setEndDate} />
        </label>
        <button
          type="button"
          onClick={() => {
            const range = lastThreeMonthsRange();
            setStartDate(range.start);
            setEndDate(range.end);
          }}
          className="px-2 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600"
        >
          Last 3 months
        </button>
        <select value={claim} onChange={(e) => setClaim(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-2 text-sm bg-white">
          <option value="">Claim / No claim</option>
          <option value="claim">Claim</option>
          <option value="noclaim">No claim</option>
        </select>
        <select value={match} onChange={(e) => setMatch(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-2 text-sm bg-white">
          <option value="">Match / Mismatch</option>
          <option value="matched">Matched</option>
          <option value="mismatch">Mismatch</option>
        </select>
        <select value={checked} onChange={(e) => setChecked(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-2 text-sm bg-white">
          <option value="">Checked / Not checked</option>
          <option value="checked">Checked</option>
          <option value="notchecked">Not checked</option>
        </select>
        <select value={dontPost} onChange={(e) => setDontPost(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-2 text-sm bg-white">
          <option value="">Don't post</option>
          <option value="yes">Don't post</option>
          <option value="no">Can post</option>
        </select>
        <input
          value={scanningStatus}
          onChange={(e) => setScanningStatus(e.target.value)}
          placeholder="Scanning status"
          className="border border-slate-200 rounded-lg px-2 py-2 text-sm w-40"
        />
      </div>

      <div className="flex flex-wrap gap-1 text-[11px] text-slate-500">
        Hide columns:
        {COLUMNS.map((c) => (
          <button
            key={c.key}
            onClick={() => setHiddenCols((prev) => (prev.includes(c.key) ? prev.filter((k) => k !== c.key) : [...prev, c.key]))}
            className={`px-1.5 py-0.5 rounded ${hiddenCols.includes(c.key) ? 'bg-slate-200 line-through' : 'bg-slate-50'}`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-auto max-h-[68vh]">
        <table className="w-full text-[12px] min-w-[1900px]">
          <thead className="sticky top-0 bg-slate-50 z-10">
            <tr className="text-left text-slate-500 border-b border-slate-200">
              {visibleCols.map((c) => (
                <th
                  key={c.key}
                  className={`py-2 px-2 font-bold whitespace-nowrap ${
                    c.key === 'supplierName' || c.key === 'supplierInvoiceNumber' ? 'sticky left-0 bg-slate-50' : ''
                  }`}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(data?.rows || []).map((row) => (
              <tr key={row.id} className={`${rowTint(row)} border-b border-slate-100 cursor-pointer hover:bg-slate-50`} onClick={() => setSelected(row)}>
                {visibleCols.map((c) => (
                  <td
                    key={c.key}
                    className={`py-1.5 px-2 whitespace-nowrap ${
                      c.key === 'supplierName' || c.key === 'supplierInvoiceNumber' ? 'sticky left-0 bg-inherit font-medium' : ''
                    } ${c.key === 'comments' ? 'max-w-[220px] truncate' : ''}`}
                  >
                    {cellValue(row, c.key)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {loading && <p className="p-4 text-sm text-slate-500">Loading Payment Book…</p>}
        {!loading && data && data.rows.length === 0 && !data.lastError && (
          <p className="p-4 text-sm text-slate-500">No rows match the current filters.</p>
        )}
      </div>

      {selected && (
        <EditRowModal
          row={selected}
          saving={saving}
          onClose={() => setSelected(null)}
          onSave={async (patch) => {
            setSaving(true);
            const result = await updatePaymentBookRow(selected.id, patch);
            setSaving(false);
            if (!result.success) {
              setToast(result.error || 'Save failed');
              return;
            }
            setToast(result.message || 'Saved to Google Sheets');
            setSelected(null);
            await load();
          }}
        />
      )}

      {adding && (
        <AddRowModal
          defaultStore={store === 'all' ? 'Watford' : store}
          saving={saving}
          onClose={() => setAdding(false)}
          onSave={async (payload) => {
            setSaving(true);
            const result = await createPaymentBookRow(payload);
            setSaving(false);
            if (!result.success) {
              setToast(result.error || 'Add failed');
              return;
            }
            setToast(result.message || 'Added to Google Sheets');
            setAdding(false);
            await load();
          }}
        />
      )}
    </div>
  );
}

function EditInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="space-y-1 text-sm">
      <span className="text-[10px] uppercase tracking-wide text-slate-400 font-bold">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} className="w-full border border-slate-200 rounded-lg px-2 py-1.5" />
    </label>
  );
}

function EditRowModal({
  row,
  saving,
  onClose,
  onSave,
}: {
  row: GooglePaymentBookRow;
  saving: boolean;
  onClose: () => void;
  onSave: (patch: Record<string, unknown>) => Promise<void>;
}) {
  const [form, setForm] = useState({
    internalInvoiceNumber: row.internalInvoiceNumber || '',
    bookingValue: row.bookingValue == null ? '' : String(row.bookingValue),
    claimValue: row.claimValue == null ? '' : String(row.claimValue),
    scanValue: row.scanValue == null ? '' : String(row.scanValue),
    scannedBy: row.scannedBy || '',
    linesChecked: row.linesChecked == null ? '' : String(row.linesChecked),
    invoiceLines: row.invoiceLines == null ? '' : String(row.invoiceLines),
    bookedBy: row.bookedBy || '',
    checkedBy: row.checkedBy || '',
    comments: row.comments || '',
    dontPost: row.dontPost ? 'Yes' : 'No',
  });
  const set = (k: string, v: string) => setForm((prev) => ({ ...prev, [k]: v }));
  const diff =
    form.bookingValue !== '' && form.scanValue !== ''
      ? Number(form.bookingValue) - Number(form.scanValue)
      : null;

  return (
    <Modal isOpen onClose={onClose} title={`${row.supplierName || 'Invoice'} · ${row.internalInvoiceNumber || row.supplierInvoiceNumber || ''}`} subtitle={`${row.store} · row ${row.rowNumber}`} maxWidth="6xl">
      <div className="grid lg:grid-cols-2 gap-5">
        <InvoiceImages rowId={row.id} cachedUrls={row.invoiceImageUrls || (row.invoiceLink ? [row.invoiceLink] : [])} />
        <div>
      <div className="grid sm:grid-cols-3 gap-2 mb-4 text-sm">
        <div className="border rounded-lg p-3">
          <div className="text-[10px] uppercase text-slate-400 font-bold">Booking</div>
          <div className="font-bold">{form.bookingValue || '—'}</div>
        </div>
        <div className="border rounded-lg p-3">
          <div className="text-[10px] uppercase text-slate-400 font-bold">Scan</div>
          <div className="font-bold">{form.scanValue || '—'}</div>
        </div>
        <div className="border rounded-lg p-3">
          <div className="text-[10px] uppercase text-slate-400 font-bold">Difference</div>
          <div className={`font-bold ${diff != null && Math.abs(diff) > 0.01 ? 'text-rose-700' : 'text-emerald-700'}`}>
            {diff == null ? '—' : `${diff.toFixed(4)} ${diff != null && Math.abs(diff) <= 0.01 ? 'MATCHED' : 'MISMATCH'}`}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-1 mb-4">
        {statusPills(row).map((p) => (
          <Badge key={p.text} variant={p.variant}>{p.text}</Badge>
        ))}
      </div>
      <p className="text-xs text-slate-500 mb-3">
        Columns A–F (date, invoice date, supplier, invoice number, any claim) are locked and are not written back to Google Sheets.
      </p>
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="space-y-1 text-sm">
          <span className="text-[10px] uppercase tracking-wide text-slate-400 font-bold">Supplier</span>
          <div className="px-2 py-1.5 border border-slate-100 rounded-lg bg-slate-50 text-slate-600">{row.supplierName || '—'}</div>
        </div>
        <div className="space-y-1 text-sm">
          <span className="text-[10px] uppercase tracking-wide text-slate-400 font-bold">Supplier Invoice Number</span>
          <div className="px-2 py-1.5 border border-slate-100 rounded-lg bg-slate-50 text-slate-600">{row.supplierInvoiceNumber || '—'}</div>
        </div>
        <div className="space-y-1 text-sm">
          <span className="text-[10px] uppercase tracking-wide text-slate-400 font-bold">Any Credit / Issue</span>
          <div className="px-2 py-1.5 border border-slate-100 rounded-lg bg-slate-50 text-slate-600">{row.creditIssue || '—'}</div>
        </div>
        <EditInput label="Internal Invoice" value={form.internalInvoiceNumber} onChange={(v) => set('internalInvoiceNumber', v)} />
        <EditInput label="Booking Value" value={form.bookingValue} onChange={(v) => set('bookingValue', v)} />
        <EditInput label="Scan Value" value={form.scanValue} onChange={(v) => set('scanValue', v)} />
        <EditInput label="Claim Value" value={form.claimValue} onChange={(v) => set('claimValue', v)} />
        <EditInput label="Scan By" value={form.scannedBy} onChange={(v) => set('scannedBy', v)} />
        <EditInput label="Lines Checked" value={form.linesChecked} onChange={(v) => set('linesChecked', v)} />
        <EditInput label="Invoice Lines" value={form.invoiceLines} onChange={(v) => set('invoiceLines', v)} />
        <EditInput label="Booked By" value={form.bookedBy} onChange={(v) => set('bookedBy', v)} />
        <EditInput label="Checked By" value={form.checkedBy} onChange={(v) => set('checkedBy', v)} />
        <label className="space-y-1 text-sm">
          <span className="text-[10px] uppercase tracking-wide text-slate-400 font-bold">Don't Post</span>
          <select value={form.dontPost} onChange={(e) => set('dontPost', e.target.value)} className="w-full border rounded-lg px-2 py-1.5">
            <option>No</option>
            <option>Yes</option>
          </select>
        </label>
        <div className="sm:col-span-2">
          <EditInput label="Comments" value={form.comments} onChange={(v) => set('comments', v)} />
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between">
        {isSafeHttpUrl(row.invoiceLink) ? (
          <a href={row.invoiceLink!} target="_blank" rel="noopener noreferrer" className="text-xs text-teal-700 font-semibold inline-flex items-center gap-1">
            <ExternalLink className="w-3.5 h-3.5" /> Open Invoice
          </a>
        ) : (
          <span />
        )}
        <button
          disabled={saving}
          onClick={() =>
            onSave({
              ...form,
              bookingValue: form.bookingValue === '' ? null : Number(form.bookingValue),
              scanValue: form.scanValue === '' ? null : Number(form.scanValue),
              claimValue: form.claimValue === '' ? null : Number(form.claimValue),
              linesChecked: form.linesChecked === '' ? null : Number(form.linesChecked),
              invoiceLines: form.invoiceLines === '' ? null : Number(form.invoiceLines),
              dontPost: form.dontPost === 'Yes',
            })
          }
          className="px-4 py-2 bg-teal-600 text-white rounded-lg text-sm font-semibold disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save to Google Sheets'}
        </button>
      </div>
        </div>
      </div>
    </Modal>
  );
}

function driveFileId(url: string): string | null {
  const match = url.match(/[?&]id=([a-zA-Z0-9_-]+)/) || url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  return match?.[1] || null;
}

type LoadedImage = { url: string; objectUrl: string; fileName: string };

async function loadDriveBlob(url: string, index: number): Promise<LoadedImage> {
  const id = driveFileId(url);
  if (!id) throw new Error('Missing Drive file id');
  const res = await fetch(`/api/payment-book/media/${encodeURIComponent(id)}`);
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string; hint?: string; serviceAccountEmail?: string };
    const extra = body.serviceAccountEmail ? ` Share the image folder with ${body.serviceAccountEmail} as Viewer.` : '';
    throw new Error((body.error || 'Google Drive blocked this image.') + extra);
  }
  const blob = await res.blob();
  const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
  return { url, objectUrl: URL.createObjectURL(blob), fileName: `invoice-image-${index + 1}.${ext}` };
}

function downloadObject(objectUrl: string, fileName: string) {
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function printObjectUrls(objectUrls: string[]) {
  if (!objectUrls.length) return;
  const dataUrls: string[] = [];
  for (const src of objectUrls) {
    const blob = await fetch(src).then((r) => r.blob());
    dataUrls.push(await blobToDataUrl(blob));
  }
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  if (!doc) {
    iframe.remove();
    return;
  }
  const images = dataUrls
    .map((src) => `<img src="${src}" style="max-width:100%;page-break-after:always;display:block;margin:0 auto 16px" />`)
    .join('');
  doc.open();
  doc.write(`<!DOCTYPE html><html><head><title>Invoice images</title></head><body>${images}</body></html>`);
  doc.close();
  const imgs = Array.from(doc.querySelectorAll('img'));
  await Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) resolve();
          else {
            img.onload = () => resolve();
            img.onerror = () => resolve();
          }
        })
    )
  );
  const cleanup = () => iframe.remove();
  iframe.contentWindow?.addEventListener('afterprint', cleanup);
  iframe.contentWindow?.focus();
  iframe.contentWindow?.print();
  window.setTimeout(cleanup, 60_000);
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function InvoiceImages({ rowId, cachedUrls }: { rowId: string; cachedUrls: string[] }) {
  const [items, setItems] = useState<{ url: string }[]>([]);
  const [loaded, setLoaded] = useState<LoadedImage[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const objectUrls: string[] = [];
    setLoading(true);
    setError('');
    setLoaded([]);
    void fetchPaymentBookRowMedia(rowId)
      .then(async (res) => {
        const next = (res.items || []).map((item) => ({ url: item.url }));
        const source = next.length ? next : cachedUrls.map((url) => ({ url }));
        if (cancelled) return;
        setItems(source);
        const results: LoadedImage[] = [];
        for (let i = 0; i < source.length; i++) {
          try {
            const file = await loadDriveBlob(source[i].url, i);
            objectUrls.push(file.objectUrl);
            results.push(file);
          } catch (err) {
            if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load invoice image.');
          }
        }
        if (!cancelled) {
          setLoaded(results);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setItems(cachedUrls.map((url) => ({ url })));
          setLoading(false);
          setError('Could not load invoice images.');
        }
      });
    return () => {
      cancelled = true;
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [rowId, cachedUrls]);

  return (
    <div className="border border-slate-200 rounded-xl bg-slate-50 p-3 min-h-[280px]">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="text-[10px] uppercase tracking-wide text-slate-400 font-bold">
          Invoice images {loaded.length ? `(${loaded.length})` : items.length ? `(${items.length})` : ''}
        </div>
        {loaded.length > 0 && (
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => loaded.forEach((file) => downloadObject(file.objectUrl, file.fileName))}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white text-[11px] font-semibold text-slate-700"
            >
              <Download className="w-3 h-3" /> Download all
            </button>
            <button
              type="button"
              onClick={() => void printObjectUrls(loaded.map((file) => file.objectUrl))}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white text-[11px] font-semibold text-slate-700"
            >
              <Printer className="w-3 h-3" /> Print all
            </button>
          </div>
        )}
      </div>
      {loading && <p className="text-sm text-slate-500">Loading invoice images…</p>}
      {error && <p className="text-xs text-rose-700 bg-rose-50 border border-rose-100 rounded-lg p-2 mb-2">{error}</p>}
      {!loading && items.length === 0 && <p className="text-sm text-slate-500">No invoice images found on this row.</p>}
      <div className="space-y-3 max-h-[70vh] overflow-y-auto">
        {loaded.map((file, i) => (
          <div key={file.url} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <img src={file.objectUrl} alt={`Invoice ${i + 1}`} className="w-full max-h-[520px] object-contain bg-white" />
            <div className="flex flex-wrap gap-2 px-3 py-2">
              <a href={file.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-teal-700 font-semibold">
                <ExternalLink className="w-3 h-3" /> Open
              </a>
              <button type="button" onClick={() => downloadObject(file.objectUrl, file.fileName)} className="inline-flex items-center gap-1 text-xs text-slate-700 font-semibold">
                <Download className="w-3 h-3" /> Download
              </button>
              <button type="button" onClick={() => void printObjectUrls([file.objectUrl])} className="inline-flex items-center gap-1 text-xs text-slate-700 font-semibold">
                <Printer className="w-3 h-3" /> Print
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AddRowModal({
  defaultStore,
  saving,
  onClose,
  onSave,
}: {
  defaultStore: string;
  saving: boolean;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const [store, setStore] = useState(defaultStore);
  const [supplierName, setSupplierName] = useState('');
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [bookingValue, setBookingValue] = useState('');
  const [scanValue, setScanValue] = useState('');
  const [bookedBy, setBookedBy] = useState('');

  return (
    <Modal isOpen onClose={onClose} title="Add Payment Book invoice" subtitle="Creates a row on the store tab in Google Sheets" maxWidth="lg">
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="space-y-1 text-sm">
          <span className="text-[10px] uppercase tracking-wide text-slate-400 font-bold">Store</span>
          <select value={store} onChange={(e) => setStore(e.target.value)} className="w-full border rounded-lg px-2 py-1.5">
            {PAYMENT_BOOK_STORES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <EditInput label="Supplier" value={supplierName} onChange={setSupplierName} />
        <EditInput label="Supplier Invoice Number" value={supplierInvoiceNumber} onChange={setSupplierInvoiceNumber} />
        <EditInput label="Booking Value" value={bookingValue} onChange={setBookingValue} />
        <EditInput label="Scan Value" value={scanValue} onChange={setScanValue} />
        <EditInput label="Booked By" value={bookedBy} onChange={setBookedBy} />
      </div>
      <div className="mt-4 flex justify-end">
        <button
          disabled={saving || !supplierInvoiceNumber}
          onClick={() =>
            onSave({
              store,
              supplierName,
              supplierInvoiceNumber,
              bookingValue: bookingValue === '' ? null : Number(bookingValue),
              scanValue: scanValue === '' ? null : Number(scanValue),
              bookedBy,
            })
          }
          className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-semibold disabled:opacity-60"
        >
          {saving ? 'Adding…' : 'Add to Google Sheets'}
        </button>
      </div>
    </Modal>
  );
}
