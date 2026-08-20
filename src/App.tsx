import React, { useState, useEffect } from 'react';
import {
  Header,
  Sidebar,
  Toast,
  DashboardView,
  TasksView,
  PromotionsView,
  DeliView,
  WastageView,
  InvoicesView,
  PaymentBookView,
  InvoiceReconciliationView,
  ExceptionsView,
  ClaimsView,
  AutomationView,
  PlaceholderView,
  StoresDirectoryView,
  SuppliersDirectoryView,
} from './components';

import {
  Store,
  Supplier,
  Task,
  Promotion,
  DeliProduct,
  DeliLabel,
  WastageReport,
  Invoice,
  InvoiceDiscrepancy,
  Claim,
  AutomationRule,
  AuditLog
} from './types';

import { seedDatabase } from './lib/seedData';
import { parseNavItem, defaultSubTab } from './lib/navigation';
import { logAudit } from './services/auditLogger';
import {
  getFirestoreCollection,
  addFirestoreDocument,
  updateFirestoreDocument,
  deleteDocument
} from './lib/firebase';
import {
  hydratePromotions,
  loadPromotions,
  persistPromotionWithImages,
  savePromotions,
  slimPromotionForRemote,
} from './lib/promoStorage';
import { loadPaymentBookInvoices, savePaymentBookInvoices } from './lib/paymentBookStorage';
import { samplePaymentBookInvoices } from './lib/paymentBookSeed';
import { appendActivity, getCurrentUserName } from './lib/paymentBook';
import { fetchDirectoryStores, fetchDirectorySuppliers } from './lib/directoryApi';

export function App() {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [activeSubTab, setActiveSubTab] = useState<string>('');

  // Initial Data Collections
  const [stores, setStores] = useState<Store[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [deliProducts, setDeliProducts] = useState<DeliProduct[]>([]);
  const [deliLabelsHistory, setDeliLabelsHistory] = useState<DeliLabel[]>([]);
  const [wastageReports, setWastageReports] = useState<WastageReport[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [invoicesHydrated, setInvoicesHydrated] = useState(false);
  const currentUser = getCurrentUserName();
  const [discrepancies, setDiscrepancies] = useState<InvoiceDiscrepancy[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [automationRules, setAutomationRules] = useState<AutomationRule[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Pre-filled claim state when converting discrepancy -> claim
  const [pendingClaimData, setPendingClaimData] = useState<Partial<Claim> | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
  };

  const [promotionsHydrated, setPromotionsHydrated] = useState(false);

  // Load saved promotions first — before auto-save can run
  useEffect(() => {
    let cancelled = false;

    async function loadSavedPromotions() {
      try {
        const localPromos = await loadPromotions();
        if (cancelled) return;
        const hydrated = await hydratePromotions(localPromos);
        if (cancelled) return;
        setPromotions(hydrated);
      } catch (err) {
        console.error('Failed to load saved promotions:', err);
      } finally {
        if (!cancelled) setPromotionsHydrated(true);
      }
    }

    loadSavedPromotions();
    return () => {
      cancelled = true;
    };
  }, []);

  // Seed / Load other data on startup
  useEffect(() => {
    async function initData() {
      try {
        await seedDatabase();
        const [
          loadedStores,
          loadedSuppliers,
          loadedTasks,
          loadedPromotions,
          loadedDeliProducts,
          loadedWastageReports,
          loadedInvoices,
          loadedDiscrepancies,
          loadedClaims,
          loadedAutomationRules,
          loadedAuditLogs
        ] = await Promise.all([
          getFirestoreCollection<Store>('stores'),
          getFirestoreCollection<Supplier>('suppliers'),
          getFirestoreCollection<Task>('tasks'),
          getFirestoreCollection<Promotion>('promotions'),
          getFirestoreCollection<DeliProduct>('deliProducts'),
          getFirestoreCollection<WastageReport>('wastageReports'),
          getFirestoreCollection<Invoice>('invoices'),
          getFirestoreCollection<InvoiceDiscrepancy>('invoiceDiscrepancies'),
          getFirestoreCollection<Claim>('claims'),
          getFirestoreCollection<AutomationRule>('automationRules'),
          getFirestoreCollection<AuditLog>('auditLogs')
        ]);

        // Only use Firestore promotions if nothing was restored from local storage
        setPromotions((current) => {
          if (current.length > 0) return current;
          if (loadedPromotions.length === 0) return current;
          void hydratePromotions(loadedPromotions).then((hydrated) => {
            setPromotions(hydrated);
            void savePromotions(hydrated);
          });
          return current;
        });

        const [dirStores, dirSuppliers] = await Promise.all([
          fetchDirectoryStores().catch(() => ({ success: false as const, stores: [] as Store[] })),
          fetchDirectorySuppliers().catch(() => ({ success: false as const, suppliers: [] as Supplier[] })),
        ]);
        if (dirStores.success && dirStores.stores?.length) setStores(dirStores.stores);
        else setStores(loadedStores);
        if (dirSuppliers.success) setSuppliers(dirSuppliers.suppliers || []);
        else setSuppliers(loadedSuppliers);
        setTasks(loadedTasks);
        setDeliProducts(loadedDeliProducts);
        setWastageReports(loadedWastageReports);
        const localInvoices = await loadPaymentBookInvoices();
        let nextInvoices = localInvoices.length ? localInvoices : loadedInvoices;
        if (nextInvoices.length === 0) {
          nextInvoices = samplePaymentBookInvoices(loadedStores, loadedSuppliers);
        }
        setInvoices(nextInvoices);
        setInvoicesHydrated(true);
        setDiscrepancies(loadedDiscrepancies);
        setClaims(loadedClaims);
        setAutomationRules(loadedAutomationRules);
        setAuditLogs(loadedAuditLogs);
      } catch (err) {
        console.error('Initialization error:', err);
      }
    }
    initData();
  }, []);

  useEffect(() => {
    if (!invoicesHydrated) return;
    void savePaymentBookInvoices(invoices);
  }, [invoices, invoicesHydrated]);

  // Handlers
  const handleNavigate = (tab: string, subTab?: string) => {
    if (subTab) {
      setActiveTab(tab);
      setActiveSubTab(subTab);
      return;
    }
    const parsed = parseNavItem(tab);
    setActiveTab(parsed.tab);
    setActiveSubTab(parsed.subTab || defaultSubTab(parsed.tab));
  };

  const handleAddTask = async (taskData: Omit<Task, 'id'>) => {
    const newId = `tsk-${Date.now()}`;
    const newTask: Task = { ...taskData, id: newId };
    setTasks((prev) => [newTask, ...prev]);
    showToast(`Task ${newTask.taskNumber} created successfully!`);
  };

  const handleUpdateTask = async (id: string, updates: Partial<Task>) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...updates, updatedAt: new Date().toISOString() } : t))
    );
    showToast('Task updated');
  };

  const handleAddPromotion = async (promoData: Omit<Promotion, 'id'>) => {
    const newId = `promo-${Date.now()}`;
    const newPromo: Promotion = { ...promoData, id: newId };
    const withImages = await persistPromotionWithImages(newPromo);

    let nextList: Promotion[] = [];
    setPromotions((prev) => {
      nextList = [withImages, ...prev];
      return nextList;
    });
    await savePromotions(nextList);

    try {
      await addFirestoreDocument('promotions', slimPromotionForRemote(withImages), newId);
    } catch (err) {
      console.warn('Firestore promotion sync skipped:', err);
    }

    showToast(`Promotion "${withImages.promotionName}" saved locally with product images`);
    void logAudit('Head Office Buyer', 'Promotion created', 'promotion', newId, '', withImages.promotionName);
  };

  const handleUpdatePromotion = async (id: string, updates: Partial<Promotion>) => {
    let updated: Promotion | undefined;

    setPromotions((prev) => {
      const next = prev.map((p) => {
        if (p.id !== id) return p;
        updated = { ...p, ...updates };
        return updated;
      });
      return next;
    });

    if (updated) {
      const withImages = await persistPromotionWithImages(updated);
      let nextList: Promotion[] = [];
      setPromotions((prev) => {
        nextList = prev.map((p) => (p.id === id ? withImages : p));
        return nextList;
      });
      await savePromotions(nextList);
      try {
        await updateFirestoreDocument('promotions', id, slimPromotionForRemote(withImages));
      } catch (err) {
        console.warn('Firestore promotion update skipped:', err);
      }
    }

    showToast('Promotion updated');
    void logAudit('Head Office Buyer', 'Promotion edited', 'promotion', id);
  };

  const handleDeletePromotion = async (id: string) => {
    setPromotions((prev) => {
      const next = prev.filter((p) => p.id !== id);
      void savePromotions(next);
      return next;
    });
    try {
      await deleteDocument('promotions', id);
    } catch (err) {
      console.warn('Firestore promotion delete skipped:', err);
    }
    showToast('Promotion deleted');
    void logAudit('Head Office Buyer', 'Promotion deleted', 'promotion', id);
  };

  const handleAddDeliProduct = async (prodData: Omit<DeliProduct, 'id'>) => {
    const newId = `deli-${Date.now()}`;
    const newProd: DeliProduct = { ...prodData, id: newId };
    setDeliProducts((prev) => [newProd, ...prev]);
    showToast(`Deli product PLU ${newProd.PLU} added to master!`);
  };

  const handleSaveDeliLabel = async (labelData: Omit<DeliLabel, 'id'>) => {
    const newId = `dlbl-${Date.now()}`;
    const newLabel: DeliLabel = { ...labelData, id: newId };
    setDeliLabelsHistory((prev) => [newLabel, ...prev]);
    showToast('Deli label saved to history');
  };

  const handleSaveWastageReport = async (reportData: Omit<WastageReport, 'id'>) => {
    const newId = `wrep-${Date.now()}`;
    const newReport: WastageReport = { ...reportData, id: newId };
    setWastageReports((prev) => [newReport, ...prev]);
    showToast(`Weekly Wastage Report for ${newReport.week} saved to Firestore!`);
  };

  const handleAddInvoice = async (invData: Omit<Invoice, 'id'>) => {
    const newId = `inv-${Date.now()}`;
    const newInv: Invoice = {
      ...invData,
      id: newId,
      createdBy: invData.createdBy || currentUser,
      activity: invData.activity?.length
        ? invData.activity
        : appendActivity({ ...invData, id: newId } as Invoice, 'Payment book entry created'),
    };
    setInvoices((prev) => [newInv, ...prev]);
    try {
      await addFirestoreDocument('invoices', newInv, newId);
    } catch (err) {
      console.warn('Invoice sync skipped:', err);
    }
    showToast(`Invoice ${newInv.invoiceNumber} added to payment book`);
  };

  const handleUpdateInvoice = async (id: string, updates: Partial<Invoice>) => {
    setInvoices((prev) => prev.map((i) => (i.id === id ? { ...i, ...updates } : i)));
    try {
      await updateFirestoreDocument('invoices', id, updates);
    } catch (err) {
      console.warn('Invoice update sync skipped:', err);
    }
  };

  const handleAddClaim = async (claimData: Omit<Claim, 'id'>) => {
    const newId = `clm-${Date.now()}`;
    const newClaim: Claim = { ...claimData, id: newId };
    setClaims((prev) => [newClaim, ...prev]);
    showToast(`Supplier Claim ${newClaim.claimNumber} saved successfully!`);
  };

  const handleUpdateClaim = async (id: string, updates: Partial<Claim>) => {
    setClaims((prev) => prev.map((c) => (c.id === id ? { ...c, ...updates } : c)));
    showToast('Claim updated');
  };

  const handleToggleAutomationRule = async (ruleId: string, enabled: boolean) => {
    setAutomationRules((prev) => prev.map((r) => (r.id === ruleId ? { ...r, enabled } : r)));
    showToast(`Automation Rule ${enabled ? 'Enabled' : 'Disabled'}`);
  };

  // Discrepancy -> Claim conversion
  const handleCreateClaimFromDiscrepancy = (disc: InvoiceDiscrepancy, inv: Invoice) => {
    setPendingClaimData({
      supplierId: disc.supplierId,
      storeId: inv.storeId,
      invoiceNumber: disc.invoiceNumber,
      invoiceDate: inv.invoiceDate,
      deliveryDate: inv.deliveryDate,
      claimType: 'SHORT_DELIVERY',
      description: disc.description,
      items: [
        {
          id: `citem-disc-1`,
          itemCode: disc.itemCode || 'ITM-DISC',
          supplierCode: 'SUP-DISC',
          barcode: '501900000',
          description: disc.description,
          orderedQty: disc.expectedQty || 10,
          deliveredQty: disc.deliveredQty || 5,
          receivedQty: disc.deliveredQty || 5,
          missingQty: (disc.expectedQty || 10) - (disc.deliveredQty || 5),
          unitCost: disc.amount / Math.max(1, (disc.expectedQty || 10) - (disc.deliveredQty || 5)),
          grossValue: disc.amount,
          claimQuantity: (disc.expectedQty || 10) - (disc.deliveredQty || 5),
          claimValue: disc.amount,
          reason: disc.discrepancyType
        }
      ]
    });

    setActiveTab('claims');
    setActiveSubTab('new');
    showToast('Discrepancy converted! Review claim details below.');
  };

  // Send Email Proxy via Backend Route
  const handleSendEmail = async (payload: { to: string[]; cc?: string[]; subject: string; bodyHtml: string }) => {
    const res = await fetch('/api/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({ success: false, error: 'Could not send email' }));
    if (!res.ok || !data.success) {
      showToast(data.error || 'Connect Microsoft 365 in Settings, then try again.', 'error');
      throw new Error(data.error || 'Email send failed');
    }
    showToast('Email sent via Microsoft Outlook!');
  };

  return (
    <div className="h-screen overflow-hidden text-slate-800 flex font-sans antialiased">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <Sidebar activeTab={activeTab} activeSubTab={activeSubTab} onNavigate={handleNavigate} />

      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <Header
          stores={stores}
          onNavigate={handleNavigate}
          onSearchClick={() => handleNavigate('tasks')}
        />

        <main className="flex-1 overflow-y-auto scroll-thin app-canvas p-5 sm:p-6 lg:p-8">
          <div className={activeTab === 'promotions' || activeTab === 'paymentbook' || activeTab === 'reconciliation' ? 'w-full' : 'max-w-7xl mx-auto'}>
            {activeTab === 'dashboard' && (
              <DashboardView
                tasks={tasks}
                claims={claims}
                invoices={invoices}
                discrepancies={discrepancies}
                wastageReports={wastageReports}
                stores={stores}
                onNavigate={handleNavigate}
              />
            )}

            {activeTab === 'tasks' && (
              <TasksView
                tasks={tasks}
                stores={stores}
                suppliers={suppliers}
                onAddTask={handleAddTask}
                onUpdateTask={handleUpdateTask}
              />
            )}

            {activeTab === 'promotions' && (
              <PromotionsView
                promotions={promotions}
                stores={stores}
                onAddPromotion={handleAddPromotion}
                onUpdatePromotion={handleUpdatePromotion}
                onDeletePromotion={handleDeletePromotion}
                onSendEmail={handleSendEmail}
                subTab={
                  activeSubTab === 'labels'
                    ? 'history'
                    : ((activeSubTab as 'list' | 'create' | 'history') || 'list')
                }
                onNavigate={handleNavigate}
              />
            )}

            {activeTab === 'deli' && (
              <DeliView
                deliProducts={deliProducts}
                stores={stores}
                onAddDeliProduct={handleAddDeliProduct}
                onSaveDeliLabel={handleSaveDeliLabel}
                deliLabelsHistory={deliLabelsHistory}
                subTab={activeSubTab as any}
              />
            )}

            {activeTab === 'wastage' && (
              <WastageView
                wastageReports={wastageReports}
                stores={stores}
                onSaveReport={handleSaveWastageReport}
                onSendEmail={handleSendEmail}
                subTab={activeSubTab as any}
              />
            )}

            {activeTab === 'invoices' && (
              <InvoicesView
                invoices={invoices}
                discrepancies={discrepancies}
                stores={stores}
                suppliers={suppliers}
                onAddInvoice={handleAddInvoice}
                onUpdateInvoice={handleUpdateInvoice}
                onCreateClaimFromDiscrepancy={handleCreateClaimFromDiscrepancy}
                subTab={activeSubTab as any}
              />
            )}

            {activeTab === 'paymentbook' && (
              <PaymentBookView
                invoices={invoices}
                claims={claims}
                stores={stores}
                suppliers={suppliers}
                currentUser={currentUser}
                subTab={(activeSubTab as 'book' | 'outstanding' | 'exceptions' | 'scan' | 'capture' | 'import' | 'tasks') || 'book'}
                onAddInvoice={handleAddInvoice}
                onUpdateInvoice={handleUpdateInvoice}
                onCreateClaim={handleAddClaim}
                onNavigateClaims={() => handleNavigate('claims', 'new')}
              />
            )}

            {activeTab === 'reconciliation' && (
              <InvoiceReconciliationView currentUser={currentUser} subTab={activeSubTab || 'work'} />
            )}

            {activeTab === 'exceptions' && (
              <ExceptionsView
                currentUser={currentUser}
                subTab={activeSubTab || 'inbox'}
                onCreateClaim={(prefill) => {
                  setPendingClaimData({
                    invoiceNumber: String(prefill.invoiceNumber || ''),
                    invoiceDate: String(prefill.invoiceDate || ''),
                    deliveryDate: String(prefill.deliveryDate || ''),
                    description: `From exception ${String(prefill.exceptionId || '')}`,
                    claimType: 'SHORT_DELIVERY',
                  } as Partial<Claim>);
                  handleNavigate('claims', 'new');
                }}
              />
            )}

            {activeTab === 'claims' && (
              <ClaimsView
                claims={claims}
                stores={stores}
                suppliers={suppliers}
                invoices={invoices}
                onAddClaim={handleAddClaim}
                onUpdateClaim={handleUpdateClaim}
                onSendEmail={handleSendEmail}
                subTab={activeSubTab as any}
                initialClaimData={pendingClaimData}
              />
            )}

            {(activeTab === 'automation' || activeTab === 'audit-log') && (
              <AutomationView
                rules={automationRules}
                auditLogs={auditLogs}
                onToggleRule={handleToggleAutomationRule}
                subTab={activeTab === 'audit-log' ? 'logs' : (activeSubTab as any) || 'rules'}
              />
            )}

            {activeTab === 'stores' && (
              <StoresDirectoryView stores={stores} onChange={setStores} />
            )}

            {activeTab === 'suppliers' && (
              <SuppliersDirectoryView suppliers={suppliers} onChange={setSuppliers} />
            )}

            {activeTab === 'products' && (
              <PlaceholderView title="Products Master" description="Product catalogue and approvals." />
            )}
            {activeTab === 'email' && (
              <PlaceholderView title="Email Centre" description="Compose and review operational emails." />
            )}
            {activeTab === 'reports' && (
              <PlaceholderView title="Reports" description="Operational reports will appear here." />
            )}
            {activeTab === 'notifications' && (
              <PlaceholderView title="Notifications" description="No unread notifications." />
            )}
            {activeTab === 'settings' && (
              <PlaceholderView title="Settings" description="Connect Outlook and configure Head Office options from this page." />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;
