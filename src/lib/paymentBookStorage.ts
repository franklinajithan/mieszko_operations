import { Invoice } from '../types';

const KEY = 'mieszko-payment-book-invoices';

export async function loadPaymentBookInvoices(): Promise<Invoice[]> {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function savePaymentBookInvoices(invoices: Invoice[]): Promise<void> {
  try {
    localStorage.setItem(KEY, JSON.stringify(invoices));
  } catch (err) {
    console.warn('Could not persist payment book invoices', err);
  }
}
