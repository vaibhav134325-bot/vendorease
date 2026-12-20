import assert from 'node:assert/strict';
import {
  appendNewItemsToSplitBill,
  buildSplitBillSummaryTotals,
  calculateEqualSplitShares,
  computeConsolidatedGrandTotal,
  computeCustomAmountSplit,
  computeEqualSplitParticipants,
  computeItemWiseSplit,
  deriveOverallSplitBillStatus,
  evaluateOwnerParticipantVerification,
  evaluateParticipantPaymentSubmission,
  extractBillLinesFromOrders,
} from '../src/lib/splitBillEngine';
import {
  INTEGRATION_NOT_CONNECTED_MESSAGE,
  PLATFORM_ADAPTER_REGISTRY,
  PLATFORM_STATUS_META,
  buildDefaultPlatformRecord,
  buildExternalOrderIdempotencyKey,
  computeDirectoryTruthReport,
  computeExternalOrderFinancials,
  computeMultiPlatformAnalytics,
  isDuplicateExternalOrder,
  parseVerifiedSettlementCsv,
  resolvePlatformMenuStockSyncState,
} from '../src/lib/platformIntegrationEngine';
import { ExternalOrderRecord, Order, PlatformProductMappingRecord } from '../src/types/vendorease';

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'ord-1',
    restaurantId: 'rest-1',
    orderNumber: 'VE-1001',
    customerUid: 'cust-1',
    customerName: 'Aarav',
    customerPhone: '9999999999',
    orderType: 'dine_in',
    tableId: 'tbl-1',
    tableNumber: 'T1',
    sessionId: 'sess-1',
    isJointOrder: false,
    items: [
      { menuItemId: 'm-1', name: 'Margherita Pizza', price: 300, quantity: 1, prepTimeMinutes: 15 },
      { menuItemId: 'm-2', name: 'Cold Coffee', price: 150, quantity: 1, prepTimeMinutes: 5 },
    ],
    subtotal: 450,
    taxAmount: 22.5,
    totalAmount: 472.5,
    submittedAmount: 0,
    verifiedPaidAmount: 0,
    outstandingAmount: 472.5,
    paymentStatus: 'unpaid',
    kitchenStatus: 'awaiting_payment',
    kitchenTicketIssued: false,
    status: 'awaiting_payment_verification',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...overrides,
  };
}

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

// ---------- SPLIT BILL: ALL 10 REQUIRED SCENARIOS ----------

test('1. Equal split rounding accuracy (₹1000 / 3 = ₹333.34 + ₹333.33 + ₹333.33)', () => {
  const shares = calculateEqualSplitShares(1000, 3);
  assert.deepEqual(shares, [333.34, 333.33, 333.33]);
  const sum = Math.round(shares.reduce((a, b) => a + b, 0) * 100);
  assert.equal(sum, 100000);
});

test('2. Item-wise split with zero double tax and exact total match', () => {
  const order = makeOrder();
  const lines = extractBillLinesFromOrders([order]);
  const res = computeItemWiseSplit({
    splitBillId: 'sb-1',
    restaurantId: 'rest-1',
    sessionId: 'sess-1',
    billNumber: 'VE-B1',
    participantNames: ['Aarav', 'Neha'],
    lines,
    assignments: [
      { itemKey: lines[0].itemKey, participantShares: { 'p-1': 1 } },
      { itemKey: lines[1].itemKey, participantShares: { 'p-2': 1 } },
    ],
    totals: { foodSubtotal: 450, taxAmount: 22.5, discountAmount: 0, otherCharges: 0 },
  });
  assert.equal(res.isValidCompleteAllocation, true);
  assert.equal(res.participants[0].foodSubtotal, 300);
  assert.equal(res.participants[0].taxShare, 15);
  assert.equal(res.participants[1].foodSubtotal, 150);
  assert.equal(res.participants[1].taxShare, 7.5);
  const totalAllocated = Math.round(res.participants.reduce((s, p) => s + p.allocatedAmount, 0) * 100);
  assert.equal(totalAllocated, 47250);
});

test('3. Shared dish blocks BOTH co-payers until 100% verified from all co-payers', () => {
  const order = makeOrder({
    items: [{ menuItemId: 'm-1', name: 'Cheese Burst Pizza', price: 400, quantity: 1, prepTimeMinutes: 15 }],
    subtotal: 400,
    taxAmount: 20,
    totalAmount: 420,
  });
  const lines = extractBillLinesFromOrders([order]);
  const split = computeItemWiseSplit({
    splitBillId: 'sb-2',
    restaurantId: 'rest-1',
    sessionId: 'sess-2',
    billNumber: 'VE-B2',
    participantNames: ['Riya', 'Kabir'],
    lines,
    assignments: [{ itemKey: lines[0].itemKey, participantShares: { 'p-1': 0.5, 'p-2': 0.5 } }],
    totals: { foodSubtotal: 400, taxAmount: 20, discountAmount: 0, otherCharges: 0 },
  });

  // Person 1 pays 100% of their ₹210 share
  const p1Verify = evaluateOwnerParticipantVerification({
    participant: split.participants[0],
    verifiedCreditAmount: 210,
    sharedItemsSummary: split.sharedItemsSummary,
    allParticipants: split.participants,
  });
  assert.equal(p1Verify.isFullVerification, true);
  // CRITICAL: Shared dish still unpaid by Kabir, so Riya CANNOT go to kitchen yet!
  assert.equal(p1Verify.kitchenEligible, false);

  const p1After = { ...split.participants[0], paidAmount: 210, remainingBalance: 0, paymentStatus: 'verified' as const };
  const p2Verify = evaluateOwnerParticipantVerification({
    participant: split.participants[1],
    verifiedCreditAmount: 210,
    sharedItemsSummary: p1Verify.sharedItemsUpdated,
    allParticipants: [p1After, split.participants[1]],
  });
  assert.equal(p2Verify.kitchenEligible, true);
  assert.equal(p2Verify.sharedItemsUpdated[0].isFullyPaidAndVerified, true);
});

test('4. Custom amount split blocks over-allocation and auto-computes remaining balance', () => {
  const over = computeCustomAmountSplit({
    splitBillId: 'sb-3',
    restaurantId: 'rest-1',
    sessionId: 'sess-3',
    billNumber: 'VE-B3',
    entries: [
      { displayName: 'A', customAmount: 400 },
      { displayName: 'B', customAmount: 200 },
    ],
    totals: { foodSubtotal: 500, taxAmount: 0, discountAmount: 0, otherCharges: 0 },
  });
  assert.equal(over.isValid, false);

  const valid = computeCustomAmountSplit({
    splitBillId: 'sb-3',
    restaurantId: 'rest-1',
    sessionId: 'sess-3',
    billNumber: 'VE-B3',
    entries: [
      { displayName: 'A', customAmount: 300 },
      { displayName: 'B', customAmount: null },
    ],
    totals: { foodSubtotal: 500, taxAmount: 0, discountAmount: 0, otherCharges: 0 },
  });
  assert.equal(valid.isValid, true);
  assert.equal(valid.participants[1].allocatedAmount, 200);
});

test('5. Independent participant kitchen approval (Person 1 full -> eligible; Person 2 unpaid -> locked)', () => {
  const order = makeOrder();
  const lines = extractBillLinesFromOrders([order]);
  const split = computeItemWiseSplit({
    splitBillId: 'sb-4',
    restaurantId: 'rest-1',
    sessionId: 'sess-4',
    billNumber: 'VE-B4',
    participantNames: ['Person 1', 'Person 2'],
    lines,
    assignments: [
      { itemKey: lines[0].itemKey, participantShares: { 'p-1': 1 } },
      { itemKey: lines[1].itemKey, participantShares: { 'p-2': 1 } },
    ],
    totals: { foodSubtotal: 450, taxAmount: 22.5, discountAmount: 0, otherCharges: 0 },
  });

  const p1Full = evaluateOwnerParticipantVerification({
    participant: split.participants[0],
    verifiedCreditAmount: split.participants[0].allocatedAmount,
    sharedItemsSummary: split.sharedItemsSummary,
    allParticipants: split.participants,
  });
  assert.equal(p1Full.isFullVerification, true);
  assert.equal(p1Full.kitchenEligible, true);
  assert.equal(split.participants[1].kitchenEligible, false);
});

test('6. Partial payment NEVER unlocks kitchen approval', () => {
  const parts = computeEqualSplitParticipants({
    splitBillId: 'sb-5',
    restaurantId: 'rest-1',
    sessionId: 'sess-5',
    billNumber: 'VE-B5',
    participantNames: ['A', 'B'],
    totals: { foodSubtotal: 400, taxAmount: 0, discountAmount: 0, otherCharges: 0 },
  });
  const partial = evaluateOwnerParticipantVerification({
    participant: parts[0],
    verifiedCreditAmount: 100,
    sharedItemsSummary: [],
    allParticipants: parts,
  });
  assert.equal(partial.newPaymentStatus, 'partially_paid');
  assert.equal(partial.kitchenEligible, false);
  assert.equal(partial.newRemainingBalance, 100);
});

test('7. Duplicate UTR payment reference is blocked', () => {
  const parts = computeEqualSplitParticipants({
    splitBillId: 'sb-6',
    restaurantId: 'rest-1',
    sessionId: 'sess-6',
    billNumber: 'VE-B6',
    participantNames: ['A', 'B'],
    totals: { foodSubtotal: 400, taxAmount: 0, discountAmount: 0, otherCharges: 0 },
  });
  const dupCheck = evaluateParticipantPaymentSubmission({
    participant: parts[1],
    submittedAmount: 200,
    paymentReference: '  utr123456789 ',
    usedPaymentReferences: ['UTR123456789'],
  });
  assert.equal(dupCheck.allowed, false);
  assert.match(dupCheck.error || '', /Duplicate/i);
});

test('8. Over-payment claim exceeding remaining balance is rejected', () => {
  const parts = computeEqualSplitParticipants({
    splitBillId: 'sb-7',
    restaurantId: 'rest-1',
    sessionId: 'sess-7',
    billNumber: 'VE-B7',
    participantNames: ['A', 'B'],
    totals: { foodSubtotal: 400, taxAmount: 0, discountAmount: 0, otherCharges: 0 },
  });
  const overClaim = evaluateParticipantPaymentSubmission({
    participant: parts[0],
    submittedAmount: 250,
    paymentReference: 'UTR999888777',
    usedPaymentReferences: [],
  });
  assert.equal(overClaim.allowed, false);
});

test('9. Adding new items during active dining session preserves verified payments', () => {
  const parts = computeEqualSplitParticipants({
    splitBillId: 'sb-8',
    restaurantId: 'rest-1',
    sessionId: 'sess-8',
    billNumber: 'VE-B8',
    participantNames: ['P1', 'P2'],
    totals: { foodSubtotal: 400, taxAmount: 20, discountAmount: 0, otherCharges: 0 },
  });
  const paidP1 = { ...parts[0], paidAmount: 210, remainingBalance: 0, paymentStatus: 'verified' as const, kitchenEligible: true };
  const extraOrder = makeOrder({
    id: 'ord-extra',
    orderNumber: 'VE-1002',
    items: [{ menuItemId: 'm-9', name: 'Brownie', price: 100, quantity: 1, prepTimeMinutes: 5 }],
    subtotal: 100,
    taxAmount: 5,
    totalAmount: 105,
  });

  const { updatedSession, updatedParticipants } = appendNewItemsToSplitBill({
    session: {
      id: 'sb-8',
      restaurantId: 'rest-1',
      sessionId: 'sess-8',
      tableId: 'tbl-1',
      tableNumber: 'T1',
      primaryOrderIds: ['ord-1'],
      billNumber: 'VE-B8',
      method: 'equal',
      participantCount: 2,
      foodSubtotal: 400,
      taxAmount: 20,
      discountAmount: 0,
      otherCharges: 0,
      grandTotal: 420,
      totalVerifiedPayment: 210,
      pendingPayment: 210,
      overallStatus: 'partially_paid',
      sharedItemsSummary: [],
      finalReceiptIssued: false,
      usedPaymentReferences: ['UTR1111'],
      createdByUid: 'cust-1',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    participants: [paidP1, parts[1]],
    newOrder: extraOrder,
    assignToParticipantId: 'p-2',
  });

  assert.equal(updatedSession.grandTotal, 525);
  assert.equal(updatedSession.totalVerifiedPayment, 210);
  assert.equal(updatedParticipants[0].paidAmount, 210);
  assert.equal(updatedParticipants[0].paymentStatus, 'verified');
  assert.equal(updatedParticipants[1].allocatedAmount, 315);
  assert.equal(updatedParticipants[1].remainingBalance, 315);
});

test('10. Consolidated summary totals & final receipt readiness', () => {
  const grand = computeConsolidatedGrandTotal({ foodSubtotal: 400, taxAmount: 20, discountAmount: 20, otherCharges: 0 });
  assert.equal(grand, 400);
  const parts = computeEqualSplitParticipants({
    splitBillId: 'sb-9',
    restaurantId: 'rest-1',
    sessionId: 'sess-9',
    billNumber: 'VE-B9',
    participantNames: ['A', 'B'],
    totals: { foodSubtotal: 400, taxAmount: 20, discountAmount: 20, otherCharges: 0 },
  });
  const paidParts = parts.map((p) => ({ ...p, paidAmount: p.allocatedAmount, remainingBalance: 0, paymentStatus: 'verified' as const }));
  const summary = buildSplitBillSummaryTotals(grand, paidParts);
  assert.equal(summary.overallStatus, 'paid');
  assert.equal(summary.readyForFinalReceipt, true);
  assert.equal(deriveOverallSplitBillStatus(400, 200), 'partially_paid');
});

// ---------- PLATFORM INTEGRATIONS TESTS ----------

test('Platform: default state is optional not_connected with zero granted permissions', () => {
  const zmt = buildDefaultPlatformRecord('rest-1', 'zomato', 'https://app.example.com');
  assert.equal(zmt.status, 'not_connected');
  assert.equal(zmt.grantedPermissions.length, 0);
  assert.equal(zmt.lastTestChecks.length, 7);
  assert.equal(zmt.lastTestChecks[0].detail, INTEGRATION_NOT_CONNECTED_MESSAGE);
});

test('Platform: 12-platform India directory keeps Toing separate from Swiggy & marks Flipkart not_available', () => {
  assert.equal(PLATFORM_ADAPTER_REGISTRY.length, 12);
  const allRecs = PLATFORM_ADAPTER_REGISTRY.map((p) => buildDefaultPlatformRecord('rest-1', p.providerKey));
  const toing = allRecs.find((r) => r.providerKey === 'toing');
  const swiggy = allRecs.find((r) => r.providerKey === 'swiggy');
  const flipkart = allRecs.find((r) => r.providerKey === 'flipkart');
  assert.ok(toing && swiggy && flipkart);
  assert.notEqual(toing.id, swiggy.id);
  assert.equal(toing.status, 'not_connected');
  assert.equal(toing.manualFallbackLabel, 'Manual / Partner App Required');
  assert.equal(flipkart.status, 'not_available');
  assert.ok(PLATFORM_STATUS_META.application_required && PLATFORM_STATUS_META.credentials_required && PLATFORM_STATUS_META.sync_error);

  const report = computeDirectoryTruthReport(allRecs);
  assert.equal(report.totalListed, 12);
  assert.equal(report.connectedCount, 0);
  assert.equal(report.notConnectedCount, 11);
  assert.equal(report.notAvailableCount, 1);
  assert.ok(report.manualAppRequiredCount >= 4);
});

test('Platform: idempotency key & duplicate external order guard', () => {
  const key = buildExternalOrderIdempotencyKey({
    sourcePlatform: 'zomato',
    restaurantId: 'rest-1',
    externalOrderId: 'ZMT-555',
    eventType: 'order_created',
  });
  const existing: ExternalOrderRecord[] = [
    {
      id: 'ext-1',
      restaurantId: 'rest-1',
      sourcePlatform: 'zomato',
      externalOrderId: 'ZMT-555',
      idempotencyKey: key,
      entryMode: 'manual_fallback',
      linkedOrderId: null,
      linkedOrderNumber: null,
      kotIssued: false,
      customerDisplayName: 'Guest',
      customerPhoneMasked: 'Masked',
      items: [],
      prepInstructions: '',
      subtotal: 100,
      taxAmount: 5,
      packagingCharge: 0,
      deliveryCharge: 0,
      restaurantDiscount: 0,
      platformDiscount: 0,
      platformCommission: 20,
      platformFees: 5,
      grossTotal: 105,
      netEstimatedSettlement: 80,
      paymentStatus: 'paid',
      orderStatus: 'received',
      acceptanceDeadlineAt: null,
      deliveryType: 'platform_rider',
      riderName: null,
      pickupOtp: null,
      statusSyncState: 'not_applicable',
      lastSyncError: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  ];
  assert.equal(isDuplicateExternalOrder(existing, key, 'zomato', 'ZMT-555'), true);
  assert.equal(isDuplicateExternalOrder(existing, 'other-key', 'swiggy', 'ZMT-555'), false);
});

test('Platform: gross vs net settlement & CSV statement parser', () => {
  const fin = computeExternalOrderFinancials({
    items: [{ externalProductId: 'ext-p1', name: 'Paneer Tikka', quantity: 2, unitPrice: 250, customizations: [], mappedMenuItemId: 'm-1' }],
    taxAmount: 25,
    packagingCharge: 20,
    deliveryCharge: 0,
    restaurantDiscount: 45,
    platformDiscount: 50,
    platformCommission: 90,
    platformFees: 10,
  });
  assert.equal(fin.subtotal, 500);
  assert.equal(fin.grossTotal, 500);
  assert.equal(fin.netEstimatedSettlement, 400);

  const csvRows = parseVerifiedSettlementCsv(
    'provider,statementRef,periodStart,periodEnd,grossSales,refunds,commission,fees,restaurantDiscount,platformDiscount,netSettlement,status\nzomato,STMT-1,2026-10-01,2026-10-07,10000,0,1800,200,500,300,,received'
  );
  assert.equal(csvRows.length, 1);
  assert.equal(csvRows[0].netSettlement, 7500);
  assert.equal(csvRows[0].settlementStatus, 'received');

  const overview = computeMultiPlatformAnalytics({
    externalOrders: [],
    directOrders: [makeOrder({ totalAmount: 472.5, kitchenStatus: 'served' })],
    settlements: csvRows.map((r) => ({ id: 's1', restaurantId: 'rest-1', ...r, sourceMode: 'verified_statement_csv', receivedAt: Date.now(), createdAt: Date.now(), updatedAt: Date.now() })),
  });
  assert.equal(overview.directSales, 472.5);
  assert.equal(overview.settlementReceived, 7500);
});

test('Platform: stock sync state marks out_of_stock_pending when platform not connected', () => {
  const mapping: PlatformProductMappingRecord = {
    id: 'map-1',
    restaurantId: 'rest-1',
    menuItemId: 'm-1',
    menuItemName: 'Pizza',
    variantId: null,
    variantLabel: null,
    zomatoProductId: 'Z123',
    zomatoPrice: 300,
    zomatoAvailable: true,
    zomatoSyncStatus: 'pending_integration',
    swiggyProductId: '',
    swiggyPrice: null,
    swiggyAvailable: true,
    swiggySyncStatus: 'not_mapped',
    otherPlatformProductId: '',
    otherPlatformPrice: null,
    otherPlatformAvailable: true,
    otherPlatformSyncStatus: 'not_mapped',
    lastSyncedAt: null,
    lastSyncNote: '',
    updatedAt: Date.now(),
  };
  const next = resolvePlatformMenuStockSyncState(mapping, false, [
    buildDefaultPlatformRecord('rest-1', 'zomato'),
  ]);
  assert.equal(next.zomatoSyncStatus, 'out_of_stock_pending');
  assert.equal(next.swiggySyncStatus, 'not_mapped');
  assert.equal(next.toingSyncStatus, 'not_mapped');
});

console.log(`\nALL ${passed} PLATFORM & SPLIT BILL TESTS PASSED!`);
