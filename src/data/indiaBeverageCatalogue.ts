import {
  BeverageBrand,
  BeverageCategory,
  BeverageContainerType,
  BeverageLogoStatus,
  BeverageProduct,
  BeverageStockReason,
  BeverageVariant,
  RestaurantBeverageInventoryItem,
  StockStatus,
} from '../types/vendorease';

export const BEVERAGE_CATALOGUE_VERSION = 1;

export const BEVERAGE_CATEGORIES: BeverageCategory[] = [
  'Cold Drinks',
  'Energy Drinks',
  'Fruit Juices',
  'Water & Soda',
  'Sports & Electrolytes',
  'Iced Tea & Mixers',
];

export const CATEGORY_DEFAULT_PHOTO: Record<BeverageCategory, string> = {
  'Cold Drinks': '',
  'Energy Drinks': '',
  'Fruit Juices': '',
  'Water & Soda': '',
  'Sports & Electrolytes': '',
  'Iced Tea & Mixers': '',
};

export const COMMON_PACK_SIZE_FILTERS: string[] = [
  '160 ml',
  '200 ml',
  '250 ml',
  '300 ml',
  '330 ml',
  '350 ml',
  '500 ml',
  '600 ml',
  '750 ml',
  '1 L',
  '1.25 L',
  '2 L',
];

export function normalizeCatalogKey(input: string): string {
  return input
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function deriveBeverageStockStatus(
  stockQty: number,
  lowStockThreshold: number,
  explicitOutOfStock = false
): StockStatus {
  if (explicitOutOfStock || stockQty <= 0) return 'out_of_stock';
  if (stockQty <= Math.max(1, lowStockThreshold)) return 'low_stock';
  return 'in_stock';
}

interface PackSpec {
  size: string;
  container: BeverageContainerType;
}

interface SeedEntry {
  slug: string;
  brand: string;
  product: string;
  category: BeverageCategory;
  accent: string;
  logoUrl: string;
  logoStatus: BeverageLogoStatus;
  productImageUrl?: string;
  isPopular?: boolean;
  description: string;
  packs: PackSpec[];
}

const RAW_INDIA_BEVERAGE_SEEDS: SeedEntry[] = [
  // ================= A. COLD DRINKS / CARBONATED SOFT DRINKS =================
  {
    slug: 'coca-cola',
    brand: 'Coca-Cola',
    product: 'Coca-Cola Original Taste',
    category: 'Cold Drinks',
    accent: '#DC2626',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Classic sparkling cola served chilled in bottle or can formats.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '300 ml', container: 'Can' },
      { size: '500 ml', container: 'PET Bottle' },
      { size: '750 ml', container: 'PET Bottle' },
      { size: '1.25 L', container: 'PET Bottle' },
      { size: '2 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'coca-cola-zero-sugar',
    brand: 'Coca-Cola Zero Sugar',
    product: 'Coca-Cola Zero Sugar',
    category: 'Cold Drinks',
    accent: '#18181B',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Zero-calorie, zero-sugar crisp cola option.',
    packs: [
      { size: '300 ml', container: 'Can' },
      { size: '500 ml', container: 'PET Bottle' },
      { size: '750 ml', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'diet-coke',
    brand: 'Diet Coke',
    product: 'Diet Coke',
    category: 'Cold Drinks',
    accent: '#64748B',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Light, crisp sugar-free cola beverage in chilled cans.',
    packs: [{ size: '300 ml', container: 'Can' }],
  },
  {
    slug: 'pepsi',
    brand: 'Pepsi',
    product: 'Pepsi Cola',
    category: 'Cold Drinks',
    accent: '#1D4ED8',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Refreshing bold-fizz cola available across single and sharing packs.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '330 ml', container: 'Can' },
      { size: '500 ml', container: 'PET Bottle' },
      { size: '750 ml', container: 'PET Bottle' },
      { size: '1.25 L', container: 'PET Bottle' },
      { size: '2 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'pepsi-black',
    brand: 'Pepsi Black',
    product: 'Pepsi Black Zero Sugar',
    category: 'Cold Drinks',
    accent: '#0F172A',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Maximum taste zero-calorie cola in slim cans and bottles.',
    packs: [
      { size: '250 ml', container: 'Can' },
      { size: '500 ml', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'thums-up',
    brand: 'Thums Up',
    product: 'Thums Up Strong Cola',
    category: 'Cold Drinks',
    accent: '#B91C1C',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'India’s signature strong, fizzy toofani cola.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '300 ml', container: 'Can' },
      { size: '500 ml', container: 'PET Bottle' },
      { size: '750 ml', container: 'PET Bottle' },
      { size: '1.25 L', container: 'PET Bottle' },
      { size: '2 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'thums-up-charged',
    brand: 'Thums Up Charged',
    product: 'Thums Up Charged No Sugar / Berry',
    category: 'Cold Drinks',
    accent: '#991B1B',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Extra-caffeinated bold cola extension under Thums Up.',
    packs: [
      { size: '250 ml', container: 'Can' },
      { size: '500 ml', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'thums-up-xforce',
    brand: 'Thums Up XForce',
    product: 'Thums Up XForce',
    category: 'Cold Drinks',
    accent: '#7F1D1D',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Zero-sugar high-fizz cola variant designed for crisp bite.',
    packs: [
      { size: '300 ml', container: 'Can' },
      { size: '500 ml', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'sprite',
    brand: 'Sprite',
    product: 'Sprite Lemon-Lime',
    category: 'Cold Drinks',
    accent: '#15803D',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Crisp, caffeine-free lemon-lime refresher.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '300 ml', container: 'Can' },
      { size: '500 ml', container: 'PET Bottle' },
      { size: '750 ml', container: 'PET Bottle' },
      { size: '1.25 L', container: 'PET Bottle' },
      { size: '2 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'sprite-zero-sugar',
    brand: 'Sprite Zero Sugar',
    product: 'Sprite Zero Sugar',
    category: 'Cold Drinks',
    accent: '#166534',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Zero-sugar crisp lemon-lime sparkling drink.',
    packs: [{ size: '300 ml', container: 'Can' }],
  },
  {
    slug: 'fanta',
    brand: 'Fanta',
    product: 'Fanta Orange',
    category: 'Cold Drinks',
    accent: '#EA580C',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Bright, bubbly orange-flavoured sparkling soft drink.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '300 ml', container: 'Can' },
      { size: '500 ml', container: 'PET Bottle' },
      { size: '750 ml', container: 'PET Bottle' },
      { size: '1.25 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'limca',
    brand: 'Limca',
    product: 'Limca Lime & Lemoni',
    category: 'Cold Drinks',
    accent: '#65A30D',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Sharp lime-n-lemony fizzy thirst quencher.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '300 ml', container: 'Can' },
      { size: '500 ml', container: 'PET Bottle' },
      { size: '750 ml', container: 'PET Bottle' },
      { size: '2 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'limca-bluecharge',
    brand: 'Limca BlueCharge',
    product: 'Limca Sportz / BlueCharge Lemon',
    category: 'Cold Drinks',
    accent: '#0284C7',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Refreshing chilled lemon fizz variant with added electrolytes.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '500 ml', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'mountain-dew',
    brand: 'Mountain Dew',
    product: 'Mountain Dew Citrus Blast',
    category: 'Cold Drinks',
    accent: '#16A34A',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Bold citrus-flavoured carbonated refresher.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '330 ml', container: 'Can' },
      { size: '500 ml', container: 'PET Bottle' },
      { size: '750 ml', container: 'PET Bottle' },
      { size: '1.25 L', container: 'PET Bottle' },
      { size: '2 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'mirinda',
    brand: 'Mirinda',
    product: 'Mirinda Orange',
    category: 'Cold Drinks',
    accent: '#F97316',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Tangy orange sparkling beverage served ice cold.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '500 ml', container: 'PET Bottle' },
      { size: '750 ml', container: 'PET Bottle' },
      { size: '1.25 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: '7up',
    brand: '7UP',
    product: '7UP Lemon-Lime',
    category: 'Cold Drinks',
    accent: '#059669',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Clean natural lemon-lime bubbly soft drink.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '330 ml', container: 'Can' },
      { size: '500 ml', container: 'PET Bottle' },
      { size: '750 ml', container: 'PET Bottle' },
      { size: '2 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'campa-cola',
    brand: 'Campa Cola',
    product: 'Campa Cola',
    category: 'Cold Drinks',
    accent: '#7C3AED',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Heritage Indian sparkling cola brand.',
    packs: [
      { size: '200 ml', container: 'PET Bottle' },
      { size: '500 ml', container: 'PET Bottle' },
      { size: '1 L', container: 'PET Bottle' },
      { size: '2 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'campa-orange',
    brand: 'Campa Orange',
    product: 'Campa Orange Fizzy',
    category: 'Cold Drinks',
    accent: '#EA580C',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Classic Indian sparkling orange refreshment.',
    packs: [
      { size: '200 ml', container: 'PET Bottle' },
      { size: '500 ml', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'campa-lemon',
    brand: 'Campa Lemon',
    product: 'Campa Lemon Clear Fizz',
    category: 'Cold Drinks',
    accent: '#0D9488',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Zesty Indian clear lemon carbonated drink.',
    packs: [
      { size: '200 ml', container: 'PET Bottle' },
      { size: '500 ml', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'sosyo',
    brand: 'Sosyo',
    product: 'Sosyo Classic Carbonated Blend',
    category: 'Cold Drinks',
    accent: '#991B1B',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Iconic Gujarati non-alcoholic spiced grape-apple fizz.',
    packs: [
      { size: '200 ml', container: 'Glass Bottle' },
      { size: '500 ml', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'bovonto',
    brand: 'Bovonto',
    product: 'Bovonto Grape Soda',
    category: 'Cold Drinks',
    accent: '#6D28D9',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Popular South Indian sparkling dark grape beverage.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '600 ml', container: 'PET Bottle' },
      { size: '1.25 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'gold-spot',
    brand: 'Gold Spot',
    product: 'Gold Spot Zingy Orange',
    category: 'Cold Drinks',
    accent: '#D97706',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Classic zingy Indian orange soft drink.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '500 ml', container: 'PET Bottle' },
    ],
  },

  // ================= B. ENERGY DRINKS =================
  {
    slug: 'red-bull',
    brand: 'Red Bull',
    product: 'Red Bull Energy Drink',
    category: 'Energy Drinks',
    accent: '#1E3A8A',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Original carbonated energy drink with taurine and B-vitamins.',
    packs: [
      { size: '250 ml', container: 'Can' },
      { size: '350 ml', container: 'Can' },
    ],
  },
  {
    slug: 'monster-energy',
    brand: 'Monster Energy',
    product: 'Monster Energy Original Green',
    category: 'Energy Drinks',
    accent: '#16A34A',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Signature full-flavour Monster Energy can.',
    packs: [{ size: '350 ml', container: 'Can' }],
  },
  {
    slug: 'monster-ultra',
    brand: 'Monster Ultra',
    product: 'Monster Energy Zero Ultra White',
    category: 'Energy Drinks',
    accent: '#475569',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Zero-sugar crisp citrus Monster Energy White can.',
    packs: [{ size: '350 ml', container: 'Can' }],
  },
  {
    slug: 'monster-pipeline-punch',
    brand: 'Monster Pipeline Punch',
    product: 'Monster Juice Pipeline Punch',
    category: 'Energy Drinks',
    accent: '#DB2777',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Passionfruit, orange, and guava flavoured Monster Energy.',
    packs: [{ size: '350 ml', container: 'Can' }],
  },
  {
    slug: 'sting-red',
    brand: 'Sting Red',
    product: 'Sting Energy Berry Blast (Red)',
    category: 'Energy Drinks',
    accent: '#E11D48',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Strawberry-flavoured carbonated energy drink from PepsiCo.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '250 ml', container: 'Can' },
    ],
  },
  {
    slug: 'sting-blue',
    brand: 'Sting Blue',
    product: 'Sting Energy Gold Rush / Blue Bolt',
    category: 'Energy Drinks',
    accent: '#0284C7',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Refreshing citrus-berry energy drink in blue bottle/can.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '250 ml', container: 'Can' },
    ],
  },
  {
    slug: 'predator-energy',
    brand: 'Predator Energy',
    product: 'Predator Gold Strike Energy',
    category: 'Energy Drinks',
    accent: '#CA8A04',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Smooth fruit-punch carbonated energy beverage.',
    packs: [{ size: '250 ml', container: 'PET Bottle' }],
  },
  {
    slug: 'charged',
    brand: 'Charged',
    product: 'Charged by Thums Up',
    category: 'Energy Drinks',
    accent: '#B91C1C',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Berry-bolt caffeinated refresher crafted for India.',
    packs: [{ size: '250 ml', container: 'PET Bottle' }],
  },
  {
    slug: 'hell-energy',
    brand: 'Hell Energy',
    product: 'Hell Classic Energy Drink',
    category: 'Energy Drinks',
    accent: '#991B1B',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Tutti-frutti carbonated energy drink in chilled aluminium cans.',
    packs: [{ size: '250 ml', container: 'Can' }],
  },
  {
    slug: 'rockstar-energy',
    brand: 'Rockstar Energy',
    product: 'Rockstar Energy Original',
    category: 'Energy Drinks',
    accent: '#D97706',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Caffeinated energy blend with B-vitamins.',
    packs: [{ size: '250 ml', container: 'Can' }],
  },

  // ================= C. FRUIT JUICES & PACKAGED FRUIT DRINKS =================
  {
    slug: 'maaza',
    brand: 'Maaza',
    product: 'Maaza Mango',
    category: 'Fruit Juices',
    accent: '#F59E0B',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Rich Alphonso mango fruit drink beloved across India.',
    packs: [
      { size: '200 ml', container: 'Tetra Pak' },
      { size: '250 ml', container: 'PET Bottle' },
      { size: '600 ml', container: 'PET Bottle' },
      { size: '1.25 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'frooti',
    brand: 'Frooti',
    product: 'Frooti Fresh ’N’ Juicy Mango',
    category: 'Fruit Juices',
    accent: '#EA580C',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Sweet and juicy mango drink in iconic Tetra Pak and PET packs.',
    packs: [
      { size: '160 ml', container: 'Tetra Pak' },
      { size: '250 ml', container: 'PET Bottle' },
      { size: '600 ml', container: 'PET Bottle' },
      { size: '1.25 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'slice',
    brand: 'Slice',
    product: 'Slice Thick Mango',
    category: 'Fruit Juices',
    accent: '#D97706',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Thick, indulgent Alphonso mango nectar beverage.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '600 ml', container: 'PET Bottle' },
      { size: '1.25 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'real',
    brand: 'Real',
    product: 'Real Fruit Power Mixed Fruit',
    category: 'Fruit Juices',
    accent: '#DC2626',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Dabur Real packaged fruit juice blend without added preservatives.',
    packs: [
      { size: '200 ml', container: 'Tetra Pak' },
      { size: '1 L', container: 'Tetra Pak' },
    ],
  },
  {
    slug: 'tropicana',
    brand: 'Tropicana',
    product: 'Tropicana 100% Orange / Mixed Fruit',
    category: 'Fruit Juices',
    accent: '#EA580C',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Smooth fruit juice served in chilled Tetra Paks.',
    packs: [
      { size: '200 ml', container: 'Tetra Pak' },
      { size: '1 L', container: 'Tetra Pak' },
    ],
  },
  {
    slug: 'minute-maid-pulpy-orange',
    brand: 'Minute Maid Pulpy Orange',
    product: 'Minute Maid Pulpy Orange',
    category: 'Fruit Juices',
    accent: '#F97316',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Orange juice drink with real orange pulp.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '1 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'minute-maid-nimbu-fresh',
    brand: 'Minute Maid Nimbu Fresh',
    product: 'Minute Maid Nimbu Fresh',
    category: 'Fruit Juices',
    accent: '#65A30D',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Traditional zesty Indian nimbu pani juice drink.',
    packs: [{ size: '250 ml', container: 'PET Bottle' }],
  },
  {
    slug: 'paper-boat',
    brand: 'Paper Boat',
    product: 'Paper Boat Aamras / Jaljeera / Chilli Guava',
    category: 'Fruit Juices',
    accent: '#0D9488',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Nostalgic Indian ethnic fruit drinks and aamras pouches.',
    packs: [
      { size: '200 ml', container: 'Pouch' },
      { size: '250 ml', container: 'Tetra Pak' },
    ],
  },
  {
    slug: 'b-natural',
    brand: 'B Natural',
    product: 'B Natural Guava / Mango Juice',
    category: 'Fruit Juices',
    accent: '#15803D',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'ITC fruit beverage made from fruit pulp rather than concentrate.',
    packs: [
      { size: '200 ml', container: 'Tetra Pak' },
      { size: '1 L', container: 'Tetra Pak' },
    ],
  },
  {
    slug: 'appy',
    brand: 'Appy',
    product: 'Appy Classic Apple Juice Drink',
    category: 'Fruit Juices',
    accent: '#B91C1C',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Crisp still apple nectar drink.',
    packs: [
      { size: '160 ml', container: 'Tetra Pak' },
      { size: '250 ml', container: 'Tetra Pak' },
    ],
  },
  {
    slug: 'appy-fizz',
    brand: 'Appy Fizz',
    product: 'Appy Fizz Sparkling Apple Drink',
    category: 'Fruit Juices',
    accent: '#991B1B',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Signature sparkling champagne-style apple fruit beverage.',
    packs: [
      { size: '160 ml', container: 'PET Bottle' },
      { size: '250 ml', container: 'Can' },
      { size: '500 ml', container: 'PET Bottle' },
      { size: '1 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'rasna',
    brand: 'Rasna',
    product: 'Rasna Ready-to-Drink Fruit Refreshment',
    category: 'Fruit Juices',
    accent: '#EA580C',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Classic Indian chilled fruit refresher pack.',
    packs: [{ size: '200 ml', container: 'Tetra Pak' }],
  },

  // ================= D. WATER & SODA =================
  {
    slug: 'bisleri',
    brand: 'Bisleri',
    product: 'Bisleri Mineral Packaged Drinking Water',
    category: 'Water & Soda',
    accent: '#059669',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Trusted mineral-balanced packaged drinking water across India.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '500 ml', container: 'PET Bottle' },
      { size: '1 L', container: 'PET Bottle' },
      { size: '2 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'kinley',
    brand: 'Kinley',
    product: 'Kinley Packaged Drinking Water',
    category: 'Water & Soda',
    accent: '#0284C7',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Clean, safety-assured packaged water with added minerals.',
    packs: [
      { size: '500 ml', container: 'PET Bottle' },
      { size: '1 L', container: 'PET Bottle' },
      { size: '2 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'aquafina',
    brand: 'Aquafina',
    product: 'Aquafina Pure Drinking Water',
    category: 'Water & Soda',
    accent: '#1D4ED8',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Purified packaged drinking water from PepsiCo.',
    packs: [
      { size: '500 ml', container: 'PET Bottle' },
      { size: '1 L', container: 'PET Bottle' },
      { size: '2 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'bailley',
    brand: 'Bailley',
    product: 'Bailley Packaged Drinking Water',
    category: 'Water & Soda',
    accent: '#0369A1',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Parle Agro packaged mineral drinking water.',
    packs: [
      { size: '500 ml', container: 'PET Bottle' },
      { size: '1 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'rail-neer',
    brand: 'Rail Neer',
    product: 'Rail Neer Packaged Drinking Water',
    category: 'Water & Soda',
    accent: '#1E40AF',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'IRCTC purified packaged drinking water bottle.',
    packs: [{ size: '1 L', container: 'PET Bottle' }],
  },
  {
    slug: 'vedica',
    brand: 'Vedica',
    product: 'Bisleri Vedica Natural Mountain Water',
    category: 'Water & Soda',
    accent: '#0F766E',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Natural alkaline Himalayan spring water for fine dining tables.',
    packs: [
      { size: '500 ml', container: 'Glass Bottle' },
      { size: '1 L', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'kinley-soda',
    brand: 'Kinley Soda',
    product: 'Kinley Strong Sparkling Soda',
    category: 'Water & Soda',
    accent: '#0369A1',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Extra-punch carbonated club soda for mocktails & diners.',
    packs: [
      { size: '500 ml', container: 'PET Bottle' },
      { size: '750 ml', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'schweppes-soda',
    brand: 'Schweppes Soda',
    product: 'Schweppes Soda Water',
    category: 'Water & Soda',
    accent: '#B45309',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Crisp sparkling water mixer crafted for mocktails & bar service.',
    packs: [{ size: '300 ml', container: 'Can' }],
  },
  {
    slug: 'evervess',
    brand: 'Evervess',
    product: 'Evervess Club Soda',
    category: 'Water & Soda',
    accent: '#334155',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'PepsiCo crisp sparkling club soda.',
    packs: [
      { size: '250 ml', container: 'Can' },
      { size: '750 ml', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'dukes',
    brand: 'Dukes',
    product: 'Dukes Club Soda / Masala Soda',
    category: 'Water & Soda',
    accent: '#0F172A',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Classic crisp Indian soda.',
    packs: [{ size: '500 ml', container: 'PET Bottle' }],
  },

  // ================= E. SPORTS DRINKS & ELECTROLYTES =================
  {
    slug: 'gatorade',
    brand: 'Gatorade',
    product: 'Gatorade Blue Bolt / Lemon / Orange',
    category: 'Sports & Electrolytes',
    accent: '#EA580C',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Scientifically formulated electrolyte hydration sports drink.',
    packs: [{ size: '500 ml', container: 'PET Bottle' }],
  },
  {
    slug: 'powerade',
    brand: 'Powerade',
    product: 'Powerade Mountain Blast Hydration',
    category: 'Sports & Electrolytes',
    accent: '#0284C7',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Electrolyte sports drink enriched with vitamins.',
    packs: [{ size: '500 ml', container: 'PET Bottle' }],
  },
  {
    slug: 'limca-glucocharge',
    brand: 'Limca GlucoCharge',
    product: 'Limca GlucoCharge Glucose & Electrolytes',
    category: 'Sports & Electrolytes',
    accent: '#15803D',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Instant glucose and electrolyte hydration drink with crisp lemon note.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '500 ml', container: 'PET Bottle' },
    ],
  },
  {
    slug: 'electral-hydration',
    brand: 'Electral Hydration Drink',
    product: 'Electral Ready-to-Drink ORS Apple / Orange',
    category: 'Sports & Electrolytes',
    accent: '#D97706',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Ready-to-serve oral rehydration electrolyte drink pack.',
    packs: [{ size: '200 ml', container: 'Tetra Pak' }],
  },

  // ================= F. ICED TEA & OTHER PACKAGED BEVERAGES =================
  {
    slug: 'lipton-ice-tea',
    brand: 'Lipton Ice Tea',
    product: 'Lipton Lemon / Peach Ice Tea',
    category: 'Iced Tea & Mixers',
    accent: '#CA8A04',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Smooth brewed iced tea with natural lemon or peach notes.',
    packs: [
      { size: '250 ml', container: 'PET Bottle' },
      { size: '350 ml', container: 'Can' },
    ],
  },
  {
    slug: 'schweppes-tonic-water',
    brand: 'Schweppes Tonic Water',
    product: 'Schweppes Indian Tonic Water',
    category: 'Iced Tea & Mixers',
    accent: '#B45309',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    isPopular: true,
    description: 'Crisp quinine tonic water mixer.',
    packs: [{ size: '300 ml', container: 'Can' }],
  },
  {
    slug: 'schweppes-ginger-ale',
    brand: 'Schweppes Ginger Ale',
    product: 'Schweppes Dry Ginger Ale',
    category: 'Iced Tea & Mixers',
    accent: '#92400E',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Warming crisp ginger ale sparkling mixer.',
    packs: [{ size: '300 ml', container: 'Can' }],
  },
  {
    slug: 'schweppes-bitter-lemon',
    brand: 'Schweppes Bitter Lemon',
    product: 'Schweppes Bitter Lemon Mixer',
    category: 'Iced Tea & Mixers',
    accent: '#854D0E',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Zesty lemon-peel sparkling mixer.',
    packs: [{ size: '300 ml', container: 'Can' }],
  },
  {
    slug: 'nestea-iced-tea',
    brand: 'Nestea Iced Tea',
    product: 'Nestea Lemon Iced Tea',
    category: 'Iced Tea & Mixers',
    accent: '#15803D',
    logoUrl: '',
    logoStatus: 'brand_fallback',
    description: 'Classic refreshing chilled lemon iced tea.',
    packs: [{ size: '300 ml', container: 'Can' }],
  },
];

export interface MasterBeverageSeedBundle {
  brands: BeverageBrand[];
  products: BeverageProduct[];
  variants: BeverageVariant[];
}

export function buildMasterIndiaBeverageSeed(now = 1735000000000): MasterBeverageSeedBundle {
  const brands: BeverageBrand[] = [];
  const products: BeverageProduct[] = [];
  const variants: BeverageVariant[] = [];

  for (const entry of RAW_INDIA_BEVERAGE_SEEDS) {
    const brandId = `brand-${entry.slug}`;
    const productId = `prod-${entry.slug}`;
    const photoUrl = entry.productImageUrl || CATEGORY_DEFAULT_PHOTO[entry.category];

    brands.push({
      id: brandId,
      name: entry.brand,
      normalizedName: normalizeCatalogKey(entry.brand),
      primaryCategory: entry.category,
      logoUrl: entry.logoUrl,
      logoStatus: entry.logoStatus,
      brandAccentHex: entry.accent,
      approvalStatus: 'verified',
      ownerRestaurantId: null,
      isPopular: Boolean(entry.isPopular),
      isActive: true,
      catalogueVersion: BEVERAGE_CATALOGUE_VERSION,
      createdAt: now,
      updatedAt: now,
    });

    products.push({
      id: productId,
      brandId,
      brandName: entry.brand,
      name: entry.product,
      normalizedKey: `${normalizeCatalogKey(entry.brand)}__${normalizeCatalogKey(entry.product)}`,
      category: entry.category,
      description: entry.description,
      dietary: 'veg',
      logoUrl: entry.logoUrl,
      logoStatus: entry.logoStatus,
      productImageUrl: photoUrl,
      approvalStatus: 'verified',
      ownerRestaurantId: null,
      isActive: true,
      catalogueVersion: BEVERAGE_CATALOGUE_VERSION,
      createdAt: now,
      updatedAt: now,
    });

    for (const pack of entry.packs) {
      const packSlug = normalizeCatalogKey(`${pack.size}-${pack.container}`);
      const variantId = `var-${entry.slug}-${packSlug}`;
      variants.push({
        id: variantId,
        brandId,
        productId,
        brandName: entry.brand,
        productName: entry.product,
        category: entry.category,
        packSize: pack.size,
        normalizedPackKey: `${productId}__${packSlug}`,
        containerType: pack.container,
        barcodeGtin: '',
        description: entry.description,
        logoUrl: entry.logoUrl,
        logoStatus: entry.logoStatus,
        productImageUrl: photoUrl,
        approvalStatus: 'verified',
        ownerRestaurantId: null,
        isActive: true,
        catalogueVersion: BEVERAGE_CATALOGUE_VERSION,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  return { brands, products, variants };
}

export const MASTER_INDIA_BEVERAGE_SEED = buildMasterIndiaBeverageSeed();

export function buildRestaurantInventoryDocId(restaurantId: string, variantId: string): string {
  return `${restaurantId}__${variantId}`;
}

export function detectDuplicateBeverageVariant(
  existingVariants: Pick<BeverageVariant, 'brandName' | 'productName' | 'packSize' | 'containerType' | 'normalizedPackKey'>[],
  brandName: string,
  productName: string,
  packSize: string,
  containerType: BeverageContainerType
): boolean {
  const candidateKey = `${normalizeCatalogKey(brandName)}__${normalizeCatalogKey(productName)}__${normalizeCatalogKey(packSize)}-${normalizeCatalogKey(containerType)}`;
  return existingVariants.some((v) => {
    const existingKey = `${normalizeCatalogKey(v.brandName)}__${normalizeCatalogKey(v.productName)}__${normalizeCatalogKey(v.packSize)}-${normalizeCatalogKey(v.containerType)}`;
    return existingKey === candidateKey || v.normalizedPackKey === candidateKey;
  });
}

export function buildBeverageStockDeductionUpdate(
  item: RestaurantBeverageInventoryItem,
  orderQty: number
): {
  previousQty: number;
  newQty: number;
  stockStatus: StockStatus;
  isAvailable: boolean;
  reason: BeverageStockReason;
} {
  if (!item.isActive) {
    throw new Error(`${item.brandName} ${item.packSize} is currently disabled from menu.`);
  }
  if (!item.isAvailable || item.stockQty <= 0 || item.stockStatus === 'out_of_stock') {
    throw new Error(`${item.brandName} ${item.packSize} is out of stock.`);
  }
  if (item.stockQty < orderQty) {
    throw new Error(
      `Only ${item.stockQty} unit(s) left for ${item.brandName} ${item.packSize} (requested ${orderQty}).`
    );
  }
  const previousQty = item.stockQty;
  const newQty = Math.max(0, previousQty - orderQty);
  const stockStatus = deriveBeverageStockStatus(newQty, item.lowStockThreshold, newQty === 0);
  return {
    previousQty,
    newQty,
    stockStatus,
    isAvailable: newQty > 0,
    reason: 'order_approved_deduction',
  };
}

function escapeCsvCell(val: string | number | boolean): string {
  const raw = String(val ?? '');
  if (/[",\n\r]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function exportBeverageVariantsToCsv(variants: BeverageVariant[]): string {
  const headers = [
    'brandName',
    'productName',
    'category',
    'packSize',
    'containerType',
    'barcodeGtin',
    'logoUrl',
    'logoStatus',
    'description',
    'approvalStatus',
    'catalogueVersion',
  ];
  const rows = [headers.join(',')];
  for (const v of variants) {
    rows.push(
      [
        escapeCsvCell(v.brandName),
        escapeCsvCell(v.productName),
        escapeCsvCell(v.category),
        escapeCsvCell(v.packSize),
        escapeCsvCell(v.containerType),
        escapeCsvCell(v.barcodeGtin || ''),
        escapeCsvCell(v.logoUrl || ''),
        escapeCsvCell(v.logoStatus),
        escapeCsvCell(v.description || ''),
        escapeCsvCell(v.approvalStatus),
        escapeCsvCell(v.catalogueVersion),
      ].join(',')
    );
  }
  return rows.join('\n');
}

export interface ParsedCsvBeverageRow {
  brandName: string;
  productName: string;
  category: BeverageCategory;
  packSize: string;
  containerType: BeverageContainerType;
  barcodeGtin: string;
  logoUrl: string;
  description: string;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function isSafeApprovedLogoUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/beverage-logos/') || trimmed.startsWith('/src/assets/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(trimmed)) {
    return trimmed.length <= 200000;
  }
  return /^https:\/\//i.test(trimmed) && trimmed.length <= 500;
}

export function parseBeverageCsvImport(csvText: string): {
  validRows: ParsedCsvBeverageRow[];
  errors: string[];
} {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return { validRows: [], errors: ['CSV must include a header row and at least one drink row.'] };
  }

  const headerCells = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = (name: string) => headerCells.indexOf(name.toLowerCase());
  const bIdx = idx('brandname');
  const pIdx = idx('productname');
  const cIdx = idx('category');
  const sIdx = idx('packsize');

  if (bIdx === -1 || pIdx === -1 || cIdx === -1 || sIdx === -1) {
    return {
      validRows: [],
      errors: ['CSV header must include brandName, productName, category, packSize.'],
    };
  }

  const ctIdx = idx('containertype');
  const gtinIdx = idx('barcodegtin');
  const logoIdx = idx('logourl');
  const descIdx = idx('description');

  const validCategorySet = new Set<string>(BEVERAGE_CATEGORIES);
  const validContainers = new Set<string>([
    'Can',
    'PET Bottle',
    'Glass Bottle',
    'Tetra Pak',
    'Pouch',
  ]);
  const validRows: ParsedCsvBeverageRow[] = [];
  const errors: string[] = [];

  for (let r = 1; r < lines.length; r += 1) {
    const cols = splitCsvLine(lines[r]);
    const brandName = (cols[bIdx] || '').trim();
    const productName = (cols[pIdx] || '').trim();
    const rawCat = (cols[cIdx] || '').trim();
    const packSize = (cols[sIdx] || '').trim();
    const rawContainer = ctIdx >= 0 ? (cols[ctIdx] || '').trim() : 'PET Bottle';
    const barcodeGtin = gtinIdx >= 0 ? (cols[gtinIdx] || '').trim() : '';
    const logoUrl = logoIdx >= 0 ? (cols[logoIdx] || '').trim() : '';
    const description =
      descIdx >= 0 && cols[descIdx]
        ? cols[descIdx].trim()
        : `${brandName} ${productName} (${packSize})`;

    if (!brandName || !productName || !packSize) {
      errors.push(`Row ${r + 1}: missing brandName, productName, or packSize.`);
      continue;
    }
    if (!validCategorySet.has(rawCat)) {
      errors.push(`Row ${r + 1}: unsupported category "${rawCat}".`);
      continue;
    }
    if (barcodeGtin && !/^\d{8,14}$/.test(barcodeGtin)) {
      errors.push(`Row ${r + 1}: invalid barcode/GTIN "${barcodeGtin}" (must be 8–14 digits or blank).`);
      continue;
    }
    if (!isSafeApprovedLogoUrl(logoUrl)) {
      errors.push(`Row ${r + 1}: rejected unsafe logo URL "${logoUrl}".`);
      continue;
    }

    validRows.push({
      brandName,
      productName,
      category: rawCat as BeverageCategory,
      packSize,
      containerType: (validContainers.has(rawContainer)
        ? rawContainer
        : 'PET Bottle') as BeverageContainerType,
      barcodeGtin,
      logoUrl,
      description: description.slice(0, 400),
    });
  }

  return { validRows, errors };
}
