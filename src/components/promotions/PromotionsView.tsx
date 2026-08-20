import React, { useEffect, useMemo, useState } from 'react';
import {
  Tag,
  Plus,
  Download,
  Eye,
  Copy,
  FileImage,
  Trash2,
  Search,
  Calendar,
  Pencil,
  ImagePlus,
} from 'lucide-react';
import { Promotion, PromotionItem, Store } from '../../types';
import { Badge } from '../common/Badge';
import { DateField } from '../common/DateField';
import { Modal } from '../common/Modal';
import { ShelfTalkerCard } from './ShelfTalkerCard';
import { PromotionEditor } from './PromotionEditor';
import { BulkImageLibraryModal } from './BulkImageLibraryModal';
import { PromotionCatalog } from './PromotionCatalog';
import {
  downloadAllPromotionJpgs,
  downloadAllPromotionsPdf,
  downloadItemsJpgs,
  downloadItemsPdf,
  downloadPromotionJpgs,
  downloadPromotionPdf,
  formatPromotionPeriod,
} from '../../lib/promoExport';
import { displayPromotionStatus, DashboardStatus, statusBadgeVariant } from '../../lib/promotionStatus';
import { findPromotionOverlaps } from '../../lib/promotionOverlap';
import { listPromoImages, PromoImageRecord, hydrateItemsWithImages, fileToCompressedDataUrl, savePromoImage } from '../../lib/promoImageStore';
import { latestProductsFromPromotions, LatestPromoProduct } from '../../lib/promoProductHistory';

interface PromotionsViewProps {
  promotions: Promotion[];
  stores: Store[];
  onAddPromotion: (promo: Omit<Promotion, 'id'>) => Promise<void>;
  onUpdatePromotion: (id: string, updates: Partial<Promotion>) => Promise<void>;
  onDeletePromotion?: (id: string) => Promise<void>;
  onSendEmail: (payload: { to: string[]; subject: string; bodyHtml: string }) => Promise<void>;
  subTab?: 'list' | 'create' | 'history';
  onNavigate?: (tab: string, subTab?: string) => void;
}

function periodLabel(p: Promotion) {
  return formatPromotionPeriod(p.startDate, p.endDate, p.untilFurtherNotice);
}

function pdfFileName(p: Promotion) {
  const fmt = (iso: string) => {
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}.${m[2]}.${m[1]}` : iso;
  };
  return `Promotion_${fmt(p.startDate)}_to_${fmt(p.endDate)}.pdf`;
}

export function PromotionsView({
  promotions,
  stores,
  onAddPromotion,
  onUpdatePromotion,
  onDeletePromotion,
  onSendEmail,
  subTab = 'list',
  onNavigate,
}: PromotionsViewProps) {
  const [tab, setTab] = useState<'browse' | 'create' | 'images'>(subTab === 'create' ? 'create' : 'browse');
  const [statusFilter, setStatusFilter] = useState<DashboardStatus | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [storeFilter, setStoreFilter] = useState('');
  const [editing, setEditing] = useState<Promotion | null | 'new'>(subTab === 'create' ? 'new' : null);
  const [viewing, setViewing] = useState<Promotion | null>(null);
  const [reuseSource, setReuseSource] = useState<Promotion | null>(null);
  const [reuseName, setReuseName] = useState('');
  const [reuseStart, setReuseStart] = useState('');
  const [reuseEnd, setReuseEnd] = useState('');
  const [reuseUntilFurtherNotice, setReuseUntilFurtherNotice] = useState(false);
  const [overlap, setOverlap] = useState<{ promo: Omit<Promotion, 'id'> & { id?: string }; publish: boolean; warnings: string[] } | null>(
    null
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [libraryImages, setLibraryImages] = useState<PromoImageRecord[]>([]);
  const [imageLibraryOpen, setImageLibraryOpen] = useState(false);
  const [seedItems, setSeedItems] = useState<PromotionItem[] | undefined>(undefined);
  const [selectedPromoIds, setSelectedPromoIds] = useState<string[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<LatestPromoProduct[]>([]);

  const refreshLibrary = () => {
    void listPromoImages().then(setLibraryImages).catch(() => undefined);
  };

  useEffect(() => {
    if (subTab === 'create') {
      setTab('create');
      setEditing((current) => (current && current !== 'new' ? current : 'new'));
      return;
    }
    setTab('browse');
    setEditing(null);
    setViewing(null);
    setSeedItems(undefined);
  }, [subTab]);

  useEffect(() => {
    let cancelled = false;
    const unique = latestProductsFromPromotions(promotions);
    void hydrateItemsWithImages(unique).then((filled) => {
      if (!cancelled) setCatalogProducts(filled as LatestPromoProduct[]);
    });
    return () => {
      cancelled = true;
    };
  }, [promotions, libraryImages.length]);

  useEffect(() => {
    refreshLibrary();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...promotions]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .filter((p) => {
        const status = displayPromotionStatus(p);
        if (statusFilter !== 'ALL' && status !== statusFilter) return false;
        if (storeFilter && !(p.stores || []).includes(storeFilter)) return false;
        if (!q) return true;
        return (
          p.promotionName.toLowerCase().includes(q) ||
          p.createdBy.toLowerCase().includes(q) ||
          p.startDate.includes(q) ||
          p.endDate.includes(q) ||
          p.items?.some(
            (i) =>
              i.productName.toLowerCase().includes(q) ||
              i.barcode.includes(q) ||
              i.brand.toLowerCase().includes(q)
          )
        );
      });
  }, [promotions, search, statusFilter, storeFilter]);

  const startCreateFromSelectedPromos = () => {
    const chosen = filtered.filter((p) => selectedPromoIds.includes(p.id));
    if (!chosen.length) return;
    const unique = latestProductsFromPromotions(chosen);
    setSeedItems(
      unique.map((item, i) => ({
        ...item,
        id: `pitem-${Date.now()}-${i}`,
      }))
    );
    setSelectedPromoIds([]);
    if (onNavigate) onNavigate('promotions', 'create');
    else {
      setEditing('new');
      setTab('create');
    }
  };

  const togglePromoId = (id: string) => {
    setSelectedPromoIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const startCreateFromCatalog = (chosen: LatestPromoProduct[]) => {
    if (!chosen.length) return;
    setSeedItems(
      chosen.map((item, i) => ({
        ...item,
        id: `pitem-${Date.now()}-${i}`,
      }))
    );
    if (onNavigate) onNavigate('promotions', 'create');
    else {
      setEditing('new');
      setTab('create');
    }
  };

  const exportCatalogCsv = (items: LatestPromoProduct[]) => {
    if (!items.length) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      ['Product', 'Barcode', 'Brand', 'Size', 'Normal', 'Promo', 'Discount %', 'Last campaign'].map(esc).join(','),
      ...items.map((p) => {
        const n = Number(p.normalPrice || 0);
        const pr = Number(p.promotionPrice || 0);
        const pct = n > 0 ? (((n - pr) / n) * 100).toFixed(1) : '';
        return [p.productName, p.barcode, p.brand, p.weight || p.size, n.toFixed(2), pr.toFixed(2), pct, p.sourcePromotionName]
          .map(esc)
          .join(',');
      }),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'promotion-products.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const replaceProductImage = async (item: LatestPromoProduct, file: File) => {
    setBusy(`img-${item.barcode}`);
    setError(null);
    try {
      const dataUrl = await fileToCompressedDataUrl(file);
      await savePromoImage(item.barcode, dataUrl, {
        fileName: file.name,
        productName: item.productName,
        brand: item.brand,
      });
      refreshLibrary();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save image');
    } finally {
      setBusy(null);
    }
  };

  const downloadSelectedLabels = async (kind: 'pdf' | 'jpg', chosen: LatestPromoProduct[]) => {
    if (!chosen.length) return;
    setBusy(kind === 'pdf' ? 'sel-pdf' : 'sel-jpg');
    setError(null);
    try {
      if (kind === 'pdf') await downloadItemsPdf(chosen, 'Selected_Products.pdf');
      else await downloadItemsJpgs(chosen, 'Selected_Product');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setBusy(null);
    }
  };

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: promotions.length };
    promotions.forEach((p) => {
      const s = displayPromotionStatus(p);
      c[s] = (c[s] || 0) + 1;
    });
    return c;
  }, [promotions]);

  const persist = async (payload: Omit<Promotion, 'id'> & { id?: string }, publish: boolean) => {
    if (publish) {
      const warnings = findPromotionOverlaps({ ...(payload as Promotion), id: payload.id || 'new' }, promotions);
      if (warnings.length) {
        setOverlap({
          promo: payload,
          publish,
          warnings: warnings.map(
            (w) =>
              `${w.productName} / Barcode ${w.barcode} already has a promotion for ${w.store} from ${w.startDate} to ${w.endDate} (${w.otherPromotionName}).`
          ),
        });
        return;
      }
    }
    await commitSave(payload, publish);
  };

  const commitSave = async (payload: Omit<Promotion, 'id'> & { id?: string }, publish: boolean) => {
    setBusy('save');
    try {
      if (payload.id) {
        await onUpdatePromotion(payload.id, payload);
      } else {
        const { id: _id, ...rest } = payload;
        await onAddPromotion(rest);
      }
      setEditing(null);
      setSeedItems(undefined);
      setTab('browse');
      setOverlap(null);
      onNavigate?.('promotions', 'list');
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async (p: Promotion) => {
    if (!onDeletePromotion) return;
    if (!window.confirm(`Delete promotion “${p.promotionName}”? This cannot be undone.`)) return;
    await onDeletePromotion(p.id);
    setViewing(null);
  };

  const handleReuse = async () => {
    if (!reuseSource || !reuseName.trim()) return;
    if (!reuseUntilFurtherNotice) {
      if (!reuseStart || !reuseEnd) return;
      if (reuseEnd < reuseStart) {
        setError('End date cannot be before start date.');
        return;
      }
    }
    const ufn = reuseUntilFurtherNotice;
    await onAddPromotion({
      promotionName: reuseName.trim(),
      promotionType: reuseSource.promotionType,
      startDate: ufn ? '' : reuseStart,
      endDate: ufn ? '' : reuseEnd,
      untilFurtherNotice: ufn,
      leafletTheme: reuseSource.leafletTheme || 'DEFAULT',
      status: 'DRAFT',
      published: false,
      stores: [...(reuseSource.stores || [])],
      notes: reuseSource.notes,
      createdBy: 'Head Office Buyer',
      createdAt: new Date().toISOString(),
      items: (reuseSource.items || []).map((it) => ({
        ...it,
        id: `pitem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        startDate: ufn || it.untilFurtherNotice ? '' : reuseStart,
        endDate: ufn || it.untilFurtherNotice ? '' : reuseEnd,
        untilFurtherNotice: ufn || !!it.untilFurtherNotice,
        leafletTheme: it.leafletTheme || reuseSource.leafletTheme,
      })),
    });
    setReuseSource(null);
    setTab('browse');
  };

  const downloadPdf = async (p: Promotion) => {
    setError(null);
    setBusy(`pdf-${p.id}`);
    try {
      await downloadPromotionPdf(p, pdfFileName(p));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF failed');
    } finally {
      setBusy(null);
    }
  };

  const downloadJpg = async (p: Promotion) => {
    setError(null);
    setBusy(`jpg-${p.id}`);
    try {
      await downloadPromotionJpgs(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'JPG failed');
    } finally {
      setBusy(null);
    }
  };

  const page = subTab === 'create' ? 'create' : subTab === 'history' ? 'history' : 'list';
  const showEditor = page === 'create' || (editing !== null && editing !== 'new');

  if (showEditor) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black">{editing === 'new' ? 'Create promotion' : 'Edit promotion'}</h2>
        </div>
        <PromotionEditor
          stores={stores}
          promotions={promotions}
          initial={editing === 'new' ? null : editing}
          seedItems={editing === 'new' ? seedItems : undefined}
          saving={busy === 'save'}
          onCancel={() => {
            setEditing(null);
            setSeedItems(undefined);
            setTab('browse');
            onNavigate?.('promotions', 'list');
          }}
          onSave={persist}
        />
        <Modal isOpen={!!overlap} onClose={() => setOverlap(null)} title="Overlapping promotions" maxWidth="lg">
          {overlap && (
            <div className="space-y-3">
              <ul className="text-xs text-amber-800 space-y-1 list-disc pl-4">
                {overlap.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
              <div className="flex gap-2 justify-end">
                <button type="button" className="text-xs font-bold px-3 py-2 border rounded-lg" onClick={() => setOverlap(null)}>
                  Review
                </button>
                <button
                  type="button"
                  className="text-xs font-bold px-3 py-2 rounded-lg bg-rose-600 text-white"
                  onClick={() => void commitSave(overlap.promo, overlap.publish)}
                >
                  Continue anyway
                </button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    );
  }

  if (page === 'list') {
    return (
      <div className="space-y-4">
        {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{error}</div>}
        <PromotionCatalog
          products={catalogProducts}
          libraryCount={libraryImages.length}
          busy={busy}
          onOpenLibrary={() => setImageLibraryOpen(true)}
          onBlankPromotion={() => {
            setSeedItems(undefined);
            onNavigate?.('promotions', 'create');
            setEditing('new');
            setTab('create');
          }}
          onCreateFromItems={startCreateFromCatalog}
          onReplaceImage={replaceProductImage}
          onDownloadLabels={downloadSelectedLabels}
          onExportCsv={exportCatalogCsv}
        />
        <BulkImageLibraryModal
          isOpen={imageLibraryOpen}
          onClose={() => setImageLibraryOpen(false)}
          onSaved={() => {
            refreshLibrary();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black inline-flex items-center gap-2">
            <Tag className="w-5 h-5 text-rose-600" /> Campaigns
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Campaign leaflets with dates. Preview, download PDF/JPG, edit, or reuse products in a new promotion.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setImageLibraryOpen(true)}
          className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold inline-flex items-center gap-1"
        >
          <ImagePlus className="w-4 h-4" /> Store product images
        </button>
        <button
          type="button"
          onClick={() => {
            setSeedItems(undefined);
            onNavigate?.('promotions', 'create');
            setEditing('new');
            setTab('create');
          }}
          className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold inline-flex items-center gap-1"
        >
          <Plus className="w-4 h-4" /> Blank promotion
        </button>
        <button
          type="button"
          disabled={!selectedPromoIds.length}
          onClick={startCreateFromSelectedPromos}
          className="px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40"
        >
          <Plus className="w-4 h-4" /> Create promotion ({selectedPromoIds.length})
        </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['ALL', 'DRAFT', 'SCHEDULED', 'ACTIVE', 'EXPIRED', 'CANCELLED'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`text-xs font-bold px-3 py-1.5 rounded-lg border ${
              statusFilter === s ? 'bg-slate-900 text-white border-slate-900' : 'bg-white'
            }`}
          >
            {s === 'ALL' ? 'All' : s.charAt(0) + s.slice(1).toLowerCase()} ({counts[s] || 0})
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full border rounded-lg pl-9 pr-3 py-2 text-sm"
            placeholder="Search name, product, barcode, store, created by"
          />
        </div>
        <select
          value={storeFilter}
          onChange={(e) => setStoreFilter(e.target.value)}
          className="border rounded-lg px-3 py-2 text-xs"
        >
          <option value="">All stores</option>
          {stores.map((s) => (
            <option key={s.id} value={s.storeCode}>
              {s.storeName.replace('Mieszko Supermarket ', '')}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!filtered.length}
          onClick={() => void downloadAllPromotionsPdf(filtered)}
          className="text-xs font-bold px-3 py-2 rounded-lg border"
        >
          Download all PDF
        </button>
        <button
          type="button"
          disabled={!filtered.length}
          onClick={() => void downloadAllPromotionJpgs(filtered)}
          className="text-xs font-bold px-3 py-2 rounded-lg border"
        >
          Download all JPG
        </button>
      </div>

      {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{error}</div>}

      <div className="flex items-center justify-between">
          <p className="text-xs text-slate-500">
            {filtered.length} campaigns · {selectedPromoIds.length} selected
          </p>
          <button
            type="button"
            className="text-xs font-bold text-teal-700"
            onClick={() => {
              const ids = filtered.map((p) => p.id);
              const allOn = ids.every((id) => selectedPromoIds.includes(id));
              setSelectedPromoIds(allOn ? [] : ids);
            }}
          >
            {filtered.length && filtered.every((p) => selectedPromoIds.includes(p.id)) ? 'Clear selection' : 'Select all'}
          </button>
        </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border p-10 text-center text-sm text-slate-500">No campaigns match.</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((p) => {
            const status = displayPromotionStatus(p);
            const checked = selectedPromoIds.includes(p.id);
            return (
              <div key={p.id} className={`bg-white rounded-xl border overflow-hidden ${page === 'history' && checked ? 'border-rose-400 ring-2 ring-rose-200' : ''}`}>
                <div className="p-4 flex items-start justify-between gap-3 border-b">
                  <div className="min-w-0 flex items-start gap-2">
                    {page === 'history' && (
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={checked}
                        onChange={() => togglePromoId(p.id)}
                      />
                    )}
                    <div className="min-w-0">
                    <h3 className="font-bold text-sm truncate">{p.promotionName}</h3>
                    <p className="text-xs text-slate-500 mt-0.5 inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> {periodLabel(p)}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      {p.items?.length || 0} products · {(p.stores || []).join(', ') || 'No stores'} · {p.createdBy}
                      {p.createdAt
                        ? ` · Created ${new Date(p.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`
                        : ''}
                    </p>
                    </div>
                  </div>
                  <Badge variant={statusBadgeVariant(status)}>{status}</Badge>
                </div>
                {p.items?.[0] && (
                  <div className="p-3 bg-slate-50">
                    <ShelfTalkerCard
                      item={{
                        ...p.items[0],
                        untilFurtherNotice: p.items[0].untilFurtherNotice ?? p.untilFurtherNotice,
                        leafletTheme: p.items[0].leafletTheme || p.leafletTheme,
                        startDate:
                          p.items[0].untilFurtherNotice || p.untilFurtherNotice ? '' : p.items[0].startDate || p.startDate,
                        endDate:
                          p.items[0].untilFurtherNotice || p.untilFurtherNotice ? '' : p.items[0].endDate || p.endDate,
                      }}
                    />
                  </div>
                )}
                <div className="p-3 flex flex-wrap gap-2 border-t">
                  <button type="button" onClick={() => setViewing(p)} className="text-xs font-semibold px-2.5 py-1.5 rounded-md bg-slate-100 inline-flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5" /> View
                  </button>
                  <button type="button" onClick={() => setEditing(p)} className="text-xs font-semibold px-2.5 py-1.5 rounded-md bg-slate-100 inline-flex items-center gap-1">
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReuseSource(p);
                      setReuseName(`${p.promotionName} (copy)`);
                      setReuseStart(p.startDate);
                      setReuseEnd(p.endDate);
                      setReuseUntilFurtherNotice(!!p.untilFurtherNotice);
                    }}
                    className="text-xs font-semibold px-2.5 py-1.5 rounded-md bg-slate-100 inline-flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5" /> Reuse
                  </button>
                  <button type="button" onClick={() => void downloadPdf(p)} className="text-xs font-semibold px-2.5 py-1.5 rounded-md bg-rose-50 text-rose-700 inline-flex items-center gap-1">
                    <Download className="w-3.5 h-3.5" /> PDF
                  </button>
                  <button type="button" onClick={() => void downloadJpg(p)} className="text-xs font-semibold px-2.5 py-1.5 rounded-md bg-teal-50 text-teal-800 inline-flex items-center gap-1">
                    <FileImage className="w-3.5 h-3.5" /> JPG
                  </button>
                  {onDeletePromotion && (
                    <button type="button" onClick={() => void handleDelete(p)} className="text-xs font-semibold px-2.5 py-1.5 rounded-md text-rose-700 inline-flex items-center gap-1">
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="text-[11px] text-slate-400">{libraryImages.length} images stored in the product library</div>

      <BulkImageLibraryModal
        isOpen={imageLibraryOpen}
        onClose={() => setImageLibraryOpen(false)}
        onSaved={() => {
          refreshLibrary();
        }}
      />

      <Modal isOpen={!!viewing} onClose={() => setViewing(null)} title={viewing?.promotionName || ''} subtitle={viewing ? periodLabel(viewing) : undefined} maxWidth="4xl">
        {viewing && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant={statusBadgeVariant(displayPromotionStatus(viewing))}>{displayPromotionStatus(viewing)}</Badge>
              <span className="text-xs text-slate-500">{(viewing.stores || []).join(', ')}</span>
              <span className="text-xs text-slate-400">Created by {viewing.createdBy}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void downloadPdf(viewing)} className="text-xs font-bold px-3 py-1.5 rounded-lg bg-rose-600 text-white">
                Download PDF
              </button>
              <button type="button" onClick={() => void downloadJpg(viewing)} className="text-xs font-bold px-3 py-1.5 rounded-lg bg-teal-700 text-white">
                Download JPG
              </button>
              <button type="button" onClick={() => { setEditing(viewing); setViewing(null); }} className="text-xs font-bold px-3 py-1.5 rounded-lg border">
                Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  const emails = stores.filter((s) => viewing.stores.includes(s.storeCode)).map((s) => s.email).filter(Boolean);
                  void onSendEmail({
                    to: emails,
                    subject: `PROMOTION: ${viewing.promotionName}`,
                    bodyHtml: `<p>${viewing.promotionName} · ${periodLabel(viewing)}</p>`,
                  });
                }}
                className="text-xs font-bold px-3 py-1.5 rounded-lg border"
              >
                Send
              </button>
              <button
                type="button"
                onClick={() => void onUpdatePromotion(viewing.id, { status: 'CANCELLED', published: false })}
                className="text-xs font-bold px-3 py-1.5 rounded-lg border text-rose-700"
              >
                Cancel promotion
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {viewing.items.map((item: PromotionItem) => (
                <ShelfTalkerCard
                  key={item.id}
                  item={{
                    ...item,
                    untilFurtherNotice: item.untilFurtherNotice ?? viewing.untilFurtherNotice,
                    leafletTheme: item.leafletTheme || viewing.leafletTheme,
                    startDate:
                      item.untilFurtherNotice || viewing.untilFurtherNotice ? '' : item.startDate || viewing.startDate,
                    endDate:
                      item.untilFurtherNotice || viewing.untilFurtherNotice ? '' : item.endDate || viewing.endDate,
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={!!reuseSource} onClose={() => setReuseSource(null)} title="Reuse promotion" maxWidth="md">
        <div className="space-y-3">
          <p className="text-xs text-slate-500">Creates a new Draft. The original promotion is not changed.</p>
          <label className="text-xs font-semibold block">
            New promotion name
            <input className="mt-1 w-full border rounded-lg px-3 py-2 text-sm" value={reuseName} onChange={(e) => setReuseName(e.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={reuseUntilFurtherNotice}
              onChange={(e) => setReuseUntilFurtherNotice(e.target.checked)}
            />
            Until further notice (no start or end date)
          </label>
          {!reuseUntilFurtherNotice && (
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold">
              Start
              <DateField className="mt-1" value={reuseStart} onChange={setReuseStart} />
            </label>
            <label className="text-xs font-semibold">
              End
              <DateField className="mt-1" value={reuseEnd} onChange={setReuseEnd} />
            </label>
          </div>
          )}
          <button type="button" onClick={() => void handleReuse()} className="w-full py-2 rounded-lg bg-rose-600 text-white text-xs font-bold">
            Create draft
          </button>
        </div>
      </Modal>

      <Modal isOpen={!!overlap} onClose={() => setOverlap(null)} title="Overlapping promotions" maxWidth="lg">
        {overlap && (
          <div className="space-y-3">
            <ul className="text-xs text-amber-800 space-y-1 list-disc pl-4">
              {overlap.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
            <div className="flex gap-2 justify-end">
              <button type="button" className="text-xs font-bold px-3 py-2 border rounded-lg" onClick={() => setOverlap(null)}>
                Review
              </button>
              <button
                type="button"
                className="text-xs font-bold px-3 py-2 rounded-lg bg-rose-600 text-white"
                onClick={() => void commitSave(overlap.promo, overlap.publish)}
              >
                Continue anyway
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
