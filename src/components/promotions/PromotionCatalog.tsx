import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  FileImage,
  LayoutGrid,
  ImageOff,
  ImagePlus,
  LayoutList,
  Percent,
  Plus,
  Search,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';
import { LatestPromoProduct } from '../../lib/promoProductHistory';

function gbp(n: number) {
  return `£${Number(n || 0).toFixed(2)}`;
}

export function discountPct(item: { normalPrice?: number; promotionPrice?: number; discountPercentage?: number }) {
  if (Number(item.discountPercentage) > 0) return Number(item.discountPercentage);
  const n = Number(item.normalPrice || 0);
  const p = Number(item.promotionPrice || 0);
  if (n <= 0) return 0;
  return ((n - p) / n) * 100;
}

function savingAmount(item: { normalPrice?: number; promotionPrice?: number }) {
  return Math.max(0, Number(item.normalPrice || 0) - Number(item.promotionPrice || 0));
}

function barcodeKey(barcode: string) {
  return barcode.replace(/\s/g, '');
}

function discountTone(pct: number): 'red' | 'amber' | 'green' | 'slate' {
  if (pct >= 40) return 'red';
  if (pct >= 25) return 'amber';
  if (pct >= 10) return 'green';
  return 'slate';
}

type SortKey = 'name' | 'barcode' | 'brand' | 'promo' | 'campaign' | 'discount';
type ImageFilter = 'all' | 'has' | 'missing';
type ViewMode = 'table' | 'grid';

interface PromotionCatalogProps {
  products: LatestPromoProduct[];
  libraryCount: number;
  busy: string | null;
  onOpenLibrary: () => void;
  onBlankPromotion: () => void;
  onCreateFromItems: (items: LatestPromoProduct[]) => void;
  onReplaceImage: (item: LatestPromoProduct, file: File) => void;
  onDownloadLabels: (kind: 'pdf' | 'jpg', items: LatestPromoProduct[]) => void;
  onExportCsv: (items: LatestPromoProduct[]) => void;
}

export function PromotionCatalog({
  products,
  libraryCount,
  busy,
  onOpenLibrary,
  onBlankPromotion,
  onCreateFromItems,
  onReplaceImage,
  onDownloadLabels,
  onExportCsv,
}: PromotionCatalogProps) {
  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [campaignFilter, setCampaignFilter] = useState('');
  const [imageFilter, setImageFilter] = useState<ImageFilter>('all');
  const [discountFilter, setDiscountFilter] = useState<'all' | '20' | '30' | '50'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [copied, setCopied] = useState<string | null>(null);
  const [detail, setDetail] = useState<LatestPromoProduct | null>(null);
  const [zoomed, setZoomed] = useState<LatestPromoProduct | null>(null);

  const pageSize = viewMode === 'grid' ? 24 : 40;

  const brands = useMemo(
    () =>
      [...new Set(products.map((p) => (p.brand || '').trim()).filter(Boolean) as string[])].sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: 'base' })
      ),
    [products]
  );

  const campaigns = useMemo(
    () =>
      [...new Set(products.map((p) => (p.sourcePromotionName || '').trim()).filter(Boolean) as string[])].sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: 'base' })
      ),
    [products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minDisc = discountFilter === 'all' ? 0 : Number(discountFilter);
    let rows = products.filter((p) => {
      if (brandFilter && (p.brand || '').trim() !== brandFilter) return false;
      if (campaignFilter && (p.sourcePromotionName || '').trim() !== campaignFilter) return false;
      if (imageFilter === 'has' && !p.imageUrl) return false;
      if (imageFilter === 'missing' && p.imageUrl) return false;
      if (minDisc && discountPct(p) < minDisc) return false;
      if (!q) return true;
      return (
        p.productName.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.barcode.includes(q) ||
        (p.weight || '').toLowerCase().includes(q) ||
        (p.size || '').toLowerCase().includes(q) ||
        p.sourcePromotionName.toLowerCase().includes(q)
      );
    });
    const cmp = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' });
    rows = [...rows].sort((a, b) => {
      if (sortKey === 'barcode') return cmp(a.barcode, b.barcode);
      if (sortKey === 'brand') return cmp(a.brand || '', b.brand || '');
      if (sortKey === 'promo') return Number(a.promotionPrice || 0) - Number(b.promotionPrice || 0);
      if (sortKey === 'campaign') return cmp(a.sourcePromotionName || '', b.sourcePromotionName || '');
      if (sortKey === 'discount') return discountPct(b) - discountPct(a);
      return cmp(a.productName || a.barcode, b.productName || b.barcode);
    });
    return rows;
  }, [products, search, brandFilter, campaignFilter, imageFilter, discountFilter, sortKey]);

  useEffect(() => {
    setPage(1);
  }, [search, brandFilter, campaignFilter, imageFilter, discountFilter, sortKey, viewMode]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  const missingImages = products.filter((p) => !p.imageUrl).length;
  const withImages = products.length - missingImages;
  const avgDiscount = products.length
    ? products.reduce((sum, p) => sum + discountPct(p), 0) / products.length
    : 0;
  const avgSaving = products.length
    ? products.reduce((sum, p) => sum + savingAmount(p), 0) / products.length
    : 0;

  const filtersActive = Boolean(search || brandFilter || campaignFilter || imageFilter !== 'all' || discountFilter !== 'all');

  const selectedItems = filtered.filter((p) => selected.includes(barcodeKey(p.barcode)));
  const pageKeys = pageRows.map((p) => barcodeKey(p.barcode));
  const allPageSelected = pageKeys.length > 0 && pageKeys.every((k) => selected.includes(k));
  const allFilteredSelected = filtered.length > 0 && filtered.every((p) => selected.includes(barcodeKey(p.barcode)));

  const toggle = (barcode: string) => {
    const key = barcodeKey(barcode);
    setSelected((prev) => (prev.includes(key) ? prev.filter((b) => b !== key) : [...prev, key]));
  };

  const copyBarcode = async (barcode: string) => {
    try {
      await navigator.clipboard.writeText(barcode);
      setCopied(barcode);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      setCopied(null);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setBrandFilter('');
    setCampaignFilter('');
    setImageFilter('all');
    setDiscountFilter('all');
    setSortKey('name');
  };

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-linear-to-br from-slate-900 via-slate-800 to-teal-950 text-white px-5 py-5 shadow-[0_12px_40px_rgba(15,28,46,0.18)]">
        <div className="absolute -right-10 -top-16 w-56 h-56 rounded-full bg-rose-500/20 blur-3xl" />
        <div className="absolute right-24 -bottom-20 w-48 h-48 rounded-full bg-teal-400/20 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-teal-200/80">Promotions</p>
            <h2 className="text-2xl font-black tracking-tight mt-1 inline-flex items-center gap-2">
              <Tag className="w-6 h-6 text-rose-300" /> Product catalogue
            </h2>
            <p className="text-sm text-slate-300 mt-1 max-w-xl">
              Search past campaign products, swap photos, export labels, or start a new promotion from selected rows.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenLibrary}
              className="px-3 py-2 rounded-lg border border-white/15 bg-white/10 hover:bg-white/15 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <ImagePlus className="w-4 h-4" /> Store images
            </button>
            <button
              type="button"
              onClick={onBlankPromotion}
              className="px-3 py-2 rounded-lg border border-white/15 bg-white/10 hover:bg-white/15 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Blank promotion
            </button>
            <button
              type="button"
              disabled={!selected.length}
              onClick={() => onCreateFromItems(selectedItems)}
              className="px-3.5 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 shadow-lg shadow-rose-900/30"
            >
              <Sparkles className="w-4 h-4" /> Create promotion ({selected.length})
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'Products', value: products.length, hint: 'Unique barcodes', onClick: undefined as undefined | (() => void) },
          { label: 'With photo', value: withImages, hint: `${libraryCount} in library`, onClick: () => setImageFilter('has') },
          { label: 'Missing photo', value: missingImages, hint: 'Click to filter', onClick: () => setImageFilter('missing') },
          { label: 'Avg saving', value: `${avgDiscount.toFixed(0)}%`, hint: `${gbp(avgSaving)} typical`, onClick: () => setSortKey('discount') },
          { label: 'Selected', value: selected.length, hint: selected.length ? 'Ready to promote' : 'Tick rows to start', onClick: undefined },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={card.onClick}
            className={`text-left bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-[0_1px_2px_rgba(15,28,46,0.04)] ${
              card.onClick ? 'hover:border-teal-300 hover:shadow-md transition-all' : ''
            }`}
          >
            <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">{card.label}</div>
            <div className="text-2xl font-black text-slate-900 mt-1">{card.value}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{card.hint}</div>
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-3 shadow-[0_1px_2px_rgba(15,28,46,0.04)]">
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full border border-slate-200 rounded-xl pl-9 pr-8 py-2 text-sm bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              placeholder="Search product, barcode, brand or campaign"
            />
            {search && (
              <button type="button" className="absolute right-2 top-2 text-slate-400 hover:text-slate-700" onClick={() => setSearch('')}>
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)} className="border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white">
            <option value="">All brands</option>
            {brands.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
          <select value={campaignFilter} onChange={(e) => setCampaignFilter(e.target.value)} className="border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white max-w-48">
            <option value="">All campaigns</option>
            {campaigns.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select value={imageFilter} onChange={(e) => setImageFilter(e.target.value as ImageFilter)} className="border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white">
            <option value="all">All images</option>
            <option value="has">Has photo</option>
            <option value="missing">Missing photo</option>
          </select>
          <select value={discountFilter} onChange={(e) => setDiscountFilter(e.target.value as typeof discountFilter)} className="border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white">
            <option value="all">Any discount</option>
            <option value="20">20% off or more</option>
            <option value="30">30% off or more</option>
            <option value="50">50% off or more</option>
          </select>
          <select value={sortKey} onChange={(e) => setSortKey(e.target.value as SortKey)} className="border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white">
            <option value="name">Sort: name</option>
            <option value="barcode">Sort: barcode</option>
            <option value="brand">Sort: brand</option>
            <option value="promo">Sort: promo price</option>
            <option value="discount">Sort: biggest saving</option>
            <option value="campaign">Sort: campaign</option>
          </select>
          <div className="ml-auto flex items-center gap-1 rounded-xl border border-slate-200 p-0.5 bg-slate-50">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-lg ${viewMode === 'table' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-400'}`}
              title="Table view"
            >
              <LayoutList className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg ${viewMode === 'grid' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-400'}`}
              title="Card view"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>
        {filtersActive && (
          <div className="mt-2 flex items-center justify-between">
            <p className="text-[11px] text-slate-500">
              Showing {filtered.length} of {products.length} products
            </p>
            <button type="button" onClick={clearFilters} className="text-[11px] font-bold text-teal-700 hover:underline">
              Clear filters
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          {filtered.length} products · {selected.length} selected
          {missingImages ? ` · ${missingImages} missing photo` : ''}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="text-xs font-bold text-teal-700"
            onClick={() => {
              if (allFilteredSelected) setSelected([]);
              else setSelected(filtered.map((p) => barcodeKey(p.barcode)));
            }}
          >
            {allFilteredSelected ? 'Clear selection' : 'Select all results'}
          </button>
          <button
            type="button"
            disabled={!missingImages}
            className="text-xs font-bold text-rose-700 disabled:opacity-40"
            onClick={() => {
              setImageFilter('missing');
              setSelected(products.filter((p) => !p.imageUrl).map((p) => barcodeKey(p.barcode)));
            }}
          >
            Select missing photos
          </button>
          <button
            type="button"
            disabled={!selected.length || !!busy}
            onClick={() => onDownloadLabels('pdf', selectedItems)}
            className="text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40"
          >
            Labels PDF ({selected.length})
          </button>
          <button
            type="button"
            disabled={!selected.length || !!busy}
            onClick={() => onDownloadLabels('jpg', selectedItems)}
            className="text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40"
          >
            Labels JPG ({selected.length})
          </button>
          <button
            type="button"
            disabled={!filtered.length}
            onClick={() => onExportCsv(selected.length ? selectedItems : filtered)}
            className="text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900 text-white disabled:opacity-40"
          >
            Export CSV
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 flex items-center justify-center mb-3">
            <Search className="w-5 h-5 text-slate-400" />
          </div>
          <p className="font-bold text-slate-800">No products match</p>
          <p className="text-sm text-slate-500 mt-1">
            {products.length ? 'Try clearing filters or searching a barcode.' : 'Create a campaign or import Excel and products will appear here.'}
          </p>
          {filtersActive && (
            <button type="button" onClick={clearFilters} className="mt-4 text-xs font-bold text-teal-700">
              Clear filters
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
          {pageRows.map((item) => {
            const key = barcodeKey(item.barcode);
            const checked = selected.includes(key);
            const pct = discountPct(item);
            return (
              <div
                key={key}
                className={`group bg-white rounded-2xl border overflow-hidden transition-all ${
                  checked ? 'border-rose-400 ring-2 ring-rose-100' : 'border-slate-200 hover:border-teal-300 hover:shadow-md'
                }`}
              >
                <div className="relative bg-slate-50 aspect-square flex items-center justify-center p-3">
                  <label className="absolute top-2 left-2 z-10" onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" checked={checked} onChange={() => toggle(item.barcode)} className="w-4 h-4 accent-rose-600" />
                  </label>
                  {pct > 0 && (
                    <span className="absolute top-2 right-2">
                      <Badge variant={discountTone(pct)}>{pct.toFixed(0)}% off</Badge>
                    </span>
                  )}
                  {item.imageUrl ? (
                    <button type="button" onClick={() => setZoomed(item)} className="w-full h-full">
                      <img src={item.imageUrl} alt="" className="w-full h-full object-contain" />
                    </button>
                  ) : (
                    <div className="text-center text-slate-400">
                      <ImageOff className="w-8 h-8 mx-auto mb-1 opacity-50" />
                      <span className="text-[10px] font-bold uppercase tracking-wide">No photo</span>
                    </div>
                  )}
                </div>
                <div className="p-3 space-y-1.5">
                  <button type="button" className="text-left font-bold text-sm leading-snug line-clamp-2" onClick={() => setDetail(item)}>
                    {item.productName || item.barcode}
                  </button>
                  <p className="text-[11px] text-slate-500 truncate">{[item.brand, item.weight || item.size].filter(Boolean).join(' · ') || '—'}</p>
                  <p className="text-[11px] font-mono text-slate-400">{item.barcode}</p>
                  <div className="flex items-baseline gap-2 pt-1">
                    <span className="text-base font-black text-rose-700">{gbp(item.promotionPrice)}</span>
                    <span className="text-xs text-slate-400 line-through">{gbp(item.normalPrice)}</span>
                  </div>
                  <p className="text-[10px] text-slate-400 truncate" title={item.sourcePromotionName}>
                    {item.sourcePromotionName || 'No campaign'}
                  </p>
                  <div className="flex gap-1 pt-1">
                    <button type="button" className="flex-1 text-[10px] font-bold px-2 py-1.5 rounded-lg border" onClick={() => void copyBarcode(item.barcode)}>
                      Copy
                    </button>
                    <label className="flex-1 text-center text-[10px] font-bold px-2 py-1.5 rounded-lg border cursor-pointer">
                      Photo
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) onReplaceImage(item, file);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      className="flex-1 text-[10px] font-bold px-2 py-1.5 rounded-lg bg-rose-600 text-white"
                      onClick={() => onCreateFromItems([item])}
                    >
                      Promote
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-[0_1px_2px_rgba(15,28,46,0.04)]">
          <table className="w-full text-left">
            <thead className="bg-slate-50/90 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-3 w-10">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={() => {
                      if (allPageSelected) setSelected((prev) => prev.filter((k) => !pageKeys.includes(k)));
                      else setSelected((prev) => [...new Set([...prev, ...pageKeys])]);
                    }}
                    className="accent-rose-600"
                  />
                </th>
                <th className="px-3 py-3 font-bold w-16">Image</th>
                <th className="px-3 py-3 font-bold">Product</th>
                <th className="px-3 py-3 font-bold">Barcode</th>
                <th className="px-3 py-3 font-bold">Brand / size</th>
                <th className="px-3 py-3 font-bold">Price</th>
                <th className="px-3 py-3 font-bold">Saving</th>
                <th className="px-3 py-3 font-bold">Last campaign</th>
                <th className="px-3 py-3 font-bold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((item) => {
                const key = barcodeKey(item.barcode);
                const checked = selected.includes(key);
                const pct = discountPct(item);
                return (
                  <tr
                    key={key}
                    className={`border-t border-slate-100 ${checked ? 'bg-rose-50/70' : 'hover:bg-slate-50/80'}`}
                  >
                    <td className="px-3 py-2.5">
                      <input type="checkbox" checked={checked} onChange={() => toggle(item.barcode)} className="accent-rose-600" />
                    </td>
                    <td className="px-3 py-2.5">
                      {item.imageUrl ? (
                        <button
                          type="button"
                          title="Zoom image"
                          onClick={() => setZoomed(item)}
                          className="block rounded-xl border border-slate-200 bg-white p-0.5 hover:border-teal-300"
                        >
                          <img src={item.imageUrl} alt="" className="w-12 h-12 object-contain rounded-lg" />
                        </button>
                      ) : (
                        <div className="w-12 h-12 rounded-xl border border-dashed border-amber-200 bg-amber-50 flex items-center justify-center text-amber-500" title="Missing photo">
                          <ImageOff className="w-4 h-4" />
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <button type="button" className="text-left font-bold text-sm text-slate-900 hover:text-teal-800" onClick={() => setDetail(item)}>
                        {item.productName || item.barcode}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-xs font-mono text-slate-600">{item.barcode}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">
                      {[item.brand, item.weight || item.size].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-black text-sm text-slate-900">{gbp(item.promotionPrice)}</div>
                      <div className="text-[11px] text-slate-400 line-through">{gbp(item.normalPrice)}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      {pct > 0 ? (
                        <div>
                          <Badge variant={discountTone(pct)}>{pct.toFixed(0)}% off</Badge>
                          <div className="text-[11px] text-slate-500 mt-1">Save {gbp(savingAmount(item))}</div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-500 truncate max-w-[180px]" title={item.sourcePromotionName}>
                      {item.sourcePromotionName || '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          className="text-[10px] font-bold px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 inline-flex items-center gap-1"
                          title="Copy barcode"
                          onClick={() => void copyBarcode(item.barcode)}
                        >
                          {copied === item.barcode ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          {copied === item.barcode ? 'Copied' : 'Copy'}
                        </button>
                        <label className="text-[10px] font-bold px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1">
                          <Camera className="w-3 h-3" />
                          {busy === `img-${item.barcode}` ? '…' : 'Photo'}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) onReplaceImage(item, file);
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          className="text-[10px] font-bold px-2 py-1 rounded-lg bg-rose-600 text-white hover:bg-rose-500"
                          onClick={() => onCreateFromItems([item])}
                        >
                          Promote
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > pageSize && (
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1} className="px-3 py-1.5 border rounded-lg disabled:opacity-40 bg-white" onClick={() => setPage((p) => Math.max(1, p - 1))}>
              Previous
            </button>
            <button type="button" disabled={page >= totalPages} className="px-3 py-1.5 border rounded-lg disabled:opacity-40 bg-white" onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
              Next
            </button>
          </div>
        </div>
      )}

      {selected.length > 0 && (
        <div className="sticky bottom-4 z-20 mx-auto max-w-3xl rounded-2xl border border-slate-800 bg-slate-900 text-white px-4 py-3 shadow-2xl flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-bold">
            {selected.length} selected
            <span className="font-medium text-slate-300 ml-2">
              {gbp(selectedItems.reduce((s, p) => s + savingAmount(p), 0))} combined saving
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="text-xs font-bold px-3 py-1.5 rounded-lg bg-rose-500" onClick={() => onCreateFromItems(selectedItems)}>
              Create promotion
            </button>
            <button type="button" className="text-xs font-bold px-3 py-1.5 rounded-lg bg-white/10" onClick={() => onDownloadLabels('pdf', selectedItems)}>
              PDF labels
            </button>
            <button type="button" className="text-xs font-bold px-3 py-1.5 rounded-lg bg-white/10" onClick={() => setSelected([])}>
              Clear
            </button>
          </div>
        </div>
      )}

      {copied && (
        <div className="fixed bottom-6 right-6 z-30 rounded-xl bg-emerald-700 text-white text-xs font-bold px-3 py-2 shadow-lg inline-flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5" /> Barcode copied
        </div>
      )}

      <Modal
        isOpen={!!zoomed}
        onClose={() => setZoomed(null)}
        title={zoomed?.productName || zoomed?.barcode || 'Product image'}
        subtitle={zoomed?.barcode}
        maxWidth="3xl"
      >
        {zoomed?.imageUrl && (
          <div className="flex justify-center bg-slate-50 rounded-lg p-4">
            <img src={zoomed.imageUrl} alt={zoomed.productName || ''} className="max-h-[70vh] max-w-full object-contain" />
          </div>
        )}
      </Modal>

      <Modal
        isOpen={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.productName || 'Product'}
        subtitle={detail?.barcode}
        maxWidth="2xl"
      >
        {detail && (
          <div className="grid md:grid-cols-[180px_1fr] gap-4">
            <div className="rounded-xl border bg-slate-50 p-3 flex items-center justify-center min-h-40">
              {detail.imageUrl ? (
                <img src={detail.imageUrl} alt="" className="max-h-44 object-contain" />
              ) : (
                <div className="text-center text-slate-400 text-xs">
                  <ImageOff className="w-8 h-8 mx-auto mb-1" />
                  No photo yet
                </div>
              )}
            </div>
            <div className="space-y-3 text-sm">
              <p className="text-slate-500">{[detail.brand, detail.weight || detail.size].filter(Boolean).join(' · ') || '—'}</p>
              <div className="flex items-end gap-3">
                <div>
                  <div className="text-[10px] uppercase font-bold text-slate-400">Promo</div>
                  <div className="text-2xl font-black text-rose-700">{gbp(detail.promotionPrice)}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase font-bold text-slate-400">Normal</div>
                  <div className="text-lg text-slate-400 line-through">{gbp(detail.normalPrice)}</div>
                </div>
                <Badge variant={discountTone(discountPct(detail))}>
                  <span className="inline-flex items-center gap-1">
                    <Percent className="w-3 h-3" /> {discountPct(detail).toFixed(0)}% off
                  </span>
                </Badge>
              </div>
              <p className="text-xs text-slate-500">
                Last campaign: <span className="font-semibold text-slate-700">{detail.sourcePromotionName || '—'}</span>
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" className="text-xs font-bold px-3 py-1.5 rounded-lg border" onClick={() => void copyBarcode(detail.barcode)}>
                  Copy barcode
                </button>
                <label className="text-xs font-bold px-3 py-1.5 rounded-lg border cursor-pointer inline-flex items-center gap-1">
                  <FileImage className="w-3.5 h-3.5" /> Replace photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) onReplaceImage(detail, file);
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="text-xs font-bold px-3 py-1.5 rounded-lg bg-rose-600 text-white"
                  onClick={() => {
                    onCreateFromItems([detail]);
                    setDetail(null);
                  }}
                >
                  Create promotion with this product
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
