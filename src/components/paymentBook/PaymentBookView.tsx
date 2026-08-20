import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Camera,
  CheckCircle2,
  FileSpreadsheet,
  Filter,
  Paperclip,
  Plus,
  ScanLine,
  Search,
  Upload,
} from 'lucide-react';
import {
  Claim,
  ClaimType,
  HoldReason,
  Invoice,
  InvoiceAttachment,
  PaymentBookStatus,
  Store,
  Supplier,
} from '../../types';
import { Badge } from '../common/Badge';
import { DateField } from '../common/DateField';
import { Modal } from '../common/Modal';
import { exportToExcel } from '../../lib/excelParser';
import { importPaymentBookWorkbook } from '../../lib/paymentBookImport';
import {
  HOLD_REASONS,
  appendActivity,
  bookingValue,
  buildExceptions,
  canReadyToPost,
  claimStatusLabel,
  claimValueTotal,
  dailyProgress,
  derivePaymentBookStatus,
  findDuplicates,
  formatMoney,
  linesStatus,
  marginBand,
  marginPercent,
  money,
  myTasks,
  outstandingWork,
  postingStatusLabel,
  profit,
  retailValue,
  scanValue,
  statusMeta,
  storeShortName,
  supplierInvoiceValue,
  tripleMatch,
  valueDifference,
} from '../../lib/paymentBook';

import { GoogleSheetsPaymentBook } from './GoogleSheetsPaymentBook';

export type PaymentBookSubTab =
  | 'book'
  | 'outstanding'
  | 'exceptions'
  | 'scan'
  | 'capture'
  | 'import'
  | 'tasks';

interface PaymentBookViewProps {
  invoices: Invoice[];
  claims: Claim[];
  stores: Store[];
  suppliers: Supplier[];
  currentUser: string;
  subTab?: PaymentBookSubTab;
  storeFilter?: string;
  onAddInvoice: (inv: Omit<Invoice, 'id'>) => Promise<void>;
  onUpdateInvoice: (id: string, updates: Partial<Invoice>) => Promise<void>;
  onCreateClaim: (claim: Omit<Claim, 'id'>) => Promise<void>;
  onNavigateClaims: () => void;
}

const COLUMNS = [
  { key: 'createdAt', label: 'Date' },
  { key: 'store', label: 'Store' },
  { key: 'supplier', label: 'Supplier' },
  { key: 'invoiceDate', label: 'Invoice Date' },
  { key: 'invoiceNumber', label: 'Supplier Invoice' },
  { key: 'internalInvoiceNumber', label: 'Internal Invoice' },
  { key: 'bookingValue', label: 'Booking Value' },
  { key: 'claimValue', label: 'Claim Value' },
  { key: 'scanValue', label: 'Scan Value' },
  { key: 'difference', label: 'Difference' },
  { key: 'lines', label: 'Lines' },
  { key: 'linesChecked', label: 'Checked Lines' },
  { key: 'bookedBy', label: 'Booked By' },
  { key: 'netCost', label: 'Net Cost' },
  { key: 'retail', label: 'Retail' },
  { key: 'profit', label: 'Profit' },
  { key: 'margin', label: 'Margin %' },
  { key: 'invoiceStatus', label: 'Invoice Status' },
  { key: 'claimStatus', label: 'Claim Status' },
  { key: 'postingStatus', label: 'Posting Status' },
  { key: 'comments', label: 'Comments' },
] as const;

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function PaymentBookView({
  invoices,
  claims,
  stores,
  suppliers,
  currentUser,
  subTab = 'book',
  storeFilter = '',
  onAddInvoice,
  onUpdateInvoice,
  onCreateClaim,
  onNavigateClaims,
}: PaymentBookViewProps) {
  const [page, setPage] = useState<PaymentBookSubTab>(subTab);
  const [storeId, setStoreId] = useState(storeFilter);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [hiddenCols, setHiddenCols] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState<Invoice | null>(null);

  useEffect(() => setPage(subTab), [subTab]);
  useEffect(() => setStoreId(storeFilter), [storeFilter]);

  const storeInvoices = useMemo(
    () => (storeId ? invoices.filter((i) => i.storeId === storeId) : invoices),
    [invoices, storeId]
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return storeInvoices
      .filter((inv) => {
        const supplier = suppliers.find((s) => s.id === inv.supplierId);
        const store = stores.find((s) => s.id === inv.storeId);
        const st = derivePaymentBookStatus(inv, claims);
        if (statusFilter && st !== statusFilter) return false;
        if (!q) return true;
        return (
          inv.invoiceNumber.toLowerCase().includes(q) ||
          (inv.internalInvoiceNumber || '').toLowerCase().includes(q) ||
          (supplier?.supplierName || '').toLowerCase().includes(q) ||
          (storeShortName(store) || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const av = String((a as Record<string, unknown>)[sortKey] ?? a.createdAt);
        const bv = String((b as Record<string, unknown>)[sortKey] ?? b.createdAt);
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      });
  }, [storeInvoices, search, statusFilter, suppliers, stores, claims, sortKey, sortDir]);

  const progress = dailyProgress(storeInvoices, claims);
  const work = outstandingWork(storeInvoices, claims);
  const exceptions = buildExceptions(storeInvoices, claims);
  const tasks = myTasks(invoices, claims, currentUser);

  const patch = async (inv: Invoice, updates: Partial<Invoice>, action?: string) => {
    await onUpdateInvoice(inv.id, {
      ...updates,
      activity: action ? appendActivity({ ...inv, ...updates }, action) : inv.activity,
    });
  };

  const visibleCols = COLUMNS.filter((c) => !hiddenCols.includes(c.key));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Payment Book</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Invoice control, scanning, claims and posting — one record from receipt to payment.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['book', 'Payment Book', BookOpen],
              ['outstanding', 'Outstanding', AlertTriangle],
              ['exceptions', 'Exceptions', AlertTriangle],
              ['scan', 'Scan Invoice', ScanLine],
              ['capture', 'Take Photo', Camera],
              ['import', 'Import Sheet', FileSpreadsheet],
              ['tasks', 'My Tasks', CheckCircle2],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setPage(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                page === id ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Icon className="w-3.5 h-3.5" />
                {label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {page === 'book' && <GoogleSheetsPaymentBook />}

      {page === 'book' && (
        <details className="bg-white border border-slate-200 rounded-xl p-4">
          <summary className="text-xs font-bold uppercase tracking-wide text-slate-500 cursor-pointer">
            Local working copy (scan, photo and import drafts)
          </summary>
          <div className="flex flex-wrap gap-2 items-center mt-3">
            <select
              value={storeId}
              onChange={(e) => setStoreId(e.target.value)}
              className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
            >
              <option value="">All Stores (Head Office)</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {storeShortName(s)}
                </option>
              ))}
            </select>
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search supplier, invoice, store"
                className="w-full border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
            >
              <option value="">All statuses</option>
              {statusMetaList().map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
            <QuickEntry
              stores={stores}
              suppliers={suppliers}
              invoices={invoices}
              currentUser={currentUser}
              defaultStoreId={storeId}
              onAdd={onAddInvoice}
              onWarnDuplicate={setDuplicateWarning}
            />
            <button
              onClick={() =>
                exportToExcel(
                  filtered.map((inv) => rowExport(inv, stores, suppliers, claims)),
                  `payment-book-${storeId || 'all'}`,
                  'Payment Book'
                )
              }
              className="px-3 py-2 text-xs font-semibold border border-slate-200 rounded-lg bg-white"
            >
              Export Excel
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {[
              ['Received', progress.received],
              ['Booked', progress.booked],
              ['Scanned', progress.scanned],
              ['Checked', progress.checked],
              ['Claims', progress.claimsReq],
              ['Hold', progress.hold],
              ['Ready', progress.ready],
              ['Completed', progress.completed],
            ].map(([label, n]) => (
              <div key={String(label)} className="bg-white border border-slate-200 rounded-xl px-3 py-2">
                <div className="text-[10px] uppercase tracking-wide text-slate-400 font-bold">{label}</div>
                <div className="text-xl font-bold text-slate-800">{n}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-1 text-[11px] text-slate-500">
            <Filter className="w-3.5 h-3.5" />
            Hide columns:
            {COLUMNS.map((c) => (
              <button
                key={c.key}
                onClick={() =>
                  setHiddenCols((prev) => (prev.includes(c.key) ? prev.filter((k) => k !== c.key) : [...prev, c.key]))
                }
                className={`px-1.5 py-0.5 rounded ${hiddenCols.includes(c.key) ? 'bg-slate-200 line-through' : 'bg-slate-50'}`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-auto max-h-[62vh]">
            <table className="w-full text-[12px] min-w-[1600px]">
              <thead className="sticky top-0 bg-slate-50 z-10">
                <tr className="text-left text-slate-500 border-b border-slate-200">
                  {visibleCols.map((c) => (
                    <th
                      key={c.key}
                      className={`py-2 px-2 font-bold whitespace-nowrap ${
                        c.key === 'supplier' || c.key === 'invoiceNumber' ? 'sticky left-0 bg-slate-50' : ''
                      }`}
                      onClick={() => {
                        setSortKey(c.key);
                        setSortDir((d) => (sortKey === c.key && d === 'asc' ? 'desc' : 'asc'));
                      }}
                    >
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((inv) => {
                  const store = stores.find((s) => s.id === inv.storeId);
                  const supplier = suppliers.find((s) => s.id === inv.supplierId);
                  const st = derivePaymentBookStatus(inv, claims);
                  const meta = statusMeta(st);
                  const diff = valueDifference(inv);
                  const match = tripleMatch(inv);
                  const lines = linesStatus(inv);
                  const band = marginBand(inv);
                  return (
                    <tr
                      key={inv.id}
                      className="border-b border-slate-50 hover:bg-slate-50/80 cursor-pointer"
                      onClick={() => setSelected(inv)}
                    >
                      {visibleCols.map((c) => {
                        let content: React.ReactNode = '—';
                        if (c.key === 'createdAt') content = (inv.createdAt || '').slice(0, 16).replace('T', ' ');
                        if (c.key === 'store') content = storeShortName(store);
                        if (c.key === 'supplier') content = supplier?.supplierName || '—';
                        if (c.key === 'invoiceDate') content = inv.invoiceDate;
                        if (c.key === 'invoiceNumber') content = inv.invoiceNumber;
                        if (c.key === 'internalInvoiceNumber')
                          content = (
                            <InlineField
                              value={inv.internalInvoiceNumber || ''}
                              onSave={(v) => patch(inv, { internalInvoiceNumber: v }, 'Internal invoice number updated')}
                            />
                          );
                        if (c.key === 'bookingValue')
                          content = (
                            <InlineField
                              value={bookingValue(inv) == null ? '' : String(bookingValue(inv))}
                              onSave={(v) =>
                                patch(inv, { bookingValue: v === '' ? undefined : money(Number(v)), bookedBy: currentUser, bookedAt: new Date().toISOString() }, 'Booking value recorded')
                              }
                            />
                          );
                        if (c.key === 'claimValue') content = formatMoney(claimValueTotal(inv, claims));
                        if (c.key === 'scanValue')
                          content = (
                            <InlineField
                              value={scanValue(inv) == null ? '' : String(scanValue(inv))}
                              onSave={(v) =>
                                patch(inv, { scanValue: v === '' ? undefined : money(Number(v)), scannedBy: currentUser, scannedAt: new Date().toISOString() }, 'Scan value recorded')
                              }
                            />
                          );
                        if (c.key === 'difference')
                          content =
                            diff == null ? (
                              '—'
                            ) : (
                              <span className={Math.abs(diff) > 0.0001 ? 'text-rose-700 font-bold' : 'text-emerald-700 font-semibold'}>
                                {formatMoney(diff)} {Math.abs(diff) > 0.0001 ? 'MISMATCH' : 'MATCHED'}
                              </span>
                            );
                        if (c.key === 'lines') content = inv.invoiceLineCount ?? inv.items.length ?? 0;
                        if (c.key === 'linesChecked')
                          content = (
                            <span className={lines.complete ? 'text-emerald-700' : 'text-amber-700 font-semibold'}>
                              {inv.linesChecked ?? 0} {lines.complete ? 'COMPLETE' : lines.label}
                            </span>
                          );
                        if (c.key === 'bookedBy') content = inv.bookedBy || inv.createdBy;
                        if (c.key === 'netCost') content = formatMoney(inv.actualNetCost ?? inv.netAmount);
                        if (c.key === 'retail') content = formatMoney(retailValue(inv));
                        if (c.key === 'profit') content = formatMoney(profit(inv));
                        if (c.key === 'margin')
                          content = (
                            <span
                              className={
                                band === 'GOOD'
                                  ? 'text-emerald-700 font-semibold'
                                  : band === 'REVIEW'
                                    ? 'text-amber-700 font-semibold'
                                    : band === 'LOW'
                                      ? 'text-rose-700 font-bold'
                                      : 'text-slate-400'
                              }
                            >
                              {marginPercent(inv) == null ? '—' : `${marginPercent(inv)}%`} {band !== 'N/A' ? band : ''}
                            </span>
                          );
                        if (c.key === 'invoiceStatus') content = <Badge variant={meta.variant}>{meta.label}</Badge>;
                        if (c.key === 'claimStatus') content = claimStatusLabel(inv, claims);
                        if (c.key === 'postingStatus')
                          content = (
                            <span className={inv.dontPost ? 'text-slate-500 font-semibold' : ''}>
                              {postingStatusLabel(inv, claims)}
                            </span>
                          );
                        if (c.key === 'comments') content = inv.comments || '';
                        return (
                          <td
                            key={c.key}
                            className={`py-1.5 px-2 whitespace-nowrap ${
                              c.key === 'supplier' || c.key === 'invoiceNumber' ? 'sticky left-0 bg-white font-medium' : ''
                            } ${match === 'MISMATCH' && c.key === 'difference' ? 'bg-rose-50' : ''}`}
                          >
                            {content}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filtered.length === 0 && <p className="p-6 text-sm text-slate-500">No payment book rows for this store.</p>}
          </div>
        </details>
      )}

      {page === 'outstanding' && <OutstandingPanel work={work} stores={stores} suppliers={suppliers} onOpen={setSelected} />}
      {page === 'exceptions' && <ExceptionsPanel exceptions={exceptions} stores={stores} suppliers={suppliers} onOpen={setSelected} />}
      {page === 'tasks' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="font-bold text-slate-800 mb-3">{currentUser}</h2>
          {tasks.length === 0 ? (
            <p className="text-sm text-slate-500">No open payment-book tasks.</p>
          ) : (
            <ul className="space-y-2">
              {tasks.map((t) => (
                <li key={t.kind} className="flex justify-between border border-slate-100 rounded-lg px-3 py-2 text-sm">
                  <span>{t.label}</span>
                  <span className="font-bold">{t.count}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {page === 'scan' && (
        <ScanPanel
          invoices={storeInvoices}
          stores={stores}
          suppliers={suppliers}
          currentUser={currentUser}
          onUpdate={onUpdateInvoice}
          onAdd={onAddInvoice}
        />
      )}
      {page === 'capture' && (
        <CapturePanel stores={stores} suppliers={suppliers} currentUser={currentUser} onAdd={onAddInvoice} />
      )}
      {page === 'import' && (
        <ImportPanel stores={stores} suppliers={suppliers} onAdd={onAddInvoice} />
      )}

      {selected && (
        <InvoiceDrawer
          invoice={invoices.find((i) => i.id === selected.id) || selected}
          claims={claims}
          stores={stores}
          suppliers={suppliers}
          currentUser={currentUser}
          onClose={() => setSelected(null)}
          onUpdate={onUpdateInvoice}
          onCreateClaim={onCreateClaim}
          onNavigateClaims={onNavigateClaims}
        />
      )}

      {duplicateWarning && (
        <Modal
          isOpen
          title="Possible Duplicate Invoice"
          onClose={() => setDuplicateWarning(null)}
        >
          <DuplicateBody invoice={duplicateWarning} invoices={invoices} stores={stores} suppliers={suppliers} />
        </Modal>
      )}
    </div>
  );
}

function statusMetaList(): PaymentBookStatus[] {
  return [
    'RECEIVED',
    'BOOKED',
    'SCANNING_REQUIRED',
    'SCANNED',
    'VALUE_MISMATCH',
    'CHECKING',
    'CLAIM_REQUIRED',
    'CLAIM_SENT',
    'CREDIT_PENDING',
    'VERIFIED',
    'ON_HOLD',
    'READY_TO_POST',
    'POSTED',
    'PAID',
  ];
}

function rowExport(inv: Invoice, stores: Store[], suppliers: Supplier[], claims: Claim[]) {
  const store = stores.find((s) => s.id === inv.storeId);
  const supplier = suppliers.find((s) => s.id === inv.supplierId);
  return {
    Date: inv.createdAt,
    Store: storeShortName(store),
    Supplier: supplier?.supplierName,
    'Invoice Date': inv.invoiceDate,
    'Supplier Invoice': inv.invoiceNumber,
    'Internal Invoice': inv.internalInvoiceNumber,
    'Booking Value': bookingValue(inv),
    'Claim Value': claimValueTotal(inv, claims),
    'Scan Value': scanValue(inv),
    Difference: valueDifference(inv),
    Lines: inv.invoiceLineCount,
    'Checked Lines': inv.linesChecked,
    'Booked By': inv.bookedBy,
    'Net Cost': inv.actualNetCost ?? inv.netAmount,
    Retail: retailValue(inv),
    Profit: profit(inv),
    'Margin %': marginPercent(inv),
    'Invoice Status': derivePaymentBookStatus(inv, claims),
    Comments: inv.comments,
  };
}

function InlineField({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <input
      value={v}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        if (v !== value) onSave(v);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          (e.target as HTMLInputElement).blur();
        }
      }}
      className="w-24 border border-transparent hover:border-slate-200 focus:border-teal-400 rounded px-1 py-0.5 bg-transparent"
    />
  );
}

function QuickEntry({
  stores,
  suppliers,
  invoices,
  currentUser,
  defaultStoreId,
  onAdd,
  onWarnDuplicate,
}: {
  stores: Store[];
  suppliers: Supplier[];
  invoices: Invoice[];
  currentUser: string;
  defaultStoreId: string;
  onAdd: (inv: Omit<Invoice, 'id'>) => Promise<void>;
  onWarnDuplicate: (inv: Invoice) => void;
}) {
  const [open, setOpen] = useState(false);
  const [storeId, setStoreId] = useState(defaultStoreId || stores[0]?.id || '');
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || '');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(todayIso());
  const [booking, setBooking] = useState('');

  useEffect(() => {
    if (defaultStoreId) setStoreId(defaultStoreId);
  }, [defaultStoreId]);

  const submit = async () => {
    const draft: Omit<Invoice, 'id'> = {
      invoiceNumber,
      supplierId,
      storeId,
      invoiceDate,
      deliveryDate: invoiceDate,
      purchaseOrder: '',
      netAmount: money(Number(booking) || 0),
      vatAmount: 0,
      grossAmount: money(Number(booking) || 0),
      currency: 'GBP',
      status: 'UPLOADED',
      items: [],
      createdAt: new Date().toISOString(),
      createdBy: currentUser,
      bookingValue: booking ? money(Number(booking)) : undefined,
      supplierInvoiceValue: booking ? money(Number(booking)) : undefined,
      bookedBy: booking ? currentUser : undefined,
      bookedAt: booking ? new Date().toISOString() : undefined,
      paymentBookStatus: booking ? 'BOOKED' : 'RECEIVED',
      activity: [],
    };
    draft.activity = appendActivity(draft as Invoice, 'Invoice entered in payment book');
    const hits = findDuplicates(draft as Invoice, invoices);
    await onAdd(draft);
    setInvoiceNumber('');
    setBooking('');
    setOpen(false);
    if (hits.length) onWarnDuplicate({ ...(draft as Invoice), id: 'new', ...hits[0].existing });
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="px-3 py-2 text-xs font-semibold bg-teal-600 text-white rounded-lg inline-flex items-center gap-1"
      >
        <Plus className="w-3.5 h-3.5" />
        New invoice
      </button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="Quick invoice entry">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <label className="space-y-1">
            <span className="text-xs font-bold text-slate-500">Store</span>
            <select value={storeId} onChange={(e) => setStoreId(e.target.value)} className="w-full border rounded-lg px-2 py-1.5">
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {storeShortName(s)}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-bold text-slate-500">Supplier</span>
            <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="w-full border rounded-lg px-2 py-1.5">
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.supplierName}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-bold text-slate-500">Supplier invoice number</span>
            <input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} className="w-full border rounded-lg px-2 py-1.5" />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-bold text-slate-500">Invoice date</span>
            <DateField value={invoiceDate} onChange={setInvoiceDate} />
          </label>
          <label className="space-y-1 col-span-2">
            <span className="text-xs font-bold text-slate-500">Booking value</span>
            <input value={booking} onChange={(e) => setBooking(e.target.value)} className="w-full border rounded-lg px-2 py-1.5" placeholder="215.9993" />
          </label>
        </div>
        <div className="mt-4 flex justify-end">
          <button onClick={submit} disabled={!invoiceNumber} className="px-4 py-2 bg-teal-600 text-white rounded-lg text-sm font-semibold">
            Create payment book row
          </button>
        </div>
      </Modal>
    </>
  );
}

function OutstandingPanel({
  work,
  stores,
  suppliers,
  onOpen,
}: {
  work: ReturnType<typeof outstandingWork>;
  stores: Store[];
  suppliers: Supplier[];
  onOpen: (inv: Invoice) => void;
}) {
  const groups = work.reduce<Record<string, typeof work>>((acc, item) => {
    acc[item.kind] = acc[item.kind] || [];
    acc[item.kind].push(item);
    return acc;
  }, {});
  return (
    <div className="space-y-4">
      {Object.keys(groups).length === 0 && (
        <div className="bg-white border rounded-xl p-6 text-sm text-slate-500">No outstanding payment-book work.</div>
      )}
      {Object.entries(groups).map(([kind, items]) => (
        <div key={kind} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-2 bg-slate-50 font-bold text-sm">
            {items[0].label} ({items.length})
          </div>
          <ul>
            {items.map((item) => {
              const inv = item.invoice;
              const store = stores.find((s) => s.id === inv.storeId);
              const supplier = suppliers.find((s) => s.id === inv.supplierId);
              return (
                <li key={`${kind}-${inv.id}`}>
                  <button
                    onClick={() => onOpen(inv)}
                    className="w-full text-left px-4 py-2 text-sm border-t border-slate-100 hover:bg-slate-50 flex justify-between"
                  >
                    <span>
                      {supplier?.supplierName} · {inv.invoiceNumber} · {storeShortName(store)}
                    </span>
                    <span className="text-slate-400">{inv.invoiceDate}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function ExceptionsPanel({
  exceptions,
  stores,
  suppliers,
  onOpen,
}: {
  exceptions: ReturnType<typeof buildExceptions>;
  stores: Store[];
  suppliers: Supplier[];
  onOpen: (inv: Invoice) => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-auto">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-slate-500">
          <tr>
            <th className="px-3 py-2">Supplier</th>
            <th className="px-3 py-2">Invoice</th>
            <th className="px-3 py-2">Store</th>
            <th className="px-3 py-2">Exception</th>
            <th className="px-3 py-2">Expected</th>
            <th className="px-3 py-2">Actual</th>
            <th className="px-3 py-2">Difference</th>
            <th className="px-3 py-2">Owner</th>
            <th className="px-3 py-2">Days</th>
          </tr>
        </thead>
        <tbody>
          {exceptions.map((ex, i) => {
            const store = stores.find((s) => s.id === ex.invoice.storeId);
            const supplier = suppliers.find((s) => s.id === ex.invoice.supplierId);
            return (
              <tr key={`${ex.invoice.id}-${ex.type}-${i}`} className="border-t border-slate-100 cursor-pointer" onClick={() => onOpen(ex.invoice)}>
                <td className="px-3 py-2">{supplier?.supplierName}</td>
                <td className="px-3 py-2">{ex.invoice.invoiceNumber}</td>
                <td className="px-3 py-2">{storeShortName(store)}</td>
                <td className="px-3 py-2">
                  <Badge variant="red">{ex.type.replace(/_/g, ' ')}</Badge>
                </td>
                <td className="px-3 py-2">{typeof ex.expected === 'number' ? formatMoney(ex.expected) : ex.expected}</td>
                <td className="px-3 py-2">{typeof ex.actual === 'number' ? formatMoney(ex.actual) : ex.actual}</td>
                <td className="px-3 py-2 font-semibold">{formatMoney(ex.difference)}</td>
                <td className="px-3 py-2">{ex.owner}</td>
                <td className="px-3 py-2">{ex.daysOutstanding}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {exceptions.length === 0 && <p className="p-6 text-sm text-slate-500">No invoice exceptions.</p>}
    </div>
  );
}

function ScanPanel({
  invoices,
  stores,
  suppliers,
  currentUser,
  onUpdate,
  onAdd,
}: {
  invoices: Invoice[];
  stores: Store[];
  suppliers: Supplier[];
  currentUser: string;
  onUpdate: (id: string, updates: Partial<Invoice>) => Promise<void>;
  onAdd: (inv: Omit<Invoice, 'id'>) => Promise<void>;
}) {
  const [targetId, setTargetId] = useState(invoices[0]?.id || '');
  const [extracting, setExtracting] = useState(false);
  const [preview, setPreview] = useState<Partial<Invoice> | null>(null);
  const target = invoices.find((i) => i.id === targetId);

  const applyExtracted = async (data: Record<string, unknown>, fileUrl?: string) => {
    const supplierName = String(data.supplierName || data.supplier || '');
    const supplier = suppliers.find((s) => s.supplierName.toLowerCase().includes(supplierName.toLowerCase())) || suppliers[0];
    const total = money(Number(data.grossAmount || data.total || data.invoiceTotal || 0));
    const number = String(data.invoiceNumber || '');
    const date = String(data.invoiceDate || todayIso());
    const next: Partial<Invoice> = {
      invoiceNumber: number || target?.invoiceNumber,
      supplierId: supplier?.id,
      invoiceDate: date,
      scanValue: total || undefined,
      supplierInvoiceValue: total || undefined,
      scannedBy: currentUser,
      scannedAt: new Date().toISOString(),
      uploadedFile: fileUrl,
      actualNetCost: money(Number(data.netAmount || total)),
      vatAmount: money(Number(data.vatAmount || data.vat || 0)),
    };
    setPreview(next);
    if (target) {
      await onUpdate(target.id, {
        ...next,
        activity: appendActivity({ ...target, ...next } as Invoice, 'Scan completed'),
        attachments: [
          ...(target.attachments || []),
          ...(fileUrl
            ? [{ id: `att-${Date.now()}`, kind: 'SCAN' as const, name: 'Scanned invoice', url: fileUrl, uploadedAt: new Date().toISOString() }]
            : []),
        ],
      });
    }
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setExtracting(true);
    const file = files[0];
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      try {
        const base64Data = dataUrl.split(',')[1];
        const res = await fetch('/api/invoice/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileBase64: base64Data, mimeType: file.type || 'image/png' }),
        });
        const data = await res.json();
        await applyExtracted(data.extractedData || {}, dataUrl);
      } catch {
        await applyExtracted({ invoiceNumber: file.name.replace(/\.[^.]+$/, ''), grossAmount: target?.bookingValue }, dataUrl);
      }
      setExtracting(false);
    };
    reader.readAsDataURL(file);
  };

  const book = target ? bookingValue(target) : undefined;
  const scan = preview?.scanValue ?? (target ? scanValue(target) : undefined);
  const diff = book != null && scan != null ? money(book - scan) : null;

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <div className="bg-white border rounded-xl p-5 space-y-3">
        <h2 className="font-bold">Scan Invoice</h2>
        <select value={targetId} onChange={(e) => setTargetId(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm">
          <option value="">Create new from scan</option>
          {invoices.map((inv) => (
            <option key={inv.id} value={inv.id}>
              {inv.invoiceNumber} · {suppliers.find((s) => s.id === inv.supplierId)?.supplierName}
            </option>
          ))}
        </select>
        <label className="block border-2 border-dashed rounded-xl p-8 text-center text-sm text-slate-500 cursor-pointer">
          <Upload className="w-6 h-6 mx-auto mb-2 text-teal-600" />
          Upload PDF, photo, or multiple pages
          <input type="file" accept="image/*,.pdf" multiple className="hidden" onChange={(e) => handleFiles(e.target.files)} />
        </label>
        {extracting && <p className="text-sm text-teal-700">Reading invoice…</p>}
      </div>
      <div className="bg-white border rounded-xl p-5 space-y-3">
        <h2 className="font-bold">Value comparison</h2>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="border rounded-lg p-3">
            <div className="text-[10px] uppercase text-slate-400 font-bold">System booking</div>
            <div className="text-lg font-bold">{book == null ? '—' : formatMoney(book)}</div>
          </div>
          <div className="border rounded-lg p-3">
            <div className="text-[10px] uppercase text-slate-400 font-bold">Invoice scan</div>
            <div className="text-lg font-bold">{scan == null ? '—' : formatMoney(scan)}</div>
          </div>
          <div className="border rounded-lg p-3">
            <div className="text-[10px] uppercase text-slate-400 font-bold">Difference</div>
            <div className={`text-lg font-bold ${diff && Math.abs(diff) > 0.0001 ? 'text-rose-700' : 'text-emerald-700'}`}>
              {diff == null ? '—' : formatMoney(diff)}
            </div>
          </div>
        </div>
        <div className="text-sm font-semibold">
          Result:{' '}
          {diff == null ? 'Waiting for scan' : Math.abs(diff) <= 0.0001 ? 'MATCH' : 'VALUE MISMATCH'}
        </div>
        {!target && preview && (
          <button
            className="px-4 py-2 bg-teal-600 text-white rounded-lg text-sm font-semibold"
            onClick={() =>
              onAdd({
                invoiceNumber: String(preview.invoiceNumber || 'SCAN'),
                supplierId: String(preview.supplierId || suppliers[0]?.id),
                storeId: stores[0]?.id || '',
                invoiceDate: String(preview.invoiceDate || todayIso()),
                deliveryDate: String(preview.invoiceDate || todayIso()),
                purchaseOrder: '',
                netAmount: Number(preview.actualNetCost || preview.scanValue || 0),
                vatAmount: Number(preview.vatAmount || 0),
                grossAmount: Number(preview.scanValue || 0),
                currency: 'GBP',
                status: 'UPLOADED',
                items: [],
                createdAt: new Date().toISOString(),
                createdBy: currentUser,
                scanValue: preview.scanValue,
                supplierInvoiceValue: preview.scanValue,
                scannedBy: currentUser,
                scannedAt: new Date().toISOString(),
                paymentBookStatus: 'SCANNED',
                activity: appendActivity({ activity: [] } as Invoice, 'Payment book row created from scan'),
              })
            }
          >
            Create payment book entry
          </button>
        )}
      </div>
    </div>
  );
}

function CapturePanel({
  stores,
  suppliers,
  currentUser,
  onAdd,
}: {
  stores: Store[];
  suppliers: Supplier[];
  currentUser: string;
  onAdd: (inv: Omit<Invoice, 'id'>) => Promise<void>;
}) {
  const [storeId, setStoreId] = useState(stores[0]?.id || '');
  const submit = async (files: FileList | null) => {
    if (!files?.length) return;
    const file = files[0];
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(file);
    });
    let extracted: Record<string, unknown> = {};
    try {
      const res = await fetch('/api/invoice/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileBase64: dataUrl.split(',')[1], mimeType: file.type }),
      });
      extracted = (await res.json()).extractedData || {};
    } catch {
      extracted = {};
    }
    const supplierName = String(extracted.supplierName || extracted.supplier || '');
    const supplier = suppliers.find((s) => s.supplierName.toLowerCase().includes(supplierName.toLowerCase())) || suppliers[0];
    const total = money(Number(extracted.grossAmount || extracted.total || 0));
    await onAdd({
      invoiceNumber: String(extracted.invoiceNumber || `PHOTO-${Date.now()}`),
      supplierId: supplier?.id || '',
      storeId,
      invoiceDate: String(extracted.invoiceDate || todayIso()),
      deliveryDate: todayIso(),
      purchaseOrder: '',
      netAmount: total,
      vatAmount: money(Number(extracted.vatAmount || 0)),
      grossAmount: total,
      currency: 'GBP',
      status: 'UPLOADED',
      uploadedFile: dataUrl,
      items: [],
      createdAt: new Date().toISOString(),
      createdBy: currentUser,
      supplierInvoiceValue: total || undefined,
      scanValue: total || undefined,
      scannedBy: currentUser,
      paymentBookStatus: 'RECEIVED',
      attachments: [
        { id: `att-${Date.now()}`, kind: 'ORIGINAL', name: file.name, url: dataUrl, uploadedAt: new Date().toISOString() },
      ],
      activity: appendActivity({ activity: [] } as Invoice, `Invoice photo uploaded from ${storeShortName(stores.find((s) => s.id === storeId))}`),
    });
  };

  return (
    <div className="max-w-md mx-auto bg-white border rounded-2xl p-6 space-y-4">
      <h2 className="font-bold text-lg">Take Invoice Photo</h2>
      <p className="text-sm text-slate-500">Store staff: select store, photograph the invoice, submit. Head Office receives the payment book row automatically.</p>
      <select value={storeId} onChange={(e) => setStoreId(e.target.value)} className="w-full border rounded-lg px-3 py-2">
        {stores.map((s) => (
          <option key={s.id} value={s.id}>
            {storeShortName(s)}
          </option>
        ))}
      </select>
      <label className="block bg-teal-600 text-white text-center rounded-xl py-4 font-semibold cursor-pointer">
        <Camera className="w-5 h-5 inline mr-2" />
        Take picture / upload
        <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => submit(e.target.files)} />
      </label>
    </div>
  );
}

function ImportPanel({
  stores,
  suppliers,
  onAdd,
}: {
  stores: Store[];
  suppliers: Supplier[];
  onAdd: (inv: Omit<Invoice, 'id'>) => Promise<void>;
}) {
  const [status, setStatus] = useState('');
  const run = async (file?: File) => {
    if (!file) return;
    setStatus('Reading workbook…');
    const { invoices, unmatchedSheets } = await importPaymentBookWorkbook(file, stores, suppliers);
    for (const inv of invoices) await onAdd(inv);
    setStatus(`Imported ${invoices.length} rows.${unmatchedSheets.length ? ` Unmatched sheets: ${unmatchedSheets.join(', ')}` : ''}`);
  };
  return (
    <div className="bg-white border rounded-xl p-6 space-y-3 max-w-xl">
      <h2 className="font-bold">Import Payment Book Summary</h2>
      <p className="text-sm text-slate-500">
        Upload the Google Sheet / Excel export. Each store tab is mapped to a store book. Existing columns (booking value, scan value, booked by, don’t post, etc.) are preserved.
      </p>
      <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => run(e.target.files?.[0])} />
      {status && <p className="text-sm text-teal-700">{status}</p>}
    </div>
  );
}

function DuplicateBody({
  invoice,
  invoices,
  stores,
  suppliers,
}: {
  invoice: Invoice;
  invoices: Invoice[];
  stores: Store[];
  suppliers: Supplier[];
}) {
  const hits = findDuplicates(invoice, invoices);
  return (
    <div className="space-y-3 text-sm">
      {hits.map((hit) => {
        const store = stores.find((s) => s.id === hit.existing.storeId);
        const supplier = suppliers.find((s) => s.id === hit.existing.supplierId);
        return (
          <div key={hit.existing.id} className="border rounded-lg p-3">
            <div className="font-bold text-rose-700">Possible Duplicate Invoice</div>
            <div>Supplier: {supplier?.supplierName}</div>
            <div>Invoice: {hit.existing.invoiceNumber}</div>
            <div>Existing store: {storeShortName(store)}</div>
            <div>Existing value: {formatMoney(supplierInvoiceValue(hit.existing))}</div>
            <div className="text-slate-500">{hit.reason}</div>
          </div>
        );
      })}
      <p className="text-slate-500">Manager review required before posting. Confirm duplicate in the invoice drawer if this is a genuine second invoice.</p>
    </div>
  );
}

function InvoiceDrawer({
  invoice,
  claims,
  stores,
  suppliers,
  currentUser,
  onClose,
  onUpdate,
  onCreateClaim,
  onNavigateClaims,
}: {
  invoice: Invoice;
  claims: Claim[];
  stores: Store[];
  suppliers: Supplier[];
  currentUser: string;
  onClose: () => void;
  onUpdate: (id: string, updates: Partial<Invoice>) => Promise<void>;
  onCreateClaim: (claim: Omit<Claim, 'id'>) => Promise<void>;
  onNavigateClaims: () => void;
}) {
  const store = stores.find((s) => s.id === invoice.storeId);
  const supplier = suppliers.find((s) => s.id === invoice.supplierId);
  const st = derivePaymentBookStatus(invoice, claims);
  const meta = statusMeta(st);
  const book = bookingValue(invoice);
  const scan = scanValue(invoice);
  const supVal = supplierInvoiceValue(invoice);
  const match = tripleMatch(invoice);
  const lines = linesStatus(invoice);
  const relatedClaims = claims.filter((c) => c.invoiceId === invoice.id || c.invoiceNumber === invoice.invoiceNumber);
  const claimTotal = claimValueTotal(invoice, claims);
  const [comment, setComment] = useState('');
  const [holdReason, setHoldReason] = useState<HoldReason>(invoice.holdReason || 'CLAIM_PENDING');
  const [claimAmount, setClaimAmount] = useState(String(claimTotal || ''));
  const [claimReason, setClaimReason] = useState<ClaimType>('INVOICE_DIFFERENCE');
  const ready = canReadyToPost(invoice, claims);

  const save = (updates: Partial<Invoice>, action: string) =>
    onUpdate(invoice.id, { ...updates, activity: appendActivity({ ...invoice, ...updates }, action) });

  return (
    <Modal isOpen onClose={onClose} title={`${supplier?.supplierName || 'Invoice'} · ${invoice.invoiceNumber}`} subtitle={storeShortName(store)} maxWidth="4xl">
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap gap-2 items-center">
          <Badge variant={meta.variant}>{meta.label}</Badge>
          <span className="text-xs text-slate-500">{meta.tone}</span>
          {invoice.dontPost && <Badge variant="slate">Do not post</Badge>}
        </div>

        <div className="grid sm:grid-cols-4 gap-2">
          {[
            ['Supplier invoice', supVal],
            ['Booking', book],
            ['Scan', scan],
            ['Difference', valueDifference(invoice)],
          ].map(([label, val]) => (
            <div key={String(label)} className="border rounded-lg p-3">
              <div className="text-[10px] uppercase text-slate-400 font-bold">{label}</div>
              <div className="font-bold">{val == null ? '—' : formatMoney(Number(val))}</div>
            </div>
          ))}
        </div>
        <div className="font-semibold">
          {match === 'ALL_MATCH' ? 'ALL VALUES MATCH' : match === 'MISMATCH' ? 'VALUE MISMATCH' : 'Comparison incomplete'}
        </div>

        <div className="grid sm:grid-cols-4 gap-2">
          <div className="border rounded-lg p-3">
            <div className="text-[10px] uppercase text-slate-400 font-bold">Net cost</div>
            <div className="font-bold">{formatMoney(invoice.actualNetCost ?? invoice.netAmount)}</div>
          </div>
          <div className="border rounded-lg p-3">
            <div className="text-[10px] uppercase text-slate-400 font-bold">Retail</div>
            <div className="font-bold">{formatMoney(retailValue(invoice))}</div>
          </div>
          <div className="border rounded-lg p-3">
            <div className="text-[10px] uppercase text-slate-400 font-bold">Profit</div>
            <div className="font-bold">{formatMoney(profit(invoice))}</div>
          </div>
          <div className="border rounded-lg p-3">
            <div className="text-[10px] uppercase text-slate-400 font-bold">Margin</div>
            <div className="font-bold">{marginPercent(invoice) == null ? '—' : `${marginPercent(invoice)}%`} {marginBand(invoice)}</div>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-2">
          <label className="space-y-1">
            <span className="text-xs font-bold text-slate-500">Internal invoice</span>
            <input
              defaultValue={invoice.internalInvoiceNumber || ''}
              onBlur={(e) => save({ internalInvoiceNumber: e.target.value }, 'Internal invoice number entered')}
              className="w-full border rounded-lg px-2 py-1.5"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-bold text-slate-500">Invoice lines</span>
            <input
              defaultValue={invoice.invoiceLineCount ?? invoice.items.length ?? ''}
              onBlur={(e) => save({ invoiceLineCount: Number(e.target.value) || 0 }, 'Invoice line count updated')}
              className="w-full border rounded-lg px-2 py-1.5"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-bold text-slate-500">Lines checked</span>
            <input
              defaultValue={invoice.linesChecked ?? ''}
              onBlur={(e) =>
                save(
                  { linesChecked: Number(e.target.value) || 0, checkedBy: currentUser, checkedAt: new Date().toISOString(), paymentBookStatus: 'CHECKING' },
                  'Lines checked'
                )
              }
              className="w-full border rounded-lg px-2 py-1.5"
            />
          </label>
        </div>
        <p className={lines.complete ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>{lines.label}</p>

        <div className="flex flex-wrap gap-2">
          <button
            className="px-3 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-semibold"
            onClick={() => save({ bookedBy: currentUser, bookedAt: new Date().toISOString(), paymentBookStatus: 'BOOKED', status: 'BOOKED' }, 'Invoice booked into EPOS / back office')}
          >
            Mark booked
          </button>
          <button
            className="px-3 py-1.5 bg-emerald-700 text-white rounded-lg text-xs font-semibold disabled:opacity-40"
            disabled={!ready}
            onClick={() => save({ approvedBy: currentUser, approvedAt: new Date().toISOString(), paymentBookStatus: 'READY_TO_POST', dontPost: false }, 'Approved for posting')}
          >
            Approve for posting
          </button>
          <button
            className="px-3 py-1.5 bg-emerald-800 text-white rounded-lg text-xs font-semibold"
            onClick={() => save({ paymentBookStatus: 'POSTED' }, 'Invoice posted to accounts')}
          >
            Mark posted
          </button>
          <button
            className="px-3 py-1.5 bg-teal-800 text-white rounded-lg text-xs font-semibold"
            onClick={() => save({ paymentBookStatus: 'PAID' }, 'Invoice payment completed')}
          >
            Mark paid
          </button>
        </div>
        {!ready && (
          <p className="text-xs text-amber-700">
            Final approval is blocked until booking/scan match, all lines are checked, and the invoice is not on hold.
          </p>
        )}

        <div className="border rounded-xl p-3 space-y-2">
          <div className="font-bold text-xs uppercase tracking-wide text-slate-500">Do not post / hold</div>
          <select value={holdReason} onChange={(e) => setHoldReason(e.target.value as HoldReason)} className="border rounded-lg px-2 py-1.5">
            {HOLD_REASONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
          <button
            className="px-3 py-1.5 border rounded-lg text-xs font-semibold"
            onClick={() => save({ dontPost: true, holdReason, paymentBookStatus: 'ON_HOLD' }, `Placed on hold: ${holdReason}`)}
          >
            Place on hold
          </button>
          {invoice.dontPost && (
            <button
              className="px-3 py-1.5 border rounded-lg text-xs font-semibold"
              onClick={() => save({ dontPost: false, paymentBookStatus: 'CHECKING' }, 'Hold released')}
            >
              Release hold
            </button>
          )}
        </div>

        <div className="border rounded-xl p-3 space-y-2">
          <div className="font-bold text-xs uppercase tracking-wide text-slate-500">Claims</div>
          <p>
            Invoice gross {formatMoney(supVal)} · Claims {formatMoney(claimTotal)} · Expected credit {formatMoney(claimTotal)}
          </p>
          <div className="flex gap-2">
            <input value={claimAmount} onChange={(e) => setClaimAmount(e.target.value)} className="border rounded-lg px-2 py-1.5 w-32" placeholder="Claim amount" />
            <select value={claimReason} onChange={(e) => setClaimReason(e.target.value as ClaimType)} className="border rounded-lg px-2 py-1.5">
              <option value="INVOICE_DIFFERENCE">Invoice difference</option>
              <option value="MISSING_ITEM">Missing product</option>
              <option value="DAMAGED_ITEM">Damaged goods</option>
              <option value="SHORT_DELIVERY">Short delivery</option>
              <option value="WRONG_PRICE">Cost difference</option>
              <option value="OTHER">Other</option>
            </select>
            <button
              className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-semibold"
              onClick={async () => {
                const amount = money(Number(claimAmount) || 0);
                await onCreateClaim({
                  claimNumber: `CLM-${Date.now().toString().slice(-6)}`,
                  supplierId: invoice.supplierId,
                  storeId: invoice.storeId,
                  invoiceId: invoice.id,
                  invoiceNumber: invoice.invoiceNumber,
                  invoiceDate: invoice.invoiceDate,
                  deliveryDate: invoice.deliveryDate,
                  claimDate: todayIso(),
                  claimType: claimReason,
                  status: 'DRAFT',
                  description: `${claimReason.replace(/_/g, ' ')} on invoice ${invoice.invoiceNumber}`,
                  createdBy: currentUser,
                  items: [
                    {
                      id: `citem-${Date.now()}`,
                      itemCode: '',
                      supplierCode: '',
                      barcode: '',
                      description: invoice.invoiceNumber,
                      orderedQty: 1,
                      deliveredQty: 1,
                      receivedQty: 1,
                      missingQty: 0,
                      unitCost: amount,
                      grossValue: amount,
                      claimQuantity: 1,
                      claimValue: amount,
                      reason: claimReason,
                    },
                  ],
                  totalClaimValue: amount,
                });
                await save({ paymentBookStatus: 'CLAIM_REQUIRED' }, `Claim created for ${formatMoney(amount)}`);
                onNavigateClaims();
              }}
            >
              Create Claim
            </button>
          </div>
          {relatedClaims.map((c) => (
            <div key={c.id} className="text-xs text-slate-600">
              {c.claimNumber} · {c.status} · {formatMoney(c.totalClaimValue)}
            </div>
          ))}
        </div>

        <div>
          <div className="font-bold text-xs uppercase tracking-wide text-slate-500 mb-2 inline-flex items-center gap-1">
            <Paperclip className="w-3.5 h-3.5" /> Attachments
          </div>
          <div className="flex flex-wrap gap-2">
            {(invoice.attachments || []).map((att: InvoiceAttachment) => (
              <a key={att.id} href={att.url} target="_blank" rel="noreferrer" className="text-xs border rounded-lg px-2 py-1">
                {att.kind}: {att.name}
              </a>
            ))}
            {invoice.uploadedFile && (
              <a href={invoice.uploadedFile} target="_blank" rel="noreferrer" className="text-xs border rounded-lg px-2 py-1">
                Original invoice
              </a>
            )}
            {invoice.documentLink && (
              <a href={invoice.documentLink} target="_blank" rel="noreferrer" className="text-xs border rounded-lg px-2 py-1">
                Document link
              </a>
            )}
            {(invoice.attachments || []).length === 0 && !invoice.uploadedFile && <span className="text-xs text-slate-400">No documents yet</span>}
          </div>
        </div>

        <div>
          <div className="font-bold text-xs uppercase tracking-wide text-slate-500 mb-2">Activity</div>
          <ul className="space-y-1 max-h-40 overflow-auto">
            {(invoice.activity || []).slice().reverse().map((a) => (
              <li key={a.id} className="text-xs text-slate-600">
                <span className="text-slate-400">{a.at.slice(0, 16).replace('T', ' ')}</span> · {a.action} · {a.user}
                {a.comment ? ` — ${a.comment}` : ''}
              </li>
            ))}
          </ul>
          <div className="flex gap-2 mt-2">
            <input value={comment} onChange={(e) => setComment(e.target.value)} className="flex-1 border rounded-lg px-2 py-1.5" placeholder="Add comment" />
            <button
              className="px-3 py-1.5 border rounded-lg text-xs font-semibold"
              onClick={() => {
                if (!comment.trim()) return;
                save({ comments: [invoice.comments, comment].filter(Boolean).join(' | ') }, comment.trim());
                setComment('');
              }}
            >
              Add
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
