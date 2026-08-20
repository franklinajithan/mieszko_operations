import fs from 'fs';
import path from 'path';
import { InvoiceReconciliationRecord, ReconciliationAuditEntry } from './invoiceReconciliationTypes';

const DATA_DIR = path.join(process.cwd(), 'data');
const FILE = path.join(DATA_DIR, 'invoice-reconciliation.json');

interface StoreFile {
  records: Record<string, InvoiceReconciliationRecord>;
  audit: ReconciliationAuditEntry[];
}

function empty(): StoreFile {
  return { records: {}, audit: [] };
}

let memory: StoreFile = empty();

function readFile(): StoreFile {
  try {
    if (!fs.existsSync(FILE)) return empty();
    const parsed = JSON.parse(fs.readFileSync(FILE, 'utf8')) as StoreFile;
    return { records: parsed.records || {}, audit: parsed.audit || [] };
  } catch {
    return empty();
  }
}

function writeFile() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(memory, null, 2));
}

memory = readFile();

export function getReconciliationRecord(paymentBookId: string): InvoiceReconciliationRecord | null {
  return memory.records[paymentBookId] || null;
}

export function upsertReconciliationRecord(record: InvoiceReconciliationRecord) {
  memory.records[record.paymentBookId] = record;
  writeFile();
}

export function appendAudit(entry: ReconciliationAuditEntry) {
  memory.audit.unshift(entry);
  if (memory.audit.length > 20000) memory.audit = memory.audit.slice(0, 20000);
  writeFile();
}

export function listAudit(paymentBookId?: string, limit = 200): ReconciliationAuditEntry[] {
  const rows = paymentBookId ? memory.audit.filter((a) => a.paymentBookId === paymentBookId) : memory.audit;
  return rows.slice(0, limit);
}

export function allReconciliationRecords(): Record<string, InvoiceReconciliationRecord> {
  return memory.records;
}
