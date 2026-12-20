import {
  MASTER_INDIA_BEVERAGE_SEED,
  buildBeverageStockDeductionUpdate,
  deriveBeverageStockStatus,
} from '../data/indiaBeverageCatalogue';
import {
  BeverageBrand,
  BeverageCategory,
  BeverageProduct,
  BeverageVariant,
  OrderItem,
  RestaurantBeverageInventoryItem,
  StockStatus,
} from '../types/vendorease';

export interface BeverageDeductionPlan {
  inventoryId: string;
  variantId: string;
  brandName: string;
  productName: string;
  packSize: string;
  previousQty: number;
  deductQty: number;
  newQty: number;
  newStatus: StockStatus;
  newIsAvailable: boolean;
}

/**
 * Pure atomic stock validation & deduction planner for restaurantBeverageInventory items.
 * Aggregates quantities per inventoryId so combined line items cannot oversell stock.
 */
export function evaluateBeverageInventoryDeductionPlan(
  liveInventoryById: Record<string, RestaurantBeverageInventoryItem | undefined>,
  orderItems: OrderItem[],
  options: { requireAvailable?: boolean } = {}
): BeverageDeductionPlan[] {
  const qtyByInventoryId = new Map<string, number>();

  for (const line of orderItems) {
    if (line.sourceType !== 'beverage_inventory' && !line.beverageInventoryId) {
      continue;
    }
    const invId = line.beverageInventoryId || line.menuItemId;
    if (!invId) continue;
    qtyByInventoryId.set(invId, (qtyByInventoryId.get(invId) ?? 0) + line.quantity);
  }

  const plans: BeverageDeductionPlan[] = [];
  for (const [inventoryId, deductQty] of qtyByInventoryId.entries()) {
    const live = liveInventoryById[inventoryId];
    if (!live) {
      throw new Error(`Selected beverage (${inventoryId}) is no longer in restaurant inventory.`);
    }
    if (!live.isActive) {
      throw new Error(`${live.brandName} ${live.packSize} is currently disabled on the menu.`);
    }
    if (options.requireAvailable && (!live.isAvailable || live.stockStatus === 'out_of_stock')) {
      throw new Error(`${live.brandName} ${live.packSize} is currently out of stock.`);
    }
    const calc = buildBeverageStockDeductionUpdate(live, deductQty);
    plans.push({
      inventoryId,
      variantId: live.variantId,
      brandName: live.brandName,
      productName: live.productName,
      packSize: live.packSize,
      previousQty: calc.previousQty,
      deductQty,
      newQty: calc.newQty,
      newStatus: calc.stockStatus,
      newIsAvailable: calc.isAvailable,
    });
  }

  return plans;
}

/**
 * Computes safe updated inventory state for manual owner/chef stock updates.
 * Automatically marks Out of Stock and Unavailable if stock reaches 0.
 */
export function computeManualBeverageStockUpdate(
  current: Pick<RestaurantBeverageInventoryItem, 'stockQty' | 'lowStockThreshold' | 'isAvailable'>,
  nextQtyRaw: number,
  explicitAvailability?: boolean
): {
  previousQty: number;
  newQty: number;
  stockStatus: StockStatus;
  isAvailable: boolean;
} {
  const previousQty = Math.max(0, Number(current.stockQty) || 0);
  const newQty = Math.max(0, Math.min(100000, Math.round(nextQtyRaw)));
  if (newQty === 0) {
    return {
      previousQty,
      newQty: 0,
      stockStatus: 'out_of_stock',
      isAvailable: false,
    };
  }
  const isAvailable =
    typeof explicitAvailability === 'boolean'
      ? explicitAvailability
      : current.isAvailable === false && previousQty === 0
      ? true
      : current.isAvailable;
  const stockStatus = deriveBeverageStockStatus(
    newQty,
    current.lowStockThreshold,
    !isAvailable
  );
  return {
    previousQty,
    newQty,
    stockStatus,
    isAvailable,
  };
}

/**
 * Merges the verified preloaded India Beverage seed with Firestore master + restaurant-scoped custom docs.
 * Isolates `custom_pending` entries strictly to their owning restaurant unless viewed by admin.
 */
export function mergeMasterAndFirestoreCatalogue(params: {
  firestoreBrands: BeverageBrand[];
  firestoreProducts: BeverageProduct[];
  firestoreVariants: BeverageVariant[];
  activeRestaurantId: string | null;
  isAdmin?: boolean;
}): {
  brands: BeverageBrand[];
  products: BeverageProduct[];
  variants: BeverageVariant[];
} {
  const { firestoreBrands, firestoreProducts, firestoreVariants, activeRestaurantId, isAdmin } =
    params;

  const isVisibleEntry = (entry: {
    approvalStatus: string;
    ownerRestaurantId?: string | null;
    isActive: boolean;
  }) => {
    if (!entry.isActive && !isAdmin) return false;
    if (entry.approvalStatus === 'verified' || entry.approvalStatus === 'custom_approved') {
      return true;
    }
    if (isAdmin) return true;
    return Boolean(activeRestaurantId && entry.ownerRestaurantId === activeRestaurantId);
  };

  const brandMap = new Map<string, BeverageBrand>();
  for (const b of MASTER_INDIA_BEVERAGE_SEED.brands) {
    brandMap.set(b.id, b);
  }
  for (const fb of firestoreBrands) {
    if (isVisibleEntry(fb)) brandMap.set(fb.id, fb);
  }

  const productMap = new Map<string, BeverageProduct>();
  for (const p of MASTER_INDIA_BEVERAGE_SEED.products) {
    productMap.set(p.id, p);
  }
  for (const fp of firestoreProducts) {
    if (isVisibleEntry(fp)) productMap.set(fp.id, fp);
  }

  const variantMap = new Map<string, BeverageVariant>();
  for (const v of MASTER_INDIA_BEVERAGE_SEED.variants) {
    variantMap.set(v.id, v);
  }
  for (const fv of firestoreVariants) {
    if (isVisibleEntry(fv)) variantMap.set(fv.id, fv);
  }

  const brands = Array.from(brandMap.values()).sort((a, b) => {
    if (Boolean(a.isPopular) !== Boolean(b.isPopular)) return a.isPopular ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  const products = Array.from(productMap.values()).sort((a, b) =>
    a.brandName.localeCompare(b.brandName) || a.name.localeCompare(b.name)
  );

  const variants = Array.from(variantMap.values()).sort((a, b) =>
    a.brandName.localeCompare(b.brandName) ||
    a.productName.localeCompare(b.productName) ||
    a.packSize.localeCompare(b.packSize, undefined, { numeric: true })
  );

  return { brands, products, variants };
}

export function filterSmartCatalogueVariants(params: {
  variants: BeverageVariant[];
  brandsById: Map<string, BeverageBrand>;
  searchQuery?: string;
  categoryFilter?: BeverageCategory | 'All';
  packSizeFilter?: string;
  brandFilterId?: string;
  popularOnly?: boolean;
}): BeverageVariant[] {
  const q = (params.searchQuery || '').trim().toLowerCase();
  const cat = params.categoryFilter && params.categoryFilter !== 'All' ? params.categoryFilter : null;
  const pack = (params.packSizeFilter || '').trim().toLowerCase();
  const brandId = params.brandFilterId || '';

  return params.variants.filter((v) => {
    if (cat && v.category !== cat) return false;
    if (brandId && v.brandId !== brandId) return false;
    if (pack && pack !== 'all' && v.packSize.toLowerCase() !== pack) return false;
    if (params.popularOnly && !params.brandsById.get(v.brandId)?.isPopular) return false;
    if (q) {
      const hay = `${v.brandName} ${v.productName} ${v.category} ${v.packSize} ${v.containerType} ${v.barcodeGtin}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/**
 * Clean 1-2 character brand monogram used ONLY when no authentic logo asset is available.
 * Never returns emojis or AI-fabricated artwork.
 */
export function buildBrandFallbackMonogram(brandName: string): string {
  const words = brandName
    .trim()
    .split(/\s+/)
    .filter((w) => /[a-zA-Z0-9]/.test(w));
  if (words.length === 0) return 'DR';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
}
