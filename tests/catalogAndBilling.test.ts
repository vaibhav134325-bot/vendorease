import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateUniqueBillNumber,
  getReceiptStageInfo,
  resolveOrderBillNumber,
} from '../src/lib/billEngine';
import {
  computeOrderTotalsWithDiscounts,
  computeStockStatusFromQty,
  evaluateStockDeductionPlan,
} from '../src/lib/orderPaymentEngine';
import { DEFAULT_CATEGORIES_SEED } from '../src/data/demoData';
import { MenuItem, Order } from '../src/types/vendorease';

function makeMenuItem(overrides: Partial<MenuItem> = {}): MenuItem {
  return {
    id: 'item-1',
    name: 'Neapolitan Margherita Pizza',
    category: 'Pizza',
    categoryId: 'cat-pizza',
    description: 'Stone-baked pizza',
    price: 299,
    regularPrice: 349,
    discountPrice: 299,
    prepTimeMinutes: 15,
    dietary: 'veg',
    isAvailable: true,
    stockQty: 12,
    lowStockThreshold: 4,
    stockStatus: 'in_stock',
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    ...overrides,
  };
}

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'ord-bill-1',
    restaurantId: 'rest-1',
    orderNumber: 'VE-4001',
    customerUid: 'cust-1',
    customerName: 'Ananya',
    customerPhone: '+91 98111 22222',
    orderType: 'dine_in',
    tableId: 't-1',
    tableNumber: 'T-01',
    seatLabels: ['Seat 1'],
    isJointOrder: false,
    items: [
      {
        menuItemId: 'item-1',
        name: 'Neapolitan Margherita Pizza',
        price: 299,
        regularPrice: 349,
        discountSavings: 50,
        quantity: 1,
        prepTimeMinutes: 15,
      },
    ],
    subtotal: 299,
    discountAmount: 50,
    discountLabel: 'Menu Offer Savings',
    taxAmount: 15,
    totalAmount: 314,
    submittedAmount: 0,
    verifiedPaidAmount: 0,
    outstandingAmount: 314,
    paymentStatus: 'unpaid',
    kitchenStatus: 'awaiting_payment',
    kitchenTicketIssued: false,
    status: 'awaiting_payment_verification',
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    ...overrides,
  };
}

test('Default categories strictly separate Food (12) and Beverages (6), keeping Pizza and Cold Drinks separate', () => {
  const foodCats = DEFAULT_CATEGORIES_SEED.filter((c) => c.group === 'food');
  const bevCats = DEFAULT_CATEGORIES_SEED.filter((c) => c.group === 'beverage');

  assert.equal(foodCats.length, 12);
  assert.equal(bevCats.length, 6);

  const pizza = foodCats.find((c) => c.name === 'Pizza');
  const coldDrinks = bevCats.find((c) => c.name === 'Cold Drinks');
  assert.ok(pizza, 'Pizza category exists in food group');
  assert.ok(coldDrinks, 'Cold Drinks category exists in beverage group');
  assert.notEqual(pizza.id, coldDrinks.id);
  assert.notEqual(pizza.group, coldDrinks.group);
});

test('Instant bill generation & 3-stage receipt progression', () => {
  const generated = generateUniqueBillNumber('VE-5023');
  assert.match(generated, /^BILL-\d{8}-5023-[A-Z0-9]{2}$/);

  const order = makeOrder();
  const fallbackBill = resolveOrderBillNumber(order);
  assert.match(fallbackBill, /^BILL-\d{8}-4001$/);

  const explicitBill = resolveOrderBillNumber({
    ...order,
    billNumber: generated,
  });
  assert.equal(explicitBill, generated);

  // Stage 1a: Unpaid / Payment Due
  const stage1Due = getReceiptStageInfo(order);
  assert.equal(stage1Due.stageNumber, 1);
  assert.equal(stage1Due.stage, 'order_bill_due');

  // Stage 1b: Partially Paid
  const stage1Partial = getReceiptStageInfo({
    ...order,
    paymentStatus: 'partially_paid',
    verifiedPaidAmount: 150,
    outstandingAmount: 164,
  });
  assert.equal(stage1Partial.stageNumber, 1);
  assert.equal(stage1Partial.stage, 'order_bill_partial');

  // Stage 2: 100% Verified Payment Receipt (both paid_awaiting_approval and verified)
  const stage2AwaitingApproval = getReceiptStageInfo({
    ...order,
    paymentStatus: 'paid_awaiting_approval',
    kitchenStatus: 'awaiting_owner_approval',
    verifiedPaidAmount: 314,
    outstandingAmount: 0,
  });
  assert.equal(stage2AwaitingApproval.stageNumber, 2);
  assert.equal(stage2AwaitingApproval.stage, 'payment_receipt');

  const stage2KitchenActive = getReceiptStageInfo({
    ...order,
    paymentStatus: 'verified',
    kitchenStatus: 'preparing',
    verifiedPaidAmount: 314,
    outstandingAmount: 0,
  });
  assert.equal(stage2KitchenActive.stageNumber, 2);
  assert.equal(stage2KitchenActive.stage, 'payment_receipt');

  // Stage 3: Final Served Bill / Receipt
  const stage3Served = getReceiptStageInfo({
    ...order,
    paymentStatus: 'verified',
    kitchenStatus: 'served',
    verifiedPaidAmount: 314,
    outstandingAmount: 0,
  });
  assert.equal(stage3Served.stageNumber, 3);
  assert.equal(stage3Served.stage, 'final_served');
});

test('Discount and GST totals compute accurately for discounted items', () => {
  const totals = computeOrderTotalsWithDiscounts(
    [
      {
        menuItemId: 'pizza-1',
        name: 'Margherita Pizza',
        price: 299,
        regularPrice: 349,
        discountSavings: 100, // 2 x ₹50
        quantity: 2,
        prepTimeMinutes: 15,
      },
      {
        menuItemId: 'cola-1',
        name: 'Craft Cola',
        price: 85,
        quantity: 2,
        prepTimeMinutes: 2,
      },
    ],
    5
  );

  assert.equal(totals.subtotal, 768); // 598 + 170
  assert.equal(totals.discountAmount, 100);
  assert.equal(totals.discountLabel, 'Menu Offer Savings');
  assert.equal(totals.taxAmount, 38); // round(768 * 0.05) = 38
  assert.equal(totals.totalAmount, 806);
});

test('Atomic stock deduction handles base items, variants, low-stock status, and prevents overselling', () => {
  const simpleItem = makeMenuItem({
    id: 'burger-1',
    name: 'Paneer Smash Burger',
    stockQty: 5,
    lowStockThreshold: 3,
    stockStatus: 'in_stock',
  });

  const variantPizza = makeMenuItem({
    id: 'pizza-var',
    name: 'Margherita Pizza',
    hasVariants: true,
    stockQty: 6,
    lowStockThreshold: 3,
    variants: [
      { id: 'small', label: 'Small (8")', price: 299, stockQty: 2 },
      { id: 'medium', label: 'Medium (10")', price: 429, stockQty: 4 },
    ],
  });

  const plans = evaluateStockDeductionPlan(
    {
      'burger-1': simpleItem,
      'pizza-var': variantPizza,
    },
    [
      {
        menuItemId: 'burger-1',
        name: 'Paneer Smash Burger',
        price: 290,
        quantity: 3,
        prepTimeMinutes: 12,
      },
      {
        menuItemId: 'pizza-var',
        name: 'Margherita Pizza',
        price: 299,
        quantity: 2,
        prepTimeMinutes: 15,
        variantId: 'small',
        variantLabel: 'Small (8")',
      },
    ],
    { requireAvailable: true }
  );

  assert.equal(plans.length, 2);
  const burgerPlan = plans.find((p) => p.menuItemId === 'burger-1')!;
  assert.equal(burgerPlan.previousQty, 5);
  assert.equal(burgerPlan.newQty, 2);
  assert.equal(burgerPlan.newStatus, 'low_stock');

  const pizzaPlan = plans.find((p) => p.menuItemId === 'pizza-var')!;
  assert.equal(pizzaPlan.previousQty, 6);
  assert.equal(pizzaPlan.newQty, 4);
  assert.equal(pizzaPlan.variantDetails[0].newQty, 0);
  assert.equal(pizzaPlan.nextVariants?.[1].stockQty, 4);

  // Overselling variant must throw
  assert.throws(() =>
    evaluateStockDeductionPlan(
      { 'pizza-var': variantPizza },
      [
        {
          menuItemId: 'pizza-var',
          name: 'Margherita Pizza',
          price: 299,
          quantity: 3,
          prepTimeMinutes: 15,
          variantId: 'small',
        },
      ]
    )
  );

  // Paused dish must throw when requireAvailable: true
  assert.throws(() =>
    evaluateStockDeductionPlan(
      { 'burger-1': { ...simpleItem, isAvailable: false } },
      [
        {
          menuItemId: 'burger-1',
          name: 'Paneer Smash Burger',
          price: 290,
          quantity: 1,
          prepTimeMinutes: 12,
        },
      ],
      { requireAvailable: true }
    )
  );

  assert.equal(computeStockStatusFromQty(0, 5), 'out_of_stock');
  assert.equal(computeStockStatusFromQty(3, 5), 'low_stock');
  assert.equal(computeStockStatusFromQty(10, 5), 'in_stock');
});
