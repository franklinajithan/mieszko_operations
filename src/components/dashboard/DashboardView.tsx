import React from 'react';
import {
  CheckSquare,
  AlertTriangle,
  Clock,
  CheckCircle2,
  FileText,
  Tag,
  Package,
  Trash2,
  Mail,
  Zap,
  ArrowUpRight,
  TrendingUp,
  Store as StoreIcon,
  DollarSign
} from 'lucide-react';
import { Badge } from '../common/Badge';
import { Task, Claim, Invoice, Promotion, WastageReport, Product, InvoiceDiscrepancy, Store as StoreModel } from '../../types';

interface DashboardViewProps {
  onNavigate?: (tab: any, subTab?: string) => void;
  tasks?: Task[];
  claims?: Claim[];
  invoices?: Invoice[];
  discrepancies?: InvoiceDiscrepancy[];
  promotions?: Promotion[];
  wastageReports?: WastageReport[];
  products?: Product[];
  stores?: StoreModel[];
}

const WASTAGE_TREND = [
  { week: 'W27', amount: 2650 },
  { week: 'W28', amount: 2420 },
  { week: 'W29', amount: 2290 },
  { week: 'W30', amount: 2510 },
  { week: 'W31', amount: 2180 },
  { week: 'W32', amount: 2140 },
];

const CLAIMS_BY_SUPPLIER = [
  { supplier: 'Fresh Dairy Direct', value: 480.0, color: 'bg-rose-500' },
  { supplier: 'Premium Meats Wholesale', value: 340.5, color: 'bg-amber-500' },
  { supplier: 'Golden Bakery Distributors', value: 185.2, color: 'bg-sky-500' },
  { supplier: 'Euro Food Importers', value: 92.4, color: 'bg-teal-500' },
];

const STORE_SNAPSHOT = [
  { code: 'HOUN', name: 'Hounslow', sales: '£28,450', wastage: 2.1 },
  { code: 'STRT', name: 'Streatham', sales: '£24,110', wastage: 1.9 },
  { code: 'GRVS', name: 'Gravesend', sales: '£19,800', wastage: 3.4 },
  { code: 'WTFD', name: 'Watford', sales: '£22,300', wastage: 2.2 },
  { code: 'ESTH', name: 'Eastham', sales: '£26,900', wastage: 2.8 },
];

function KpiCard({
  label,
  value,
  hint,
  icon,
  accent,
  onClick,
}: {
  label: string;
  value: string | number;
  hint: string;
  icon: React.ReactNode;
  accent: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-left bg-white p-4 rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,28,46,0.04)] hover:border-teal-300/70 hover:shadow-[0_8px_24px_rgba(15,28,46,0.06)] transition-all group"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">{label}</span>
        <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${accent}`}>{icon}</span>
      </div>
      <p className="text-2xl font-bold text-slate-900 mt-2 tracking-tight tabular-nums">{value}</p>
      <span className="text-[11px] text-slate-500 font-medium mt-1 inline-flex group-hover:text-teal-700 transition-colors">
        {hint}
      </span>
    </button>
  );
}

export function DashboardView({
  onNavigate,
  tasks = [],
  claims = [],
  invoices = [],
  promotions = [],
  wastageReports = [],
  products = [],
}: DashboardViewProps) {
  const tasksToday = tasks.filter((t) => t.dueDate === new Date().toISOString().split('T')[0]).length;
  const overdueTasks = tasks.filter((t) => t.status !== 'COMPLETED' && t.dueDate < new Date().toISOString().split('T')[0]).length;
  const completedTasks = tasks.filter((t) => t.status === 'COMPLETED').length;
  const claimsWaiting = claims.filter((c) => c.status === 'WAITING_APPROVAL' || c.status === 'DRAFT').length;
  const invoiceDiscrepancies = invoices.filter((i) => i.status === 'REVIEW_REQUIRED' || i.status === 'CLAIM_REQUIRED').length;
  const activePromotions = promotions.filter((p) => p.status === 'ACTIVE').length;
  const newProductsWaiting = products.filter((p) => p.status === 'WAITING_APPROVAL' || p.status === 'BUYER_REVIEW').length;
  const latestWastage = wastageReports.length > 0 ? wastageReports[0].totalWastage : 2140;

  const maxWastage = Math.max(...WASTAGE_TREND.map((b) => b.amount));
  const maxClaim = Math.max(...CLAIMS_BY_SUPPLIER.map((s) => s.value));

  const inboxItems = [
    {
      title: `${claimsWaiting} Claims waiting for approval`,
      subtitle: 'Supplier claim notes generated and pending credit validation',
      badge: 'URGENT',
      variant: 'amber' as const,
      action: () => onNavigate?.('claims', 'dashboard'),
    },
    {
      title: `${invoiceDiscrepancies} Invoices have discrepancies`,
      subtitle: 'Price differences and short deliveries detected during processing',
      badge: 'ACTION REQ',
      variant: 'red' as const,
      action: () => onNavigate?.('invoices', 'discrepancies'),
    },
    {
      title: 'Weekly store wastage report processed',
      subtitle: '7 supermarket stores consolidated for Week 32',
      badge: 'COMPLETED',
      variant: 'emerald' as const,
      action: () => onNavigate?.('wastage', 'weekly'),
    },
    {
      title: 'Campaign leaflets ready for store distribution',
      subtitle: 'Weekly Special Offers starting next Monday',
      badge: 'READY',
      variant: 'blue' as const,
      action: () => onNavigate?.('promotions', 'history'),
    },
    {
      title: `${newProductsWaiting} New products require buyer & price approval`,
      subtitle: 'EAN barcodes & margin checks completed',
      badge: 'APPROVAL',
      variant: 'purple' as const,
      action: () => onNavigate?.('products', 'approval'),
    },
    {
      title: `${tasksToday} Operational tasks due today`,
      subtitle: 'Store audits, deli label updates & price file releases',
      badge: 'TODAY',
      variant: 'slate' as const,
      action: () => onNavigate?.('tasks'),
    },
  ];

  return (
    <div className="space-y-6 pb-10 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-700 mb-1">Operations</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Command Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">Tasks, claims, wastage and store performance at a glance</p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 px-3 py-1.5 shadow-sm">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs font-semibold text-slate-600">Live operations sync</span>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 animate-fade-up animate-fade-up-delay-1">
        <KpiCard
          label="Tasks Today"
          value={tasksToday}
          hint="View tasks →"
          icon={<CheckSquare className="w-4 h-4 text-sky-700" />}
          accent="bg-sky-50"
          onClick={() => onNavigate?.('tasks')}
        />
        <KpiCard
          label="Overdue"
          value={overdueTasks}
          hint="Needs attention"
          icon={<AlertTriangle className="w-4 h-4 text-rose-700" />}
          accent="bg-rose-50"
          onClick={() => onNavigate?.('tasks')}
        />
        <KpiCard
          label="Completed"
          value={completedTasks}
          hint="Completed tasks"
          icon={<CheckCircle2 className="w-4 h-4 text-emerald-700" />}
          accent="bg-emerald-50"
          onClick={() => onNavigate?.('tasks')}
        />
        <KpiCard
          label="Claims Waiting"
          value={claimsWaiting}
          hint="Review claims →"
          icon={<Clock className="w-4 h-4 text-amber-700" />}
          accent="bg-amber-50"
          onClick={() => onNavigate?.('claims', 'dashboard')}
        />
        <KpiCard
          label="Invoice Diff"
          value={invoiceDiscrepancies}
          hint="View invoices →"
          icon={<FileText className="w-4 h-4 text-cyan-700" />}
          accent="bg-cyan-50"
          onClick={() => onNavigate?.('invoices', 'discrepancies')}
        />
        <KpiCard
          label="Active Promos"
          value={activePromotions}
          hint="Promotions master"
          icon={<Tag className="w-4 h-4 text-rose-700" />}
          accent="bg-rose-50"
          onClick={() => onNavigate?.('promotions', 'list')}
        />
        <KpiCard
          label="New Products"
          value={newProductsWaiting}
          hint="Approval queue"
          icon={<Package className="w-4 h-4 text-indigo-700" />}
          accent="bg-indigo-50"
          onClick={() => onNavigate?.('products', 'approval')}
        />
        <KpiCard
          label="Weekly Wastage"
          value={`£${latestWastage.toLocaleString()}`}
          hint="Wastage report →"
          icon={<Trash2 className="w-4 h-4 text-rose-700" />}
          accent="bg-rose-50"
          onClick={() => onNavigate?.('wastage', 'weekly')}
        />
        <KpiCard
          label="Emails Sent"
          value={42}
          hint="Email history"
          icon={<Mail className="w-4 h-4 text-slate-700" />}
          accent="bg-slate-100"
          onClick={() => onNavigate?.('email', 'sent')}
        />
        <KpiCard
          label="Auto Rules"
          value="3 Active"
          hint="Rules engine →"
          icon={<Zap className="w-4 h-4 text-amber-700" />}
          accent="bg-amber-50"
          onClick={() => onNavigate?.('automation', 'rules')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch animate-fade-up animate-fade-up-delay-2">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,28,46,0.04)] overflow-hidden flex flex-col min-h-0">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center">
                <Zap className="w-4 h-4 text-amber-600" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Automation Command Inbox</h2>
                <p className="text-[11px] text-slate-500">{inboxItems.length} items require attention</p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {inboxItems.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={item.action}
                className="w-full text-left px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/90 transition-colors group"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <Badge variant={item.variant} className="shrink-0 mt-0.5">
                    {item.badge}
                  </Badge>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 group-hover:text-teal-800 transition-colors truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{item.subtitle}</p>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-teal-600 shrink-0 transition-colors" />
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,28,46,0.04)] overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-sky-50 flex items-center justify-center">
                <StoreIcon className="w-4 h-4 text-sky-700" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Stores</h2>
                <p className="text-[11px] text-slate-500">7 locations</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate?.('stores')}
              className="text-xs text-teal-700 font-semibold hover:underline"
            >
              View all
            </button>
          </div>

          <div className="flex-1 p-3 space-y-1.5">
            {STORE_SNAPSHOT.map((s) => (
              <div
                key={s.code}
                className="flex items-center justify-between text-xs px-3 py-2.5 rounded-lg bg-slate-50/80 border border-transparent hover:border-slate-200 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-bold text-slate-800 tracking-wide">{s.code}</span>
                  <span className="text-slate-500 truncate">{s.name}</span>
                </div>
                <div className="flex items-center gap-3 font-semibold shrink-0">
                  <span className="text-slate-900 tabular-nums">{s.sales}</span>
                  <span className={`tabular-nums w-10 text-right ${s.wastage > 3 ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {s.wastage.toFixed(1)}%
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="p-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate?.('wastage', 'store-comp')}
              className="w-full bg-[#0f1c2e] hover:bg-[#1a2d45] text-white text-xs font-semibold py-2.5 rounded-lg transition-colors"
            >
              Compare all 7 stores →
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 animate-fade-up animate-fade-up-delay-3">
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,28,46,0.04)] p-5 overflow-hidden">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-sky-50 flex items-center justify-center">
                <TrendingUp className="w-4 h-4 text-sky-700" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Weekly Wastage Trend</h3>
                <p className="text-[11px] text-slate-500">Last 6 weeks · £ value</p>
              </div>
            </div>
          </div>

          <div className="mt-5 h-48 flex items-end gap-3 px-1">
            {WASTAGE_TREND.map((bar) => {
              const heightPx = Math.max(28, Math.round((bar.amount / maxWastage) * 160));
              return (
                <div key={bar.week} className="flex-1 flex flex-col items-center gap-2 group min-w-0">
                  <span className="text-[10px] font-semibold text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity tabular-nums">
                    £{bar.amount.toLocaleString()}
                  </span>
                  <div
                    className="w-full max-w-[40px] mx-auto rounded-t-md bg-gradient-to-t from-teal-700 to-teal-500 group-hover:from-teal-600 group-hover:to-teal-400 transition-colors cursor-default"
                    style={{ height: `${heightPx}px` }}
                    title={`£${bar.amount.toLocaleString()}`}
                  />
                  <span className="text-[11px] font-semibold text-slate-500">{bar.week}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,28,46,0.04)] p-5 overflow-hidden">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center">
                <DollarSign className="w-4 h-4 text-emerald-700" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Claims by Supplier</h3>
                <p className="text-[11px] text-slate-500">Active claim value · £</p>
              </div>
            </div>
          </div>

          <div className="space-y-4 mt-5">
            {CLAIMS_BY_SUPPLIER.map((s) => {
              const pct = Math.round((s.value / maxClaim) * 100);
              return (
                <div key={s.supplier} className="space-y-1.5">
                  <div className="flex justify-between gap-3 text-xs font-medium">
                    <span className="text-slate-700 truncate">{s.supplier}</span>
                    <span className="font-bold text-slate-900 tabular-nums shrink-0">£{s.value.toFixed(2)}</span>
                  </div>
                  <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${s.color} rounded-full transition-all`}
                      style={{ width: `${pct}%`, maxWidth: '100%' }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
