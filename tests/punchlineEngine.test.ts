import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HINDI_NOTIFICATION_TEMPLATES,
  INITIAL_HINDI_PUNCHLINES,
  hashNormalizedPunchline,
  normalizePunchlineText,
  pickNonRepeatingHindiNotification,
} from '../src/data/hindiPunchlines';
import {
  BILL_BRAND_FOOTER,
  buildOrderInvoiceRenderModel,
  buildSessionInvoiceRenderModel,
  resolveBillPunchline,
} from '../src/lib/billEngine';
import {
  CandidatePunchline,
  generateFallbackHindiPunchlines,
  getReadOnlyLegacyPunchline,
  pickUnusedCandidate,
} from '../src/lib/punchlineCore';
import {
  DiningSession,
  HindiNotificationEvent,
  Order,
  RestaurantProfile,
} from '../src/types/vendorease';

const SAMPLE_RESTAURANT: Pick<
  RestaurantProfile,
  'name' | 'tagline' | 'address' | 'phone' | 'gstPercent' | 'merchantUpiId'
> & { logoUrl?: string } = {
  name: 'The Copper Kettle',
  tagline: 'Artisanal Kitchen & Woodfire Bistro',
  address: '14 Residency Road, Bengaluru',
  phone: '+91 80 4123 7890',
  logoUrl: '',
  gstPercent: 5,
  merchantUpiId: 'copperkettle@hdfcbank',
};

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'ord-101',
    restaurantId: 'rest-1',
    orderNumber: 'VE-101',
    billNumber: 'BILL-20261217-101-AB',
    customerUid: 'cust-1',
    customerName: 'Aarav',
    customerPhone: '+91 98111 22334',
    orderType: 'dine_in',
    tableId: 'tbl-1',
    tableNumber: 'T-01',
    seatIds: ['tbl-1-s1'],
    seatLabels: ['Seat 1'],
    partySize: 1,
    sessionId: 'sess-tbl1',
    isJointOrder: false,
    items: [
      {
        menuItemId: 'pizza-1',
        name: 'Margherita Pizza',
        price: 300,
        quantity: 1,
        prepTimeMinutes: 14,
      },
    ],
    subtotal: 300,
    discountAmount: 0,
    taxAmount: 15,
    totalAmount: 315,
    submittedAmount: 0,
    verifiedPaidAmount: 0,
    outstandingAmount: 315,
    paymentStatus: 'unpaid',
    kitchenStatus: 'awaiting_payment',
    kitchenTicketIssued: false,
    status: 'awaiting_payment_verification',
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    ...overrides,
  };
}

test('Built-in curated Hindi punchline bank has 500+ unique lines with zero normalized collisions', () => {
  assert.ok(
    INITIAL_HINDI_PUNCHLINES.length >= 500,
    `Expected >= 500 curated lines, got ${INITIAL_HINDI_PUNCHLINES.length}`
  );
  const seenNormalized = new Set<string>();
  const seenHashes = new Set<string>();
  for (const item of INITIAL_HINDI_PUNCHLINES) {
    assert.ok(item.text.trim().length >= 8, `Line too short: ${item.text}`);
    assert.equal(seenNormalized.has(item.normalizedText), false, `Duplicate normalized: ${item.text}`);
    seenNormalized.add(item.normalizedText);
    const claimHash = hashNormalizedPunchline(item.normalizedText);
    assert.equal(seenHashes.has(claimHash), false, `Hash collision on: ${item.text}`);
    seenHashes.add(claimHash);
    // Original brand safety check
    assert.equal(/zomato|swiggy/i.test(item.text), false, `External brand leak in: ${item.text}`);
  }
});

test('Normalization & claim hashing match across punctuation, danda, and extra whitespace', () => {
  const a = normalizePunchlineText('  आज   कैलोरी की छुट्टी है। ');
  const b = normalizePunchlineText('आज कैलोरी की छुट्टी है!!');
  assert.equal(a, b);
  assert.equal(hashNormalizedPunchline(a), hashNormalizedPunchline(b));
});

test('Sequential bill selection claims 30 unique punchlines with zero repeats', () => {
  const pool: CandidatePunchline[] = INITIAL_HINDI_PUNCHLINES.slice(0, 60).map((item, idx) => ({
    id: `pl-${idx}`,
    text: item.text,
    normalizedText: item.normalizedText,
    category: item.category,
    source: 'curated',
    fromFirestoreDoc: true,
  }));

  const usedNormalized = new Set<string>();
  const assignedTexts: string[] = [];

  for (let i = 0; i < 30; i += 1) {
    const picked = pickUnusedCandidate(pool, usedNormalized, `bill-${i}`);
    assert.ok(picked, `Expected candidate at iteration ${i}`);
    assert.equal(usedNormalized.has(picked.normalizedText), false);
    usedNormalized.add(picked.normalizedText);
    assignedTexts.push(picked.text);
  }

  assert.equal(new Set(assignedTexts).size, 30);
});

test('Concurrent bill checkouts updating shared used-claim set never receive identical lines', () => {
  const pool: CandidatePunchline[] = INITIAL_HINDI_PUNCHLINES.slice(0, 25).map((item, idx) => ({
    id: `conc-${idx}`,
    text: item.text,
    normalizedText: item.normalizedText,
    category: item.category,
    source: 'curated',
    fromFirestoreDoc: true,
  }));

  const claimedHashes = new Set<string>();
  const results: string[] = [];

  // Simulate 15 concurrent checkout attempts even with identical seedKey
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const excludeNormalized = new Set(
      pool.filter((p) => claimedHashes.has(hashNormalizedPunchline(p.normalizedText))).map((p) => p.normalizedText)
    );
    const chosen = pickUnusedCandidate(pool, excludeNormalized, 'same-timestamp-seed');
    assert.ok(chosen);
    const hash = hashNormalizedPunchline(chosen.normalizedText);
    assert.equal(claimedHashes.has(hash), false);
    claimedHashes.add(hash);
    results.push(chosen.normalizedText);
  }

  assert.equal(new Set(results).size, 15);
});

test('Pool exhaustion synthesizes fresh original Hindi lines avoiding all previously used text', () => {
  const exhaustedSet = new Set(INITIAL_HINDI_PUNCHLINES.map((item) => item.normalizedText));
  const synthesized = generateFallbackHindiPunchlines(25, exhaustedSet);
  assert.equal(synthesized.length, 25);

  for (const line of synthesized) {
    assert.equal(exhaustedSet.has(line.normalizedText), false);
    assert.ok(line.text.length >= 12);
  }
  assert.equal(new Set(synthesized.map((l) => l.normalizedText)).size, 25);
});

test('Adding subsequent orders to an active DiningSession preserves the session original punchline and permanent footer', () => {
  const firstOrder = makeOrder({
    id: 'ord-1',
    orderNumber: 'VE-201',
    punchlineId: 'pl-orig-1',
    punchlineText: 'टेबल एक बार सजी तो स्वाद की महफ़िल भी पक्की हो गई।',
    punchlineCategory: 'table',
  });

  const session: DiningSession = {
    id: 'sess-t1',
    restaurantId: 'rest-1',
    tableId: 'tbl-1',
    tableNumber: 'T-01',
    billNumber: 'BILL-20261217-T01-ORIG',
    status: 'active',
    splitMode: 'consolidated',
    splitCount: 1,
    billPaymentStatus: 'unpaid',
    orderSummaries: [
      {
        orderId: 'ord-1',
        orderNumber: 'VE-201',
        payerLabel: 'Aarav',
        seatIds: ['tbl-1-s1'],
        seatLabels: ['Seat 1'],
        isJointOrder: false,
        subtotal: 300,
        discountAmount: 0,
        taxAmount: 15,
        totalAmount: 315,
        verifiedPaidAmount: 0,
        outstandingAmount: 315,
        paymentStatus: 'unpaid',
        kitchenStatus: 'awaiting_payment',
        createdAt: 1700000000000,
      },
    ],
    subtotal: 300,
    discountAmount: 0,
    taxAmount: 15,
    consolidatedTotal: 315,
    verifiedPaidTotal: 0,
    outstandingTotal: 315,
    orderCount: 1,
    verifiedOrderCount: 0,
    lastOrderId: 'ord-1',
    punchlineId: 'pl-orig-1',
    punchlineText: 'टेबल एक बार सजी तो स्वाद की महफ़िल भी पक्की हो गई।',
    punchlineCategory: 'table',
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  };

  const secondOrder = makeOrder({
    id: 'ord-2',
    orderNumber: 'VE-202',
    items: [
      {
        menuItemId: 'bev-1',
        name: 'Cold Coffee',
        price: 160,
        quantity: 2,
        prepTimeMinutes: 5,
      },
    ],
    subtotal: 320,
    taxAmount: 16,
    totalAmount: 336,
    outstandingAmount: 336,
    punchlineId: 'pl-orig-1',
    punchlineText: 'टेबल एक बार सजी तो स्वाद की महफ़िल भी पक्की हो गई।',
    punchlineCategory: 'table',
  });

  const updatedSession: DiningSession = {
    ...session,
    orderSummaries: [
      ...session.orderSummaries,
      {
        orderId: 'ord-2',
        orderNumber: 'VE-202',
        payerLabel: 'Aarav',
        seatIds: ['tbl-1-s1'],
        seatLabels: ['Seat 1'],
        isJointOrder: false,
        subtotal: 320,
        discountAmount: 0,
        taxAmount: 16,
        totalAmount: 336,
        verifiedPaidAmount: 0,
        outstandingAmount: 336,
        paymentStatus: 'unpaid',
        kitchenStatus: 'awaiting_payment',
        createdAt: 1700000100000,
      },
    ],
    subtotal: 620,
    taxAmount: 31,
    consolidatedTotal: 651,
    outstandingTotal: 651,
    orderCount: 2,
    lastOrderId: 'ord-2',
  };

  const modelBefore = buildSessionInvoiceRenderModel(session, [firstOrder], SAMPLE_RESTAURANT);
  const modelAfter = buildSessionInvoiceRenderModel(
    updatedSession,
    [firstOrder, secondOrder],
    SAMPLE_RESTAURANT
  );

  assert.equal(modelBefore.punchlineText, session.punchlineText);
  assert.equal(modelAfter.punchlineText, session.punchlineText);
  assert.equal(modelAfter.grandTotal, 651);
  assert.equal(modelAfter.footerLine, 'खुश रहिए, खाते रहिए।');
  assert.equal(BILL_BRAND_FOOTER, 'खुश रहिए, खाते रहिए।');

  const orderModel = buildOrderInvoiceRenderModel(firstOrder, SAMPLE_RESTAURANT);
  assert.equal(orderModel.punchlineText, firstOrder.punchlineText);
  assert.equal(orderModel.footerLine, 'खुश रहिए, खाते रहिए।');

  // Legacy doc fallback works deterministically in read-only mode
  const legacyOrder = makeOrder({
    punchlineId: undefined,
    punchlineText: undefined,
    punchlineCategory: undefined,
  });
  const legacyLine = resolveBillPunchline(legacyOrder);
  assert.equal(legacyLine, getReadOnlyLegacyPunchline(legacyOrder.billNumber!).text);
});

test('Live Hindi notifications cover all 10 lifecycle events accurately without false payment or ready claims', () => {
  const events: HindiNotificationEvent[] = [
    'order_placed',
    'bill_generated',
    'payment_submitted',
    'payment_verified',
    'order_approved',
    'food_preparing',
    'food_ready',
    'food_served',
    'additional_order_added',
    'final_bill_updated',
  ];

  for (const event of events) {
    const pool = HINDI_NOTIFICATION_TEMPLATES[event];
    assert.ok(pool.length >= 3, `Expected >= 3 variants for ${event}`);

    if (event === 'order_placed' || event === 'payment_submitted' || event === 'bill_generated') {
      for (const msg of pool) {
        assert.equal(
          /पेमेंट वेरीफाई हो|कन्फर्म हो गया|पैसे मिल गए/i.test(msg.text),
          false,
          `Premature verification claim in ${event}: ${msg.text}`
        );
      }
    }

    if (event === 'food_preparing' || event === 'order_approved') {
      for (const msg of pool) {
        assert.equal(
          /तैयार है|सर्व हो|परोस/i.test(msg.text),
          false,
          `Premature ready/served claim in ${event}: ${msg.text}`
        );
      }
    }
  }

  // Non-repeating notification selector cycles through variants cleanly
  const recentIds = new Set<string>();
  const chosenIds: string[] = [];
  for (let i = 0; i < HINDI_NOTIFICATION_TEMPLATES.payment_verified.length; i += 1) {
    const next = pickNonRepeatingHindiNotification('payment_verified', recentIds);
    assert.equal(
      chosenIds.includes(next.id),
      false,
      `Repeated notification before cycle exhausted: ${next.id}`
    );
    chosenIds.push(next.id);
  }
});
