import {
  CategoryIconName,
  DietaryType,
  ImageLicenseStatus,
  ImageVerificationStatus,
  MasterFoodCategory,
  MasterFoodProduct,
  MasterFoodVariant,
} from '../types/vendorease';

export const FOOD_CATALOGUE_VERSION = 1;

export function normalizeFoodSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

const IMG = {
  sandwich: '/src/assets/images/dish_truffle_mushroom_toast_1797422243519.jpg',
  pizzaMargherita: '/src/assets/images/dish_margherita_pizza_1797617159025.jpg',
  pizzaPaneer: '/src/assets/images/dish_paneer_tikka_pizza_1797617159604.jpg',
  pizzaArtisan: '/src/assets/images/dish_artisan_pizza_1797485323437.jpg',
  pastaWhite: '/src/assets/images/dish_creamy_pasta_1797485324707.jpg',
  pastaRed: '/src/assets/images/dish_red_sauce_pasta_1797617159651.jpg',
  momosSteamed: '/src/assets/images/dish_steamed_momos_1797485325186.jpg',
  momosTandoori: '/src/assets/images/dish_tandoori_momos_1797617159186.jpg',
  chinese: '/src/assets/images/dish_chinese_hakka_noodles_1797531848966.jpg',
  burger: '/src/assets/images/dish_paneer_smash_burger_1797422246128.jpg',
  fries: '/src/assets/images/dish_masala_crisp_fries_1797427728815.jpg',
  butterChicken: '/src/assets/images/dish_butter_chicken_bowl_1797422245137.jpg',
  dalMakhani: '/src/assets/images/dish_dal_makhani_naan_1797617162961.jpg',
  dosa: '/src/assets/images/dish_masala_dosa_1797485323551.jpg',
  maggi: '/src/assets/images/dish_masala_maggi_bowl_1797531848641.jpg',
  gulabJamun: '/src/assets/images/dish_gulab_jamun_rasmalai_1797617158880.jpg',
  tresLeches: '/src/assets/images/dish_saffron_tres_leches_1797427729380.jpg',
  croissant: '/src/assets/images/dish_cardamom_croissant_1797422246297.jpg',
  beverages: '/src/assets/images/dish_cold_drinks_1797485326006.jpg',
} as const;

const SEED_TS = 1734500000000;

export const BEVERAGE_MASTER_CATEGORY: MasterFoodCategory = {
  id: 'cat-food-beverages',
  code: 'L',
  name: 'Beverages',
  group: 'beverage',
  iconName: 'cold_drinks',
  imageUrl: IMG.beverages,
  description: 'Packaged soft drinks, juices, energy drinks, water & cafe beverages.',
  sortOrder: 12,
  isActive: true,
  catalogueVersion: FOOD_CATALOGUE_VERSION,
  createdAt: SEED_TS,
  updatedAt: SEED_TS,
};

interface SeedCategoryDef {
  id: string;
  code: string;
  name: string;
  iconName: CategoryIconName;
  imageUrl: string;
  description: string;
  sortOrder: number;
}

const FOOD_CATEGORIES: SeedCategoryDef[] = [
  { id: 'cat-food-sandwiches', code: 'A', name: 'Sandwiches', iconName: 'sandwich', imageUrl: IMG.sandwich, description: 'Toasted, grilled, club & cafe-style Indian sandwiches.', sortOrder: 1 },
  { id: 'cat-food-pizza', code: 'B', name: 'Pizza', iconName: 'pizza', imageUrl: IMG.pizzaArtisan, description: 'Hand-tossed classic, tandoori & cheese burst pizzas.', sortOrder: 2 },
  { id: 'cat-food-pasta', code: 'C', name: 'Pasta', iconName: 'pasta', imageUrl: IMG.pastaWhite, description: 'Creamy Alfredo, spicy Arrabbiata & pink sauce pasta bowls.', sortOrder: 3 },
  { id: 'cat-food-momos', code: 'D', name: 'Momos', iconName: 'momos', imageUrl: IMG.momosSteamed, description: 'Steamed, fried, tandoori & kurkure Himalayan dumplings.', sortOrder: 4 },
  { id: 'cat-food-chinese', code: 'E', name: 'Chinese', iconName: 'chinese', imageUrl: IMG.chinese, description: 'Indo-Chinese hakka noodles, fried rice & wok starters.', sortOrder: 5 },
  { id: 'cat-food-burgers-wraps', code: 'F', name: 'Burgers & Wraps', iconName: 'burger', imageUrl: IMG.burger, description: 'Crispy burgers, grilled rolls & loaded kathi wraps.', sortOrder: 6 },
  { id: 'cat-food-snacks-starters', code: 'G', name: 'Indian Snacks & Starters', iconName: 'starters', imageUrl: IMG.fries, description: 'Crispy fries, tikkas, chaat & crowd-pleasing starters.', sortOrder: 7 },
  { id: 'cat-food-main-course', code: 'H', name: 'Main Course', iconName: 'main_course', imageUrl: IMG.dalMakhani, description: 'Signature Indian curries, biryanis, breads & thalis.', sortOrder: 8 },
  { id: 'cat-food-south-indian', code: 'I', name: 'South Indian', iconName: 'south_indian', imageUrl: IMG.dosa, description: 'Crisp dosas, fluffy idlis, medu vada & uttapams.', sortOrder: 9 },
  { id: 'cat-food-maggi-quick-bites', code: 'J', name: 'Maggi & Quick Bites', iconName: 'snacks', imageUrl: IMG.maggi, description: 'Hot masala Maggi bowls, puffs, buns & quick comfort bites.', sortOrder: 10 },
  { id: 'cat-food-desserts-bakery', code: 'K', name: 'Desserts & Bakery', iconName: 'desserts', imageUrl: IMG.gulabJamun, description: 'Indian mithai, pastries, brownies, croissants & cakes.', sortOrder: 11 },
];

interface SeedDishDef {
  name: string;
  catId: string;
  dietary: DietaryType;
  price: number;
  prep: number;
  desc: string;
  img: string;
  popular?: boolean;
  unique?: boolean;
  variants?: Array<{ label: string; delta: number }>;
}

const PORTION_HALF_FULL: Array<{ label: string; delta: number }> = [
  { label: 'Half', delta: 0 },
  { label: 'Full', delta: 80 },
];

const PIZZA_SIZES: Array<{ label: string; delta: number }> = [
  { label: 'Regular (7")', delta: 0 },
  { label: 'Medium (10")', delta: 120 },
  { label: 'Large (12")', delta: 240 },
];

const MOMO_PLATES: Array<{ label: string; delta: number }> = [
  { label: 'Half (6 pcs)', delta: 0 },
  { label: 'Full (10 pcs)', delta: 60 },
];

const SANDWICH_PORTIONS: Array<{ label: string; delta: number }> = [
  { label: 'Regular (2 pcs)', delta: 0 },
  { label: 'Jumbo (4 pcs)', delta: 70 },
];

const PASTA_PORTIONS: Array<{ label: string; delta: number }> = [
  { label: 'Regular Bowl', delta: 0 },
  { label: 'Large Bowl', delta: 90 },
];

const BURGER_PORTIONS: Array<{ label: string; delta: number }> = [
  { label: 'Single', delta: 0 },
  { label: 'Combo (Fries + Drink)', delta: 110 },
];

const DISH_DEFS: SeedDishDef[] = [
  // A. Sandwiches (13)
  { name: 'Veg Sandwich', catId: 'cat-food-sandwiches', dietary: 'veg', price: 89, prep: 8, desc: 'Fresh cucumber, tomato, potato & green mint chutney between soft bread.', img: IMG.sandwich, popular: true, variants: SANDWICH_PORTIONS },
  { name: 'Cheese Sandwich', catId: 'cat-food-sandwiches', dietary: 'veg', price: 119, prep: 8, desc: 'Generous cheddar & mozzarella melt seasoned with oregano and black pepper.', img: IMG.sandwich, variants: SANDWICH_PORTIONS },
  { name: 'Grilled Sandwich', catId: 'cat-food-sandwiches', dietary: 'veg', price: 129, prep: 10, desc: 'Crisp butter-toasted sandwich stuffed with spiced veggies and herb chutney.', img: IMG.sandwich, popular: true, variants: SANDWICH_PORTIONS },
  { name: 'Bombay Sandwich', catId: 'cat-food-sandwiches', dietary: 'veg', price: 139, prep: 10, desc: 'Classic Mumbai street-style layered masala potato, beetroot, onion & sev.', img: IMG.sandwich, popular: true, variants: SANDWICH_PORTIONS },
  { name: 'Club Sandwich', catId: 'cat-food-sandwiches', dietary: 'veg', price: 169, prep: 12, desc: 'Triple-decker cafe classic with coleslaw, cheese, veggies & toasted crunch.', img: IMG.sandwich, variants: SANDWICH_PORTIONS },
  { name: 'Paneer Sandwich', catId: 'cat-food-sandwiches', dietary: 'veg', price: 159, prep: 12, desc: 'Marinated cottage cheese cubes tossed with peppers and tangy tikka mayo.', img: IMG.sandwich, variants: SANDWICH_PORTIONS },
  { name: 'Corn Cheese Sandwich', catId: 'cat-food-sandwiches', dietary: 'veg', price: 149, prep: 10, desc: 'Sweet golden corn kernels folded in creamy molten cheese & chilli flakes.', img: IMG.sandwich, variants: SANDWICH_PORTIONS },
  { name: 'Veg Mayo Sandwich', catId: 'cat-food-sandwiches', dietary: 'veg', price: 109, prep: 8, desc: 'Crunchy shredded cabbage, carrot & capsicum bound in velvety garlic mayo.', img: IMG.sandwich, variants: SANDWICH_PORTIONS },
  { name: 'Chicken Sandwich', catId: 'cat-food-sandwiches', dietary: 'non_veg', price: 169, prep: 12, desc: 'Tender shredded roast chicken layered with lettuce, herbs & mustard mayo.', img: IMG.sandwich, variants: SANDWICH_PORTIONS },
  { name: 'Tandoori Chicken Sandwich', catId: 'cat-food-sandwiches', dietary: 'non_veg', price: 189, prep: 14, desc: 'Smoky char-grilled tandoori chicken strips with mint yogurt spread.', img: IMG.sandwich, popular: true, variants: SANDWICH_PORTIONS },
  { name: 'Cheese Chilli Sandwich', catId: 'cat-food-sandwiches', dietary: 'veg', price: 139, prep: 10, desc: 'Fiery green chillies and roasted garlic balanced by gooey melted cheese.', img: IMG.sandwich, variants: SANDWICH_PORTIONS },
  { name: 'Mushroom Sandwich', catId: 'cat-food-sandwiches', dietary: 'veg', price: 159, prep: 12, desc: 'Sautéed button mushrooms, caramelized onions & thyme cream cheese.', img: IMG.sandwich, unique: true, variants: SANDWICH_PORTIONS },
  { name: 'Peri Peri Sandwich', catId: 'cat-food-sandwiches', dietary: 'veg', price: 149, prep: 10, desc: 'Zesty African peri-peri spiced veggies & melted mozzarella grilled crisp.', img: IMG.sandwich, variants: SANDWICH_PORTIONS },

  // B. Pizza (12)
  { name: 'Margherita Pizza', catId: 'cat-food-pizza', dietary: 'veg', price: 199, prep: 16, desc: 'Wood-fired crust with San Marzano tomato sauce, mozzarella & fresh basil.', img: IMG.pizzaMargherita, popular: true, unique: true, variants: PIZZA_SIZES },
  { name: 'Farmhouse Pizza', catId: 'cat-food-pizza', dietary: 'veg', price: 249, prep: 18, desc: 'Loaded with crisp onion, capsicum, grilled mushroom & ripe tomatoes.', img: IMG.pizzaArtisan, popular: true, variants: PIZZA_SIZES },
  { name: 'Veggie Delight Pizza', catId: 'cat-food-pizza', dietary: 'veg', price: 239, prep: 18, desc: 'Golden corn, black olives, bell peppers & jalapenos on cheesy base.', img: IMG.pizzaArtisan, variants: PIZZA_SIZES },
  { name: 'Paneer Tikka Pizza', catId: 'cat-food-pizza', dietary: 'veg', price: 279, prep: 18, desc: 'Smoky tandoori paneer tikka chunks, red paprika, onions & makhani drizzle.', img: IMG.pizzaPaneer, popular: true, unique: true, variants: PIZZA_SIZES },
  { name: 'Cheese Burst Pizza', catId: 'cat-food-pizza', dietary: 'veg', price: 299, prep: 20, desc: 'Indulgent liquid cheese-filled crust topped with double mozzarella.', img: IMG.pizzaArtisan, popular: true, variants: PIZZA_SIZES },
  { name: 'Corn Cheese Pizza', catId: 'cat-food-pizza', dietary: 'veg', price: 219, prep: 16, desc: 'Sweet golden corn kernels blanketed in stretchy melted mozzarella.', img: IMG.pizzaMargherita, variants: PIZZA_SIZES },
  { name: 'Mexican Pizza', catId: 'cat-food-pizza', dietary: 'veg', price: 269, prep: 18, desc: 'Spiced salsa base topped with jalapenos, bell peppers, corn & herbs.', img: IMG.pizzaArtisan, variants: PIZZA_SIZES },
  { name: 'Peri Peri Pizza', catId: 'cat-food-pizza', dietary: 'veg', price: 279, prep: 18, desc: 'Fiery peri-peri glaze with charred veggies, red onions & tangy dip.', img: IMG.pizzaPaneer, variants: PIZZA_SIZES },
  { name: 'BBQ Chicken Pizza', catId: 'cat-food-pizza', dietary: 'non_veg', price: 319, prep: 20, desc: 'Hickory-smoked BBQ chicken strips with caramelized onions & cheddar.', img: IMG.pizzaArtisan, variants: PIZZA_SIZES },
  { name: 'Chicken Tikka Pizza', catId: 'cat-food-pizza', dietary: 'non_veg', price: 329, prep: 20, desc: 'Tandoor-roasted chicken tikka, coriander, green chilli & mint sauce swirl.', img: IMG.pizzaPaneer, popular: true, variants: PIZZA_SIZES },
  { name: 'Pepperoni Pizza', catId: 'cat-food-pizza', dietary: 'non_veg', price: 349, prep: 18, desc: 'Crispy edged pepperoni slices layered over tangy tomato sauce & cheese.', img: IMG.pizzaArtisan, variants: PIZZA_SIZES },
  { name: 'Double Cheese Pizza', catId: 'cat-food-pizza', dietary: 'veg', price: 259, prep: 16, desc: 'Extra-generous blend of aged cheddar & stretchy buffalo mozzarella.', img: IMG.pizzaMargherita, variants: PIZZA_SIZES },

  // C. Pasta (12)
  { name: 'White Sauce Pasta', catId: 'cat-food-pasta', dietary: 'veg', price: 199, prep: 14, desc: 'Penne tossed in silky garlic butter béchamel with broccoli & sweet corn.', img: IMG.pastaWhite, popular: true, unique: true, variants: PASTA_PORTIONS },
  { name: 'Red Sauce Pasta', catId: 'cat-food-pasta', dietary: 'veg', price: 189, prep: 14, desc: 'Slow-simmered tomato basil sauce with garlic, olives & parmesan dusting.', img: IMG.pastaRed, popular: true, unique: true, variants: PASTA_PORTIONS },
  { name: 'Pink Sauce Pasta', catId: 'cat-food-pasta', dietary: 'veg', price: 219, prep: 15, desc: 'Harmonious blend of tangy marinara and rich cream with Italian herbs.', img: IMG.pastaRed, popular: true, variants: PASTA_PORTIONS },
  { name: 'Alfredo Pasta', catId: 'cat-food-pasta', dietary: 'veg', price: 229, prep: 15, desc: 'Classic fettuccine coated in parmesan cream sauce and cracked black pepper.', img: IMG.pastaWhite, variants: PASTA_PORTIONS },
  { name: 'Arrabbiata Pasta', catId: 'cat-food-pasta', dietary: 'veg', price: 199, prep: 14, desc: 'Fiery chilli-garlic tomato sauce tossed with penne and fresh parsley.', img: IMG.pastaRed, variants: PASTA_PORTIONS },
  { name: 'Pesto Pasta', catId: 'cat-food-pasta', dietary: 'veg', price: 239, prep: 15, desc: 'Fresh basil, pine-nut & olive oil pesto finished with toasted cherry tomatoes.', img: IMG.pastaWhite, variants: PASTA_PORTIONS },
  { name: 'Mac & Cheese', catId: 'cat-food-pasta', dietary: 'veg', price: 229, prep: 16, desc: 'Elbow macaroni baked in a rich triple-cheese sauce with crisp herb crust.', img: IMG.pastaWhite, variants: PASTA_PORTIONS },
  { name: 'Tandoori Pasta', catId: 'cat-food-pasta', dietary: 'veg', price: 229, prep: 15, desc: 'Desi fusion penne glazed in smoky spiced tandoori cream masala.', img: IMG.pastaRed, variants: PASTA_PORTIONS },
  { name: 'Mushroom Cream Pasta', catId: 'cat-food-pasta', dietary: 'veg', price: 239, prep: 16, desc: 'Golden sautéed wild mushrooms folded into velvety truffle cream sauce.', img: IMG.pastaWhite, variants: PASTA_PORTIONS },
  { name: 'Chicken Alfredo Pasta', catId: 'cat-food-pasta', dietary: 'non_veg', price: 269, prep: 18, desc: 'Grilled herb chicken breast slices over creamy parmesan Alfredo pasta.', img: IMG.pastaWhite, variants: PASTA_PORTIONS },
  { name: 'Chicken Arrabbiata Pasta', catId: 'cat-food-pasta', dietary: 'non_veg', price: 259, prep: 18, desc: 'Juicy spiced chicken tossed in fiery garlic tomato Arrabbiata sauce.', img: IMG.pastaRed, variants: PASTA_PORTIONS },
  { name: 'Aglio e Olio', catId: 'cat-food-pasta', dietary: 'veg', price: 209, prep: 12, desc: 'Spaghetti glistening in extra-virgin olive oil, golden garlic & chilli flakes.', img: IMG.pastaWhite, variants: PASTA_PORTIONS },

  // D. Momos (12)
  { name: 'Veg Steamed Momos', catId: 'cat-food-momos', dietary: 'veg', price: 99, prep: 10, desc: 'Delicate hand-pleated dumplings filled with crisp cabbage, carrot & ginger.', img: IMG.momosSteamed, popular: true, unique: true, variants: MOMO_PLATES },
  { name: 'Veg Fried Momos', catId: 'cat-food-momos', dietary: 'veg', price: 119, prep: 12, desc: 'Golden crisp fried veg dumplings served with fiery red garlic chutney.', img: IMG.momosSteamed, variants: MOMO_PLATES },
  { name: 'Veg Tandoori Momos', catId: 'cat-food-momos', dietary: 'veg', price: 149, prep: 15, desc: 'Char-grilled smoky dumplings marinated in spiced yogurt masala.', img: IMG.momosTandoori, popular: true, unique: true, variants: MOMO_PLATES },
  { name: 'Veg Kurkure Momos', catId: 'cat-food-momos', dietary: 'veg', price: 159, prep: 14, desc: 'Ultra-crunchy cornflake-coated fried momos with mint mayo dip.', img: IMG.momosTandoori, popular: true, variants: MOMO_PLATES },
  { name: 'Paneer Steamed Momos', catId: 'cat-food-momos', dietary: 'veg', price: 129, prep: 10, desc: 'Soft dumplings stuffed with spiced crumbled paneer & spring onions.', img: IMG.momosSteamed, variants: MOMO_PLATES },
  { name: 'Paneer Fried Momos', catId: 'cat-food-momos', dietary: 'veg', price: 149, prep: 12, desc: 'Crisp paneer momos paired with tangy schezwan tomato dip.', img: IMG.momosSteamed, variants: MOMO_PLATES },
  { name: 'Paneer Tandoori Momos', catId: 'cat-food-momos', dietary: 'veg', price: 169, prep: 15, desc: 'Tandoor-charred paneer dumplings finished with chaat masala & butter.', img: IMG.momosTandoori, variants: MOMO_PLATES },
  { name: 'Chicken Steamed Momos', catId: 'cat-food-momos', dietary: 'non_veg', price: 139, prep: 12, desc: 'Juicy minced chicken & scallion dumplings steamed to perfection.', img: IMG.momosSteamed, popular: true, variants: MOMO_PLATES },
  { name: 'Chicken Fried Momos', catId: 'cat-food-momos', dietary: 'non_veg', price: 159, prep: 12, desc: 'Golden crispy chicken momos served with spicy Himalayan dip.', img: IMG.momosSteamed, variants: MOMO_PLATES },
  { name: 'Chicken Tandoori Momos', catId: 'cat-food-momos', dietary: 'non_veg', price: 189, prep: 16, desc: 'Smoky tandoori-marinated chicken dumplings topped with onion rings.', img: IMG.momosTandoori, popular: true, variants: MOMO_PLATES },
  { name: 'Afghani Malai Momos', catId: 'cat-food-momos', dietary: 'veg', price: 169, prep: 15, desc: 'Velvety cashew-cream grilled momos dusted with roasted cumin.', img: IMG.momosSteamed, variants: MOMO_PLATES },
  { name: 'Chilli Garlic Momos', catId: 'cat-food-momos', dietary: 'veg', price: 159, prep: 14, desc: 'Wok-tossed dumplings glazed in fiery burnt-garlic schezwan sauce.', img: IMG.momosTandoori, variants: MOMO_PLATES },

  // E. Chinese (12)
  { name: 'Veg Hakka Noodles', catId: 'cat-food-chinese', dietary: 'veg', price: 159, prep: 12, desc: 'Wok-charred noodles tossed with crunchy julienned veggies & soy glaze.', img: IMG.chinese, popular: true, unique: true, variants: PORTION_HALF_FULL },
  { name: 'Schezwan Noodles', catId: 'cat-food-chinese', dietary: 'veg', price: 169, prep: 12, desc: 'Bold fiery schezwan sauce stir-fried with spring onions & noodles.', img: IMG.chinese, popular: true, variants: PORTION_HALF_FULL },
  { name: 'Chilli Garlic Noodles', catId: 'cat-food-chinese', dietary: 'veg', price: 179, prep: 12, desc: 'Smoky noodles infused with crispy roasted garlic & red chillies.', img: IMG.chinese, variants: PORTION_HALF_FULL },
  { name: 'Veg Fried Rice', catId: 'cat-food-chinese', dietary: 'veg', price: 159, prep: 12, desc: 'Fluffy wok-tossed basmati rice with diced carrots, beans & soy.', img: IMG.chinese, variants: PORTION_HALF_FULL },
  { name: 'Schezwan Fried Rice', catId: 'cat-food-chinese', dietary: 'veg', price: 169, prep: 12, desc: 'Spicy Indo-Chinese fried rice coated in house schezwan paste.', img: IMG.chinese, variants: PORTION_HALF_FULL },
  { name: 'Veg Manchurian (Dry)', catId: 'cat-food-chinese', dietary: 'veg', price: 169, prep: 14, desc: 'Crisp vegetable dumplings tossed in tangy soy-ginger garlic sauce.', img: IMG.chinese, popular: true, variants: PORTION_HALF_FULL },
  { name: 'Veg Manchurian (Gravy)', catId: 'cat-food-chinese', dietary: 'veg', price: 179, prep: 14, desc: 'Soft manchurian balls simmered in rich savoury dark soy gravy.', img: IMG.chinese, variants: PORTION_HALF_FULL },
  { name: 'Chilli Paneer (Dry)', catId: 'cat-food-chinese', dietary: 'veg', price: 219, prep: 14, desc: 'Golden paneer cubes tossed with crisp capsicum, onion & green chilli.', img: IMG.chinese, popular: true, variants: PORTION_HALF_FULL },
  { name: 'Honey Chilli Potato', catId: 'cat-food-chinese', dietary: 'veg', price: 169, prep: 12, desc: 'Crispy potato fingers glazed in sweet honey, chilli & toasted sesame.', img: IMG.fries, popular: true, variants: PORTION_HALF_FULL },
  { name: 'Veg Spring Rolls', catId: 'cat-food-chinese', dietary: 'veg', price: 149, prep: 12, desc: 'Crisp golden pastry rolls stuffed with spiced noodles & veggies.', img: IMG.chinese, variants: PORTION_HALF_FULL },
  { name: 'Chicken Hakka Noodles', catId: 'cat-food-chinese', dietary: 'non_veg', price: 199, prep: 14, desc: 'Tender shredded chicken & crunchy veggies wok-tossed with noodles.', img: IMG.chinese, variants: PORTION_HALF_FULL },
  { name: 'Chilli Chicken', catId: 'cat-food-chinese', dietary: 'non_veg', price: 239, prep: 15, desc: 'Crispy battered chicken glazed in fiery soy-garlic chilli sauce.', img: IMG.chinese, popular: true, variants: PORTION_HALF_FULL },

  // F. Burgers & Wraps (12)
  { name: 'Aloo Tikki Burger', catId: 'cat-food-burgers-wraps', dietary: 'veg', price: 79, prep: 8, desc: 'Crispy spiced potato patty, crunchy onion & tangy tomato mayo.', img: IMG.burger, popular: true, variants: BURGER_PORTIONS },
  { name: 'Classic Veg Burger', catId: 'cat-food-burgers-wraps', dietary: 'veg', price: 109, prep: 10, desc: 'Garden vegetable patty with fresh lettuce, tomato & house sauce.', img: IMG.burger, variants: BURGER_PORTIONS },
  { name: 'Cheese Veg Burger', catId: 'cat-food-burgers-wraps', dietary: 'veg', price: 129, prep: 10, desc: 'Golden crispy veg patty topped with double melted cheddar slice.', img: IMG.burger, variants: BURGER_PORTIONS },
  { name: 'Crispy Paneer Burger', catId: 'cat-food-burgers-wraps', dietary: 'veg', price: 169, prep: 12, desc: 'Thick spiced cottage cheese fillet in a toasted brioche bun.', img: IMG.burger, popular: true, unique: true, variants: BURGER_PORTIONS },
  { name: 'Tandoori Paneer Burger', catId: 'cat-food-burgers-wraps', dietary: 'veg', price: 179, prep: 12, desc: 'Smoky tandoori mayo slathered over crisp spiced paneer patty.', img: IMG.burger, variants: BURGER_PORTIONS },
  { name: 'Peri Peri Burger', catId: 'cat-food-burgers-wraps', dietary: 'veg', price: 159, prep: 12, desc: 'Fiery peri-peri dusted patty balanced with cooling herb mayo.', img: IMG.burger, variants: BURGER_PORTIONS },
  { name: 'Classic Chicken Burger', catId: 'cat-food-burgers-wraps', dietary: 'non_veg', price: 169, prep: 12, desc: 'Juicy grilled chicken patty with crisp iceberg & garlic aioli.', img: IMG.burger, variants: BURGER_PORTIONS },
  { name: 'Crispy Chicken Burger', catId: 'cat-food-burgers-wraps', dietary: 'non_veg', price: 189, prep: 14, desc: 'Southern-style crunchy fried chicken thigh with pickles & cheese.', img: IMG.burger, popular: true, variants: BURGER_PORTIONS },
  { name: 'Paneer Tikka Roll', catId: 'cat-food-burgers-wraps', dietary: 'veg', price: 149, prep: 10, desc: 'Flaky paratha wrapped around smoky paneer tikka, onions & mint chutney.', img: IMG.burger, popular: true, variants: BURGER_PORTIONS },
  { name: 'Veg Kathi Roll', catId: 'cat-food-burgers-wraps', dietary: 'veg', price: 119, prep: 10, desc: 'Mixed veggies sautéed in desi masala rolled with tangy chaat dip.', img: IMG.burger, variants: BURGER_PORTIONS },
  { name: 'Chicken Tikka Wrap', catId: 'cat-food-burgers-wraps', dietary: 'non_veg', price: 179, prep: 12, desc: 'Warm tortilla packed with char-grilled chicken tikka & crisp slaw.', img: IMG.burger, variants: BURGER_PORTIONS },
  { name: 'Egg Kathi Roll', catId: 'cat-food-burgers-wraps', dietary: 'non_veg', price: 119, prep: 9, desc: 'Kolkata-style flaky paratha coated with egg, onion & lime juice.', img: IMG.burger, variants: BURGER_PORTIONS },

  // G. Indian Snacks & Starters (12)
  { name: 'Salted French Fries', catId: 'cat-food-snacks-starters', dietary: 'veg', price: 99, prep: 8, desc: 'Golden skin-on crispy potato fries lightly dusted with sea salt.', img: IMG.fries, popular: true, unique: true, variants: PORTION_HALF_FULL },
  { name: 'Peri Peri Fries', catId: 'cat-food-snacks-starters', dietary: 'veg', price: 119, prep: 8, desc: 'Crispy fries tossed generously in zesty African peri-peri seasoning.', img: IMG.fries, popular: true, variants: PORTION_HALF_FULL },
  { name: 'Loaded Cheese Fries', catId: 'cat-food-snacks-starters', dietary: 'veg', price: 149, prep: 10, desc: 'Fries drenched in warm cheddar cheese sauce, jalapenos & herbs.', img: IMG.fries, variants: PORTION_HALF_FULL },
  { name: 'Paneer Tikka', catId: 'cat-food-snacks-starters', dietary: 'veg', price: 249, prep: 18, desc: 'Char-grilled cottage cheese cubes, peppers & onions in spiced yogurt.', img: IMG.fries, popular: true, variants: PORTION_HALF_FULL },
  { name: 'Malai Paneer Tikka', catId: 'cat-food-snacks-starters', dietary: 'veg', price: 269, prep: 18, desc: 'Melt-in-mouth cream & cashew marinated paneer roasted in clay oven.', img: IMG.fries, variants: PORTION_HALF_FULL },
  { name: 'Hara Bhara Kabab', catId: 'cat-food-snacks-starters', dietary: 'veg', price: 189, prep: 14, desc: 'Crisp spinach, green pea & potato patties topped with roasted cashew.', img: IMG.fries, variants: PORTION_HALF_FULL },
  { name: 'Crispy Corn', catId: 'cat-food-snacks-starters', dietary: 'veg', price: 169, prep: 12, desc: 'Crunchy golden fried corn kernels tossed with lime, onion & chaat spice.', img: IMG.fries, popular: true, variants: PORTION_HALF_FULL },
  { name: 'Cheese Garlic Bread', catId: 'cat-food-snacks-starters', dietary: 'veg', price: 139, prep: 10, desc: 'Toasted baguette slices brushed with garlic butter & bubbly mozzarella.', img: IMG.sandwich, variants: PORTION_HALF_FULL },
  { name: 'Chicken Tikka Starter', catId: 'cat-food-snacks-starters', dietary: 'non_veg', price: 279, prep: 18, desc: 'Succulent boneless chicken chunks marinated in fiery red tandoori spice.', img: IMG.butterChicken, popular: true, variants: PORTION_HALF_FULL },
  { name: 'Chicken Malai Tikka', catId: 'cat-food-snacks-starters', dietary: 'non_veg', price: 289, prep: 18, desc: 'Velvety cardamom-cream chicken skewers charred lightly on embers.', img: IMG.butterChicken, variants: PORTION_HALF_FULL },
  { name: 'Samosa Chaat', catId: 'cat-food-snacks-starters', dietary: 'veg', price: 119, prep: 8, desc: 'Crushed crispy samosa topped with chickpea curry, curd & chutneys.', img: IMG.fries, variants: PORTION_HALF_FULL },
  { name: 'Dahi Bhalla', catId: 'cat-food-snacks-starters', dietary: 'veg', price: 109, prep: 6, desc: 'Soft lentil dumplings soaked in chilled sweet yogurt & tamarind glaze.', img: IMG.fries, variants: PORTION_HALF_FULL },

  // H. Main Course (12)
  { name: 'Dal Makhani', catId: 'cat-food-main-course', dietary: 'veg', price: 229, prep: 16, desc: 'Slow-cooked black lentils simmered overnight with butter & fresh cream.', img: IMG.dalMakhani, popular: true, unique: true, variants: PORTION_HALF_FULL },
  { name: 'Dal Tadka', catId: 'cat-food-main-course', dietary: 'veg', price: 179, prep: 14, desc: 'Yellow arhar lentils tempered with ghee, cumin, garlic & dried red chilli.', img: IMG.dalMakhani, variants: PORTION_HALF_FULL },
  { name: 'Paneer Butter Masala', catId: 'cat-food-main-course', dietary: 'veg', price: 249, prep: 16, desc: 'Soft paneer simmered in rich velvety tomato-cashew butter gravy.', img: IMG.dalMakhani, popular: true, variants: PORTION_HALF_FULL },
  { name: 'Kadai Paneer', catId: 'cat-food-main-course', dietary: 'veg', price: 259, prep: 16, desc: 'Cottage cheese tossed with bell peppers & freshly pounded coriander seeds.', img: IMG.dalMakhani, variants: PORTION_HALF_FULL },
  { name: 'Shahi Paneer', catId: 'cat-food-main-course', dietary: 'veg', price: 249, prep: 16, desc: 'Royal aromatic gravy made with cream, cardamom, saffron & almonds.', img: IMG.dalMakhani, variants: PORTION_HALF_FULL },
  { name: 'Mix Veg Curry', catId: 'cat-food-main-course', dietary: 'veg', price: 199, prep: 15, desc: 'Seasonal garden vegetables cooked in hearty onion-tomato masala.', img: IMG.dalMakhani, variants: PORTION_HALF_FULL },
  { name: 'Butter Chicken', catId: 'cat-food-main-course', dietary: 'non_veg', price: 299, prep: 18, desc: 'Tandoor-roasted chicken folded into iconic silky makhani gravy.', img: IMG.butterChicken, popular: true, unique: true, variants: PORTION_HALF_FULL },
  { name: 'Chicken Curry', catId: 'cat-food-main-course', dietary: 'non_veg', price: 269, prep: 18, desc: 'Homestyle slow-simmered chicken curry fragrant with whole garam masala.', img: IMG.butterChicken, variants: PORTION_HALF_FULL },
  { name: 'Veg Dum Biryani', catId: 'cat-food-main-course', dietary: 'veg', price: 229, prep: 18, desc: 'Long-grain saffron basmati layered with spiced veggies, mint & raita.', img: IMG.butterChicken, popular: true, variants: PORTION_HALF_FULL },
  { name: 'Chicken Dum Biryani', catId: 'cat-food-main-course', dietary: 'non_veg', price: 279, prep: 20, desc: 'Hyderabadi-style fragrant chicken biryani served with cool burhani raita.', img: IMG.butterChicken, popular: true, variants: PORTION_HALF_FULL },
  { name: 'Butter Naan', catId: 'cat-food-main-course', dietary: 'veg', price: 49, prep: 6, desc: 'Soft clay-oven flatbread brushed generously with melted butter.', img: IMG.dalMakhani },
  { name: 'Garlic Naan', catId: 'cat-food-main-course', dietary: 'veg', price: 69, prep: 7, desc: 'Fluffy tandoori naan crowned with roasted minced garlic & coriander.', img: IMG.dalMakhani, popular: true },

  // I. South Indian (11)
  { name: 'Plain Dosa', catId: 'cat-food-south-indian', dietary: 'veg', price: 109, prep: 10, desc: 'Crisp golden fermented rice-lentil crepe served with sambar & chutneys.', img: IMG.dosa, variants: [{ label: 'Classic', delta: 0 }, { label: 'Ghee Roast', delta: 30 }] },
  { name: 'Masala Dosa', catId: 'cat-food-south-indian', dietary: 'veg', price: 139, prep: 12, desc: 'Signature crisp dosa stuffed with mustard-tempered spiced potato masala.', img: IMG.dosa, popular: true, unique: true, variants: [{ label: 'Classic', delta: 0 }, { label: 'Butter Roast', delta: 25 }] },
  { name: 'Mysore Masala Dosa', catId: 'cat-food-south-indian', dietary: 'veg', price: 159, prep: 12, desc: 'Crispy dosa glazed inside with fiery garlic chutney & potato filling.', img: IMG.dosa, popular: true },
  { name: 'Cheese Masala Dosa', catId: 'cat-food-south-indian', dietary: 'veg', price: 169, prep: 12, desc: 'Masala dosa generously layered with grated melted cheese.', img: IMG.dosa },
  { name: 'Rava Masala Dosa', catId: 'cat-food-south-indian', dietary: 'veg', price: 169, prep: 14, desc: 'Lacy crisp semolina crepe flecked with pepper, cumin & potato filling.', img: IMG.dosa },
  { name: 'Paneer Dosa', catId: 'cat-food-south-indian', dietary: 'veg', price: 179, prep: 14, desc: 'Golden dosa filled with spicy crumbled paneer bhurji & coriander.', img: IMG.dosa },
  { name: 'Idli Sambar (2 pcs)', catId: 'cat-food-south-indian', dietary: 'veg', price: 89, prep: 6, desc: 'Cloud-soft steamed rice cakes served with piping hot drumstick sambar.', img: IMG.dosa, popular: true },
  { name: 'Medu Vada (2 pcs)', catId: 'cat-food-south-indian', dietary: 'veg', price: 99, prep: 8, desc: 'Crisp savoury lentil fritters served with coconut & tomato chutneys.', img: IMG.dosa },
  { name: 'Onion Uttapam', catId: 'cat-food-south-indian', dietary: 'veg', price: 139, prep: 12, desc: 'Thick fluffy savoury pancake studded with red onion, chilli & coriander.', img: IMG.dosa },
  { name: 'Mix Veg Uttapam', catId: 'cat-food-south-indian', dietary: 'veg', price: 149, prep: 12, desc: 'Hearty uttapam topped with tomato, capsicum, onion & green chilli.', img: IMG.dosa },
  { name: 'Pesarattu Dosa', catId: 'cat-food-south-indian', dietary: 'veg', price: 149, prep: 12, desc: 'Protein-rich green moong dal dosa paired with ginger pachadi.', img: IMG.dosa },

  // J. Maggi & Quick Bites (12)
  { name: 'Classic Masala Maggi', catId: 'cat-food-maggi-quick-bites', dietary: 'veg', price: 69, prep: 7, desc: 'Steaming nostalgic bowl of classic masala noodles cooked just right.', img: IMG.maggi, popular: true, unique: true },
  { name: 'Veg Masala Maggi', catId: 'cat-food-maggi-quick-bites', dietary: 'veg', price: 89, prep: 8, desc: 'Loaded with crunchy peas, carrots, onions & fresh coriander.', img: IMG.maggi, popular: true },
  { name: 'Cheese Maggi', catId: 'cat-food-maggi-quick-bites', dietary: 'veg', price: 99, prep: 8, desc: 'Rich comforting masala noodles swirled with molten cheddar cheese.', img: IMG.maggi, popular: true },
  { name: 'Butter Cheese Maggi', catId: 'cat-food-maggi-quick-bites', dietary: 'veg', price: 109, prep: 8, desc: 'Double indulgence with golden Amul butter and melted cheese.', img: IMG.maggi },
  { name: 'Peri Peri Maggi', catId: 'cat-food-maggi-quick-bites', dietary: 'veg', price: 99, prep: 8, desc: 'Fiery tangy peri-peri spice tossed through steaming Maggi noodles.', img: IMG.maggi },
  { name: 'Tandoori Maggi', catId: 'cat-food-maggi-quick-bites', dietary: 'veg', price: 119, prep: 9, desc: 'Smoky tandoori cream sauce mixed into classic masala noodles.', img: IMG.maggi },
  { name: 'Paneer Maggi', catId: 'cat-food-maggi-quick-bites', dietary: 'veg', price: 129, prep: 10, desc: 'Sautéed soft paneer cubes & sweet corn simmered in spicy Maggi.', img: IMG.maggi },
  { name: 'Egg Maggi', catId: 'cat-food-maggi-quick-bites', dietary: 'non_veg', price: 109, prep: 9, desc: 'Fluffy spiced scrambled egg folded through hot masala noodles.', img: IMG.maggi },
  { name: 'Veg Puff', catId: 'cat-food-maggi-quick-bites', dietary: 'veg', price: 45, prep: 4, desc: 'Flaky golden bakery puff pastry filled with spiced potato & peas.', img: IMG.croissant },
  { name: 'Paneer Puff', catId: 'cat-food-maggi-quick-bites', dietary: 'veg', price: 59, prep: 4, desc: 'Buttery crisp puff stuffed with tangy cottage cheese masala.', img: IMG.croissant },
  { name: 'Bun Maska', catId: 'cat-food-maggi-quick-bites', dietary: 'veg', price: 55, prep: 4, desc: 'Pillow-soft sweet Irani bun slathered thickly with whipped butter.', img: IMG.croissant, popular: true },
  { name: 'Garlic Breadsticks', catId: 'cat-food-maggi-quick-bites', dietary: 'veg', price: 119, prep: 10, desc: 'Fresh-baked herb garlic sticks served warm with cheesy dip.', img: IMG.sandwich },

  // K. Desserts & Bakery (12)
  { name: 'Gulab Jamun (2 pcs)', catId: 'cat-food-desserts-bakery', dietary: 'veg', price: 89, prep: 5, desc: 'Warm khoya dumplings soaked in rose-cardamom saffron sugar syrup.', img: IMG.gulabJamun, popular: true, unique: true },
  { name: 'Rasmalai (2 pcs)', catId: 'cat-food-desserts-bakery', dietary: 'veg', price: 109, prep: 5, desc: 'Chilled delicate chenna discs steeped in pistachio saffron rabri.', img: IMG.gulabJamun, popular: true },
  { name: 'Saffron Tres Leches', catId: 'cat-food-desserts-bakery', dietary: 'veg', price: 199, prep: 5, desc: 'Airy sponge soaked in three milks infused with Kashmiri saffron.', img: IMG.tresLeches, unique: true },
  { name: 'Cardamom Butter Croissant', catId: 'cat-food-desserts-bakery', dietary: 'veg', price: 139, prep: 5, desc: 'Flaky French-style laminated pastry scented with green cardamom.', img: IMG.croissant, unique: true },
  { name: 'Chocolate Brownie', catId: 'cat-food-desserts-bakery', dietary: 'veg', price: 139, prep: 6, desc: 'Dense fudgy dark chocolate walnut brownie served slightly warm.', img: IMG.tresLeches, popular: true },
  { name: 'Sizzling Brownie with Ice Cream', catId: 'cat-food-desserts-bakery', dietary: 'veg', price: 199, prep: 8, desc: 'Hot cast-iron chocolate brownie topped with vanilla scoop & fudge.', img: IMG.tresLeches, popular: true },
  { name: 'Chocolate Truffle Pastry', catId: 'cat-food-desserts-bakery', dietary: 'veg', price: 119, prep: 4, desc: 'Rich layered dark cocoa sponge finished with glossy ganache.', img: IMG.tresLeches },
  { name: 'Red Velvet Pastry', catId: 'cat-food-desserts-bakery', dietary: 'veg', price: 129, prep: 4, desc: 'Velvety crimson sponge frosted with tangy whipped cream cheese.', img: IMG.tresLeches },
  { name: 'Blueberry Cheesecake', catId: 'cat-food-desserts-bakery', dietary: 'veg', price: 189, prep: 4, desc: 'Silky baked cheesecake crowned with wild blueberry compote.', img: IMG.tresLeches },
  { name: 'Moong Dal Halwa', catId: 'cat-food-desserts-bakery', dietary: 'veg', price: 139, prep: 6, desc: 'Slow-roasted golden lentil fudge simmered in desi ghee & almonds.', img: IMG.gulabJamun },
  { name: 'Gajar Ka Halwa', catId: 'cat-food-desserts-bakery', dietary: 'veg', price: 129, prep: 6, desc: 'Classic winter carrot pudding reduced with khoya & toasted cashews.', img: IMG.gulabJamun },
  { name: 'Vanilla Ice Cream Scoop', catId: 'cat-food-desserts-bakery', dietary: 'veg', price: 69, prep: 3, desc: 'Creamy Madagascar vanilla bean scoop served chilled.', img: IMG.tresLeches },
];

function buildSeed() {
  const categories: MasterFoodCategory[] = [
    ...FOOD_CATEGORIES.map((c) => ({
      ...c,
      group: 'food' as const,
      isActive: true,
      catalogueVersion: FOOD_CATALOGUE_VERSION,
      createdAt: SEED_TS,
      updatedAt: SEED_TS,
    })),
    BEVERAGE_MASTER_CATEGORY,
  ];

  const catNameById = new Map(categories.map((c) => [c.id, c.name]));
  const products: MasterFoodProduct[] = [];
  const variants: MasterFoodVariant[] = [];

  for (const def of DISH_DEFS) {
    const slug = normalizeFoodSlug(def.name);
    const productId = `food-m-${slug}`;
    const isUnique = Boolean(def.unique);
    const licenseStatus: ImageLicenseStatus = isUnique ? 'generated_local' : 'category_reference';
    const verificationStatus: ImageVerificationStatus = isUnique
      ? 'verified_unique'
      : 'category_preview';

    products.push({
      id: productId,
      categoryId: def.catId,
      categoryName: catNameById.get(def.catId) || 'Menu',
      name: def.name,
      normalizedName: slug,
      description: def.desc,
      dietary: def.dietary,
      prepTimeMinutes: def.prep,
      imageUrl: def.img,
      suggestedPrice: def.price,
      isPopular: Boolean(def.popular),
      hasSuggestedVariants: Boolean(def.variants && def.variants.length > 0),
      isActive: true,
      catalogueVersion: FOOD_CATALOGUE_VERSION,
      officialProductName: def.name,
      primaryImageUrl: def.img,
      secondaryImageUrl: '',
      officialLogoUrl: '',
      imageSource: isUnique ? 'vendorease_studio_asset' : 'vendorease_category_preview',
      imageLicenseStatus: licenseStatus,
      imageVerificationStatus: verificationStatus,
      imageAltText: `${def.name} plated restaurant dish`,
      imageUpdatedAt: SEED_TS,
      createdAt: SEED_TS,
      updatedAt: SEED_TS,
    });

    if (def.variants && def.variants.length > 0) {
      def.variants.forEach((v, idx) => {
        const vSlug = normalizeFoodSlug(v.label);
        variants.push({
          id: `${productId}__v-${vSlug}`,
          productId,
          categoryId: def.catId,
          label: v.label,
          suggestedPrice: def.price + v.delta,
          sortOrder: idx + 1,
          isDefault: idx === 0,
          isActive: true,
          catalogueVersion: FOOD_CATALOGUE_VERSION,
          createdAt: SEED_TS,
          updatedAt: SEED_TS,
        });
      });
    }
  }

  return { categories, products, variants };
}

export const MASTER_INDIA_FOOD_SEED = buildSeed();
