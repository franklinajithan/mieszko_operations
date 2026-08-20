import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Plus,
  FileText,
  Mail,
  Download,
  Image,
  CheckCircle2,
  Send,
  Trash2,
  Search,
  Eye,
  Clock
} from 'lucide-react';
import { Claim, ClaimItem, ClaimType, ClaimStatus, Store, Supplier, Invoice } from '../../types';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';
import { generateClaimDocumentPDF } from '../../lib/pdfGenerator';
import { SupplierClaimScreen } from './SupplierClaimScreen';

interface ClaimsViewProps {
  claims: Claim[];
  stores: Store[];
  suppliers: Supplier[];
  invoices: Invoice[];
  onAddClaim: (claim: Omit<Claim, 'id'>) => Promise<void>;
  onUpdateClaim: (id: string, updates: Partial<Claim>) => Promise<void>;
  onSendEmail: (payload: { to: string[]; cc?: string[]; subject: string; bodyHtml: string }) => Promise<void>;
  subTab?: 'dashboard' | 'new' | 'drafts' | 'sent' | 'history';
  initialClaimData?: Partial<Claim> | null;
}

export function ClaimsView({
  claims,
  stores,
  suppliers,
  invoices,
  onAddClaim,
  onUpdateClaim,
  onSendEmail,
  subTab = 'dashboard',
  initialClaimData
}: ClaimsViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<'dashboard' | 'new' | 'drafts' | 'sent' | 'history'>(subTab);

  useEffect(() => {
    const mapped = subTab === 'drafts' ? 'dashboard' : subTab === 'history' ? 'sent' : subTab;
    setActiveSubTab(mapped);
  }, [subTab]);

  const [search, setSearch] = useState('');

  // New Claim Form State
  const [selectedSupplierId, setSelectedSupplierId] = useState(
    initialClaimData?.supplierId || suppliers[0]?.id || ''
  );
  const [selectedStoreId, setSelectedStoreId] = useState(
    initialClaimData?.storeId || stores[0]?.id || ''
  );
  const [invoiceNumber, setInvoiceNumber] = useState(initialClaimData?.invoiceNumber || 'INV-10928');
  const [invoiceDate, setInvoiceDate] = useState(initialClaimData?.invoiceDate || new Date().toISOString().split('T')[0]);
  const [deliveryDate, setDeliveryDate] = useState(initialClaimData?.deliveryDate || new Date().toISOString().split('T')[0]);
  const [claimType, setClaimType] = useState<ClaimType>(initialClaimData?.claimType || 'SHORT_DELIVERY');
  const [description, setDescription] = useState(
    initialClaimData?.description || 'Short delivery on fresh sausage cases.'
  );

  const [items, setItems] = useState<ClaimItem[]>(
    initialClaimData?.items || [
      {
        id: 'citem-1',
        itemCode: 'ITM-901',
        supplierCode: 'SUP-02',
        barcode: '5012345679001',
        description: 'Fresh Pork Sausages 500g',
        orderedQty: 24,
        deliveredQty: 24,
        receivedQty: 18,
        missingQty: 6,
        unitCost: 2.50,
        grossValue: 60.00,
        claimQuantity: 6,
        claimValue: 15.00,
        reason: 'Short Delivery'
      }
    ]
  );

  const [selectedClaimDetail, setSelectedClaimDetail] = useState<Claim | null>(null);

  const totalClaimValue = items.reduce((acc, it) => acc + it.claimValue, 0);

  const filteredClaims = claims.filter((c) => {
    const q = search.toLowerCase();
    return (
      c.claimNumber.toLowerCase().includes(q) ||
      c.invoiceNumber.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q)
    );
  });

  const handleCreateClaimSubmit = async (status: ClaimStatus = 'WAITING_APPROVAL') => {
    const supplier = suppliers.find((s) => s.id === selectedSupplierId);
    const store = stores.find((s) => s.id === selectedStoreId);

    const newClaim: Omit<Claim, 'id'> = {
      claimNumber: `CLM-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      supplierId: selectedSupplierId,
      storeId: selectedStoreId,
      invoiceNumber,
      invoiceDate,
      deliveryDate,
      claimDate: new Date().toISOString().split('T')[0],
      claimType,
      status,
      description,
      createdBy: 'Head Office Accounts',
      items,
      totalClaimValue,
      attachments: []
    };

    await onAddClaim(newClaim);
    alert(`Claim ${newClaim.claimNumber} saved with status: ${status}!`);
    setActiveSubTab('dashboard');
  };

  const handleDownloadClaimPDF = (claim: Claim) => {
    const supplier = suppliers.find((s) => s.id === claim.supplierId);
    const store = stores.find((s) => s.id === claim.storeId);

    const pdfDoc = generateClaimDocumentPDF(
      claim,
      supplier?.supplierName || 'Supplier',
      store?.storeName || 'Mieszko Store'
    );

    pdfDoc.save(`${claim.claimNumber}_Document.pdf`);
  };

  const handleSendClaimEmail = async (claim: Claim) => {
    const supplier = suppliers.find((s) => s.id === claim.supplierId);
    const store = stores.find((s) => s.id === claim.storeId);

    const recipientEmail = supplier?.claimEmail || supplier?.email || 'claims@supplier.com';

    await onSendEmail({
      to: [recipientEmail],
      subject: `Claim ${claim.claimNumber} – Invoice ${claim.invoiceNumber} – ${store?.storeName || 'Store'}`,
      bodyHtml: `
        <div style="font-family: Arial, sans-serif; padding: 20px; color: #1e293b; max-width: 650px; border: 1px solid #cbd5e1; border-radius: 8px;">
          <h2 style="color: #b91c1c; border-bottom: 2px solid #f87171; padding-bottom: 8px; margin-top: 0;">MIESZKO HEAD OFFICE - SUPPLIER CLAIM NOTICE</h2>
          <p>Dear <strong>${supplier?.supplierName || 'Supplier'}</strong> Claims Department,</p>
          <p>Please find attached formal supplier claim <strong>${claim.claimNumber}</strong> regarding invoice <strong>${claim.invoiceNumber}</strong> delivered to <strong>${store?.storeName || 'Store'}</strong>.</p>
          
          <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 16px; border-radius: 8px; margin: 16px 0;">
            <p style="margin: 4px 0;"><strong>Claim Date:</strong> ${claim.claimDate}</p>
            <p style="margin: 4px 0;"><strong>Invoice Date:</strong> ${claim.invoiceDate}</p>
            <p style="margin: 4px 0;"><strong>Claim Reason:</strong> ${claim.claimType}</p>
            <p style="margin: 4px 0;"><strong>TOTAL CLAIM VALUE:</strong> <span style="font-size: 18px; color: #b91c1c; font-weight: bold;">£${claim.totalClaimValue.toFixed(2)}</span></p>
          </div>

          <p>An itemized claim document PDF is attached. Please confirm receipt and process a credit note to our accounts team.</p>
          <br/>
          <p>Kind regards,<br/><strong>Head Office Claims & Operations Team</strong><br/>Mieszko Retail Ltd</p>
        </div>
      `
    });

    await onUpdateClaim(claim.id, {
      status: 'SENT',
      sentDate: new Date().toISOString()
    });

    alert(`Claim ${claim.claimNumber} successfully sent to ${recipientEmail} via Microsoft Outlook! Status updated to SENT.`);
  };

  const statusBadgeMap: Record<ClaimStatus, 'slate' | 'amber' | 'blue' | 'green' | 'red'> = {
    DRAFT: 'slate',
    WAITING_APPROVAL: 'amber',
    APPROVED: 'blue',
    SENT: 'blue',
    ACKNOWLEDGED: 'blue',
    CREDIT_RECEIVED: 'green',
    REJECTED: 'red',
    CLOSED: 'slate'
  };

  return (
    <div className="space-y-6">
      {/* Subtab Header */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-amber-600" />
          <h1 className="text-xl font-bold text-slate-900">Supplier Claim Management</h1>
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs">
          <button
            onClick={() => setActiveSubTab('dashboard')}
            className={`px-3 py-1.5 rounded-md font-bold transition-colors ${
              activeSubTab === 'dashboard' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Claims Dashboard
          </button>
          <button
            onClick={() => setActiveSubTab('new')}
            className={`px-3 py-1.5 rounded-md font-bold transition-colors ${
              activeSubTab === 'new' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            New Claim
          </button>
          <button
            onClick={() => setActiveSubTab('sent')}
            className={`px-3 py-1.5 rounded-md font-bold transition-colors ${
              activeSubTab === 'sent' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sent Claims
          </button>
        </div>
      </div>

      {/* CLAIMS DASHBOARD */}
      {activeSubTab === 'dashboard' && (
        <div className="space-y-4 text-xs">
          <div className="flex justify-between items-center">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Claim #, Invoice #..."
                className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <button
              onClick={() => setActiveSubTab('new')}
              className="bg-amber-600 hover:bg-amber-500 text-white font-semibold px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>New Claim</span>
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <table className="w-full text-left text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 uppercase text-[10px] font-bold text-slate-500">
                <tr>
                  <th className="py-3 px-4">Claim #</th>
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Claim Type</th>
                  <th className="py-3 px-4">Total Value</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClaims.map((claim) => {
                  const supplier = suppliers.find((s) => s.id === claim.supplierId);

                  return (
                    <tr
                      key={claim.id}
                      onClick={() => setSelectedClaimDetail(claim)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-bold text-slate-900">{claim.claimNumber}</td>
                      <td className="py-3 px-4 font-semibold text-slate-800">
                        {supplier?.supplierName || 'Fresh Dairy Direct'}
                      </td>
                      <td className="py-3 px-4 font-mono">{claim.invoiceNumber}</td>
                      <td className="py-3 px-4 font-medium text-slate-600">{claim.claimType}</td>
                      <td className="py-3 px-4 font-black text-red-600">£{claim.totalClaimValue.toFixed(2)}</td>
                      <td className="py-3 px-4">
                        <Badge variant={statusBadgeMap[claim.status]}>{claim.status.replace('_', ' ')}</Badge>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadClaimPDF(claim);
                          }}
                          className="p-1 text-slate-500 hover:text-slate-800"
                          title="Download PDF Document"
                        >
                          <Download className="w-4 h-4" />
                        </button>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSendClaimEmail(claim);
                          }}
                          className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-2.5 py-1 rounded text-[11px]"
                        >
                          Send Email
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeSubTab === 'new' && (
        <SupplierClaimScreen
          stores={stores}
          suppliers={suppliers}
          invoices={invoices}
          onAddClaim={onAddClaim}
          onSendEmail={onSendEmail}
        />
      )}

      {/* CLAIM DETAIL MODAL */}
      {selectedClaimDetail && (
        <Modal
          isOpen={!!selectedClaimDetail}
          onClose={() => setSelectedClaimDetail(null)}
          title={`Supplier Claim ${selectedClaimDetail.claimNumber}`}
          subtitle={`Invoice #${selectedClaimDetail.invoiceNumber} | Total: £${selectedClaimDetail.totalClaimValue.toFixed(2)}`}
          maxWidth="3xl"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex justify-between items-center">
              <div>
                <span className="text-slate-500 font-bold mr-2">Status:</span>
                <Badge variant={statusBadgeMap[selectedClaimDetail.status]}>
                  {selectedClaimDetail.status.replace('_', ' ')}
                </Badge>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handleDownloadClaimPDF(selectedClaimDetail)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded-lg flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>

                <button
                  onClick={() => handleSendClaimEmail(selectedClaimDetail)}
                  className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-3 py-1.5 rounded-lg flex items-center gap-1"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Send via Outlook</span>
                </button>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 mb-1">Itemized Claim Items</h4>
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="p-2">Description</th>
                      <th className="p-2">Delivered</th>
                      <th className="p-2">Received</th>
                      <th className="p-2">Claim Qty</th>
                      <th className="p-2">Claim Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {selectedClaimDetail.items.map((it) => (
                      <tr key={it.id}>
                        <td className="p-2 font-bold text-slate-900">{it.description}</td>
                        <td className="p-2">{it.deliveredQty}</td>
                        <td className="p-2">{it.receivedQty}</td>
                        <td className="p-2 font-bold text-amber-700">{it.claimQuantity}</td>
                        <td className="p-2 font-black text-red-600">£{it.claimValue.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
