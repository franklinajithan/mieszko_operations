import React, { useState } from 'react';
import { Search, Bell, Mail, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { ActiveTab } from './Sidebar';
import { Store } from '../../types';
import { parseNavItem } from '../../lib/navigation';

interface HeaderProps {
  onSelectTab?: (tab: ActiveTab) => void;
  onNavigate?: (tab: string, subTab?: string) => void;
  msStatus?: { connected: boolean; userEmail?: string };
  unreadNotificationsCount?: number;
  onOpenSetupWizard?: () => void;
  onSearchQuery?: (query: string) => void;
  onSearchClick?: () => void;
  stores?: Store[];
}

export function Header({
  onSelectTab,
  onNavigate,
  msStatus = { connected: false },
  unreadNotificationsCount = 0,
  onOpenSetupWizard = () => {},
  onSearchQuery = () => {},
  onSearchClick,
}: HeaderProps) {
  const [searchVal, setSearchVal] = useState('');

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchQuery(searchVal);
    onSearchClick?.();
  };

  const go = (tab: ActiveTab) => {
    onSelectTab?.(tab);
    const parsed = parseNavItem(tab);
    onNavigate?.(parsed.tab, parsed.subTab);
  };

  return (
    <header className="h-14 shrink-0 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-5 lg:px-6 flex items-center justify-between gap-4 z-20">
      <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-xl">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchVal}
          onChange={(e) => {
            setSearchVal(e.target.value);
            onSearchQuery(e.target.value);
          }}
          placeholder="Search barcode, item, supplier, claim, invoice…"
          className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/15 focus:border-teal-600/40 focus:bg-white transition-all"
        />
      </form>

      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={onOpenSetupWizard}
          className="h-9 text-sm font-medium text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-50 px-3 rounded-lg border border-slate-200 transition-colors inline-flex items-center gap-2"
        >
          <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
          <span className="hidden md:inline">Setup Wizard</span>
        </button>

        <button
          onClick={() => go('settings')}
          className={`h-9 inline-flex items-center gap-2 px-3 rounded-lg border text-sm font-medium transition-all ${
            msStatus.connected
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100/80'
              : 'bg-amber-50 border-amber-200/80 text-amber-900 hover:bg-amber-100/70'
          }`}
          title={msStatus.connected ? `Connected as ${msStatus.userEmail}` : 'Configure Microsoft 365'}
        >
          <Mail className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{msStatus.connected ? 'Outlook Connected' : 'Connect Outlook'}</span>
          {msStatus.connected ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
          )}
        </button>

        <button
          onClick={() => go('notifications')}
          className="relative h-9 w-9 inline-flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
          title="Notifications"
        >
          <Bell className="w-4 h-4" />
          {unreadNotificationsCount > 0 && (
            <span className="absolute top-1.5 right-1.5 bg-red-600 text-white font-bold text-[9px] min-w-4 h-4 px-1 rounded-full flex items-center justify-center border-2 border-white">
              {unreadNotificationsCount}
            </span>
          )}
        </button>

        <div className="h-6 w-px bg-slate-200 mx-1 hidden sm:block" />

        <div className="flex items-center gap-2.5 pl-1">
          <div className="w-8 h-8 rounded-full bg-[#0f1c2e] text-white font-semibold text-xs flex items-center justify-center tracking-wide">
            HO
          </div>
          <div className="text-left hidden lg:block">
            <p className="text-sm font-semibold text-slate-900 leading-tight">Head Office</p>
            <p className="text-[11px] text-slate-500 font-medium">Super Admin</p>
          </div>
        </div>
      </div>
    </header>
  );
}
