import React, { useEffect, useMemo, useState } from 'react';
import { Camera, Eye, FilePlus, Mail, Plus, Search, Trash2 } from 'lucide-react';
import { Claim, ClaimItem, Invoice, Store, Supplier } from '../../types';
import { DateField } from '../common/DateField';
import { Modal } from '../common/Modal';
import { searchCatalog } from '../../lib/productCatalog';
import { buildClaimEmailHtml, claimEmailSubject, type ClaimEmailPayload } from '../../lib/claimEmailTemplate';
import { updateDirectorySupplier } from '../../lib/directoryApi';
import {
  PAYMENT_BOOK_STORES,
  fetchPaymentBook,
  formatGbp,
  formatPaymentBookDate,
  type GooglePaymentBookRow,
} from '../../lib/googlePaymentBookApi';
import { fetchReconciliationSupplierNames } from '../../lib/invoiceReconciliationApi';

function isoDay(value?: string | null): string {
  if (!value) return '';
  const text = String(value).trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const uk = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (uk) return `${uk[3]}-${uk[2].padStart(2, '0')}-${uk[1].padStart(2, '0')}`;
  return '';
}

const REASONS = [
  'Damaged',
  'Missing',
  'Short delivery',
  'Poor quality',
  'Wrong product',
  'Expired',
  'Excess goods',
  'Incorrect quantity',
  'Other',
];

function emptyLine(partial?: Partial<ClaimItem>): ClaimItem {
  return {
    id: `citem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    itemCode: '',
    supplierCode: '',
    barcode: '',
    description: '',
    orderedQty: 0,
    deliveredQty: 0,
    receivedQty: 0,
    missingQty: 0,
    unitCost: 0,
    grossValue: 0,
    claimQuantity: 0,
    claimValue: 0,
    reason: '',
    notes: '',
    photos: [],
    unit: 'pcs',
    selected: true,
    ...partial,
  };
}

function fromInvoiceItem(item: Invoice['items'][number]): ClaimItem {
  return emptyLine({
    itemCode: item.itemCode,
    supplierCode: item.supplierCode || item.itemCode,
    barcode: item.barcode,
    description: item.description,
    orderedQty: item.quantity,
    deliveredQty: item.quantity,
    receivedQty: item.quantity,
    unitCost: item.unitCost,
    grossValue: item.netAmount,
    unit: 'pcs',
    selected: false,
  });
}

export function SupplierClaimScreen({
  stores,
  suppliers,
  invoices,
  currentUser,
  onAddClaim,
  onSendEmail,
}: {
  stores: Store[];
  suppliers: Supplier[];
  invoices: Invoice[];
  currentUser?: string;
  onAddClaim: (claim: Omit<Claim, 'id'>) => Promise<void>;
  onSendEmail: (payload: { to: string[]; cc?: string[]; subject: string; bodyHtml: string }) => Promise<void>;
}) {
  const [storeName, setStoreName] = useState<string>(PAYMENT_BOOK_STORES[0] || '');
  const [supplierName, setSupplierName] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceTyped, setInvoiceTyped] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(new Date().toISOString().slice(0, 10));
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [search, setSearch] = useState('');
  const [comment, setComment] = useState('');
  const [items, setItems] = useState<ClaimItem[]>([]);
  const [attachments, setAttachments] = useState<{ name: string; dataUrl: string }[]>([]);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [ms, setMs] = useState<{ connected?: boolean; userEmail?: string; error?: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [pbRows, setPbRows] = useState<GooglePaymentBookRow[]>([]);
  const [pbSuppliers, setPbSuppliers] = useState<string[]>([]);
  const [pbLoading, setPbLoading] = useState(false);
  const [selectedPb, setSelectedPb] = useState<GooglePaymentBookRow | null>(null);
  const [toEmail, setToEmail] = useState('');
  const [ccEmail, setCcEmail] = useState('');
  const [preview, setPreview] = useState<{ html: string; subject: string; claimNumber: string; payload: ClaimEmailPayload } | null>(null);
  const [saveEmailToSupplier, setSaveEmailToSupplier] = useState(true);

  useEffect(() => {
    void fetch('/api/auth/microsoft/status')
      .then((r) => r.text())
      .then((text) => {
        if (!text) {
          setMs({ connected: false });
          return;
        }
        try {
          setMs(JSON.parse(text));
        } catch {
          setMs({ connected: false });
        }
      })
      .catch(() => setMs({ connected: false }));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setPbLoading(true);
    setSupplierName('');
    setInvoiceNumber('');
    setInvoiceTyped('');
    setSelectedPb(null);
    void Promise.all([
      fetchPaymentBook({ store: storeName, pageSize: '2000' }),
      fetchReconciliationSupplierNames({ store: storeName }),
    ])
      .then(([book, names]) => {
        if (cancelled) return;
        const rows = book.rows || [];
        setPbRows(rows);
        const fromBook = [...new Set(rows.map((r) => (r.supplierName || '').trim()).filter(Boolean))].sort((a, b) =>
          a.localeCompare(b)
        );
        const fromDb: string[] = names?.suppliers || [];
        setPbSuppliers([...new Set([...fromBook, ...fromDb])].sort((a, b) => a.localeCompare(b)));
      })
      .finally(() => {
        if (!cancelled) setPbLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [storeName]);

  const matchingInvoices = useMemo(() => {
    const typed = invoiceTyped.trim().toLowerCase();
    return pbRows.filter((row) => {
      if (supplierName && (row.supplierName || '').trim() !== supplierName) return false;
      const inv = (row.supplierInvoiceNumber || '').trim();
      if (typed) return inv.toLowerCase().includes(typed);
      if (!deliveryDate) return true;
      const invDay = isoDay(row.invoiceDate) || isoDay(row.invoiceDateOriginal);
      const pbDay = isoDay(row.dateTime);
      return invDay === deliveryDate || pbDay === deliveryDate;
    });
  }, [pbRows, supplierName, deliveryDate, invoiceTyped]);

  const invoiceOptions = useMemo(() => {
    const seen = new Map<string, { count: number; row: GooglePaymentBookRow }>();
    for (const row of matchingInvoices) {
      const no = (row.supplierInvoiceNumber || '').trim();
      if (!no) continue;
      const prev = seen.get(no);
      seen.set(no, { count: (prev?.count || 0) + 1, row: prev?.row || row });
    }
    return [...seen.entries()].map(([number, info]) => ({ number, ...info }));
  }, [matchingInvoices]);

  const directorySupplier = suppliers.find((s) => s.supplierName.trim().toLowerCase() === supplierName.trim().toLowerCase());
  const storeRecord = stores.find(
    (s) =>
      (s.paymentBookTab || '').trim().toLowerCase() === storeName.trim().toLowerCase() ||
      s.storeName.trim().toLowerCase() === storeName.trim().toLowerCase()
  );

  useEffect(() => {
    const existing = directorySupplier?.claimEmail || directorySupplier?.email || '';
    setToEmail(existing);
  }, [supplierName, directorySupplier?.id, directorySupplier?.claimEmail, directorySupplier?.email]);
  const storeTabs = useMemo(() => {
    const extra = stores.map((s) => s.paymentBookTab || s.storeName).filter(Boolean);
    return [...new Set([...PAYMENT_BOOK_STORES, ...extra])];
  }, [stores]);
  const supplierOptions = useMemo(() => {
    const extra = suppliers.filter((s) => s.active !== false).map((s) => s.supplierName);
    return [...new Set([...pbSuppliers, ...extra])].sort((a, b) => a.localeCompare(b));
  }, [pbSuppliers, suppliers]);

  const visibleItems = items.filter((it) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${it.itemCode} ${it.supplierCode} ${it.description}`.toLowerCase().includes(q);
  });

  const hoursSinceDelivery = useMemo(() => {
    if (!deliveryDate) return null;
    const start = new Date(`${deliveryDate}T00:00:00`);
    return Math.floor((Date.now() - start.getTime()) / 36e5);
  }, [deliveryDate]);

  const selectPaymentBookInvoice = (number: string, row?: GooglePaymentBookRow) => {
    setInvoiceNumber(number);
    setInvoiceTyped(number);
    const match = row || matchingInvoices.find((r) => (r.supplierInvoiceNumber || '').trim() === number) || null;
    setSelectedPb(match);
    if (match) {
      const day = isoDay(match.invoiceDate) || isoDay(match.invoiceDateOriginal) || isoDay(match.dateTime);
      if (day) {
        setInvoiceDate(day);
        setDeliveryDate(day);
      }
      if (match.supplierName) setSupplierName(match.supplierName.trim());
      const local = invoices.find((inv) => inv.invoiceNumber === number && (!storeRecord || inv.storeId === storeRecord.id));
      if (local?.items?.length) setItems(local.items.map(fromInvoiceItem));
    }
  };

  const findTypedInvoice = () => {
    const typed = invoiceTyped.trim();
    if (!typed) return;
    const hits = pbRows.filter((r) => (r.supplierInvoiceNumber || '').toLowerCase().includes(typed.toLowerCase()));
    const scoped = supplierName ? hits.filter((r) => (r.supplierName || '').trim() === supplierName) : hits;
    const pick = scoped[0] || hits[0];
    if (pick?.supplierInvoiceNumber) selectPaymentBookInvoice(pick.supplierInvoiceNumber.trim(), pick);
    else setInvoiceNumber(typed);
  };

  const updateItem = (id: string, patch: Partial<ClaimItem>) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const next = { ...it, ...patch };
        const qty = Number(next.claimQuantity) || 0;
        next.claimValue = Number((qty * (Number(next.unitCost) || 0)).toFixed(2));
        next.missingQty = qty;
        return next;
      })
    );
  };

  const addPhoto = (id: string, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setItems((prev) =>
        prev.map((it) => (it.id === id ? { ...it, photos: [...(it.photos || []), dataUrl] } : it))
      );
    };
    reader.readAsDataURL(file);
  };

  const addFromCatalog = (name: string, code: string, cost: number) => {
    setItems((prev) => [
      ...prev,
      emptyLine({
        supplierCode: code,
        itemCode: code,
        description: name,
        unitCost: cost,
        selected: true,
        claimQuantity: 1,
        claimValue: cost,
      }),
    ]);
    setCatalogQuery('');
  };

  const claimedLines = items.filter((it) => it.selected !== false && (Number(it.claimQuantity) > 0 || it.reason));
  const totalClaimValue = claimedLines.reduce((sum, it) => sum + (Number(it.claimValue) || 0), 0);

  const buildPayload = (claimNumber: string): ClaimEmailPayload => ({
    claimNumber,
    supplierName,
    storeName,
    invoiceNumber: invoiceNumber || invoiceTyped || 'UNASSIGNED',
    invoiceDate,
    deliveryDate,
    comment,
    createdBy: currentUser || 'Head Office',
    lines: claimedLines.length ? claimedLines : items.filter((it) => it.selected !== false),
    totalClaimValue,
    bookingValue: selectedPb?.bookingValue,
    scanValue: selectedPb?.scanValue,
  });

  const saveDraft = async () => {
    if (!supplierName) {
      alert('Choose a supplier first.');
      return;
    }
    const claimNumber = `CLM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    await onAddClaim({
      claimNumber,
      supplierId: directorySupplier?.id || supplierName,
      storeId: storeRecord?.id || storeName,
      invoiceNumber: invoiceNumber || invoiceTyped || 'UNASSIGNED',
      invoiceDate,
      deliveryDate,
      claimDate: new Date().toISOString().slice(0, 10),
      claimType: 'OTHER',
      status: 'DRAFT',
      description: comment,
      createdBy: currentUser || 'Head Office',
      items: claimedLines.length ? claimedLines : items,
      totalClaimValue,
      attachments: attachments.map((a) => a.name),
    });
    alert(`Claim ${claimNumber} saved as draft.`);
  };

  const openPreview = () => {
    if (!supplierName) {
      alert('Choose a supplier first.');
      return;
    }
    const claimNumber = `CLM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const payload = buildPayload(claimNumber);
    setPreview({
      claimNumber,
      payload,
      subject: claimEmailSubject(payload),
      html: buildClaimEmailHtml(payload),
    });
  };

  const sendFromPreview = async () => {
    if (!preview) return;
    const recipients = toEmail
      .split(/[;,]+/)
      .map((s) => s.trim())
      .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
    if (!recipients.length) {
      alert('Enter a valid claim email address before sending.');
      return;
    }
    const cc = ccEmail
      .split(/[;,]+/)
      .map((s) => s.trim())
      .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));

    await onAddClaim({
      claimNumber: preview.claimNumber,
      supplierId: directorySupplier?.id || supplierName,
      storeId: storeRecord?.id || storeName,
      invoiceNumber: preview.payload.invoiceNumber,
      invoiceDate,
      deliveryDate,
      claimDate: new Date().toISOString().slice(0, 10),
      claimType: 'OTHER',
      status: 'SENT',
      description: comment,
      createdBy: currentUser || 'Head Office',
      items: preview.payload.lines,
      totalClaimValue,
      attachments: attachments.map((a) => a.name),
    });

    if (saveEmailToSupplier && directorySupplier?.id) {
      await updateDirectorySupplier(directorySupplier.id, { ...directorySupplier, claimEmail: recipients[0], email: directorySupplier.email || recipients[0] });
    }

    setSending(true);
    try {
      await onSendEmail({
        to: recipients,
        cc,
        subject: preview.subject,
        bodyHtml: preview.html,
      });
      alert(`Claim ${preview.claimNumber} emailed to ${recipients.join(', ')} from your Microsoft account.`);
      setPreview(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not send email. Connect Microsoft 365 first.');
    } finally {
      setSending(false);
    }
  };

  const catalogHits = catalogQuery.trim().length >= 2 ? searchCatalog(catalogQuery).slice(0, 8) : [];

  return (
    <>
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b bg-slate-50 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-slate-900">Complaint</h2>
        {ms?.connected ? (
          <p className="text-xs text-emerald-700 font-semibold">Microsoft connected · {ms.userEmail}</p>
        ) : (
          <a href="/api/auth/microsoft/login" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-800 text-white text-xs font-bold">
            <Mail className="w-3.5 h-3.5" /> Connect Microsoft to send claims
          </a>
        )}
      </div>

      <div className="p-4 space-y-4">
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <label className="text-xs font-bold text-slate-600">
            Store (Payment Book)
            <select
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="mt-1 w-full border border-slate-200 rounded-lg px-2 py-2 text-sm bg-white"
            >
              {storeTabs.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-600">
            Choose supplier
            <select
              value={supplierName}
              onChange={(e) => {
                setSupplierName(e.target.value);
                setInvoiceNumber('');
                setInvoiceTyped('');
                setSelectedPb(null);
              }}
              className="mt-1 w-full border border-slate-200 rounded-lg px-2 py-2 text-sm bg-white"
            >
              <option value="">{pbLoading ? 'Loading Payment Book…' : 'Select supplier'}</option>
              {supplierOptions.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-600">
            Delivery / invoice date
            <DateField className="mt-1" value={deliveryDate} onChange={(d) => { setDeliveryDate(d); setInvoiceNumber(''); setSelectedPb(null); }} />
          </label>
          <label className="text-xs font-bold text-slate-600">
            Select invoice no
            <select
              value={invoiceNumber}
              onChange={(e) => selectPaymentBookInvoice(e.target.value)}
              className="mt-1 w-full border border-slate-200 rounded-lg px-2 py-2 text-sm bg-white"
            >
              <option value="">{invoiceOptions.length ? 'Select invoice from Payment Book' : 'No invoices for this date'}</option>
              {invoiceOptions.map((opt) => (
                <option key={opt.number} value={opt.number}>
                  {opt.count > 1 ? '⚠ DUPLICATE ' : ''}
                  {opt.number}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap gap-2 items-end">
          <label className="text-xs font-bold text-slate-600 flex-1 min-w-[220px]">
            Or type invoice number
            <input
              value={invoiceTyped}
              onChange={(e) => setInvoiceTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') findTypedInvoice();
              }}
              placeholder="Type supplier invoice no from Payment Book"
              className="mt-1 w-full border border-slate-200 rounded-lg px-2 py-2 text-sm"
            />
          </label>
          <button type="button" onClick={findTypedInvoice} className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold">
            Find in Payment Book
          </button>
        </div>

        {selectedPb && (
          <div className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-900">
            Payment Book match · {selectedPb.store} · {selectedPb.supplierName} · Invoice {selectedPb.supplierInvoiceNumber} · Invoice date {formatPaymentBookDate(selectedPb.invoiceDate || selectedPb.invoiceDateOriginal)} · Booked {formatGbp(selectedPb.bookingValue)} · Scan {formatGbp(selectedPb.scanValue)}
            {(selectedPb.claimValue || 0) > 0 ? ` · Existing claim ${formatGbp(selectedPb.claimValue)}` : ''}
          </div>
        )}

        <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-semibold px-3 py-2">
          Remember! The time for submitting a complaint is 48 hours from the date of receipt of the delivery.
          {hoursSinceDelivery != null && hoursSinceDelivery > 48 ? (
            <span className="block text-xs font-bold mt-1">This delivery is {hoursSinceDelivery} hours old.</span>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search: Index, document name"
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <button type="button" onClick={() => setItems((p) => [...p, emptyLine({ selected: true })])} className="px-3 py-2 rounded-lg bg-sky-900 text-white text-xs font-bold inline-flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Add more
          </button>
        </div>

        <div className="relative">
          <input
            value={catalogQuery}
            onChange={(e) => setCatalogQuery(e.target.value)}
            placeholder="Type a product name or supplier code to add from catalogue"
            className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
          />
          {catalogHits.length > 0 && (
            <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-auto">
              {catalogHits.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50"
                  onClick={() => addFromCatalog(p.productName, p.itemCode, p.costPrice || 0)}
                >
                  <span className="font-mono text-xs text-slate-500 mr-2">{p.itemCode}</span>
                  {p.productName}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="overflow-auto border border-slate-200 rounded-lg">
          <table className="w-full text-[12px] min-w-[1100px]">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-2 py-2 w-8" />
                <th className="px-2 py-2 text-left">Supplier code</th>
                <th className="px-2 py-2 text-left">Product name</th>
                <th className="px-2 py-2 text-right">Quantity</th>
                <th className="px-2 py-2">Unit</th>
                <th className="px-2 py-2 text-right">Catalogue net price</th>
                <th className="px-2 py-2 text-right">Quantity reported</th>
                <th className="px-2 py-2 text-left">The reason</th>
                <th className="px-2 py-2 text-left">Comment</th>
                <th className="px-2 py-2">Add photo</th>
                <th className="px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {visibleItems.map((it) => (
                <tr key={it.id} className="border-t">
                  <td className="px-2 py-1.5">
                    <input type="checkbox" checked={it.selected !== false} onChange={(e) => updateItem(it.id, { selected: e.target.checked })} />
                  </td>
                  <td className="px-2 py-1.5">
                    <input value={it.supplierCode} onChange={(e) => updateItem(it.id, { supplierCode: e.target.value, itemCode: e.target.value })} className="w-24 border rounded px-1 py-1 font-mono" />
                  </td>
                  <td className="px-2 py-1.5">
                    <input value={it.description} onChange={(e) => updateItem(it.id, { description: e.target.value })} className="w-full min-w-[200px] border rounded px-1 py-1" />
                  </td>
                  <td className="px-2 py-1.5 text-right">{(it.deliveredQty || 0).toFixed(3)}</td>
                  <td className="px-2 py-1.5">
                    <input value={it.unit || 'pcs'} onChange={(e) => updateItem(it.id, { unit: e.target.value })} className="w-14 border rounded px-1 py-1" />
                  </td>
                  <td className="px-2 py-1.5 text-right">£ {(it.unitCost || 0).toFixed(2)}</td>
                  <td className="px-2 py-1.5">
                    <input
                      type="number"
                      min={0}
                      step="0.001"
                      value={it.claimQuantity || ''}
                      onChange={(e) => updateItem(it.id, { claimQuantity: Number(e.target.value) || 0, selected: true })}
                      className="w-20 border rounded px-1 py-1 text-right font-semibold"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <select value={it.reason} onChange={(e) => updateItem(it.id, { reason: e.target.value, selected: true })} className="border rounded px-1 py-1 min-w-[140px]">
                      <option value="">Select</option>
                      {REASONS.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-1.5">
                    <input value={it.notes || ''} onChange={(e) => updateItem(it.id, { notes: e.target.value })} className="w-full min-w-[140px] border rounded px-1 py-1" />
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    <label className="inline-flex items-center justify-center w-8 h-8 rounded bg-red-600 text-white cursor-pointer">
                      <Camera className="w-4 h-4" />
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && addPhoto(it.id, e.target.files[0])} />
                    </label>
                    {it.photos?.length ? <div className="text-[10px] text-slate-500">{it.photos.length}</div> : null}
                  </td>
                  <td className="px-2 py-1.5">
                    <button type="button" onClick={() => setItems((p) => p.filter((row) => row.id !== it.id))} className="text-red-600">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {visibleItems.length === 0 && (
                <tr>
                  <td colSpan={11} className="px-3 py-8 text-center text-slate-500">
                    Choose a supplier, then an invoice, or click Add more to enter products manually.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-start gap-4">
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-sky-900 text-white text-xs font-bold cursor-pointer">
            <FilePlus className="w-4 h-4" /> Add an attachment
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => setAttachments((prev) => [...prev, { name: file.name, dataUrl: String(reader.result || '') }]);
                reader.readAsDataURL(file);
              }}
            />
          </label>
          <p className="text-xs text-red-600 font-semibold flex-1">
            Remember about the good quality of the pictures and that it has to reflect the reason for reporting.
          </p>
        </div>
        {attachments.length > 0 && (
          <p className="text-xs text-slate-600">{attachments.map((a) => a.name).join(', ')}</p>
        )}

        <label className="block text-xs font-bold text-slate-600">
          Add a comment <span className="font-medium text-slate-400">Max characters: 500</span>
          <textarea
            maxLength={500}
            rows={4}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
          />
        </label>

        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs font-bold text-slate-600">
            Claim email (To)
            <input
              type="email"
              value={toEmail}
              onChange={(e) => setToEmail(e.target.value)}
              placeholder="supplier-claims@example.com"
              className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs font-bold text-slate-600">
            CC (optional)
            <input
              type="email"
              value={ccEmail}
              onChange={(e) => setCcEmail(e.target.value)}
              placeholder="accounts@mieszko.co.uk"
              className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
            />
          </label>
        </div>
        {directorySupplier?.id && (
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
            <input type="checkbox" checked={saveEmailToSupplier} onChange={(e) => setSaveEmailToSupplier(e.target.checked)} />
            Save this address on the supplier record for next time
          </label>
        )}

        <div className="flex flex-wrap justify-between items-center gap-2 border-t pt-3">
          <span className="text-sm font-black text-red-700">Total claim: £{totalClaimValue.toFixed(2)}</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => void saveDraft()} className="px-4 py-2 border rounded-lg text-sm font-semibold">
              Save draft
            </button>
            <button
              type="button"
              disabled={sending}
              onClick={openPreview}
              className="px-4 py-2 rounded-lg bg-sky-900 text-white text-sm font-bold disabled:opacity-60 inline-flex items-center gap-1.5"
            >
              <Eye className="w-4 h-4" /> Preview claim email
            </button>
          </div>
        </div>
      </div>
    </div>

      {preview && (
        <Modal isOpen onClose={() => setPreview(null)} title="Preview claim email" subtitle={preview.subject} maxWidth="4xl">
          <div className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="text-xs font-bold text-slate-600">
                To
                <input value={toEmail} onChange={(e) => setToEmail(e.target.value)} className="mt-1 w-full border rounded-lg px-2 py-1.5 text-sm" placeholder="claims@supplier.com" />
              </label>
              <label className="text-xs font-bold text-slate-600">
                CC
                <input value={ccEmail} onChange={(e) => setCcEmail(e.target.value)} className="mt-1 w-full border rounded-lg px-2 py-1.5 text-sm" />
              </label>
            </div>
            <iframe title="Claim email preview" srcDoc={preview.html} className="w-full h-[520px] rounded-xl border border-slate-200 bg-slate-100" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPreview(null)} className="px-4 py-2 border rounded-lg text-sm font-semibold">Back to edit</button>
              <button type="button" disabled={sending} onClick={() => void sendFromPreview()} className="px-4 py-2 rounded-lg bg-sky-900 text-white text-sm font-bold disabled:opacity-60 inline-flex items-center gap-1.5">
                <Mail className="w-4 h-4" /> {sending ? 'Sending…' : 'Send from Microsoft Outlook'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
