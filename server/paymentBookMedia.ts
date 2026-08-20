import { readSheetRowCells, readSheetValues } from './googleSheetsService';
import { extractDriveImageUrls, invoiceImageColumnIndexes, normalizeHeader } from './paymentBookParse';

export interface InvoiceMediaItem {
  url: string;
  previewUrl: string;
  previewUrls: string[];
  driveId?: string;
  kind: 'image' | 'pdf' | 'file';
}

function quoteSheet(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

export function driveIdFromUrl(value: string): string | null {
  const match =
    value.match(/[?&]id=([a-zA-Z0-9_-]+)/) ||
    value.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    value.match(/\/d\/([a-zA-Z0-9_-]+)/);
  return match?.[1] || null;
}

export function classifyInvoiceImage(url: string): InvoiceMediaItem {
  const driveId = driveIdFromUrl(url);
  if (driveId) {
    const previewUrls = [
      `https://drive.google.com/thumbnail?id=${driveId}&sz=w2000`,
      `https://lh3.googleusercontent.com/d/${driveId}`,
      `https://drive.google.com/uc?export=view&id=${driveId}`,
    ];
    return {
      url: `https://drive.google.com/file/d/${driveId}/view`,
      previewUrl: previewUrls[0],
      previewUrls,
      driveId,
      kind: 'image',
    };
  }
  return { url, previewUrl: url, previewUrls: [url], kind: 'image' };
}

function collectUrlsFromValue(value: unknown, urls: string[]) {
  for (const url of extractDriveImageUrls(value)) {
    if (!urls.includes(url)) urls.push(url);
  }
}

function collectFromGridCell(cell: Record<string, unknown>, urls: string[]) {
  collectUrlsFromValue(cell.hyperlink, urls);
  collectUrlsFromValue(cell.formattedValue, urls);
  const entered = cell.userEnteredValue as Record<string, unknown> | undefined;
  if (entered) {
    collectUrlsFromValue(entered.formulaValue, urls);
    collectUrlsFromValue(entered.stringValue, urls);
  }
  const chipRuns = cell.chipRuns as Array<{ chip?: Record<string, unknown> }> | undefined;
  for (const run of chipRuns || []) {
    const rich = run.chip?.richLinkProperties as Record<string, unknown> | undefined;
    collectUrlsFromValue(rich?.uri, urls);
  }
}

function uniqueItems(urls: string[]): InvoiceMediaItem[] {
  const seen = new Set<string>();
  const items: InvoiceMediaItem[] = [];
  for (const url of urls) {
    const item = classifyInvoiceImage(url);
    const key = item.driveId || item.url;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(item);
  }
  return items;
}

export async function getInvoiceMediaForRow(sheetName: string, rowNumber: number, cachedUrls: string[] = []): Promise<InvoiceMediaItem[]> {
  const quoted = quoteSheet(sheetName);
  const urls = [...cachedUrls];
  try {
    const [headerRows, dataRows] = await Promise.all([
      readSheetValues(`${quoted}!1:1`),
      readSheetValues(`${quoted}!${rowNumber}:${rowNumber}`),
    ]);
    const header = headerRows[0] || [];
    const raw = dataRows[0] || [];
    let cols = invoiceImageColumnIndexes(header);
    if (!cols.length) {
      cols = header.map((cell, i) => (normalizeHeader(String(cell ?? '')).includes('imag') ? i : -1)).filter((i) => i >= 0);
    }
    const sourceIndexes = cols.length ? cols : raw.map((_, i) => i);
    for (const i of sourceIndexes) collectUrlsFromValue(raw[i], urls);
  } catch {
    /* still try grid hyperlinks */
  }

  try {
    const cells = await readSheetRowCells(sheetName, rowNumber);
    for (const cell of cells) {
      if (cell && typeof cell === 'object') collectFromGridCell(cell as Record<string, unknown>, urls);
    }
  } catch {
    /* ignore */
  }

  return uniqueItems(urls);
}
