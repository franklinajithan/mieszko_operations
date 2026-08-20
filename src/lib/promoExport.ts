import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { ShelfTalkerExportBatch } from '../components/promotions/ShelfTalkerExport';
import {
  SHELF_TALKER_DESIGN_HEIGHT,
  SHELF_TALKER_DESIGN_WIDTH,
} from '../components/promotions/shelfTalkerDesign';
import { Promotion, PromotionItem } from '../types';
import { hydrateItemsWithImages } from './promoImageStore';

const CAPTURE_SCALE = 2;
const JPEG_QUALITY = 0.97;
const PDF_MARGIN_MM = 2;
const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 148;

export function safePromoFileName(name: string): string {
  return (
    (name || 'promotion')
      .trim()
      .replace(/[<>:"/\\|?*]+/g, '')
      .replace(/\s+/g, '_')
      .slice(0, 80) || 'promotion'
  );
}

export function formatPromotionPeriod(
  start: string,
  end: string,
  untilFurtherNotice?: boolean
): string {
  const fmt = (iso: string) => {
    if (!iso) return '';
    if (/^\d{2}\.\d{2}\.\d{4}$/.test(iso)) return iso;
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[3]}.${m[2]}.${m[1]}`;
    return iso;
  };
  if (untilFurtherNotice) {
    return 'Until further notice';
  }
  return `${fmt(start)} - ${fmt(end)}`;
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.style.display = 'none';
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

function normalizeItem(item: PromotionItem, promo: Promotion): PromotionItem {
  const untilFurtherNotice = item.untilFurtherNotice ?? promo.untilFurtherNotice;
  const leafletTheme = item.leafletTheme || promo.leafletTheme;
  if (untilFurtherNotice) {
    return { ...item, startDate: '', endDate: '', untilFurtherNotice: true, leafletTheme };
  }
  return {
    ...item,
    startDate: item.startDate || promo.startDate,
    endDate: item.endDate || promo.endDate,
    untilFurtherNotice: false,
    leafletTheme,
  };
}

async function hydratePromoItems(promo: Promotion): Promise<PromotionItem[]> {
  const items = (promo.items || []).map((item) => normalizeItem(item, promo));
  return hydrateItemsWithImages(items);
}

function dedupeItems(items: PromotionItem[]): PromotionItem[] {
  const seen = new Set<string>();
  const out: PromotionItem[] = [];
  for (const item of items) {
    const key = item.id || `${item.barcode}-${item.productName}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function forceMasterSize(el: HTMLElement) {
  el.style.boxSizing = 'border-box';
  el.style.width = `${SHELF_TALKER_DESIGN_WIDTH}px`;
  el.style.height = `${SHELF_TALKER_DESIGN_HEIGHT}px`;
  el.style.minWidth = `${SHELF_TALKER_DESIGN_WIDTH}px`;
  el.style.minHeight = `${SHELF_TALKER_DESIGN_HEIGHT}px`;
  el.style.maxWidth = `${SHELF_TALKER_DESIGN_WIDTH}px`;
  el.style.maxHeight = `${SHELF_TALKER_DESIGN_HEIGHT}px`;
  el.style.transform = 'none';
  el.style.margin = '0';
  el.style.padding = '0';
  el.style.overflow = 'hidden';
}

async function waitForImages(root: HTMLElement) {
  const images = Array.from(root.querySelectorAll<HTMLImageElement>('img'));

  await Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve();
            return;
          }

          const finish = () => resolve();
          img.addEventListener('load', finish, { once: true });
          img.addEventListener('error', finish, { once: true });
        })
    )
  );
}

async function waitForProcessedProductImage(root: HTMLElement) {
  const deadline = Date.now() + 20000;

  while (Date.now() < deadline) {
    const pending = root.querySelectorAll(
      '[data-product-image="true"][data-ready="false"], [data-product-image-ready="false"]'
    );
    if (pending.length === 0) return;
    await new Promise((r) => setTimeout(r, 50));
  }
}

function stripOklchStyles(clonedDoc: Document) {
  clonedDoc.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => {
    const text = node.textContent || '';
    if (node.tagName === 'LINK' || /oklch/i.test(text)) {
      node.remove();
    }
  });
}

async function capturePageElement(pageElement: HTMLElement): Promise<HTMLCanvasElement> {
  forceMasterSize(pageElement);

  const canvas = await html2canvas(pageElement, {
    scale: CAPTURE_SCALE,
    useCORS: true,
    allowTaint: false,
    logging: false,
    backgroundColor: '#FFFDFB',
    width: SHELF_TALKER_DESIGN_WIDTH,
    height: SHELF_TALKER_DESIGN_HEIGHT,
    windowWidth: SHELF_TALKER_DESIGN_WIDTH,
    windowHeight: SHELF_TALKER_DESIGN_HEIGHT,
    scrollX: 0,
    scrollY: 0,
    onclone: (_document, clonedElement) => {
      stripOklchStyles(_document);
      const el = clonedElement as HTMLElement;
      forceMasterSize(el);
      el.querySelectorAll<HTMLElement>('[data-pdf-page="true"], [data-shelf-talker-root="true"]').forEach(
        forceMasterSize
      );
    },
  });

  if (canvas.width <= 1 || canvas.height <= 1) {
    throw new Error('Failed to render shelf-talker label');
  }

  return canvas;
}

function createExportHost(): HTMLDivElement {
  const host = document.createElement('div');
  host.setAttribute('data-shelf-talker-export-host', 'true');
  host.style.cssText = [
    'position:fixed',
    'left:-100000px',
    'top:0',
    `width:${SHELF_TALKER_DESIGN_WIDTH}px`,
    'margin:0',
    'padding:0',
    'pointer-events:none',
    'z-index:-1',
    'opacity:1',
    'visibility:visible',
    'background:#FFFDFB',
  ].join(';');
  document.body.appendChild(host);
  return host;
}

/** Capture one leaflet from a dedicated off-screen 1400×987 export copy. */
export async function captureShelfTalkerCanvas(item: PromotionItem): Promise<HTMLCanvasElement> {
  const canvases = await captureItemsToCanvases([item]);
  if (!canvases[0]) throw new Error('Failed to render shelf-talker label');
  return canvases[0];
}

async function captureItemsToCanvases(items: PromotionItem[]): Promise<HTMLCanvasElement[]> {
  const unique = dedupeItems(items);
  if (!unique.length) return [];

  const host = createExportHost();
  let root: Root | null = null;

  try {
    root = createRoot(host);
    flushSync(() => {
      root!.render(React.createElement(ShelfTalkerExportBatch, { items: unique }));
    });

    await document.fonts?.ready;
    await waitForProcessedProductImage(host);
    await waitForImages(host);
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });

    const pages = Array.from(host.querySelectorAll<HTMLElement>('[data-pdf-page="true"]'));
    if (pages.length !== unique.length) {
      throw new Error(`Expected ${unique.length} export pages, found ${pages.length}`);
    }

    const canvases: HTMLCanvasElement[] = [];
    for (const page of pages) {
      canvases.push(await capturePageElement(page));
    }

    return canvases;
  } finally {
    root?.unmount();
    host.remove();
  }
}

function buildPdfFromCanvases(canvases: HTMLCanvasElement[]): jsPDF {
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a5',
    compress: true,
  });

  canvases.forEach((canvas, index) => {
    if (index > 0) {
      pdf.addPage('a5', 'landscape');
    }

    const imageData = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    pdf.addImage(
      imageData,
      'JPEG',
      PDF_MARGIN_MM,
      PDF_MARGIN_MM,
      PAGE_WIDTH - PDF_MARGIN_MM * 2,
      PAGE_HEIGHT - PDF_MARGIN_MM * 2,
      undefined,
      'FAST'
    );
  });

  const pageCount = pdf.getNumberOfPages();
  if (pageCount !== canvases.length) {
    throw new Error(`PDF page count mismatch: expected ${canvases.length}, got ${pageCount}`);
  }

  return pdf;
}

export async function buildItemsPdfBlob(items: PromotionItem[]): Promise<Blob> {
  const unique = dedupeItems(items);
  if (!unique.length) {
    throw new Error('This promotion has no products to export');
  }

  const canvases = await captureItemsToCanvases(unique);
  if (canvases.length !== unique.length) {
    throw new Error(`Expected ${unique.length} captures, got ${canvases.length}`);
  }

  return buildPdfFromCanvases(canvases).output('blob');
}

export async function buildPromotionPdfBlob(promo: Promotion): Promise<Blob> {
  return buildItemsPdfBlob(await hydratePromoItems(promo));
}

/** Download a generated A5 landscape PDF. Never opens Chrome Print. */
export async function downloadItemsPdf(items: PromotionItem[], fileName: string): Promise<void> {
  const unique = dedupeItems(items);
  if (!unique.length) {
    throw new Error('This promotion has no products to export');
  }

  const name = fileName.toLowerCase().endsWith('.pdf')
    ? fileName
    : `${safePromoFileName(fileName)}.pdf`;

  const canvases = await captureItemsToCanvases(unique);
  if (canvases.length !== unique.length) {
    throw new Error(`Expected ${unique.length} captures, got ${canvases.length}`);
  }

  const pdf = buildPdfFromCanvases(canvases);
  pdf.save(name);
}

export async function downloadItemsJpgs(items: PromotionItem[], fileBaseName: string): Promise<number> {
  const unique = dedupeItems(items);
  if (!unique.length) {
    throw new Error('This promotion has no products to export');
  }

  const canvases = await captureItemsToCanvases(unique);
  const base = safePromoFileName(fileBaseName);
  let count = 0;
  for (let i = 0; i < canvases.length; i++) {
    const blob = await canvasToJpgBlob(canvases[i]);
    const suffix = canvases.length > 1 ? `_${i + 1}` : '';
    downloadBlob(blob, `${base}${suffix}.jpg`);
    count += 1;
    await new Promise((r) => setTimeout(r, 180));
  }
  return count;
}

/** One product label per A5 landscape page. Downloads the PDF file directly. */
export async function downloadPromotionPdf(promo: Promotion, fileName?: string): Promise<void> {
  await downloadItemsPdf(
    await hydratePromoItems(promo),
    fileName || safePromoFileName(promo.promotionName)
  );
}

export async function downloadAllPromotionsPdf(promotions: Promotion[]): Promise<void> {
  const entries = (
    await Promise.all(promotions.map(async (promo) => hydratePromoItems(promo)))
  ).flat();

  await downloadItemsPdf(entries, 'All_Promotions.pdf');
}

async function canvasToJpgBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', JPEG_QUALITY)
  );
  if (!blob) {
    throw new Error('Could not create JPG file');
  }
  return blob;
}

export async function downloadPromotionJpgs(promo: Promotion): Promise<number> {
  const items = dedupeItems(await hydratePromoItems(promo));
  if (!items.length) {
    throw new Error('This promotion has no products to export');
  }

  const canvases = await captureItemsToCanvases(items);
  let count = 0;
  for (let i = 0; i < canvases.length; i++) {
    const blob = await canvasToJpgBlob(canvases[i]);
    const suffix = canvases.length > 1 ? `_${i + 1}` : '';
    downloadBlob(blob, `${safePromoFileName(promo.promotionName)}${suffix}.jpg`);
    count += 1;
    await new Promise((r) => setTimeout(r, 180));
  }
  return count;
}

export async function downloadAllPromotionJpgs(promotions: Promotion[]): Promise<number> {
  let total = 0;
  for (const promo of promotions) {
    total += await downloadPromotionJpgs(promo);
  }
  return total;
}

/** @deprecated Use downloadPromotionJpgs */
export async function downloadPromotionJpgFallback(promo: Promotion): Promise<void> {
  await downloadPromotionJpgs(promo);
}

/** @deprecated DOM capture no longer required */
export async function downloadPromotionJpgsFromDom(): Promise<number> {
  return 0;
}

/** @deprecated DOM capture no longer required */
export async function downloadAllPromotionJpgsFromDom(): Promise<number> {
  return 0;
}
