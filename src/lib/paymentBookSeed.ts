import { Invoice, Store, Supplier } from '../types';
import { appendActivity } from './paymentBook';

export function samplePaymentBookInvoices(stores: Store[], suppliers: Supplier[]): Invoice[] {
  const hounslow = stores.find((s) => s.storeCode === 'HOUN') || stores[0];
  const watford = stores.find((s) => s.storeCode === 'WTFD') || stores[1] || stores[0];
  const bread = suppliers.find((s) => s.supplierName.includes('Polish Village')) || suppliers[0];
  const dairy = suppliers.find((s) => s.supplierName.includes('Dairy')) || suppliers[0];
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  const base = (partial: Partial<Invoice> & Pick<Invoice, 'id' | 'invoiceNumber' | 'storeId' | 'supplierId'>): Invoice => {
    const inv: Invoice = {
      deliveryDate: today,
      purchaseOrder: '',
      netAmount: 0,
      vatAmount: 0,
      grossAmount: 0,
      currency: 'GBP',
      status: 'BOOKED',
      items: [],
      createdAt: now,
      createdBy: 'Ajithan',
      invoiceDate: today,
      ...partial,
    };
    inv.activity = appendActivity(inv, 'Sample payment book row loaded');
    return inv;
  };

  return [
    base({
      id: 'pb-demo-661251',
      invoiceNumber: '661251',
      supplierId: bread.id,
      storeId: hounslow.id,
      invoiceDate: '2026-08-11',
      netAmount: 81.63,
      grossAmount: 81.63,
      supplierInvoiceValue: 81.63,
      bookingValue: 81.63,
      scanValue: 81.63,
      bookedBy: 'Ajithan',
      scannedBy: 'Ajithan',
      invoiceLineCount: 6,
      linesChecked: 6,
      actualNetCost: 81.63,
      actualRetailValue: 142.5,
      paymentBookStatus: 'VERIFIED',
    }),
    base({
      id: 'pb-demo-mismatch',
      invoiceNumber: 'INV-21599',
      supplierId: dairy.id,
      storeId: watford.id,
      netAmount: 215.9993,
      grossAmount: 215.9993,
      supplierInvoiceValue: 215.9993,
      bookingValue: 215.9993,
      scanValue: 214.5,
      bookedBy: 'Ajithan',
      scannedBy: 'Ajithan',
      invoiceLineCount: 32,
      linesChecked: 29,
      actualNetCost: 215.9993,
      actualRetailValue: 274.47,
      paymentBookStatus: 'VALUE_MISMATCH',
    }),
    base({
      id: 'pb-demo-hold',
      invoiceNumber: 'INV-HOLD-01',
      supplierId: dairy.id,
      storeId: watford.id,
      netAmount: 500,
      grossAmount: 500,
      supplierInvoiceValue: 500,
      bookingValue: 500,
      dontPost: true,
      holdReason: 'CLAIM_PENDING',
      invoiceLineCount: 12,
      linesChecked: 12,
      actualNetCost: 274.4719,
      actualRetailValue: 526.21,
      paymentBookStatus: 'ON_HOLD',
    }),
  ];
}
