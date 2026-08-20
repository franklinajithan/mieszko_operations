import { Promotion } from '../types';
import { displayPromotionStatus } from './promotionStatus';

export interface OverlapWarning {
  barcode: string;
  productName: string;
  store: string;
  otherPromotionName: string;
  startDate: string;
  endDate: string;
}

function datesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  if (!aStart || !bStart) return false;
  const aE = aEnd || aStart;
  const bE = bEnd || bStart;
  return aStart <= bE && bStart <= aE;
}

export function findPromotionOverlaps(draft: Promotion, all: Promotion[]): OverlapWarning[] {
  const warnings: OverlapWarning[] = [];
  const stores = draft.stores?.length ? draft.stores : ['ALL'];

  for (const other of all) {
    if (other.id === draft.id) continue;
    const otherStatus = displayPromotionStatus(other);
    if (otherStatus !== 'ACTIVE' && otherStatus !== 'SCHEDULED') continue;
    if (!datesOverlap(draft.startDate, draft.endDate, other.startDate, other.endDate)) continue;

    const otherStores = other.stores?.length ? other.stores : ['ALL'];
    const sharedStores = stores.filter((s) => otherStores.includes(s) || otherStores.includes('ALL') || s === 'ALL');
    if (sharedStores.length === 0) continue;

    for (const item of draft.items || []) {
      const hit = other.items?.find((i) => i.barcode && i.barcode === item.barcode);
      if (!hit) continue;
      for (const store of sharedStores) {
        warnings.push({
          barcode: item.barcode,
          productName: item.productName || hit.productName,
          store,
          otherPromotionName: other.promotionName,
          startDate: other.startDate,
          endDate: other.endDate,
        });
      }
    }
  }

  return warnings;
}
