import { Promotion, PromotionItem } from '../types';

export function promoBarcodeKey(barcode: string): string {
  return String(barcode || '').replace(/\s/g, '').trim();
}

export type LatestPromoProduct = PromotionItem & {
  sourcePromotionName: string;
  sourcePromotionId: string;
  sourceUpdatedAt: string;
};

/** Newest promotion first; first time a barcode is seen is the latest copy. */
export function latestProductsFromPromotions(promotions: Promotion[]): LatestPromoProduct[] {
  const sorted = [...promotions].sort((a, b) => {
    const ta = new Date(a.updatedAt || a.createdAt || 0).getTime();
    const tb = new Date(b.updatedAt || b.createdAt || 0).getTime();
    return tb - ta;
  });

  const byBarcode = new Map<string, LatestPromoProduct>();
  for (const promo of sorted) {
    for (const item of promo.items || []) {
      const key = promoBarcodeKey(item.barcode);
      if (!key || byBarcode.has(key)) continue;
      byBarcode.set(key, {
        ...item,
        sourcePromotionName: promo.promotionName,
        sourcePromotionId: promo.id,
        sourceUpdatedAt: promo.updatedAt || promo.createdAt,
      });
    }
  }
  return Array.from(byBarcode.values());
}

export function findLatestProduct(
  barcode: string,
  promotions?: Promotion[]
): LatestPromoProduct | undefined {
  if (!promotions?.length) return undefined;
  const key = promoBarcodeKey(barcode);
  if (!key) return undefined;
  return latestProductsFromPromotions(promotions).find((item) => promoBarcodeKey(item.barcode) === key);
}
