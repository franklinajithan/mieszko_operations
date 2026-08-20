import React, { useEffect, useRef, useState } from 'react';
import { Plus, Search, Trash2, ImagePlus, ChevronUp, ChevronDown, Eye, FileSpreadsheet, Upload } from 'lucide-react';
import { Promotion, PromotionItem, Store, LeafletTheme } from '../../types';
import { ShelfTalkerCard } from './ShelfTalkerCard';
import { DateField } from '../common/DateField';
import { Modal } from '../common/Modal';
import { findCatalogByBarcode, PROMO_UNITS, searchCatalog } from '../../lib/productCatalog';
import { calculatePromotionPricing } from '../../lib/promotionPricing';
import { parsePromotionExcel } from '../../lib/excelParser';
import { BulkImageLibraryModal } from './BulkImageLibraryModal';
import {
  fileToCompressedDataUrl,
  hydrateItemsWithImages,
  resolvePromoImage,
  savePromoImage,
} from '../../lib/promoImageStore';

const UNITS = PROMO_UNITS;

function emptyItem(partial?: Partial<PromotionItem>, stores: string[] = []): PromotionItem {
  const promo = partial?.promotionPrice ?? 0;
  const normal = partial?.normalPrice ?? 0;
  const priced = calculatePromotionPricing(normal, promo, partial?.costPrice);
  return {
    id: partial?.id || `pitem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    itemCode: partial?.itemCode || '',
    barcode: partial?.barcode || '',
    productName: partial?.productName || '',
    brand: partial?.brand || '',
    size: partial?.size || partial?.weight || '',
    unit: partial?.unit || 'EACH',
    weight: partial?.weight || partial?.size || '',
    imageUrl: partial?.imageUrl,
    normalPrice: priced.normalPrice,
    promotionPrice: priced.promotionPrice,
    discountAmount: priced.discountAmount,
    discountPercentage: priced.discountPercentage,
    startDate: partial?.startDate || '',
    endDate: partial?.endDate || '',
    untilFurtherNotice: partial?.untilFurtherNotice || false,
    labelQuantity: partial?.labelQuantity || 10,
    storeIds: partial?.storeIds?.length ? partial.storeIds : stores,
    productId: partial?.productId,
    vatRate: partial?.vatRate,
    costPrice: partial?.costPrice,
    sortOrder: partial?.sortOrder,
    startDateOverride: partial?.startDateOverride,
    endDateOverride: partial?.endDateOverride,
  };
}

interface PromotionEditorProps {
  stores: Store[];
  initial?: Promotion | null;
  promotions?: Promotion[];
  seedItems?: PromotionItem[];
  onSave: (promo: Omit<Promotion, 'id'> & { id?: string }, publish: boolean) => Promise<void>;
  onCancel: () => void;
  saving?: boolean;
}

import { findLatestProduct } from '../../lib/promoProductHistory';
import { LEAFLET_THEME_OPTIONS } from '../../lib/leafletThemes';

export function PromotionEditor({ stores, initial, promotions, seedItems, onSave, onCancel, saving }: PromotionEditorProps) {
  const [promotionName, setPromotionName] = useState(initial?.promotionName || '');
  const [startDate, setStartDate] = useState(initial?.startDate || new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(
    initial?.endDate || new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [untilFurtherNotice, setUntilFurtherNotice] = useState(!!initial?.untilFurtherNotice);
  const [leafletTheme, setLeafletTheme] = useState<LeafletTheme>(initial?.leafletTheme || 'DEFAULT');
  const [notes, setNotes] = useState(initial?.notes || '');
  const [selectedStores, setSelectedStores] = useState<string[]>(
    initial?.stores?.length ? initial.stores : stores.map((s) => s.storeCode)
  );
  const [items, setItems] = useState<PromotionItem[]>(
    (initial?.items || seedItems || []).map((it, i) => emptyItem({ ...it, sortOrder: it.sortOrder ?? i }, initial?.stores))
  );

  useEffect(() => {
    if (initial?.stores?.length) return;
    if (selectedStores.length === 0 && stores.length > 0) {
      setSelectedStores(stores.map((s) => s.storeCode));
    }
  }, [stores, initial, selectedStores.length]);
  const [scan, setScan] = useState('');
  const [scanHint, setScanHint] = useState<string | null>(null);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [priceWarnings, setPriceWarnings] = useState<string[] | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [imageLibraryOpen, setImageLibraryOpen] = useState(false);
  const scanRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!initial?.id) return;
    let cancelled = false;
    void (async () => {
      const withLibrary = await hydrateItemsWithImages(
        (initial.items || []).map((it, i) => emptyItem({ ...it, sortOrder: it.sortOrder ?? i }, initial.stores))
      );
      const filled = await Promise.all(
        withLibrary.map(async (item) => {
          if (item.imageUrl) return item;
          const history = findLatestProduct(item.barcode, promotions);
          const imageUrl = await resolvePromoImage(item.barcode, history?.imageUrl);
          return imageUrl ? { ...item, imageUrl } : item;
        })
      );
      if (!cancelled) setItems(filled);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial?.id]);

  useEffect(() => {
    if (initial?.id) return;
    if (!seedItems?.length) return;
    let cancelled = false;
    void hydrateItemsWithImages(
      seedItems.map((it, i) => emptyItem({ ...it, id: undefined, sortOrder: i }, stores.map((s) => s.storeCode)))
    ).then((filled) => {
      if (!cancelled) setItems(filled);
    });
    return () => {
      cancelled = true;
    };
  }, [seedItems, initial?.id, stores]);

  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [dirty]);

  const allStoresSelected = stores.length > 0 && selectedStores.length === stores.length;

  const toggleStore = (code: string) => {
    setDirty(true);
    setSelectedStores((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  };

  const applyPricing = (item: PromotionItem, normal: number, promo: number): PromotionItem => {
    const priced = calculatePromotionPricing(normal, promo, item.costPrice);
    return {
      ...item,
      normalPrice: priced.normalPrice,
      promotionPrice: priced.promotionPrice,
      discountAmount: priced.discountAmount,
      discountPercentage: priced.discountPercentage,
    };
  };

  const addFromScan = async () => {
    const q = scan.trim();
    if (!q) return;
    const match = findCatalogByBarcode(q) || searchCatalog(q)[0];
    const barcode = match?.barcode || q.replace(/\s/g, '');
    if (items.some((it) => it.barcode.replace(/\s/g, '') === barcode.replace(/\s/g, ''))) {
      setScanHint(`${match?.productName || barcode} is already on this promotion.`);
      setScan('');
      scanRef.current?.focus();
      return;
    }

    const history = findLatestProduct(barcode, promotions);
    const storedImage = await resolvePromoImage(barcode, history?.imageUrl || match?.imageUrl);

    const base = {
      barcode,
      productName: history?.productName || match?.productName || '',
      brand: history?.brand || match?.brand || '',
      weight: history?.weight || match?.weight || '',
      size: history?.size || history?.weight || match?.size || '',
      unit: history?.unit || match?.unit || 'EACH',
      itemCode: history?.itemCode || match?.itemCode || '',
      productId: history?.productId || match?.id,
      normalPrice: history?.normalPrice || match?.retailPrice || 0,
      promotionPrice: history?.promotionPrice || match?.retailPrice || 0,
      costPrice: history?.costPrice ?? match?.costPrice,
      vatRate: history?.vatRate ?? match?.vatRate,
      imageUrl: storedImage,
    };

    setItems((prev) => [...prev, emptyItem(base, selectedStores)]);
    setScan('');
    setScanHint(
      history
        ? `Added ${base.productName || barcode} from the latest promotion (${history.sourcePromotionName}), with name, brand, weight, prices and image.`
        : storedImage
          ? `Added ${base.productName || barcode} with the saved product image.`
          : `Added ${base.productName || barcode || q}. Fill in any missing details.`
    );
    setDirty(true);
    setPreviewIndex(items.length);
    scanRef.current?.focus();
  };

  const updateItem = (id: string, patch: Partial<PromotionItem>) => {
    setDirty(true);
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const next = { ...it, ...patch };
        if (patch.normalPrice != null || patch.promotionPrice != null) {
          return applyPricing(next, next.normalPrice, next.promotionPrice);
        }
        return next;
      })
    );
  };

  const moveItem = (index: number, dir: -1 | 1) => {
    const next = index + dir;
    if (next < 0 || next >= items.length) return;
    setDirty(true);
    setItems((prev) => {
      const copy = [...prev];
      const [row] = copy.splice(index, 1);
      copy.splice(next, 0, row);
      return copy.map((it, i) => ({ ...it, sortOrder: i }));
    });
  };

  const onDropImage = async (item: PromotionItem, file: File) => {
    const dataUrl = await fileToCompressedDataUrl(file);
    if (item.barcode) {
      await savePromoImage(item.barcode, dataUrl, {
        fileName: file.name,
        productName: item.productName,
        brand: item.brand,
      });
    }
    updateItem(item.id, { imageUrl: dataUrl });
  };

  const previewItem = items[previewIndex] || items[0];

  const buildPayload = (publish: boolean): Omit<Promotion, 'id'> & { id?: string } => {
    const synced = items.map((it, i) => {
      const ufn = untilFurtherNotice || !!it.untilFurtherNotice;
      return {
        ...it,
        startDate: ufn ? '' : it.startDateOverride || startDate,
        endDate: ufn ? '' : it.endDateOverride || endDate,
        untilFurtherNotice: ufn,
        leafletTheme,
        storeIds: selectedStores,
        sortOrder: i,
      };
    });
    return {
      id: initial?.id,
      promotionName: promotionName.trim(),
      promotionType: 'WEEKLY',
      startDate: untilFurtherNotice ? '' : startDate,
      endDate: untilFurtherNotice ? '' : endDate,
      untilFurtherNotice,
      leafletTheme,
      status: publish ? 'SCHEDULED' : 'DRAFT',
      published: publish,
      stores: selectedStores,
      notes,
      createdBy: initial?.createdBy || 'Head Office Buyer',
      createdAt: initial?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      items: synced,
    };
  };

  const validate = (publish: boolean): string | null => {
    if (!promotionName.trim()) return 'Enter a promotion name.';
    if (!untilFurtherNotice) {
      if (!startDate) return 'Start date is required, or choose Until further notice.';
      if (!endDate) return 'End date is required, or choose Until further notice.';
      if (endDate < startDate) return 'End date cannot be before start date.';
    }
    if (selectedStores.length === 0) return 'Select at least one store.';
    if (publish) {
      if (items.length === 0) return 'Add at least one product before publishing.';
      if (items.some((it) => !it.promotionPrice || it.promotionPrice <= 0)) {
        return 'Each product needs a promo price greater than 0.';
      }
    }
    return null;
  };

  const finishSave = async (publish: boolean) => {
    setPriceWarnings(null);
    setError(null);
    await onSave(buildPayload(publish), publish);
    setDirty(false);
  };

  const handleSave = async (publish: boolean) => {
    const msg = validate(publish);
    if (msg) {
      setError(msg);
      return;
    }
    const warnings = items.flatMap((it) =>
      calculatePromotionPricing(it.normalPrice, it.promotionPrice, it.costPrice).warnings.map(
        (w) => `${it.productName || it.barcode}: ${w}`
      )
    );
    if (warnings.length && publish) {
      setPriceWarnings(warnings);
      return;
    }
    await finishSave(publish);
  };

  const runImport = async () => {
    if (!excelFile) {
      setImportStatus('Choose an Excel file');
      return;
    }
    setImporting(true);
    setImportStatus(null);
    try {
      const parsed = await parsePromotionExcel(excelFile);
      const rows = await hydrateItemsWithImages(
        parsed.map((partial, i) =>
          emptyItem(
            {
              ...partial,
              startDate: partial.startDate || startDate,
              endDate: partial.endDate || endDate,
              storeIds: selectedStores,
              sortOrder: i,
            },
            selectedStores
          )
        )
      );
      const firstStart = parsed.find((p) => p.startDate)?.startDate;
      const firstEnd = parsed.find((p) => p.endDate)?.endDate;
      const campaign = parsed.find((p) => p.campaignName)?.campaignName;
      if (firstStart) setStartDate(firstStart);
      if (firstEnd) setEndDate(firstEnd);
      if (parsed.some((p) => p.untilFurtherNotice)) setUntilFurtherNotice(true);
      if (campaign && !promotionName.trim()) setPromotionName(campaign);
      setItems(rows);
      setDirty(true);
      setImportOpen(false);
      setExcelFile(null);
      const withPhoto = rows.filter((r) => r.imageUrl).length;
      setScanHint(
        `Imported ${rows.length} products from Excel. ${withPhoto} already have a stored photo.`
      );
    } catch (err) {
      setImportStatus(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const attachLibraryImages = async () => {
    const filled = await hydrateItemsWithImages(items);
    setItems(filled);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <label className="md:col-span-2 text-xs font-semibold text-slate-600">
          Promotion name
          <input
            value={promotionName}
            onChange={(e) => {
              setDirty(true);
              setPromotionName(e.target.value);
            }}
            className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
            placeholder="Weekend Promotion"
          />
        </label>
        <label className={`text-xs font-semibold text-slate-600 ${untilFurtherNotice ? 'opacity-50' : ''}`}>
          Start date
          <DateField
            className="mt-1"
            value={startDate}
            disabled={untilFurtherNotice}
            onChange={(next) => {
              setDirty(true);
              setStartDate(next);
            }}
          />
        </label>
        <label className={`text-xs font-semibold text-slate-600 ${untilFurtherNotice ? 'opacity-50' : ''}`}>
          End date
          <DateField
            className="mt-1"
            value={endDate}
            disabled={untilFurtherNotice}
            onChange={(next) => {
              setDirty(true);
              setEndDate(next);
            }}
          />
        </label>
        <label className="md:col-span-4 flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={untilFurtherNotice}
            onChange={(e) => {
              setDirty(true);
              setUntilFurtherNotice(e.target.checked);
            }}
          />
          Until further notice (no start or end date — leaflets show “Until further notice”)
        </label>
        <label className="md:col-span-2 text-xs font-semibold text-slate-600">
          Leaflet theme
          <select
            value={leafletTheme}
            onChange={(e) => {
              setDirty(true);
              setLeafletTheme(e.target.value as LeafletTheme);
            }}
            className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
          >
            {LEAFLET_THEME_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
        <label className="md:col-span-4 text-xs font-semibold text-slate-600">
          Notes
          <input
            value={notes}
            onChange={(e) => {
              setDirty(true);
              setNotes(e.target.value);
            }}
            className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
            placeholder="Optional"
          />
        </label>
        <div className="md:col-span-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold text-slate-600">Stores</p>
            <button
              type="button"
              className="text-[11px] font-bold text-teal-700"
              onClick={() => {
                setDirty(true);
                setSelectedStores(allStoresSelected ? [] : stores.map((s) => s.storeCode));
              }}
            >
              {allStoresSelected ? 'Clear all' : 'All stores'}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {stores.map((s) => (
              <label
                key={s.id}
                className={`text-xs font-semibold px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                  selectedStores.includes(s.storeCode) ? 'bg-teal-50 border-teal-300 text-teal-900' : 'bg-white'
                }`}
              >
                <input
                  type="checkbox"
                  className="mr-1.5"
                  checked={selectedStores.includes(s.storeCode)}
                  onChange={() => toggleStore(s.storeCode)}
                />
                {s.storeName.replace('Mieszko Supermarket ', '')}
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="flex items-center justify-between mb-2 gap-2">
          <h3 className="text-sm font-bold inline-flex items-center gap-2">
            <Search className="w-4 h-4" /> Add product
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setImageLibraryOpen(true)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-50"
            >
              <ImagePlus className="w-3.5 h-3.5" /> Store images
            </button>
            <button
              type="button"
              onClick={() => {
                setImportStatus(null);
                setImportOpen(true);
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Import Excel
            </button>
          </div>
        </div>
        <div className="flex gap-2">
          <input
            ref={scanRef}
            value={scan}
            onChange={(e) => setScan(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addFromScan();
              }
            }}
            className="flex-1 border rounded-lg px-3 py-2 text-sm font-mono"
            placeholder="Scan or search barcode, SKU or name"
            autoFocus
          />
          <button
            type="button"
            onClick={addFromScan}
            className="px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
        {scanHint && <p className="text-[11px] text-slate-500 mt-2">{scanHint}</p>}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b text-sm font-bold">Products ({items.length})</div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="text-left p-2">Image</th>
                <th className="text-left p-2">Barcode</th>
                <th className="text-left p-2">Product</th>
                <th className="text-left p-2">Brand</th>
                <th className="text-left p-2">Normal</th>
                <th className="text-left p-2">Promo</th>
                <th className="text-left p-2">Saving</th>
                <th className="text-left p-2">Unit</th>
                <th className="text-left p-2">Period</th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {items.map((it, index) => {
                const priced = calculatePromotionPricing(it.normalPrice, it.promotionPrice, it.costPrice);
                return (
                  <tr key={it.id} className="border-t align-top">
                    <td className="p-2">
                      <label className="w-14 h-14 border rounded-lg flex items-center justify-center overflow-hidden bg-slate-50 cursor-pointer">
                        {it.imageUrl ? (
                          <img src={it.imageUrl} alt="" className="max-w-full max-h-full object-contain" title="Saved image loaded — click to replace" />
                        ) : (
                          <ImagePlus className="w-4 h-4 text-slate-400" />
                        )}
                        <input
                          type="file"
                          accept=".png,.jpg,.jpeg,.webp"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) void onDropImage(it, file);
                          }}
                        />
                      </label>
                    </td>
                    <td className="p-2 font-mono">{it.barcode}</td>
                    <td className="p-2">
                      <input
                        className="border rounded px-2 py-1 w-full font-semibold"
                        value={it.productName}
                        placeholder="Product name"
                        onChange={(e) => updateItem(it.id, { productName: e.target.value })}
                      />
                      <input
                        className="border rounded px-2 py-1 w-full mt-1"
                        value={it.weight || ''}
                        placeholder="Weight"
                        onChange={(e) => updateItem(it.id, { weight: e.target.value, size: e.target.value })}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        className="border rounded px-2 py-1 w-32 uppercase"
                        value={it.brand || ''}
                        placeholder="Brand"
                        onChange={(e) => updateItem(it.id, { brand: e.target.value })}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        step="0.01"
                        className="border rounded px-2 py-1 w-20"
                        value={it.normalPrice || ''}
                        onChange={(e) => updateItem(it.id, { normalPrice: Number(e.target.value) })}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        step="0.01"
                        className="border rounded px-2 py-1 w-20 font-bold"
                        value={it.promotionPrice || ''}
                        onChange={(e) => updateItem(it.id, { promotionPrice: Number(e.target.value) })}
                      />
                    </td>
                    <td className="p-2">
                      £{priced.discountAmount.toFixed(2)}
                      <div className="text-slate-400">{priced.discountPercentage.toFixed(1)}%</div>
                      {priced.warnings[0] && <div className="text-amber-700 mt-1">{priced.warnings[0]}</div>}
                    </td>
                    <td className="p-2">
                      <select
                        className="border rounded px-2 py-1"
                        value={it.unit || 'EACH'}
                        onChange={(e) => updateItem(it.id, { unit: e.target.value })}
                      >
                        {UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-2 min-w-[200px]">
                      <label className="flex items-center gap-1 font-semibold text-slate-700 mb-1">
                        <input
                          type="checkbox"
                          checked={untilFurtherNotice || !!it.untilFurtherNotice}
                          disabled={untilFurtherNotice}
                          onChange={(e) => updateItem(it.id, { untilFurtherNotice: e.target.checked })}
                        />
                        Until further notice
                      </label>
                      {!untilFurtherNotice && !it.untilFurtherNotice && (
                        <div className="flex gap-1">
                          <DateField
                            size="sm"
                            value={it.startDateOverride || startDate}
                            onChange={(next) => updateItem(it.id, { startDateOverride: next })}
                          />
                          <DateField
                            size="sm"
                            value={it.endDateOverride || endDate}
                            onChange={(next) => updateItem(it.id, { endDateOverride: next })}
                          />
                        </div>
                      )}
                    </td>
                    <td className="p-2 whitespace-nowrap">
                      <button type="button" onClick={() => moveItem(index, -1)} className="p-1">
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => moveItem(index, 1)} className="p-1">
                        <ChevronDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDirty(true);
                          setItems((prev) => prev.filter((x) => x.id !== it.id));
                        }}
                        className="p-1 text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {previewItem && (
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold inline-flex items-center gap-2">
              <Eye className="w-4 h-4" /> Live leaflet preview
            </h3>
            <button type="button" className="text-xs font-bold" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Show one' : 'View all'}
            </button>
          </div>
          {showAll ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {items.map((it) => (
                <ShelfTalkerCard
                  key={it.id}
                  item={{
                    ...it,
                    startDate: untilFurtherNotice || it.untilFurtherNotice ? '' : it.startDateOverride || startDate,
                    endDate: untilFurtherNotice || it.untilFurtherNotice ? '' : it.endDateOverride || endDate,
                    untilFurtherNotice: untilFurtherNotice || !!it.untilFurtherNotice,
                    leafletTheme,
                  }}
                />
              ))}
            </div>
          ) : (
            <div className="max-w-3xl mx-auto">
              <ShelfTalkerCard
                item={{
                  ...previewItem,
                  startDate:
                    untilFurtherNotice || previewItem.untilFurtherNotice
                      ? ''
                      : previewItem.startDateOverride || startDate,
                  endDate:
                    untilFurtherNotice || previewItem.untilFurtherNotice
                      ? ''
                      : previewItem.endDateOverride || endDate,
                  untilFurtherNotice: untilFurtherNotice || !!previewItem.untilFurtherNotice,
                  leafletTheme,
                }}
              />
              {items.length > 1 && (
                <div className="flex justify-center gap-2 mt-3 text-xs">
                  <button type="button" onClick={() => setPreviewIndex((i) => Math.max(0, i - 1))}>
                    Prev
                  </button>
                  <span>
                    {previewIndex + 1}/{items.length}
                  </span>
                  <button type="button" onClick={() => setPreviewIndex((i) => Math.min(items.length - 1, i + 1))}>
                    Next
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{error}</div>}

      <div className="sticky bottom-0 bg-white/95 border rounded-xl p-3 flex flex-wrap gap-2 justify-end">
        <button type="button" onClick={onCancel} className="px-3 py-2 text-xs font-bold border rounded-lg">
          Cancel
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave(false)}
          className="px-3 py-2 text-xs font-bold rounded-lg bg-slate-100"
        >
          Save draft
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave(true)}
          className="px-3 py-2 text-xs font-bold rounded-lg bg-rose-600 text-white"
        >
          {saving ? 'Saving…' : 'Publish'}
        </button>
      </div>

      <Modal
        isOpen={!!priceWarnings}
        onClose={() => setPriceWarnings(null)}
        title="Check promo prices"
        maxWidth="md"
      >
        <div className="space-y-4">
          <ul className="text-sm text-amber-900 space-y-1.5 list-disc pl-4">
            {(priceWarnings || []).map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          <p className="text-xs text-slate-500">You can continue, or go back and change the promo prices.</p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="px-3 py-2 text-xs font-bold border rounded-lg"
              onClick={() => setPriceWarnings(null)}
            >
              Go back
            </button>
            <button
              type="button"
              className="px-3 py-2 text-xs font-bold rounded-lg bg-rose-600 text-white"
              onClick={() => void finishSave(true)}
            >
              Continue anyway
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import from Excel"
        subtitle="Loads product rows only. Use Store images to save photos by barcode."
        maxWidth="lg"
      >
        <div className="space-y-4 text-sm">
          <p className="text-[11px] text-slate-500">
            Columns: Barcode, Brand, Unit, Weight, Name, Price, Normal Price, Promo Period
          </p>
          <label className="flex items-center gap-2 cursor-pointer rounded-lg border border-dashed border-slate-300 px-3 py-3 hover:bg-slate-50">
            <Upload className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-semibold">{excelFile ? excelFile.name : 'Choose .xlsx or .csv'}</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => setExcelFile(e.target.files?.[0] || null)}
            />
          </label>
          {importStatus && <p className="text-xs text-rose-700">{importStatus}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="px-3 py-2 text-xs font-bold border rounded-lg" onClick={() => setImportOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              disabled={importing}
              className="px-3 py-2 text-xs font-bold rounded-lg bg-slate-900 text-white"
              onClick={() => void runImport()}
            >
              {importing ? 'Importing…' : 'Import products'}
            </button>
          </div>
        </div>
      </Modal>

      <BulkImageLibraryModal
        isOpen={imageLibraryOpen}
        onClose={() => setImageLibraryOpen(false)}
        onSaved={() => {
          void attachLibraryImages();
          setScanHint('Product images saved. Matching barcodes on this promotion will show the photo.');
        }}
      />
    </div>
  );
}
