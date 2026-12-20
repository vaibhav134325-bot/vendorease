import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSessionBillNumber,
  generateUniqueBillNumber,
  resolveSessionBillNumber,
} from '../src/lib/billEngine';
import {
  buildSessionSummaryFromOrder,
  canApproveOrderForKitchen,
  canMarkTableFree,
  computeOrderTotalsWithDiscounts,
  deriveTableOccupancyStatus,
  evaluateOwnerPaymentVerification,
  getDefaultSessionTotals,
  upsertSessionSummaryAndRecompute,
} from '../src/lib/orderPaymentEngine';
import {
  DiningSession,
  Order,
  TableSeat,
} from '../src/types/vendorease';

function makeOrder(overrides: Partial<Order> = {}): Order {
  const subtotal = overrides.subtotal ?? 300;
  const discountAmount = overrides.discountAmount ?? 0;
  const taxAmount = overrides.taxAmount ?? 15;
  const totalAmount = overrides.totalAmount ?? subtotal + taxAmount;
  return {
    id: 'ord-1',
    restaurantId: 'rest-1',
    orderNumber: 'VE-5001',
    billNumber: generateUniqueBillNumber('VE-5001'),
    customerUid: 'cust-1',
    customerName: 'Ananya',
    customerPhone: '+91 98765 43210',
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
        menuItemId: 'm-1',
        name: 'Truffle Pasta',
        price: 300,
        quantity: 1,
        prepTimeMinutes: 12,
      },
    ],
    subtotal,
    discountAmount,
    taxAmount,
    totalAmount,
    submittedAmount: 0,
    verifiedPaidAmount: 0,
    outstandingAmount: totalAmount,
    paymentStatus: 'unpaid',
    kitchenStatus: 'awaiting_payment',
    kitchenTicketIssued: false,
    status: 'awaiting_payment_verification',
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    ...overrides,
  };
}

test('Unified DiningSession creates immutable bill number and appends subsequent orders into the same bill', () => {
  const sessionBillNo = generateSessionBillNumber('T-01');
  assert.match(sessionBillNo, /^BILL-\d{8}-T01-[A-Z0-9]{4}$/);

  const order1Totals = computeOrderTotalsWithDiscounts(
    [
      {
        menuItemId: 'pizza-1',
        name: 'Margherita Pizza',
        price: 299,
        regularPrice: 349,
        discountSavings: 50,
        quantity: 1,
        prepTimeMinutes: 14,
      },
    ],
    5
  );

  const order1 = makeOrder({
    id: 'ord-1',
    orderNumber: 'VE-6001',
    customerUid: 'cust-1',
    customerName: 'Aarav',
    seatIds: ['t1-s1'],
    seatLabels: ['Seat 1'],
    items: [
      {
        menuItemId: 'pizza-1',
        name: 'Margherita Pizza',
        price: 299,
        regularPrice: 349,
        discountSavings: 50,
        quantity: 1,
        prepTimeMinutes: 14,
      },
    ],
    subtotal: order1Totals.subtotal,
    discountAmount: order1Totals.discountAmount,
    taxAmount: order1Totals.taxAmount,
    totalAmount: order1Totals.totalAmount,
    outstandingAmount: order1Totals.totalAmount,
    createdAt: 1700000001000,
  });

  // Order 1 paid & verified 100%
  const v1 = evaluateOwnerPaymentVerification(order1, order1.totalAmount);
  order1.verifiedPaidAmount = v1.nextVerifiedPaidAmount;
  order1.outstandingAmount = v1.nextOutstandingAmount;
  order1.paymentStatus = 'verified';
  order1.kitchenStatus = 'approved_sent_to_kitchen';
  order1.kitchenTicketIssued = true;

  let sessRecomputed = upsertSessionSummaryAndRecompute(
    [],
    buildSessionSummaryFromOrder(order1)
  );

  assert.equal(sessRecomputed.orderCount, 1);
  assert.equal(sessRecomputed.subtotal, 299);
  assert.equal(sessRecomputed.discountAmount, 50);
  assert.equal(sessRecomputed.taxAmount, 15);
  assert.equal(sessRecomputed.consolidatedTotal, 314);
  assert.equal(sessRecomputed.verifiedPaidTotal, 314);
  assert.equal(sessRecomputed.outstandingTotal, 0);
  assert.equal(sessRecomputed.billPaymentStatus, 'paid');

  // Later, same customer on Seat 1 orders an extra Cold Brew (Order 2) into SAME DiningSession
  const order2Totals = computeOrderTotalsWithDiscounts(
    [
      {
        menuItemId: 'bev-1',
        name: 'Hazelnut Cold Brew',
        price: 180,
        quantity: 1,
        prepTimeMinutes: 4,
      },
    ],
    5
  );

  const order2 = makeOrder({
    id: 'ord-2',
    orderNumber: 'VE-6002',
    customerUid: 'cust-1',
    customerName: 'Aarav',
    seatIds: ['t1-s1'],
    seatLabels: ['Seat 1'],
    items: [
      {
        menuItemId: 'bev-1',
        name: 'Hazelnut Cold Brew',
        price: 180,
        quantity: 1,
        prepTimeMinutes: 4,
      },
    ],
    subtotal: order2Totals.subtotal,
    discountAmount: 0,
    taxAmount: order2Totals.taxAmount,
    totalAmount: order2Totals.totalAmount,
    outstandingAmount: order2Totals.totalAmount,
    createdAt: 1700000050000,
  });

  sessRecomputed = upsertSessionSummaryAndRecompute(
    sessRecomputed.orderSummaries,
    buildSessionSummaryFromOrder(order2)
  );

  // Same session preserves Order 1's items & verified payment while adding Order 2's balance due
  assert.equal(sessRecomputed.orderCount, 2);
  assert.equal(sessRecomputed.verifiedOrderCount, 1);
  assert.equal(sessRecomputed.subtotal, 479); // 299 + 180
  assert.equal(sessRecomputed.discountAmount, 50);
  assert.equal(sessRecomputed.taxAmount, 24); // 15 + 9
  assert.equal(sessRecomputed.consolidatedTotal, 503); // 314 + 189
  assert.equal(sessRecomputed.verifiedPaidTotal, 314);
  assert.equal(sessRecomputed.outstandingTotal, 189);
  assert.equal(sessRecomputed.billPaymentStatus, 'partially_paid');

  // Verify item-wise non-PII summaries preserve chronological attribution & seat assignments
  const summary1 = sessRecomputed.orderSummaries[0];
  const summary2 = sessRecomputed.orderSummaries[1];
  assert.equal(summary1.items?.[0].name, 'Margherita Pizza');
  assert.equal(summary1.createdAt, 1700000001000);
  assert.equal(summary2.items?.[0].name, 'Hazelnut Cold Brew');
  assert.deepEqual(summary2.seatIds, ['t1-s1']);

  const session: DiningSession = {
    id: 'sess-tbl1',
    restaurantId: 'rest-1',
    tableId: 'tbl-1',
    tableNumber: 'T-01',
    billNumber: sessionBillNo,
    status: 'active',
    splitMode: 'consolidated',
    splitCount: 1,
    createdAt: 1700000001000,
    updatedAt: 1700000050000,
    ...sessRecomputed,
  };

  assert.equal(resolveSessionBillNumber(session), sessionBillNo);
  const viewTotals = getDefaultSessionTotals(session);
  assert.equal(viewTotals.consolidatedTotal, 503);
  assert.equal(viewTotals.verifiedPaidTotal, 314);
  assert.equal(viewTotals.outstandingTotal, 189);
  assert.equal(viewTotals.billPaymentStatus, 'partially_paid');
});

test('Partial payment on an added order blocks kitchen approval while earlier paid orders remain independent', () => {
  const ordPaid = makeOrder({
    id: 'ord-paid',
    orderNumber: 'VE-7001',
    customerUid: 'cust-a',
    customerName: 'Diya',
    seatIds: ['t1-s1'],
    totalAmount: 400,
    verifiedPaidAmount: 400,
    outstandingAmount: 0,
    paymentStatus: 'paid_awaiting_approval',
    kitchenStatus: 'awaiting_owner_approval',
  });
  const ordPartial = makeOrder({
    id: 'ord-partial',
    orderNumber: 'VE-7002',
    customerUid: 'cust-b',
    customerName: 'Rohan',
    seatIds: ['t1-s2'],
    totalAmount: 500,
    verifiedPaidAmount: 0,
    outstandingAmount: 500,
  });

  const partialCheck = evaluateOwnerPaymentVerification(ordPartial, 250);
  assert.equal(partialCheck.isFullPayment, false);
  assert.equal(partialCheck.nextPaymentStatus, 'partially_paid');
  assert.equal(partialCheck.nextKitchenStatus, 'awaiting_payment');

  ordPartial.verifiedPaidAmount = partialCheck.nextVerifiedPaidAmount;
  ordPartial.outstandingAmount = partialCheck.nextOutstandingAmount;
  ordPartial.paymentStatus = partialCheck.nextPaymentStatus;
  ordPartial.kitchenStatus = partialCheck.nextKitchenStatus;

  // Paid order CAN be approved for kitchen independently; partial order MUST stay blocked
  assert.equal(canApproveOrderForKitchen(ordPaid).allowed, true);
  assert.equal(canApproveOrderForKitchen(ordPartial).allowed, false);
});

test('Seat & Table occupancy lifecycle enforces Vacated -> Cleaning -> Free and blocks premature Table Free', () => {
  const makeSeat = (num: number, status: TableSeat['status']): TableSeat => ({
    id: `t1-s${num}`,
    restaurantId: 'rest-1',
    tableId: 't1',
    seatNumber: num,
    label: `Seat ${num}`,
    status,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  });

  // Initial: all 4 free
  let seats = [
    makeSeat(1, 'free'),
    makeSeat(2, 'free'),
    makeSeat(3, 'free'),
    makeSeat(4, 'free'),
  ];
  assert.equal(deriveTableOccupancyStatus('active', seats), 'free');
  assert.equal(canMarkTableFree(seats).allowed, true);

  // Guest 1 payment verified -> Seat 1 automatically occupied -> table Partially Occupied
  seats[0].status = 'occupied';
  assert.equal(deriveTableOccupancyStatus('active', seats), 'partially_occupied');
  assert.equal(canMarkTableFree(seats).allowed, false);

  // Guests on Seats 2, 3, 4 occupy -> table Fully Occupied
  seats[1].status = 'occupied';
  seats[2].status = 'occupied';
  seats[3].status = 'occupied';
  assert.equal(deriveTableOccupancyStatus('active', seats), 'fully_occupied');
  assert.equal(canMarkTableFree(seats).allowed, false);

  // Guest 1 vacates -> Seat 1 moves to 'cleaning' while Seats 2..4 remain occupied
  seats[0].status = 'cleaning';
  assert.equal(deriveTableOccupancyStatus('active', seats), 'partially_occupied');
  assert.equal(canMarkTableFree(seats).allowed, false);

  // Remaining guests vacate -> all seats in 'cleaning' -> table status 'cleaning', still blocked from Free
  seats[1].status = 'cleaning';
  seats[2].status = 'cleaning';
  seats[3].status = 'cleaning';
  assert.equal(deriveTableOccupancyStatus('active', seats), 'cleaning');
  assert.equal(canMarkTableFree(seats).allowed, false);

  // Staff complete cleaning on seats 1..3 -> seat 4 still cleaning -> still 'cleaning' & blocked
  seats[0].status = 'free';
  seats[1].status = 'free';
  seats[2].status = 'free';
  assert.equal(deriveTableOccupancyStatus('active', seats), 'cleaning');
  assert.equal(canMarkTableFree(seats).allowed, false);

  // Staff complete cleaning on seat 4 -> all seats 'free' -> table automatically 'free'
  seats[3].status = 'free';
  assert.equal(deriveTableOccupancyStatus('active', seats), 'free');
  assert.equal(canMarkTableFree(seats).allowed, true);
});
