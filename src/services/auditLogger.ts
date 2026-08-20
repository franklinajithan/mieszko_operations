import { addDocument } from '../lib/firebase';
import { AuditLogEntry } from '../types';

let inMemoryAuditLogs: AuditLogEntry[] = [];

export async function logAudit(
  user: string,
  action: string,
  entityType: string,
  entityId: string,
  oldValue?: string,
  newValue?: string
): Promise<void> {
  const entry: Omit<AuditLogEntry, 'id'> = {
    user: user || 'Head Office User',
    action,
    entityType,
    entityId,
    oldValue: oldValue || '',
    newValue: newValue || '',
    date: new Date().toISOString(),
    ipAddress: '127.0.0.1'
  };

  const id = `audit-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const fullEntry: AuditLogEntry = { id, ...entry };
  
  inMemoryAuditLogs.unshift(fullEntry);

  try {
    await addDocument('auditLogs', entry, id);
  } catch (err) {
    console.warn('Failed to write audit log to Firestore:', err);
  }
}

export function getInMemoryAuditLogs(): AuditLogEntry[] {
  return inMemoryAuditLogs;
}
