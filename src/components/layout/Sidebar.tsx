import React, { useEffect, useState } from 'react';
import { parseNavItem, sidebarItemKey } from '../../lib/navigation';
import {
  LayoutDashboard,
  CheckSquare,
  Inbox,
  Tag,
  Beef,
  Trash2,
  FileText,
  AlertTriangle,
  Package,
  Mail,
  Truck,
  Store,
  BarChart3,
  Zap,
  Bell,
  Settings,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  Plus,
  Sparkles,
  BookOpen,
  Scale,
} from 'lucide-react';

export type ActiveTab =
  | 'dashboard'
  | 'tasks'
  | 'automation-inbox'
  | 'promotions-list'
  | 'promotions-create'
  | 'promotions-history'
  | 'deli-products'
  | 'deli-create-label'
  | 'deli-history'
  | 'wastage-upload'
  | 'wastage-weekly'
  | 'wastage-rtc'
  | 'wastage-deli-sales'
  | 'wastage-store-comp'
  | 'wastage-history'
  | 'invoices-inbox'
  | 'invoices-upload'
  | 'invoices-register'
  | 'invoices-discrepancies'
  | 'paymentbook-book'
  | 'paymentbook-outstanding'
  | 'paymentbook-exceptions'
  | 'paymentbook-scan'
  | 'paymentbook-capture'
  | 'paymentbook-import'
  | 'paymentbook-tasks'
  | 'reconciliation-work'
  | 'reconciliation-queue'
  | 'reconciliation-register'
  | 'reconciliation-stores'
  | 'exceptions-inbox'
  | 'exceptions-my'
  | 'exceptions-import'
  | 'exceptions-stores'
  | 'claims-dashboard'
  | 'claims-new'
  | 'claims-drafts'
  | 'claims-sent'
  | 'claims-history'
  | 'products-master'
  | 'products-add'
  | 'products-approval'
  | 'products-changes'
  | 'email-compose'
  | 'email-templates'
  | 'email-drafts'
  | 'email-sent'
  | 'email-history'
  | 'suppliers'
  | 'stores'
  | 'reports'
  | 'automation-rules'
  | 'notifications'
  | 'settings'
  | 'audit-log';

interface SidebarProps {
  activeTab: string;
  activeSubTab?: string;
  onSelectTab?: (tab: ActiveTab) => void;
  onNavigate?: (tab: string, subTab?: string) => void;
  onOpenQuickCreate?: () => void;
  onOpenAiAssistant?: () => void;
}

function NavItem({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors text-[13px] ${
        active
          ? 'bg-teal-600 text-white font-semibold shadow-sm shadow-teal-900/30'
          : 'hover:bg-white/5 text-slate-300 font-medium'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function SubItem({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full text-left py-1.5 px-2.5 rounded-md transition-colors text-[12.5px] ${
        active ? 'text-teal-300 font-semibold bg-white/5' : 'hover:text-white text-slate-400'
      }`}
    >
      {label}
    </button>
  );
}

export function Sidebar({
  activeTab,
  activeSubTab = '',
  onSelectTab,
  onNavigate,
  onOpenQuickCreate = () => {},
  onOpenAiAssistant = () => {}
}: SidebarProps) {
  const currentKey = sidebarItemKey(activeTab, activeSubTab);

  const handleItemClick = (item: ActiveTab) => {
    onSelectTab?.(item);
    const parsed = parseNavItem(item);
    onNavigate?.(parsed.tab, parsed.subTab);
  };

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    promotions: false,
    deli: false,
    wastage: false,
    invoices: false,
    paymentbook: false,
    reconciliation: false,
    exceptions: false,
    claims: false,
    products: false,
    email: false,
  });

  useEffect(() => {
    const groups = ['promotions', 'deli', 'wastage', 'invoices', 'paymentbook', 'reconciliation', 'exceptions', 'claims', 'products', 'email'];
    if (groups.includes(activeTab)) {
      setExpandedGroups((prev) => ({ ...prev, [activeTab]: true }));
    }
  }, [activeTab]);

  const openGroup = (groupKey: string, defaultItem: ActiveTab) => {
    setExpandedGroups((prev) => ({ ...prev, [groupKey]: true }));
    handleItemClick(defaultItem);
  };

  const toggleExpandOnly = (e: React.MouseEvent, groupKey: string) => {
    e.stopPropagation();
    setExpandedGroups((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }));
  };

  const isGroupActive = (tabs: ActiveTab[]) => tabs.includes(currentKey as ActiveTab);

  const groupBtn = (active: boolean) =>
    `w-full flex items-center justify-between px-3 py-2 rounded-lg transition-colors text-[13px] font-medium ${
      active ? 'text-white bg-white/10' : 'hover:bg-white/5 text-slate-300'
    }`;

  return (
    <aside className="w-[248px] bg-[#0f1c2e] text-slate-300 flex flex-col border-r border-white/5 shrink-0 select-none h-full">
      <div className="px-4 py-4 border-b border-white/5 flex items-center gap-3 shrink-0">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500 to-teal-700 flex items-center justify-center text-white font-extrabold text-base shadow-lg shadow-teal-900/40">
          M
        </div>
        <div className="min-w-0">
          <h1 className="font-bold text-sm text-white tracking-[0.12em]">MIESZKO</h1>
          <p className="text-[10px] text-teal-400/90 font-semibold tracking-[0.14em] uppercase truncate">
            Retail Operations
          </p>
        </div>
      </div>

      <div className="p-3 border-b border-white/5 space-y-2 shrink-0">
        <button
          onClick={onOpenQuickCreate}
          className="w-full bg-teal-600 hover:bg-teal-500 text-white font-semibold py-2 px-3 rounded-lg text-xs flex items-center justify-center gap-2 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Create Action</span>
        </button>
        <button
          onClick={onOpenAiAssistant}
          className="w-full bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 font-medium py-1.5 px-3 rounded-lg text-xs flex items-center justify-center gap-2 transition-all"
        >
          <Sparkles className="w-3.5 h-3.5 text-teal-400" />
          <span>Operations AI</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto sidebar-scroll px-2.5 py-3 space-y-0.5">
        <NavItem
          active={currentKey === 'dashboard'}
          onClick={() => handleItemClick('dashboard')}
          icon={<LayoutDashboard className={`w-4 h-4 ${currentKey === 'dashboard' ? 'text-white' : 'text-teal-400'}`} />}
          label="Dashboard"
        />
        <NavItem
          active={currentKey === 'tasks'}
          onClick={() => handleItemClick('tasks')}
          icon={<CheckSquare className={`w-4 h-4 ${currentKey === 'tasks' ? 'text-white' : 'text-emerald-400'}`} />}
          label="My Tasks"
        />
        <NavItem
          active={currentKey === 'automation-inbox'}
          onClick={() => handleItemClick('automation-inbox')}
          icon={<Inbox className={`w-4 h-4 ${currentKey === 'automation-inbox' ? 'text-white' : 'text-amber-400'}`} />}
          label="Automation Inbox"
        />

        <div className="pt-3 pb-1.5 text-[10px] uppercase tracking-[0.14em] text-slate-500 font-bold px-3">
          Core Operations
        </div>

        {/* Promotions */}
        <div>
          <button
            onClick={() => openGroup('promotions', 'promotions-list')}
            className={groupBtn(isGroupActive(['promotions-list', 'promotions-create', 'promotions-history']))}
          >
            <div className="flex items-center gap-2.5">
              <Tag className="w-4 h-4 text-rose-400" />
              <span>Promotions</span>
            </div>
            <span onClick={(e) => toggleExpandOnly(e, 'promotions')}>
              {expandedGroups.promotions ? <ChevronDown className="w-3.5 h-3.5 opacity-60" /> : <ChevronRight className="w-3.5 h-3.5 opacity-60" />}
            </span>
          </button>
          {expandedGroups.promotions && (
            <div className="ml-5 pl-2.5 border-l border-white/10 my-1 space-y-0.5">
              <SubItem active={currentKey === 'promotions-list'} onClick={() => handleItemClick('promotions-list')} label="Promotion List" />
              <SubItem active={currentKey === 'promotions-create'} onClick={() => handleItemClick('promotions-create')} label="Create Promotion" />
              <SubItem active={currentKey === 'promotions-history'} onClick={() => handleItemClick('promotions-history')} label="Campaigns" />
            </div>
          )}
        </div>

        {/* Deli */}
        <div>
          <button
            onClick={() => openGroup('deli', 'deli-products')}
            className={groupBtn(isGroupActive(['deli-products', 'deli-create-label', 'deli-history']))}
          >
            <div className="flex items-center gap-2.5">
              <Beef className="w-4 h-4 text-orange-400" />
              <span>Deli Counter</span>
            </div>
            <span onClick={(e) => toggleExpandOnly(e, 'deli')}>
              {expandedGroups.deli ? <ChevronDown className="w-3.5 h-3.5 opacity-60" /> : <ChevronRight className="w-3.5 h-3.5 opacity-60" />}
            </span>
          </button>
          {expandedGroups.deli && (
            <div className="ml-5 pl-2.5 border-l border-white/10 my-1 space-y-0.5">
              <SubItem active={currentKey === 'deli-products'} onClick={() => handleItemClick('deli-products')} label="Deli Products" />
              <SubItem active={currentKey === 'deli-create-label'} onClick={() => handleItemClick('deli-create-label')} label="Create Deli Labels" />
              <SubItem active={currentKey === 'deli-history'} onClick={() => handleItemClick('deli-history')} label="Deli Label History" />
            </div>
          )}
        </div>

        {/* Wastage */}
        <div>
          <button
            onClick={() => openGroup('wastage', 'wastage-upload')}
            className={groupBtn(isGroupActive(['wastage-upload', 'wastage-weekly', 'wastage-rtc', 'wastage-deli-sales', 'wastage-store-comp', 'wastage-history']))}
          >
            <div className="flex items-center gap-2.5">
              <Trash2 className="w-4 h-4 text-red-400" />
              <span>Wastage & RTC</span>
            </div>
            <span onClick={(e) => toggleExpandOnly(e, 'wastage')}>
              {expandedGroups.wastage ? <ChevronDown className="w-3.5 h-3.5 opacity-60" /> : <ChevronRight className="w-3.5 h-3.5 opacity-60" />}
            </span>
          </button>
          {expandedGroups.wastage && (
            <div className="ml-5 pl-2.5 border-l border-white/10 my-1 space-y-0.5">
              <SubItem active={currentKey === 'wastage-upload'} onClick={() => handleItemClick('wastage-upload')} label="Upload Weekly Files" />
              <SubItem active={currentKey === 'wastage-weekly'} onClick={() => handleItemClick('wastage-weekly')} label="Weekly Report" />
              <SubItem active={currentKey === 'wastage-rtc'} onClick={() => handleItemClick('wastage-rtc')} label="RTC Report" />
              <SubItem active={currentKey === 'wastage-deli-sales'} onClick={() => handleItemClick('wastage-deli-sales')} label="Deli Sales" />
              <SubItem active={currentKey === 'wastage-store-comp'} onClick={() => handleItemClick('wastage-store-comp')} label="Store Comparison" />
              <SubItem active={currentKey === 'wastage-history'} onClick={() => handleItemClick('wastage-history')} label="Wastage History" />
            </div>
          )}
        </div>

        {/* Invoices */}
        <div>
          <button
            onClick={() => openGroup('invoices', 'invoices-inbox')}
            className={groupBtn(isGroupActive(['invoices-inbox', 'invoices-upload', 'invoices-register', 'invoices-discrepancies']))}
          >
            <div className="flex items-center gap-2.5">
              <FileText className="w-4 h-4 text-sky-400" />
              <span>Invoices</span>
            </div>
            <span onClick={(e) => toggleExpandOnly(e, 'invoices')}>
              {expandedGroups.invoices ? <ChevronDown className="w-3.5 h-3.5 opacity-60" /> : <ChevronRight className="w-3.5 h-3.5 opacity-60" />}
            </span>
          </button>
          {expandedGroups.invoices && (
            <div className="ml-5 pl-2.5 border-l border-white/10 my-1 space-y-0.5">
              <SubItem active={currentKey === 'invoices-inbox'} onClick={() => handleItemClick('invoices-inbox')} label="Invoice Inbox" />
              <SubItem active={currentKey === 'invoices-upload'} onClick={() => handleItemClick('invoices-upload')} label="Upload Invoice" />
              <SubItem active={currentKey === 'invoices-register'} onClick={() => handleItemClick('invoices-register')} label="Invoice Register" />
              <SubItem active={currentKey === 'invoices-discrepancies'} onClick={() => handleItemClick('invoices-discrepancies')} label="Discrepancies" />
            </div>
          )}
        </div>

        <div>
          <button
            onClick={() => openGroup('paymentbook', 'paymentbook-book')}
            className={groupBtn(isGroupActive(['paymentbook-book', 'paymentbook-outstanding', 'paymentbook-exceptions', 'paymentbook-scan', 'paymentbook-capture', 'paymentbook-import', 'paymentbook-tasks']))}
          >
            <div className="flex items-center gap-2.5">
              <BookOpen className="w-4 h-4 text-cyan-300" />
              <span>Payment Book</span>
            </div>
            <span onClick={(e) => toggleExpandOnly(e, 'paymentbook')}>
              {expandedGroups.paymentbook ? <ChevronDown className="w-3.5 h-3.5 opacity-60" /> : <ChevronRight className="w-3.5 h-3.5 opacity-60" />}
            </span>
          </button>
          {expandedGroups.paymentbook && (
            <div className="ml-5 pl-2.5 border-l border-white/10 my-1 space-y-0.5">
              <SubItem active={currentKey === 'paymentbook-book'} onClick={() => handleItemClick('paymentbook-book')} label="All Stores" />
              <SubItem active={currentKey === 'paymentbook-outstanding'} onClick={() => handleItemClick('paymentbook-outstanding')} label="Outstanding Work" />
              <SubItem active={currentKey === 'paymentbook-tasks'} onClick={() => handleItemClick('paymentbook-tasks')} label="My Tasks" />
              <SubItem active={currentKey === 'paymentbook-exceptions'} onClick={() => handleItemClick('paymentbook-exceptions')} label="Invoice Exceptions" />
              <SubItem active={currentKey === 'paymentbook-scan'} onClick={() => handleItemClick('paymentbook-scan')} label="Scan Invoice" />
              <SubItem active={currentKey === 'paymentbook-capture'} onClick={() => handleItemClick('paymentbook-capture')} label="Take Invoice Photo" />
              <SubItem active={currentKey === 'paymentbook-import'} onClick={() => handleItemClick('paymentbook-import')} label="Import Spreadsheet" />
            </div>
          )}
        </div>

        <div>
          <button
            onClick={() => openGroup('reconciliation', 'reconciliation-work')}
            className={groupBtn(isGroupActive(['reconciliation-work', 'reconciliation-queue', 'reconciliation-register', 'reconciliation-stores']))}
          >
            <div className="flex items-center gap-2.5">
              <Scale className="w-4 h-4 text-teal-300" />
              <span>Invoice Reconciliation</span>
            </div>
            <span onClick={(e) => toggleExpandOnly(e, 'reconciliation')}>
              {expandedGroups.reconciliation ? <ChevronDown className="w-3.5 h-3.5 opacity-60" /> : <ChevronRight className="w-3.5 h-3.5 opacity-60" />}
            </span>
          </button>
          {expandedGroups.reconciliation && (
            <div className="ml-5 pl-2.5 border-l border-white/10 my-1 space-y-0.5">
              <SubItem active={currentKey === 'reconciliation-work'} onClick={() => handleItemClick('reconciliation-work')} label="Workbench" />
              <SubItem active={currentKey === 'reconciliation-queue'} onClick={() => handleItemClick('reconciliation-queue')} label="Needs Review" />
              <SubItem active={currentKey === 'reconciliation-register'} onClick={() => handleItemClick('reconciliation-register')} label="Reconciled Register" />
              <SubItem active={currentKey === 'reconciliation-stores'} onClick={() => handleItemClick('reconciliation-stores')} label="Store Summary" />
            </div>
          )}
        </div>

        <div>
          <button
            onClick={() => openGroup('exceptions', 'exceptions-inbox')}
            className={groupBtn(isGroupActive(['exceptions-inbox', 'exceptions-my', 'exceptions-import', 'exceptions-stores']))}
          >
            <div className="flex items-center gap-2.5">
              <Inbox className="w-4 h-4 text-rose-300" />
              <span>Exceptions</span>
            </div>
            <span onClick={(e) => toggleExpandOnly(e, 'exceptions')}>
              {expandedGroups.exceptions ? <ChevronDown className="w-3.5 h-3.5 opacity-60" /> : <ChevronRight className="w-3.5 h-3.5 opacity-60" />}
            </span>
          </button>
          {expandedGroups.exceptions && (
            <div className="ml-5 pl-2.5 border-l border-white/10 my-1 space-y-0.5">
              <SubItem active={currentKey === 'exceptions-inbox'} onClick={() => handleItemClick('exceptions-inbox')} label="Exception Inbox" />
              <SubItem active={currentKey === 'exceptions-my'} onClick={() => handleItemClick('exceptions-my')} label="My Work" />
              <SubItem active={currentKey === 'exceptions-import'} onClick={() => handleItemClick('exceptions-import')} label="Import Deliveries" />
              <SubItem active={currentKey === 'exceptions-stores'} onClick={() => handleItemClick('exceptions-stores')} label="Store Control" />
            </div>
          )}
        </div>

        {/* Claims */}
        <div>
          <button
            onClick={() => openGroup('claims', 'claims-dashboard')}
            className={groupBtn(isGroupActive(['claims-dashboard', 'claims-new', 'claims-drafts', 'claims-sent', 'claims-history']))}
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <span>Supplier Claims</span>
            </div>
            <span onClick={(e) => toggleExpandOnly(e, 'claims')}>
              {expandedGroups.claims ? <ChevronDown className="w-3.5 h-3.5 opacity-60" /> : <ChevronRight className="w-3.5 h-3.5 opacity-60" />}
            </span>
          </button>
          {expandedGroups.claims && (
            <div className="ml-5 pl-2.5 border-l border-white/10 my-1 space-y-0.5">
              <SubItem active={currentKey === 'claims-dashboard'} onClick={() => handleItemClick('claims-dashboard')} label="Claims Dashboard" />
              <SubItem active={currentKey === 'claims-new'} onClick={() => handleItemClick('claims-new')} label="New Claim" />
              <SubItem active={currentKey === 'claims-drafts'} onClick={() => handleItemClick('claims-drafts')} label="Draft Claims" />
              <SubItem active={currentKey === 'claims-sent'} onClick={() => handleItemClick('claims-sent')} label="Sent Claims" />
              <SubItem active={currentKey === 'claims-history'} onClick={() => handleItemClick('claims-history')} label="Claim History" />
            </div>
          )}
        </div>

        {/* Products */}
        <div>
          <button
            onClick={() => openGroup('products', 'products-master')}
            className={groupBtn(isGroupActive(['products-master', 'products-add', 'products-approval', 'products-changes']))}
          >
            <div className="flex items-center gap-2.5">
              <Package className="w-4 h-4 text-indigo-300" />
              <span>Products Master</span>
            </div>
            <span onClick={(e) => toggleExpandOnly(e, 'products')}>
              {expandedGroups.products ? <ChevronDown className="w-3.5 h-3.5 opacity-60" /> : <ChevronRight className="w-3.5 h-3.5 opacity-60" />}
            </span>
          </button>
          {expandedGroups.products && (
            <div className="ml-5 pl-2.5 border-l border-white/10 my-1 space-y-0.5">
              <SubItem active={currentKey === 'products-master'} onClick={() => handleItemClick('products-master')} label="Product Master" />
              <SubItem active={currentKey === 'products-add'} onClick={() => handleItemClick('products-add')} label="Add New Product" />
              <SubItem active={currentKey === 'products-approval'} onClick={() => handleItemClick('products-approval')} label="Product Approval" />
            </div>
          )}
        </div>

        {/* Email */}
        <div>
          <button
            onClick={() => openGroup('email', 'email-compose')}
            className={groupBtn(isGroupActive(['email-compose', 'email-templates', 'email-drafts', 'email-sent', 'email-history']))}
          >
            <div className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-violet-300" />
              <span>Email Centre</span>
            </div>
            <span onClick={(e) => toggleExpandOnly(e, 'email')}>
              {expandedGroups.email ? <ChevronDown className="w-3.5 h-3.5 opacity-60" /> : <ChevronRight className="w-3.5 h-3.5 opacity-60" />}
            </span>
          </button>
          {expandedGroups.email && (
            <div className="ml-5 pl-2.5 border-l border-white/10 my-1 space-y-0.5">
              <SubItem active={currentKey === 'email-compose'} onClick={() => handleItemClick('email-compose')} label="Compose Email" />
              <SubItem active={currentKey === 'email-templates'} onClick={() => handleItemClick('email-templates')} label="Email Templates" />
              <SubItem active={currentKey === 'email-sent'} onClick={() => handleItemClick('email-sent')} label="Sent Emails" />
            </div>
          )}
        </div>

        <div className="pt-3 pb-1.5 text-[10px] uppercase tracking-[0.14em] text-slate-500 font-bold px-3">
          Directories
        </div>

        <NavItem active={currentKey === 'suppliers'} onClick={() => handleItemClick('suppliers')} icon={<Truck className="w-4 h-4 text-emerald-400" />} label="Suppliers" />
        <NavItem active={currentKey === 'stores'} onClick={() => handleItemClick('stores')} icon={<Store className="w-4 h-4 text-sky-400" />} label="Stores" />
        <NavItem active={currentKey === 'reports'} onClick={() => handleItemClick('reports')} icon={<BarChart3 className="w-4 h-4 text-indigo-300" />} label="Reports" />
        <NavItem active={currentKey === 'automation-rules'} onClick={() => handleItemClick('automation-rules')} icon={<Zap className="w-4 h-4 text-amber-400" />} label="Automation Rules" />
        <NavItem active={currentKey === 'notifications'} onClick={() => handleItemClick('notifications')} icon={<Bell className="w-4 h-4 text-rose-400" />} label="Notifications" />
        <NavItem active={currentKey === 'settings'} onClick={() => handleItemClick('settings')} icon={<Settings className="w-4 h-4 text-slate-400" />} label="Settings" />
        <NavItem active={currentKey === 'audit-log'} onClick={() => handleItemClick('audit-log')} icon={<ShieldCheck className="w-4 h-4 text-teal-400" />} label="Audit Log" />
      </div>

      <div className="px-4 py-3 border-t border-white/5 bg-black/20 text-[11px] text-slate-500 flex items-center justify-between shrink-0">
        <span className="font-medium tracking-wide">Mieszko HO v1.0</span>
        <span className="flex items-center gap-1.5 text-emerald-400/90">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          Live
        </span>
      </div>
    </aside>
  );
}
