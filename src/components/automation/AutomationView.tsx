import React, { useEffect, useState } from 'react';
import {
  Zap,
  ShieldCheck,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Clock,
  User,
  Activity
} from 'lucide-react';
import { AutomationRule, AuditLog } from '../../types';
import { Badge } from '../common/Badge';

interface AutomationViewProps {
  rules: AutomationRule[];
  auditLogs: AuditLog[];
  onToggleRule: (ruleId: string, enabled: boolean) => Promise<void>;
  subTab?: 'rules' | 'logs';
}

export function AutomationView({
  rules,
  auditLogs,
  onToggleRule,
  subTab = 'rules'
}: AutomationViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<'rules' | 'logs'>(subTab);

  useEffect(() => {
    setActiveSubTab(subTab === 'logs' ? 'logs' : 'rules');
  }, [subTab]);

  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState<string>('ALL');

  const filteredLogs = auditLogs.filter((log) => {
    const matchesSearch =
      log.action.toLowerCase().includes(search.toLowerCase()) ||
      log.details.toLowerCase().includes(search.toLowerCase()) ||
      log.user.toLowerCase().includes(search.toLowerCase());

    const matchesModule = moduleFilter === 'ALL' || log.module === moduleFilter;

    return matchesSearch && matchesModule;
  });

  return (
    <div className="space-y-6">
      {/* Subtab Header */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <Zap className="w-5 h-5 text-amber-500" />
          <h1 className="text-xl font-bold text-slate-900">Automation Engine & Enterprise Audit Trail</h1>
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs">
          <button
            onClick={() => setActiveSubTab('rules')}
            className={`px-3 py-1.5 rounded-md font-bold transition-colors ${
              activeSubTab === 'rules' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Automation Rules ({rules.length})
          </button>
          <button
            onClick={() => setActiveSubTab('logs')}
            className={`px-3 py-1.5 rounded-md font-bold transition-colors ${
              activeSubTab === 'logs' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Audit Logs ({auditLogs.length})
          </button>
        </div>
      </div>

      {/* AUTOMATION RULES */}
      {activeSubTab === 'rules' && (
        <div className="space-y-4 text-xs">
          <div className="flex justify-between items-center">
            <p className="text-slate-500">Configure event triggers, automated email alerts, and task assignments</p>
            <button className="bg-slate-900 hover:bg-slate-800 text-white font-semibold px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 shadow-xs">
              <Plus className="w-4 h-4" />
              <span>Create Rule</span>
            </button>
          </div>

          <div className="space-y-3">
            {rules.map((rule) => (
              <div key={rule.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between">
                <div className="space-y-1 max-w-xl">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900 text-sm">{rule.ruleName}</h3>
                    <Badge variant={rule.enabled ? 'emerald' : 'slate'}>
                      {rule.enabled ? 'ACTIVE' : 'DISABLED'}
                    </Badge>
                  </div>
                  <p className="text-slate-600 font-mono text-[11px]">
                    Event Trigger: <strong className="text-blue-600">{rule.eventType}</strong>
                  </p>
                  <div className="text-slate-500 text-[11px]">
                    Actions: {Array.isArray(rule.actions) ? rule.actions.map((a: any) => `${a.type} -> ${a.target}`).join(', ') : (rule.thenActions || rule.actions || '')}
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <span className="text-[11px] text-slate-400">
                    Last Triggered: {rule.lastTriggeredAt ? rule.lastTriggeredAt.split('T')[0] : 'Never'}
                  </span>

                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) => onToggleRule(rule.id, e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AUDIT LOGS */}
      {activeSubTab === 'logs' && (
        <div className="space-y-4 text-xs">
          <div className="flex items-center justify-between bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search audit trail by user, action, details..."
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none"
              />
            </div>

            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700 font-medium"
            >
              <option value="ALL">All Modules</option>
              <option value="AUTH">Auth</option>
              <option value="WASTAGE">Wastage</option>
              <option value="PROMOTIONS">Promotions</option>
              <option value="INVOICES">Invoices</option>
              <option value="CLAIMS">Claims</option>
              <option value="TASKS">Tasks</option>
            </select>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <table className="w-full text-left text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 uppercase text-[10px] font-bold text-slate-500">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Module</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Details</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                      {log.timestamp.replace('T', ' ').split('.')[0]}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">{log.user}</td>
                    <td className="py-3 px-4">
                      <Badge variant="blue">{log.module}</Badge>
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-800">{log.action}</td>
                    <td className="py-3 px-4 text-slate-600 max-w-xs truncate">{log.details}</td>
                    <td className="py-3 px-4">
                      <Badge variant={log.status === 'SUCCESS' ? 'emerald' : 'red'}>{log.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
