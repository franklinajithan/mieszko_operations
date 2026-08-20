export interface PricingResult {
  normalPrice: number;
  promotionPrice: number;
  discountAmount: number;
  discountPercentage: number;
  marginAmount?: number;
  marginPercent?: number;
  warnings: string[];
}

export function calculatePromotionPricing(
  normalPrice: number,
  promotionPrice: number,
  costPrice?: number
): PricingResult {
  const normal = Number(normalPrice) || 0;
  const promo = Number(promotionPrice) || 0;
  const saving = Math.round((normal - promo) * 100) / 100;
  const pct = normal > 0 ? Math.round((saving / normal) * 10000) / 100 : 0;
  const warnings: string[] = [];

  if (promo <= 0) warnings.push('Promo price must be greater than 0.');
  if (promo === normal && promo > 0) warnings.push('Promo price is the same as the normal price.');
  if (promo > normal && normal > 0) warnings.push('Promo price is higher than the normal price.');
  if (costPrice != null && costPrice > 0 && promo < costPrice) {
    warnings.push(`Promo price is below cost (£${costPrice.toFixed(2)}).`);
  }

  const result: PricingResult = {
    normalPrice: normal,
    promotionPrice: promo,
    discountAmount: saving,
    discountPercentage: pct,
    warnings,
  };

  if (costPrice != null && costPrice > 0) {
    result.marginAmount = Math.round((promo - costPrice) * 100) / 100;
    result.marginPercent = promo > 0 ? Math.round(((promo - costPrice) / promo) * 10000) / 100 : 0;
  }

  return result;
}
