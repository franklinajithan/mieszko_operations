export interface CatalogProduct {
  id: string;
  itemCode: string;
  barcode: string;
  productName: string;
  brand: string;
  weight: string;
  size: string;
  unit: string;
  retailPrice: number;
  costPrice?: number;
  vatRate?: number;
  imageUrl?: string;
}

export const PROMO_UNITS = ['EACH', 'KG', 'PACK', 'BOX', 'BOTTLE'] as const;

const SEED: CatalogProduct[] = [
  {
    id: 'prd-1001',
    itemCode: 'ITM-1001',
    barcode: '1001',
    productName: 'APPLE',
    brand: 'APPLE',
    weight: '30G',
    size: '30G',
    unit: 'EACH',
    retailPrice: 1.79,
    costPrice: 0.85,
    vatRate: 0,
  },
  {
    id: 'prd-1002',
    itemCode: 'ITM-1002',
    barcode: '1002',
    productName: 'ORANGE',
    brand: 'ORANGE',
    weight: '300G',
    size: '300G',
    unit: 'EACH',
    retailPrice: 1.69,
    costPrice: 0.79,
    vatRate: 0,
  },
  {
    id: 'prd-twarog',
    itemCode: 'ITM-5900820005740',
    barcode: '5900820005740',
    productName: 'TWAROG MAZURSKI SMAK TLUSTY MLEKPOL',
    brand: 'MLEKPOL',
    weight: '275G',
    size: '275G',
    unit: 'EACH',
    retailPrice: 1.79,
    costPrice: 1.05,
    vatRate: 0,
  },
  {
    id: 'prd-graal-36139',
    itemCode: '36139',
    barcode: '36139',
    productName: 'GRAAL TIAI CHICKEN WITH RICE 360G',
    brand: 'GRAAL',
    weight: '360G',
    size: '360G',
    unit: 'EACH',
    retailPrice: 2.79,
    costPrice: 2.27,
    vatRate: 0,
  },
];

export function searchCatalog(query: string): CatalogProduct[] {
  const q = query.trim().toLowerCase();
  if (!q) return SEED;
  return SEED.filter(
    (p) =>
      p.barcode.toLowerCase() === q ||
      p.barcode.includes(q) ||
      p.itemCode.toLowerCase().includes(q) ||
      p.productName.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q)
  );
}

export function findCatalogByBarcode(barcode: string): CatalogProduct | undefined {
  const key = barcode.replace(/\s/g, '');
  return SEED.find((p) => p.barcode.replace(/\s/g, '') === key);
}
