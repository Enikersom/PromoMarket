export interface PriceLikeItem {
  originalPrice?: unknown;
  promoPrice?: unknown;
  precoOriginal?: unknown;
  precoNormal?: unknown;
  precoPromocional?: unknown;
  price?: unknown;
}

export interface ResolvedPromotionPricing {
  originalPrice: number;
  promoPrice: number;
  effectivePrice: number;
  hasPromoPrice: boolean;
  hasDiscount: boolean;
  discountPercent: number;
}

export function parsePrice(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : 0;
  }
  if (typeof value === 'string') {
    let cleaned = value.trim().replace(/[^\d.,-]/g, '');
    if (!cleaned) return 0;
    if (cleaned.includes(',') && cleaned.includes('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else if (cleaned.includes(',')) {
      cleaned = cleaned.replace(',', '.');
    }
    const num = parseFloat(cleaned);
    return Number.isFinite(num) && num > 0 ? num : 0;
  }
  return 0;
}

export function getPromotionPricing(item?: PriceLikeItem | null): ResolvedPromotionPricing {
  const originalPrice = parsePrice(
    item?.originalPrice ?? item?.precoNormal ?? item?.precoOriginal ?? item?.price
  );
  const promoPrice = parsePrice(item?.promoPrice ?? item?.precoPromocional);
  const hasPromoPrice = promoPrice > 0;
  const hasDiscount = hasPromoPrice && originalPrice > promoPrice;
  const effectivePrice = hasPromoPrice ? promoPrice : originalPrice;
  const discountPercent = hasDiscount
    ? Math.round(((originalPrice - promoPrice) / originalPrice) * 100)
    : 0;

  return {
    originalPrice,
    promoPrice,
    effectivePrice,
    hasPromoPrice,
    hasDiscount,
    discountPercent
  };
}

export function formatBRL(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `R$ ${safe.toFixed(2).replace('.', ',')}`;
}
