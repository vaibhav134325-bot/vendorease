import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  BEVERAGE_CATEGORIES,
  MASTER_INDIA_BEVERAGE_SEED,
  buildBeverageStockDeductionUpdate,
  buildRestaurantInventoryDocId,
  detectDuplicateBeverageVariant,
  exportBeverageVariantsToCsv,
  isSafeApprovedLogoUrl,
  parseBeverageCsvImport,
} from '../src/data/indiaBeverageCatalogue';
import {
  buildBrandFallbackMonogram,
  computeManualBeverageStockUpdate,
  evaluateBeverageInventoryDeductionPlan,
  filterSmartCatalogueVariants,
  mergeMasterAndFirestoreCatalogue,
} from '../src/lib/beverageEngine';
import {
  BeverageBrand,
  BeverageProduct,
  BeverageVariant,
  OrderItem,
  RestaurantBeverageInventoryItem,
} from '../src/types/vendorease';

test('Master India Beverage Catalogue covers all 6 categories and verified assets', () => {
  assert.equal(BEVERAGE_CATEGORIES.length, 6);
  const categoriesPresent = new Set(MASTER_INDIA_BEVERAGE_SEED.products.map((p) => p.category));
  for (const cat of BEVERAGE_CATEGORIES) {
    assert.ok(categoriesPresent.has(cat), `Expected category ${cat} in master seed`);
  }

  // Zero invented barcodes/GTINs
  for (const variant of MASTER_INDIA_BEVERAGE_SEED.variants) {
    assert.equal(variant.barcodeGtin, '', `Variant ${variant.id} must not fabricate barcode`);
  }

  // Zero broken asset URLs: any verified_asset logo must exist on disk under public/; unverified brands use brand_fallback with empty URLs
  const publicDir = path.resolve(process.cwd(), 'public');
  for (const brand of MASTER_INDIA_BEVERAGE_SEED.brands) {
    if (brand.logoStatus === 'verified_asset') {
      const diskPath = path.join(publicDir, brand.logoUrl);
      assert.ok(fs.existsSync(diskPath), `Verified logo missing on disk: ${diskPath}`);
    } else {
      assert.equal(brand.logoStatus, 'brand_fallback');
      assert.equal(brand.logoUrl, '', `Fallback brand ${brand.id} must not reference broken URLs`);
    }
  }
  for (const variant of MASTER_INDIA_BEVERAGE_SEED.variants) {
    assert.equal(variant.productImageUrl, '', `Variant ${variant.id} must not reuse generic or missing photos`);
  }
});

test('Searching Coca-Cola returns honest placeholder status and expected India pack variants', () => {
  const brandsById = new Map(MASTER_INDIA_BEVERAGE_SEED.brands.map((b) => [b.id, b]));
  const hits = filterSmartCatalogueVariants({
    variants: MASTER_INDIA_BEVERAGE_SEED.variants,
    brandsById,
    searchQuery: 'Coca-Cola',
  });
  assert.ok(hits.length >= 6);
  const pack500 = hits.find(
    (v) => v.brandName === 'Coca-Cola' && v.packSize === '500 ml'
  );
  assert.ok(pack500, 'Expected Coca-Cola 500 ml PET Bottle');
  assert.equal(pack500.logoUrl, '');
  assert.equal(pack500.logoStatus, 'brand_fallback');
  assert.equal(pack500.productImageUrl, '');
  assert.equal(pack500.category, 'Cold Drinks');
  assert.equal(pack500.containerType, 'PET Bottle');
});

test('Pepsi and Sting Red/Blue use honest fallback emblems with zero broken URLs', () => {
  const brandsById = new Map(MASTER_INDIA_BEVERAGE_SEED.brands.map((b) => [b.id, b]));
  const pepsiHits = filterSmartCatalogueVariants({
    variants: MASTER_INDIA_BEVERAGE_SEED.variants,
    brandsById,
    searchQuery: 'Pepsi',
  });
  assert.ok(pepsiHits.some((v) => v.brandName === 'Pepsi' && v.logoStatus === 'brand_fallback' && v.logoUrl === ''));

  const stingHits = filterSmartCatalogueVariants({
    variants: MASTER_INDIA_BEVERAGE_SEED.variants,
    brandsById,
    searchQuery: 'Sting',
  });
  const stingRed = stingHits.find((v) => v.brandName === 'Sting Red');
  const stingBlue = stingHits.find((v) => v.brandName === 'Sting Blue');
  assert.ok(stingRed && stingBlue, 'Both Sting Red and Sting Blue should exist');
  assert.equal(stingRed.logoStatus, 'brand_fallback');
  assert.equal(stingRed.logoUrl, '');
  assert.equal(stingRed.productImageUrl, '');
  assert.equal(buildBrandFallbackMonogram('Sting Red'), 'SR');
});

test('Setting beverage stock to 0 automatically marks Out of Stock and Unavailable', () => {
  const updated = computeManualBeverageStockUpdate(
    { stockQty: 8, lowStockThreshold: 5, isAvailable: true },
    0
  );
  assert.equal(updated.newQty, 0);
  assert.equal(updated.stockStatus, 'out_of_stock');
  assert.equal(updated.isAvailable, false);

  const sampleInv: RestaurantBeverageInventoryItem = {
    id: 'rest-a__var-coca-cola-500-ml-pet-bottle',
    restaurantId: 'rest-a',
    brandId: 'brand-coca-cola',
    productId: 'prod-coca-cola',
    variantId: 'var-coca-cola-500-ml-pet-bottle',
    brandName: 'Coca-Cola',
    productName: 'Coca-Cola Classic',
    category: 'Cold Drinks',
    packSize: '500 ml',
    containerType: 'PET Bottle',
    barcodeGtin: '',
    description: 'Classic Coca-Cola',
    logoUrl: '/beverage-logos/coca-cola.svg',
    logoStatus: 'verified_asset',
    productImageUrl: '/src/assets/images/dish_artisan_pizza_1797485323437.jpg',
    sellingPrice: 45,
    stockQty: 2,
    lowStockThreshold: 5,
    stockStatus: 'low_stock',
    isAvailable: true,
    isActive: true,
    approvalStatus: 'verified',
    createdAt: 1,
    updatedAt: 1,
  };

  const deduction = buildBeverageStockDeductionUpdate(sampleInv, 2);
  assert.equal(deduction.newQty, 0);
  assert.equal(deduction.stockStatus, 'out_of_stock');
  assert.equal(deduction.isAvailable, false);

  assert.throws(
    () =>
      buildBeverageStockDeductionUpdate(
        { ...sampleInv, stockQty: 0, stockStatus: 'out_of_stock', isAvailable: false },
        1
      ),
    /out of stock/i
  );
});

test('Atomic deduction plan prevents overselling across combined cart/order lines', () => {
  const invId = 'rest-a__var-red-bull-250-ml-can';
  const liveMap: Record<string, RestaurantBeverageInventoryItem> = {
    [invId]: {
      id: invId,
      restaurantId: 'rest-a',
      brandId: 'brand-red-bull',
      productId: 'prod-red-bull',
      variantId: 'var-red-bull-250-ml-can',
      brandName: 'Red Bull',
      productName: 'Red Bull Energy Drink',
      category: 'Energy Drinks',
      packSize: '250 ml',
      containerType: 'Can',
      barcodeGtin: '',
      description: 'Energy drink',
      logoUrl: '/beverage-logos/red-bull.svg',
      logoStatus: 'verified_asset',
      productImageUrl: '',
      sellingPrice: 125,
      stockQty: 3,
      lowStockThreshold: 4,
      stockStatus: 'low_stock',
      isAvailable: true,
      isActive: true,
      approvalStatus: 'verified',
      createdAt: 1,
      updatedAt: 1,
    },
  };

  const oversellItems: OrderItem[] = [
    {
      menuItemId: invId,
      sourceType: 'beverage_inventory',
      beverageInventoryId: invId,
      name: 'Red Bull Energy Drink (250 ml)',
      price: 125,
      quantity: 2,
      prepTimeMinutes: 1,
    },
    {
      menuItemId: invId,
      sourceType: 'beverage_inventory',
      beverageInventoryId: invId,
      name: 'Red Bull Energy Drink (250 ml)',
      price: 125,
      quantity: 2,
      prepTimeMinutes: 1,
    },
  ];

  assert.throws(
    () => evaluateBeverageInventoryDeductionPlan(liveMap, oversellItems, { requireAvailable: true }),
    /only 3 unit/i
  );

  const validPlans = evaluateBeverageInventoryDeductionPlan(
    liveMap,
    [{ ...oversellItems[0], quantity: 3 }],
    { requireAvailable: true }
  );
  assert.equal(validPlans.length, 1);
  assert.equal(validPlans[0].newQty, 0);
  assert.equal(validPlans[0].newStatus, 'out_of_stock');
  assert.equal(validPlans[0].newIsAvailable, false);
});

test('Multi-restaurant isolation keeps custom_pending drinks private and scopes inventory IDs', () => {
  assert.equal(
    buildRestaurantInventoryDocId('rest-a', 'var-1'),
    'rest-a__var-1'
  );
  assert.notEqual(
    buildRestaurantInventoryDocId('rest-a', 'var-1'),
    buildRestaurantInventoryDocId('rest-b', 'var-1')
  );

  const customBrandB: BeverageBrand = {
    id: 'cbrand-b-1',
    name: 'Local Craft Cola B',
    normalizedName: 'local-craft-cola-b',
    primaryCategory: 'Cold Drinks',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    brandAccentHex: '#101B2D',
    approvalStatus: 'custom_pending',
    ownerRestaurantId: 'rest-b',
    isActive: true,
    catalogueVersion: 1,
    createdAt: 1,
    updatedAt: 1,
  };
  const customProductB: BeverageProduct = {
    id: 'cprod-b-1',
    brandId: 'cbrand-b-1',
    brandName: 'Local Craft Cola B',
    name: 'Masala Cola B',
    normalizedKey: 'local-craft-cola-b__masala-cola-b',
    category: 'Cold Drinks',
    description: 'House soda',
    dietary: 'veg',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    productImageUrl: '',
    approvalStatus: 'custom_pending',
    ownerRestaurantId: 'rest-b',
    isActive: true,
    catalogueVersion: 1,
    createdAt: 1,
    updatedAt: 1,
  };
  const customVariantB: BeverageVariant = {
    id: 'cvar-b-1',
    brandId: 'cbrand-b-1',
    productId: 'cprod-b-1',
    brandName: 'Local Craft Cola B',
    productName: 'Masala Cola B',
    category: 'Cold Drinks',
    packSize: '250 ml',
    normalizedPackKey: 'local-craft-cola-b__masala-cola-b__250-ml-glass-bottle',
    containerType: 'Glass Bottle',
    barcodeGtin: '',
    description: 'House soda',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    productImageUrl: '',
    approvalStatus: 'custom_pending',
    ownerRestaurantId: 'rest-b',
    isActive: true,
    catalogueVersion: 1,
    createdAt: 1,
    updatedAt: 1,
  };

  const viewForRestA = mergeMasterAndFirestoreCatalogue({
    firestoreBrands: [customBrandB],
    firestoreProducts: [customProductB],
    firestoreVariants: [customVariantB],
    activeRestaurantId: 'rest-a',
  });
  assert.equal(viewForRestA.variants.some((v) => v.id === 'cvar-b-1'), false);

  const viewForRestB = mergeMasterAndFirestoreCatalogue({
    firestoreBrands: [customBrandB],
    firestoreProducts: [customProductB],
    firestoreVariants: [customVariantB],
    activeRestaurantId: 'rest-b',
  });
  assert.equal(viewForRestB.variants.some((v) => v.id === 'cvar-b-1'), true);
});

test('Duplicate variant detection and CSV round-trip validation work accurately', () => {
  assert.equal(
    detectDuplicateBeverageVariant(
      MASTER_INDIA_BEVERAGE_SEED.variants,
      'Coca-Cola',
      'Coca-Cola Original Taste',
      '500 ml',
      'PET Bottle'
    ),
    true
  );
  assert.equal(
    detectDuplicateBeverageVariant(
      MASTER_INDIA_BEVERAGE_SEED.variants,
      'Lahori Zeera',
      'Lahori Zeera Masala Soda',
      '160 ml',
      'PET Bottle'
    ),
    false
  );

  const csvOut = exportBeverageVariantsToCsv(MASTER_INDIA_BEVERAGE_SEED.variants.slice(0, 3));
  const parsedMaster = parseBeverageCsvImport(csvOut);
  assert.equal(parsedMaster.errors.length, 0);
  assert.equal(parsedMaster.validRows.length, 3);

  const badCsv = [
    'brandName,productName,category,packSize,containerType,barcodeGtin,logoUrl,description',
    'Lahori Zeera,Lahori Zeera Soda,Cold Drinks,160 ml,PET Bottle,8901234567890,,Tangy masala jeera',
    'Bad Drink,Bad Drink,Cold Drinks,250 ml,Can,ABC123,,Invalid barcode',
    'Unsafe Logo,Unsafe Drink,Cold Drinks,250 ml,Can,,javascript:alert(1),Unsafe scheme',
  ].join('\n');
  const parsedBad = parseBeverageCsvImport(badCsv);
  assert.equal(parsedBad.validRows.length, 1);
  assert.equal(parsedBad.errors.length, 2);
  assert.equal(isSafeApprovedLogoUrl('javascript:alert(1)'), false);
  assert.equal(isSafeApprovedLogoUrl('/beverage-logos/coca-cola.svg'), true);
});
