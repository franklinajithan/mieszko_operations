import { Promotion, PromotionStatus } from '../types';

export type DashboardStatus = 'DRAFT' | 'SCHEDULED' | 'ACTIVE' | 'EXPIRED' | 'CANCELLED';

function todayIso(): string {
  return new Date().toISOString().split('T')[0];
}

export function displayPromotionStatus(promo: Promotion): DashboardStatus {
  if (promo.status === 'CANCELLED') return 'CANCELLED';
  if (promo.status === 'DRAFT' && !promo.published) return 'DRAFT';

  if (promo.untilFurtherNotice || (promo.items || []).every((it) => it.untilFurtherNotice)) {
    if (promo.published || promo.status === 'APPROVED' || promo.status === 'SCHEDULED' || promo.status === 'ACTIVE') {
      return 'ACTIVE';
    }
    return 'DRAFT';
  }

  const today = todayIso();
  const start = promo.startDate || '';
  const end = promo.endDate || promo.startDate || '';

  if (end && today > end && !promo.untilFurtherNotice) return 'EXPIRED';
  if (start && today >= start && (promo.untilFurtherNotice || today <= end)) return 'ACTIVE';
  if (start && today < start && (promo.published || promo.status === 'APPROVED' || promo.status === 'SCHEDULED' || promo.status === 'ACTIVE')) {
    return 'SCHEDULED';
  }

  if (promo.status === 'EXPIRED') return 'EXPIRED';
  if (promo.status === 'ACTIVE') return 'ACTIVE';
  if (promo.status === 'SCHEDULED' || promo.status === 'APPROVED') return 'SCHEDULED';
  return 'DRAFT';
}

export function statusBadgeVariant(status: DashboardStatus): 'slate' | 'blue' | 'emerald' | 'amber' | 'red' {
  if (status === 'ACTIVE') return 'emerald';
  if (status === 'SCHEDULED') return 'blue';
  if (status === 'EXPIRED') return 'slate';
  if (status === 'CANCELLED') return 'red';
  return 'amber';
}

export function persistStatusFromDisplay(status: DashboardStatus, published?: boolean): PromotionStatus {
  if (status === 'CANCELLED') return 'CANCELLED';
  if (status === 'DRAFT') return 'DRAFT';
  if (status === 'SCHEDULED') return published === false ? 'DRAFT' : 'SCHEDULED';
  if (status === 'ACTIVE') return 'ACTIVE';
  return 'EXPIRED';
}
