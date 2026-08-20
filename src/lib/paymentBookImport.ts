import * as XLSX from 'xlsx';
import { Invoice, Store, Supplier } from '../types';
import { appendActivity, getCurrentUserName, money } from './paymentBook';

function num(v: unknown): number | undefined {
  if (v == null || v === '') return undefined;
  if (typeof v === 'number' && !Number.isNaN(v)) return money(v);
  const n = Number(String(v).replace(/[£,\s]/g, ''));
  return Number.isFinite(n) ? money(n) : undefined;
}

function str(v: unknown): string {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'number' && v > 20000 && v < 60000) {
    const parsed = XLSX.SSF.parse_date_code(v);
    if (parsed) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  return String(v).trim();
}

function dateStr(v: unknown): string {
  const s = str(v);
  if (!s) return new Date().toISOString().slice(0, 10);
  const dmy = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
  if (dmy) {
    const y = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${y}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return s.slice(0, 10);
}

function matchStore(name: string, stores: Store[]): Store | undefined {
  const q = name.toLowerCase();
  return stores.find(
    (s) =>
      s.storeName.toLowerCase().includes(q) ||
      s.storeCode.toLowerCase() === q ||
      s.city.toLowerCase() === q ||
      s.storeName.replace('Mieszko Supermarket ', '').toLowerCase() === q
  );
}

function matchSupplier(name: string, suppliers: Supplier[]): Supplier | undefined {
  const q = name.toLowerCase();
  return suppliers.find((s) => s.supplierName.toLowerCase() === q || s.supplierName.toLowerCase().includes(q));
}

const HEADER_MAP: Record<string, string> = {
  date: 'createdAt',
  'date & time': 'createdAt',
  datetime: 'createdAt',
  store: 'store',
  'supplier name': 'supplier',
  supplier: 'supplier',
  'supplier invoice number': 'invoiceNumber',
  'supplier invoice': 'invoiceNumber',
  invoice: 'invoiceNumber',
  'invoice date': 'invoiceDate',
  'any credit / issue': 'creditIssue',
  'credit / issue': 'creditIssue',
  'internal invoice number': 'internalInvoiceNumber',
  'internal invoice': 'internalInvoiceNumber',
  'booking value': 'bookingValue',
  'claim value': 'claimValue',
  'scanned by': 'scannedBy',
  'scan value': 'scanValue',
  'number of lines checked': 'linesChecked',
  'lines checked': 'linesChecked',
  'number of invoice lines': 'invoiceLineCount',
  'invoice lines': 'invoiceLineCount',
  'checked by': 'checkedBy',
  'booked by': 'bookedBy',
  'actual net cost': 'actualNetCost',
  'actual retail value': 'actualRetailValue',
  'actual retail': 'actualRetailValue',
  "don't post": 'dontPost',
  'dont post': 'dontPost',
  'do not post': 'dontPost',
  'scanning invoice status': 'scanningInvoiceStatus',
  comments: 'comments',
  'invoice document link': 'documentLink',
  'document link': 'documentLink',
};

export async function importPaymentBookWorkbook(
  file: File,
  stores: Store[],
  suppliers: Supplier[]
): Promise<{ invoices: Omit<Invoice, 'id'>[]; unmatchedSheets: string[] }> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const invoices: Omit<Invoice, 'id'>[] = [];
  const unmatchedSheets: string[] = [];
  const user = getCurrentUserName();

  for (const sheetName of workbook.SheetNames) {
    const store = matchStore(sheetName, stores);
    if (!store && !/all|summary|total/i.test(sheetName)) {
      unmatchedSheets.push(sheetName);
    }
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName], { defval: '' });
    for (const row of rows) {
      const mapped: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(row)) {
        const mappedKey = HEADER_MAP[key.trim().toLowerCase()];
        if (mappedKey) mapped[mappedKey] = value;
      }
      const invoiceNumber = str(mapped.invoiceNumber);
      if (!invoiceNumber) continue;
      const storeFromRow = matchStore(str(mapped.store), stores) || store || stores[0];
      const supplierName = str(mapped.supplier);
      const supplier = matchSupplier(supplierName, suppliers);
      const booking = num(mapped.bookingValue);
      const scan = num(mapped.scanValue);
      const net = num(mapped.actualNetCost) ?? booking ?? 0;
      const retail = num(mapped.actualRetailValue) ?? 0;
      const createdAt = dateStr(mapped.createdAt);
      const inv: Omit<Invoice, 'id'> = {
        invoiceNumber,
        supplierId: supplier?.id || suppliers[0]?.id || '',
        storeId: storeFromRow?.id || '',
        invoiceDate: dateStr(mapped.invoiceDate) || createdAt,
        deliveryDate: dateStr(mapped.invoiceDate) || createdAt,
        purchaseOrder: '',
        netAmount: net,
        vatAmount: 0,
        grossAmount: booking ?? scan ?? net,
        currency: 'GBP',
        status: 'BOOKED',
        items: [],
        createdAt: new Date(createdAt).toISOString(),
        createdBy: str(mapped.bookedBy) || user,
        internalInvoiceNumber: str(mapped.internalInvoiceNumber),
        bookingValue: booking,
        scanValue: scan,
        supplierInvoiceValue: booking ?? scan,
        scannedBy: str(mapped.scannedBy) || undefined,
        bookedBy: str(mapped.bookedBy) || undefined,
        checkedBy: str(mapped.checkedBy) || undefined,
        invoiceLineCount: num(mapped.invoiceLineCount),
        linesChecked: num(mapped.linesChecked),
        actualNetCost: net,
        actualRetailValue: retail,
        dontPost: /y|yes|true|1|hold/i.test(str(mapped.dontPost)),
        scanningInvoiceStatus: str(mapped.scanningInvoiceStatus),
        comments: str(mapped.comments),
        documentLink: str(mapped.documentLink),
        creditIssue: str(mapped.creditIssue),
        paymentBookStatus: 'RECEIVED',
        activity: [],
        attachments: [],
      };
      inv.activity = appendActivity(inv as Invoice, `Imported from Payment Book sheet "${sheetName}"`);
      invoices.push(inv);
    }
  }

  return { invoices, unmatchedSheets };
}
