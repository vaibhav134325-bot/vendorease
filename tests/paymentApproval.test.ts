import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSessionSummaryFromOrder,
  canApproveOrderForKitchen,
  computeOrderTotals,
  evaluateKitchenTransition,
  evaluateOwnerPaymentRejection,
  evaluateOwnerPaymentVerification,
  isOrderKitchenVisible,
  KITCHEN_STATUS_META,
  normalizeLegacyOrderFields,
  PAYMENT_STATUS_META,
  SESSION_BILL_STATUS_META,
  upsertSessionSummaryAndRecompute,
  validateCustomerPaymentSubmission,
} from '../src/lib/orderPaymentEngine';
import { Order, SessionOrderSummary } from '../src/types/vendorease';

function makeOrder(overrides: Partial<Order> = {}): Order {
  const totalAmount = overrides.totalAmount ?? 400;
  return {
    id: 'ord-1',
    restaurantId: 'rest-1',
    orderNumber: 'VE-1001',
    customerUid: 'cust-1',
    customerName: 'Aarav',
    customerPhone: '+91 98765 43210',
    orderType: 'dine_in',
    tableId: 't-1',
    tableNumber: 'T-01',
    seatIds: ['t-1-s1'],
    seatLabels: ['Seat 1'],
    partySize: 1,
    sessionId: 'sess-t1',
    isJointOrder: false,
    items: [
      {
        menuItemId: 'm-1',
        name: 'Truffle Mushroom Toast',
        price: 200,
        quantity: 2,
        prepTimeMinutes: 10,
      },
    ],
    subtotal: totalAmount,
    taxAmount: 0,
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

test('Status labels match required VendorEase terminology', () => {
  assert.equal(PAYMENT_STATUS_META.unpaid.label, 'Unpaid');
  assert.equal(PAYMENT_STATUS_META.payment_submitted.label, 'Payment Submitted');
  assert.equal(PAYMENT_STATUS_META.partially_paid.label, 'Partially Paid');
  assert.equal(
    PAYMENT_STATUS_META.paid_awaiting_approval.label,
    'Paid – Awaiting Owner Approval'
  );
  assert.equal(PAYMENT_STATUS_META.verified.label, 'Verified');
  assert.equal(PAYMENT_STATUS_META.rejected.label, 'Rejected');

  assert.equal(KITCHEN_STATUS_META.awaiting_payment.label, 'Awaiting Payment');
  assert.equal(
    KITCHEN_STATUS_META.awaiting_owner_approval.label,
    'Awaiting Owner Approval'
  );
  assert.equal(
    KITCHEN_STATUS_META.approved_sent_to_kitchen.label,
    'Approved – Sent to Kitchen'
  );
  assert.equal(KITCHEN_STATUS_META.preparing.label, 'Preparing');
  assert.equal(KITCHEN_STATUS_META.ready.label, 'Ready');
  assert.equal(KITCHEN_STATUS_META.served.label, 'Served');

  assert.equal(SESSION_BILL_STATUS_META.unpaid.label, 'Unpaid');
  assert.equal(SESSION_BILL_STATUS_META.partially_paid.label, 'Partially Paid');
  assert.equal(SESSION_BILL_STATUS_META.paid.label, 'Paid');
});

test('Scenario 1: Customer A pays 100%, owner verifies bank receipt & explicitly approves complete order for kitchen', () => {
  const orderA = makeOrder({
    id: 'ord-A',
    orderNumber: 'VE-2001',
    customerName: 'Customer A',
    totalAmount: 525,
    outstandingAmount: 525,
  });

  // Customer submits UTR claim -> never auto-verifies
  const submission = validateCustomerPaymentSubmission(orderA, 525);
  assert.equal(submission.nextPaymentStatus, 'payment_submitted');
  orderA.paymentStatus = submission.nextPaymentStatus;
  orderA.submittedAmount = submission.cleanSubmittedAmount;
  assert.equal(canApproveOrderForKitchen(orderA).allowed, false);
  assert.equal(isOrderKitchenVisible(orderA), false);

  // Step 1: Owner verifies 100% bank credit -> paid_awaiting_approval / awaiting_owner_approval
  const verification = evaluateOwnerPaymentVerification(orderA, 525);
  assert.equal(verification.isFullPayment, true);
  assert.equal(verification.nextVerifiedPaidAmount, 525);
  assert.equal(verification.nextOutstandingAmount, 0);
  assert.equal(verification.nextPaymentStatus, 'paid_awaiting_approval');
  assert.equal(verification.nextKitchenStatus, 'awaiting_owner_approval');

  orderA.verifiedPaidAmount = verification.nextVerifiedPaidAmount;
  orderA.outstandingAmount = verification.nextOutstandingAmount;
  orderA.paymentStatus = verification.nextPaymentStatus;
  orderA.kitchenStatus = verification.nextKitchenStatus;

  // Still not visible in kitchen until explicit Owner Approve Order
  assert.equal(isOrderKitchenVisible(orderA), false);
  const approvalCheck = canApproveOrderForKitchen(orderA);
  assert.equal(approvalCheck.allowed, true);

  // Step 2: Owner approves complete order for kitchen
  orderA.paymentStatus = 'verified';
  orderA.kitchenStatus = 'approved_sent_to_kitchen';
  orderA.kitchenTicketIssued = true;

  assert.equal(isOrderKitchenVisible(orderA), true);
  // Duplicate ticket issuance must be blocked
  assert.equal(canApproveOrderForKitchen(orderA).allowed, false);

  // Kitchen advances Preparing -> Ready -> Served
  evaluateKitchenTransition(orderA, 'preparing');
  orderA.kitchenStatus = 'preparing';
  evaluateKitchenTransition(orderA, 'ready');
  orderA.kitchenStatus = 'ready';
  evaluateKitchenTransition(orderA, 'served');
});

test('Scenario 2: Customer B has not paid -> stays unpaid/awaiting_payment and kitchen approval is strictly blocked', () => {
  const orderB = makeOrder({
    id: 'ord-B',
    orderNumber: 'VE-2002',
    customerName: 'Customer B',
    totalAmount: 300,
    outstandingAmount: 300,
  });

  assert.equal(orderB.paymentStatus, 'unpaid');
  assert.equal(orderB.kitchenStatus, 'awaiting_payment');
  assert.equal(isOrderKitchenVisible(orderB), false);

  const gate = canApproveOrderForKitchen(orderB);
  assert.equal(gate.allowed, false);
  assert.throws(() => evaluateKitchenTransition(orderB, 'preparing'));
});

test('Scenario 3: Customer C pays half (₹200 of ₹400) -> partially_paid, zero items sent to kitchen until remaining ₹200 is verified', () => {
  const orderC = makeOrder({
    id: 'ord-C',
    orderNumber: 'VE-2003',
    customerName: 'Customer C',
    totalAmount: 400,
    outstandingAmount: 400,
    items: [
      { menuItemId: 'm1', name: 'Dish 1', price: 200, quantity: 1, prepTimeMinutes: 10 },
      { menuItemId: 'm2', name: 'Dish 2', price: 200, quantity: 1, prepTimeMinutes: 10 },
    ],
  });

  // Customer claims ₹200 partial payment
  const sub1 = validateCustomerPaymentSubmission(orderC, 200);
  orderC.paymentStatus = sub1.nextPaymentStatus;
  orderC.submittedAmount = sub1.cleanSubmittedAmount;

  // Owner confirms ₹200 in bank
  const ver1 = evaluateOwnerPaymentVerification(orderC, 200);
  assert.equal(ver1.isFullPayment, false);
  assert.equal(ver1.nextVerifiedPaidAmount, 200);
  assert.equal(ver1.nextOutstandingAmount, 200);
  assert.equal(ver1.nextPaymentStatus, 'partially_paid');
  assert.equal(ver1.nextKitchenStatus, 'awaiting_payment');

  orderC.verifiedPaidAmount = ver1.nextVerifiedPaidAmount;
  orderC.outstandingAmount = ver1.nextOutstandingAmount;
  orderC.paymentStatus = ver1.nextPaymentStatus;
  orderC.kitchenStatus = ver1.nextKitchenStatus;

  // CRITICAL: Even though ₹200 covers Dish 1, partial payment must NEVER approve partial items
  assert.equal(canApproveOrderForKitchen(orderC).allowed, false);
  assert.equal(isOrderKitchenVisible(orderC), false);
  assert.throws(() => evaluateKitchenTransition(orderC, 'preparing'));

  // Exceeding remaining ₹200 must throw
  assert.throws(() => evaluateOwnerPaymentVerification(orderC, 250));

  // Customer pays remaining ₹200 -> owner verifies remaining ₹200
  const sub2 = validateCustomerPaymentSubmission(orderC, 200);
  orderC.paymentStatus = sub2.nextPaymentStatus;
  orderC.submittedAmount = sub2.cleanSubmittedAmount;

  const ver2 = evaluateOwnerPaymentVerification(orderC, 200);
  assert.equal(ver2.isFullPayment, true);
  assert.equal(ver2.nextVerifiedPaidAmount, 400);
  assert.equal(ver2.nextOutstandingAmount, 0);
  assert.equal(ver2.nextPaymentStatus, 'paid_awaiting_approval');
  assert.equal(ver2.nextKitchenStatus, 'awaiting_owner_approval');

  orderC.verifiedPaidAmount = ver2.nextVerifiedPaidAmount;
  orderC.outstandingAmount = ver2.nextOutstandingAmount;
  orderC.paymentStatus = ver2.nextPaymentStatus;
  orderC.kitchenStatus = ver2.nextKitchenStatus;

  assert.equal(canApproveOrderForKitchen(orderC).allowed, true);
});

test('Scenario 4: Joint group order placed by two customers -> requires 100% combined payment before kitchen approval', () => {
  const totals = computeOrderTotals(
    [
      { menuItemId: 'm1', name: 'Pizza', price: 450, quantity: 1, prepTimeMinutes: 12 },
      { menuItemId: 'm2', name: 'Cold Brew', price: 150, quantity: 2, prepTimeMinutes: 4 },
    ],
    5
  );
  // subtotal 750, 5% GST = 38 -> total 788
  assert.equal(totals.subtotal, 750);
  assert.equal(totals.taxAmount, 38);
  assert.equal(totals.totalAmount, 788);

  const jointOrder = makeOrder({
    id: 'ord-joint',
    orderNumber: 'VE-2004',
    customerName: 'Riya',
    isJointOrder: true,
    jointParticipants: ['Riya', 'Kabir'],
    seatIds: ['t-1-s1', 't-1-s2'],
    seatLabels: ['Seat 1', 'Seat 2'],
    partySize: 2,
    totalAmount: totals.totalAmount,
    outstandingAmount: totals.totalAmount,
  });

  // Riya pays her ₹394 half -> owner verifies ₹394 -> joint order stays held
  const halfVer = evaluateOwnerPaymentVerification(jointOrder, 394);
  assert.equal(halfVer.isFullPayment, false);
  assert.equal(halfVer.nextPaymentStatus, 'partially_paid');
  jointOrder.verifiedPaidAmount = halfVer.nextVerifiedPaidAmount;
  jointOrder.outstandingAmount = halfVer.nextOutstandingAmount;
  jointOrder.paymentStatus = halfVer.nextPaymentStatus;
  jointOrder.kitchenStatus = halfVer.nextKitchenStatus;
  assert.equal(canApproveOrderForKitchen(jointOrder).allowed, false);
  assert.equal(isOrderKitchenVisible(jointOrder), false);

  // Rejecting a later bad UTR keeps partially_paid intact rather than erasing confirmed ₹394
  const rejectEval = evaluateOwnerPaymentRejection(jointOrder);
  assert.equal(rejectEval.nextPaymentStatus, 'partially_paid');
  assert.equal(rejectEval.nextKitchenStatus, 'awaiting_payment');

  // Kabir pays remaining ₹394 -> combined ₹788 verified -> now eligible for kitchen approval
  const fullVer = evaluateOwnerPaymentVerification(jointOrder, 394);
  assert.equal(fullVer.isFullPayment, true);
  assert.equal(fullVer.nextPaymentStatus, 'paid_awaiting_approval');
  jointOrder.verifiedPaidAmount = fullVer.nextVerifiedPaidAmount;
  jointOrder.outstandingAmount = fullVer.nextOutstandingAmount;
  jointOrder.paymentStatus = fullVer.nextPaymentStatus;
  jointOrder.kitchenStatus = fullVer.nextKitchenStatus;
  assert.equal(canApproveOrderForKitchen(jointOrder).allowed, true);
});

test('Scenario 5: Four customers at one table -> independent processing + consolidated session transitions Unpaid -> Partially Paid -> Paid', () => {
  const c1 = makeOrder({
    id: 'ord-1',
    orderNumber: 'VE-3001',
    customerName: 'Guest 1',
    seatLabels: ['Seat 1'],
    totalAmount: 300,
    outstandingAmount: 300,
  });
  const c2 = makeOrder({
    id: 'ord-2',
    orderNumber: 'VE-3002',
    customerName: 'Guest 2',
    seatLabels: ['Seat 2'],
    totalAmount: 450,
    outstandingAmount: 450,
  });
  const c3 = makeOrder({
    id: 'ord-3',
    orderNumber: 'VE-3003',
    customerName: 'Guest 3',
    seatLabels: ['Seat 3'],
    totalAmount: 250,
    outstandingAmount: 250,
  });
  const c4 = makeOrder({
    id: 'ord-4',
    orderNumber: 'VE-3004',
    customerName: 'Guest 4',
    seatLabels: ['Seat 4'],
    totalAmount: 500,
    outstandingAmount: 500,
  });

  // Initial session state as all 4 place orders (all unpaid)
  let summaries: SessionOrderSummary[] = [];
  let sessionState = upsertSessionSummaryAndRecompute(summaries, buildSessionSummaryFromOrder(c1));
  sessionState = upsertSessionSummaryAndRecompute(
    sessionState.orderSummaries,
    buildSessionSummaryFromOrder(c2)
  );
  sessionState = upsertSessionSummaryAndRecompute(
    sessionState.orderSummaries,
    buildSessionSummaryFromOrder(c3)
  );
  sessionState = upsertSessionSummaryAndRecompute(
    sessionState.orderSummaries,
    buildSessionSummaryFromOrder(c4)
  );

  assert.equal(sessionState.consolidatedTotal, 1500);
  assert.equal(sessionState.verifiedPaidTotal, 0);
  assert.equal(sessionState.outstandingTotal, 1500);
  assert.equal(sessionState.orderCount, 4);
  assert.equal(sessionState.verifiedOrderCount, 0);
  assert.equal(sessionState.billPaymentStatus, 'unpaid');

  // Guest 1 & Guest 2 pay 100%, verified & approved independently -> go straight to Kitchen
  for (const guestOrder of [c1, c2]) {
    const v = evaluateOwnerPaymentVerification(guestOrder, guestOrder.totalAmount);
    guestOrder.verifiedPaidAmount = v.nextVerifiedPaidAmount;
    guestOrder.outstandingAmount = v.nextOutstandingAmount;
    guestOrder.paymentStatus = 'verified';
    guestOrder.kitchenStatus = 'approved_sent_to_kitchen';
    guestOrder.kitchenTicketIssued = true;
    sessionState = upsertSessionSummaryAndRecompute(
      sessionState.orderSummaries,
      buildSessionSummaryFromOrder(guestOrder)
    );
  }

  // Guest 3 pays half (₹125 of ₹250), Guest 4 stays unpaid
  const v3Partial = evaluateOwnerPaymentVerification(c3, 125);
  c3.verifiedPaidAmount = v3Partial.nextVerifiedPaidAmount;
  c3.outstandingAmount = v3Partial.nextOutstandingAmount;
  c3.paymentStatus = v3Partial.nextPaymentStatus;
  c3.kitchenStatus = v3Partial.nextKitchenStatus;
  sessionState = upsertSessionSummaryAndRecompute(
    sessionState.orderSummaries,
    buildSessionSummaryFromOrder(c3)
  );

  assert.equal(isOrderKitchenVisible(c1), true);
  assert.equal(isOrderKitchenVisible(c2), true);
  assert.equal(isOrderKitchenVisible(c3), false);
  assert.equal(isOrderKitchenVisible(c4), false);

  // Guest 1 & 2 can prepare & serve while Guest 3 & 4 remain held
  evaluateKitchenTransition(c1, 'preparing');
  c1.kitchenStatus = 'preparing';
  assert.equal(sessionState.consolidatedTotal, 1500);
  assert.equal(sessionState.verifiedPaidTotal, 875); // 300 + 450 + 125
  assert.equal(sessionState.outstandingTotal, 625);
  assert.equal(sessionState.verifiedOrderCount, 2);
  assert.equal(sessionState.billPaymentStatus, 'partially_paid');

  // Guest 3 pays remaining ₹125 & Guest 4 pays ₹500 -> both verified & approved
  const v3Final = evaluateOwnerPaymentVerification(c3, 125);
  c3.verifiedPaidAmount = v3Final.nextVerifiedPaidAmount;
  c3.outstandingAmount = v3Final.nextOutstandingAmount;
  c3.paymentStatus = 'verified';
  c3.kitchenStatus = 'approved_sent_to_kitchen';
  c3.kitchenTicketIssued = true;

  const v4Full = evaluateOwnerPaymentVerification(c4, 500);
  c4.verifiedPaidAmount = v4Full.nextVerifiedPaidAmount;
  c4.outstandingAmount = v4Full.nextOutstandingAmount;
  c4.paymentStatus = 'verified';
  c4.kitchenStatus = 'approved_sent_to_kitchen';
  c4.kitchenTicketIssued = true;

  sessionState = upsertSessionSummaryAndRecompute(
    sessionState.orderSummaries,
    buildSessionSummaryFromOrder(c3)
  );
  sessionState = upsertSessionSummaryAndRecompute(
    sessionState.orderSummaries,
    buildSessionSummaryFromOrder(c4)
  );

  assert.equal(sessionState.consolidatedTotal, 1500);
  assert.equal(sessionState.verifiedPaidTotal, 1500);
  assert.equal(sessionState.outstandingTotal, 0);
  assert.equal(sessionState.verifiedOrderCount, 4);
  assert.equal(sessionState.billPaymentStatus, 'paid');
});

test('Legacy pre-upgrade Firestore orders normalize safely', () => {
  const normVerified = normalizeLegacyOrderFields({
    totalAmount: 350,
    status: 'payment_verified',
  });
  assert.equal(normVerified.paymentStatus, 'verified');
  assert.equal(normVerified.kitchenStatus, 'approved_sent_to_kitchen');
  assert.equal(normVerified.kitchenTicketIssued, true);
  assert.equal(normVerified.outstandingAmount, 0);

  const normPending = normalizeLegacyOrderFields({
    totalAmount: 350,
    status: 'awaiting_payment_verification',
    upiReferenceInput: '412345678901',
  });
  assert.equal(normPending.paymentStatus, 'payment_submitted');
  assert.equal(normPending.kitchenStatus, 'awaiting_payment');
  assert.equal(normPending.kitchenTicketIssued, false);
  assert.equal(normPending.verifiedPaidAmount, 0);
  assert.equal(normPending.outstandingAmount, 350);
});
