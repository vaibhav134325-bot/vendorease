import { MASTER_INDIA_FOOD_SEED, normalizeFoodSlug } from '../data/indiaFoodCatalogue';
import {
  ArchivedMenuItemRecord,
  DietaryType,
  ItemDeletionAuditLog,
  ItemLifecycleAuditAction,
  MasterFoodCategory,
  MasterFoodProduct,
  MasterFoodVariant,
  MenuVariant,
  Order,
  RestaurantItemVariantRecord,
  RestaurantMenuItemRecord,
  RestaurantStockRecord,
  StockStatus,
} from '../types/vendorease';

export interface FoodVariantActivationInput {
  masterVariantId: string | null;
  label: string;
  sellingPrice: number;
  stockQty: number;
  lowStockThreshold: number;
  isAvailable?: boolean;
}

export interface FoodItemActivationInput {
  masterProduct: MasterFoodProduct;
  menuItemId: string;
  sellingPrice: number;
  stockQty: number;
  lowStockThreshold: number;
  isActive: boolean;
  variants: FoodVariantActivationInput[];
}

export interface ItemDeletionSafetyReport {
  canPermanentlyDelete: boolean;
  hasHistoricalOrders: boolean;
  activeOrderCount: number;
  historicalOrderCount: number;
  blockingReason?: string;
}

export interface BuiltActivationOutput {
  restaurantMenuDocId: string;
  stockDocId: string;
  menuItemId: string;
  menuItemRecord: RestaurantMenuItemRecord;
  variantRecords: RestaurantItemVariantRecord[];
  stockRecord: RestaurantStockRecord;
  mirroredVariants: MenuVariant[];
  effectiveSellingPrice: number;
  totalStockQty: number;
  stockStatus: StockStatus;
  isAvailable: boolean;
}

export function buildRestaurantFoodDocId(restaurantId: string, menuItemId: string): string {
  return `${restaurantId}__${menuItemId}`.slice(0, 140);
}

export function buildRestaurantVariantDocId(
  restaurantId: string,
  menuItemId: string,
  variantKey: string
): string {
  return `${restaurantId}__${menuItemId}__${normalizeFoodSlug(variantKey)}`.slice(0, 160);
}

export function slugifyFoodMenuItemId(masterProductId: string): string {
  const clean = normalizeFoodSlug(masterProductId);
  if (clean.startsWith('food-')) return clean.slice(0, 64);
  return `food-${clean}`.slice(0, 64);
}

export function deriveFoodStockStatus(
  stockQty: number,
  lowStockThreshold: number,
  forceOutOfStock = false
): StockStatus {
  if (forceOutOfStock || stockQty <= 0) return 'out_of_stock';
  if (stockQty <= Math.max(0, lowStockThreshold)) return 'low_stock';
  return 'in_stock';
}

export function isConfirmedDeletionNameMatch(expectedName: string, typedName: string): boolean {
  return expectedName.trim().toLowerCase() === typedName.trim().toLowerCase() && expectedName.trim().length > 0;
}

const TERMINAL_KITCHEN_STATUSES = new Set<string>(['served', 'cancelled', 'rejected']);

export function checkItemDeletionSafety(
  menuItemId: string,
  orders: Order[]
): ItemDeletionSafetyReport {
  let activeOrderCount = 0;
  let historicalOrderCount = 0;

  for (const order of orders) {
    const referencesItem = order.items.some((line) => line.menuItemId === menuItemId);
    if (!referencesItem) continue;
    historicalOrderCount += 1;
    if (!TERMINAL_KITCHEN_STATUSES.has(String(order.kitchenStatus))) {
      activeOrderCount += 1;
    }
  }

  if (activeOrderCount > 0) {
    return {
      canPermanentlyDelete: false,
      hasHistoricalOrders: historicalOrderCount > 0,
      activeOrderCount,
      historicalOrderCount,
      blockingReason: `Cannot permanently delete while referenced in ${activeOrderCount} active/unserved order(s). Archive or deactivate it instead.`,
    };
  }

  return {
    canPermanentlyDelete: true,
    hasHistoricalOrders: historicalOrderCount > 0,
    activeOrderCount: 0,
    historicalOrderCount,
  };
}

export function mergeMasterFoodWithFirestore(params: {
  firestoreCategories: MasterFoodCategory[];
  firestoreProducts: MasterFoodProduct[];
  firestoreVariants: MasterFoodVariant[];
}): {
  categories: MasterFoodCategory[];
  products: MasterFoodProduct[];
  variants: MasterFoodVariant[];
} {
  const catMap = new Map<string, MasterFoodCategory>();
  for (const c of MASTER_INDIA_FOOD_SEED.categories) catMap.set(c.id, c);
  for (const c of params.firestoreCategories) catMap.set(c.id, c);

  const prodMap = new Map<string, MasterFoodProduct>();
  for (const p of MASTER_INDIA_FOOD_SEED.products) prodMap.set(p.id, p);
  for (const p of params.firestoreProducts) prodMap.set(p.id, p);

  const varMap = new Map<string, MasterFoodVariant>();
  for (const v of MASTER_INDIA_FOOD_SEED.variants) varMap.set(v.id, v);
  for (const v of params.firestoreVariants) varMap.set(v.id, v);

  const categories = Array.from(catMap.values())
    .filter((c) => c.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const products = Array.from(prodMap.values())
    .filter((p) => p.isActive)
    .sort((a, b) => a.name.localeCompare(b.name));

  const variants = Array.from(varMap.values())
    .filter((v) => v.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return { categories, products, variants };
}

export function filterMasterFoodProducts(params: {
  products: MasterFoodProduct[];
  searchQuery: string;
  categoryId: string;
  dietaryFilter: 'all' | DietaryType;
  popularOnly?: boolean;
}): MasterFoodProduct[] {
  const q = params.searchQuery.trim().toLowerCase();
  return params.products.filter((prod) => {
    if (params.categoryId !== 'All' && prod.categoryId !== params.categoryId) return false;
    if (params.dietaryFilter !== 'all' && prod.dietary !== params.dietaryFilter) return false;
    if (params.popularOnly && !prod.isPopular) return false;
    if (!q) return true;
    return (
      prod.name.toLowerCase().includes(q) ||
      prod.categoryName.toLowerCase().includes(q) ||
      prod.description.toLowerCase().includes(q)
    );
  });
}

export function computeFoodImageAssetStats(products: MasterFoodProduct[]): {
  total: number;
  distinctUrls: number;
  verifiedUnique: number;
  categoryPreview: number;
  requiresApprovedAsset: number;
} {
  const urlSet = new Set<string>();
  let verifiedUnique = 0;
  let categoryPreview = 0;
  let requiresApprovedAsset = 0;

  for (const p of products) {
    if (p.imageUrl) urlSet.add(p.imageUrl);
    if (p.imageVerificationStatus === 'verified_unique') {
      verifiedUnique += 1;
    } else if (p.imageVerificationStatus === 'requires_approved_asset') {
      requiresApprovedAsset += 1;
    } else {
      categoryPreview += 1;
    }
  }

  return {
    total: products.length,
    distinctUrls: urlSet.size,
    verifiedUnique,
    categoryPreview,
    requiresApprovedAsset,
  };
}

export function buildRestaurantFoodActivationPlan(params: {
  restaurantId: string;
  actorUid: string;
  actorName: string;
  actorRole: 'owner' | 'admin';
  input: FoodItemActivationInput;
}): BuiltActivationOutput {
  const { restaurantId, actorUid, actorName, actorRole, input } = params;
  const { masterProduct } = input;
  const now = Date.now();
  const menuItemId = slugifyFoodMenuItemId(input.menuItemId || masterProduct.id);
  const restaurantMenuDocId = buildRestaurantFoodDocId(restaurantId, menuItemId);
  const stockDocId = restaurantMenuDocId;

  const variantRecords: RestaurantItemVariantRecord[] = [];
  const mirroredVariants: MenuVariant[] = [];

  (input.variants || []).forEach((v, idx) => {
    const cleanPrice = Math.max(1, Math.round(Number(v.sellingPrice) || input.sellingPrice || 1));
    const cleanQty = Math.max(0, Math.round(Number(v.stockQty) || 0));
    const cleanThreshold = Math.max(0, Math.round(Number(v.lowStockThreshold) || 4));
    const vStatus = deriveFoodStockStatus(cleanQty, cleanThreshold, v.isAvailable === false);
    const vKey = v.masterVariantId || v.label || `var-${idx + 1}`;
    const vId = buildRestaurantVariantDocId(restaurantId, menuItemId, vKey);

    variantRecords.push({
      id: vId,
      restaurantId,
      menuItemId,
      masterVariantId: v.masterVariantId ?? null,
      label: v.label.trim() || `Size ${idx + 1}`,
      sellingPrice: cleanPrice,
      stockQty: cleanQty,
      lowStockThreshold: cleanThreshold,
      stockStatus: vStatus,
      isAvailable: vStatus !== 'out_of_stock',
      isActive: true,
      sortOrder: idx + 1,
      createdAt: now,
      updatedAt: now,
    });

    mirroredVariants.push({
      id: vId,
      label: v.label.trim() || `Size ${idx + 1}`,
      price: cleanPrice,
      stockQty: cleanQty,
    });
  });

  const hasVariants = variantRecords.length > 0;
  const totalStockQty = hasVariants
    ? variantRecords.reduce((sum, vr) => sum + vr.stockQty, 0)
    : Math.max(0, Math.round(Number(input.stockQty) || 0));
  const effectiveLowThreshold = Math.max(0, Math.round(Number(input.lowStockThreshold) || 4));
  const effectiveSellingPrice = hasVariants
    ? Math.min(...variantRecords.map((vr) => vr.sellingPrice))
    : Math.max(1, Math.round(Number(input.sellingPrice) || masterProduct.suggestedPrice || 1));
  const stockStatus = deriveFoodStockStatus(totalStockQty, effectiveLowThreshold, !input.isActive);
  const isAvailable = input.isActive && totalStockQty > 0;

  const menuItemRecord: RestaurantMenuItemRecord = {
    id: restaurantMenuDocId,
    restaurantId,
    menuItemId,
    masterProductId: masterProduct.id,
    name: masterProduct.name.slice(0, 120),
    category: masterProduct.categoryName.slice(0, 60),
    categoryId: masterProduct.categoryId,
    description: masterProduct.description.slice(0, 400),
    dietary: masterProduct.dietary,
    sellingPrice: effectiveSellingPrice,
    prepTimeMinutes: Math.max(1, Number(masterProduct.prepTimeMinutes) || 10),
    imageUrl: masterProduct.imageUrl || '',
    hasVariants,
    variants: mirroredVariants,
    stockQty: totalStockQty,
    lowStockThreshold: effectiveLowThreshold,
    stockStatus,
    isAvailable,
    isActive: input.isActive,
    officialProductName: masterProduct.officialProductName ?? masterProduct.name,
    primaryImageUrl: masterProduct.primaryImageUrl ?? masterProduct.imageUrl ?? '',
    secondaryImageUrl: masterProduct.secondaryImageUrl ?? '',
    officialLogoUrl: masterProduct.officialLogoUrl ?? '',
    imageSource: masterProduct.imageSource ?? 'vendorease_category_preview',
    imageLicenseStatus: masterProduct.imageLicenseStatus ?? 'category_reference',
    imageVerificationStatus: masterProduct.imageVerificationStatus ?? 'category_preview',
    imageAltText: masterProduct.imageAltText ?? masterProduct.name,
    imageUpdatedAt: masterProduct.imageUpdatedAt ?? now,
    createdByUid: actorUid,
    createdAt: now,
    updatedAt: now,
  };

  const stockRecord: RestaurantStockRecord = {
    id: stockDocId,
    restaurantId,
    menuItemId,
    itemName: menuItemRecord.name,
    category: menuItemRecord.category,
    stockQty: totalStockQty,
    lowStockThreshold: effectiveLowThreshold,
    stockStatus,
    isAvailable,
    isActive: input.isActive,
    lastUpdatedByUid: actorUid,
    lastUpdatedByName: actorName.slice(0, 120),
    lastUpdatedByRole: actorRole,
    updatedAt: now,
  };

  return {
    restaurantMenuDocId,
    stockDocId,
    menuItemId,
    menuItemRecord,
    variantRecords,
    stockRecord,
    mirroredVariants,
    effectiveSellingPrice,
    totalStockQty,
    stockStatus,
    isAvailable,
  };
}

export function buildArchiveSnapshotRecord(
  params: Omit<ArchivedMenuItemRecord, 'id'>
): ArchivedMenuItemRecord {
  const safeId = `arch-${params.restaurantId}-${params.menuItemId}-${params.archivedAt}`.slice(0, 160);
  const record: ArchivedMenuItemRecord = {
    id: safeId,
    restaurantId: params.restaurantId,
    menuItemId: params.menuItemId,
    masterProductId: params.masterProductId ?? null,
    name: params.name.slice(0, 120),
    category: params.category.slice(0, 60),
    categoryId: params.categoryId || 'cat-custom',
    description: (params.description || '').slice(0, 400),
    dietary: params.dietary === 'non_veg' ? 'non_veg' : 'veg',
    sellingPrice: Math.max(1, Number(params.sellingPrice) || 1),
    prepTimeMinutes: Math.max(1, Number(params.prepTimeMinutes) || 10),
    imageUrl: params.imageUrl || '',
    hasVariants: Boolean(params.hasVariants),
    variants: Array.isArray(params.variants) ? params.variants : [],
    stockQty: Math.max(0, Number(params.stockQty) || 0),
    lowStockThreshold: Math.max(0, Number(params.lowStockThreshold) || 4),
    archiveReason: (params.archiveReason || 'Archived by owner').slice(0, 240),
    archivedByUid: params.archivedByUid,
    archivedByName: (params.archivedByName || 'Owner').slice(0, 120),
    archivedAt: params.archivedAt || Date.now(),
    originalCreatedAt: params.originalCreatedAt || Date.now(),
    imageSource: params.imageSource ?? 'vendorease_category_preview',
    imageLicenseStatus: params.imageLicenseStatus ?? 'category_reference',
    imageVerificationStatus: params.imageVerificationStatus ?? 'category_preview',
    imageAltText: params.imageAltText ?? params.name,
  };
  return record;
}

export function buildRestoreFromArchivePlan(params: {
  archived: ArchivedMenuItemRecord;
  actorUid: string;
  actorName: string;
  actorRole: 'owner' | 'admin';
}): BuiltActivationOutput {
  const { archived, actorUid, actorName, actorRole } = params;
  const now = Date.now();
  const restaurantMenuDocId = buildRestaurantFoodDocId(archived.restaurantId, archived.menuItemId);
  const stockDocId = restaurantMenuDocId;

  const variantRecords: RestaurantItemVariantRecord[] = [];
  const mirroredVariants: MenuVariant[] = [];

  (archived.variants || []).forEach((v, idx) => {
    const cleanQty = Math.max(0, Number(v.stockQty) || 0);
    const cleanThreshold = Math.max(0, Number(archived.lowStockThreshold) || 4);
    const vStatus = deriveFoodStockStatus(cleanQty, cleanThreshold);
    const vId = v.id || buildRestaurantVariantDocId(archived.restaurantId, archived.menuItemId, v.label || `var-${idx + 1}`);

    variantRecords.push({
      id: vId,
      restaurantId: archived.restaurantId,
      menuItemId: archived.menuItemId,
      masterVariantId: null,
      label: v.label,
      sellingPrice: Math.max(1, Number(v.price) || archived.sellingPrice || 1),
      stockQty: cleanQty,
      lowStockThreshold: cleanThreshold,
      stockStatus: vStatus,
      isAvailable: vStatus !== 'out_of_stock',
      isActive: true,
      sortOrder: idx + 1,
      createdAt: now,
      updatedAt: now,
    });

    mirroredVariants.push({
      id: vId,
      label: v.label,
      price: Math.max(1, Number(v.price) || archived.sellingPrice || 1),
      stockQty: cleanQty,
    });
  });

  const hasVariants = variantRecords.length > 0;
  const totalStockQty = hasVariants
    ? variantRecords.reduce((sum, vr) => sum + vr.stockQty, 0)
    : Math.max(0, Number(archived.stockQty) || 0);
  const lowThreshold = Math.max(0, Number(archived.lowStockThreshold) || 4);
  const stockStatus = deriveFoodStockStatus(totalStockQty, lowThreshold);
  const isAvailable = totalStockQty > 0;
  const effectiveSellingPrice = hasVariants
    ? Math.min(...variantRecords.map((vr) => vr.sellingPrice))
    : Math.max(1, Number(archived.sellingPrice) || 1);

  const menuItemRecord: RestaurantMenuItemRecord = {
    id: restaurantMenuDocId,
    restaurantId: archived.restaurantId,
    menuItemId: archived.menuItemId,
    masterProductId: archived.masterProductId ?? null,
    name: archived.name,
    category: archived.category,
    categoryId: archived.categoryId,
    description: archived.description,
    dietary: archived.dietary,
    sellingPrice: effectiveSellingPrice,
    prepTimeMinutes: archived.prepTimeMinutes,
    imageUrl: archived.imageUrl,
    hasVariants,
    variants: mirroredVariants,
    stockQty: totalStockQty,
    lowStockThreshold: lowThreshold,
    stockStatus,
    isAvailable,
    isActive: true,
    imageSource: archived.imageSource ?? 'vendorease_category_preview',
    imageLicenseStatus: archived.imageLicenseStatus ?? 'category_reference',
    imageVerificationStatus: archived.imageVerificationStatus ?? 'category_preview',
    imageAltText: archived.imageAltText ?? archived.name,
    imageUpdatedAt: now,
    createdByUid: actorUid,
    createdAt: archived.originalCreatedAt || now,
    updatedAt: now,
  };

  const stockRecord: RestaurantStockRecord = {
    id: stockDocId,
    restaurantId: archived.restaurantId,
    menuItemId: archived.menuItemId,
    itemName: archived.name,
    category: archived.category,
    stockQty: totalStockQty,
    lowStockThreshold: lowThreshold,
    stockStatus,
    isAvailable,
    isActive: true,
    lastUpdatedByUid: actorUid,
    lastUpdatedByName: actorName.slice(0, 120),
    lastUpdatedByRole: actorRole,
    updatedAt: now,
  };

  return {
    restaurantMenuDocId,
    stockDocId,
    menuItemId: archived.menuItemId,
    menuItemRecord,
    variantRecords,
    stockRecord,
    mirroredVariants,
    effectiveSellingPrice,
    totalStockQty,
    stockStatus,
    isAvailable,
  };
}

export function buildItemDeletionAuditEntry(params: {
  auditId: string;
  restaurantId: string;
  menuItemId: string;
  itemName: string;
  category: string;
  action: ItemLifecycleAuditAction;
  actorUid: string;
  actorName: string;
  actorRole: 'owner' | 'admin';
  reason: string;
  hasHistoricalOrders: boolean;
  createdAt: number;
}): ItemDeletionAuditLog {
  return {
    id: params.auditId,
    restaurantId: params.restaurantId,
    menuItemId: params.menuItemId,
    itemName: params.itemName.slice(0, 120),
    category: params.category.slice(0, 60),
    action: params.action,
    actorUid: params.actorUid,
    actorName: (params.actorName || 'Owner').slice(0, 120),
    actorRole: params.actorRole,
    reason: (params.reason || 'Lifecycle update').slice(0, 260),
    hasHistoricalOrders: Boolean(params.hasHistoricalOrders),
    historicalOrdersPreserved: true,
    createdAt: params.createdAt || Date.now(),
  };
}

export function computeFoodStockUpdate(params: {
  currentQty: number;
  lowStockThreshold: number;
  nextQty: number;
  explicitStatus?: StockStatus;
}): {
  newQty: number;
  stockStatus: StockStatus;
  isAvailable: boolean;
} {
  const newQty =
    params.explicitStatus === 'out_of_stock'
      ? 0
      : Math.max(0, Math.round(Number(params.nextQty) || 0));

  const stockStatus: StockStatus =
    params.explicitStatus && (newQty === 0 ? params.explicitStatus === 'out_of_stock' : true)
      ? params.explicitStatus
      : deriveFoodStockStatus(newQty, params.lowStockThreshold);

  const resolvedStatus: StockStatus =
    newQty <= 0 ? 'out_of_stock' : stockStatus === 'out_of_stock' ? 'in_stock' : stockStatus;

  return {
    newQty,
    stockStatus: resolvedStatus,
    isAvailable: resolvedStatus !== 'out_of_stock' && newQty > 0,
  };
}
