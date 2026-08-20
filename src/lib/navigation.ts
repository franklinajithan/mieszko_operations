const GROUP_PREFIXES = [
  'promotions',
  'deli',
  'wastage',
  'invoices',
  'paymentbook',
  'reconciliation',
  'exceptions',
  'claims',
  'products',
  'email',
] as const;

const SPECIAL: Record<string, { tab: string; subTab?: string }> = {
  'automation-inbox': { tab: 'automation', subTab: 'logs' },
  'automation-rules': { tab: 'automation', subTab: 'rules' },
  'audit-log': { tab: 'audit-log' },
};

const DEFAULT_SUB: Record<string, string> = {
  promotions: 'list',
  deli: 'products',
  wastage: 'upload',
  invoices: 'inbox',
  paymentbook: 'book',
  reconciliation: 'work',
  exceptions: 'inbox',
  claims: 'dashboard',
  products: 'master',
  email: 'compose',
  automation: 'rules',
};

export function parseNavItem(key: string): { tab: string; subTab: string } {
  if (SPECIAL[key]) {
    const { tab, subTab = '' } = SPECIAL[key];
    return { tab, subTab };
  }

  for (const prefix of GROUP_PREFIXES) {
    if (key === prefix) return { tab: prefix, subTab: DEFAULT_SUB[prefix] || '' };
    if (key.startsWith(`${prefix}-`)) {
      return { tab: prefix, subTab: key.slice(prefix.length + 1) };
    }
  }

  return { tab: key, subTab: DEFAULT_SUB[key] || '' };
}

export function sidebarItemKey(tab: string, subTab?: string): string {
  if (tab === 'automation' && subTab === 'logs') return 'automation-inbox';
  if (tab === 'automation' && (subTab === 'rules' || !subTab)) return 'automation-rules';
  if (!subTab) return tab;
  return `${tab}-${subTab}`;
}

export function defaultSubTab(tab: string): string {
  return DEFAULT_SUB[tab] || '';
}
