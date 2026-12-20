import {
  Order,
  OrderItem,
  SharedDishAssignment,
  SplitBillAllocatedLine,
  SplitBillMethod,
  SplitBillOverallStatus,
  SplitBillParticipantRecord,
  SplitBillSessionRecord,
  SplitParticipantPaymentStatus,
} from '../types/vendorease';

function toPaise(amount: number): number {
  return Math.round((Number.isFinite(amount) ? amount : 0) * 100);
}

function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function normalizePaymentReference(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function buildSplitBillDocId(restaurantId: string, sessionId: string): string {
  return `${restaurantId}__split__${sessionId}`.slice(0, 140);
}

export function buildParticipantDocId(splitBillId: string, participantId: string): string {
  return `${splitBillId}__${participantId}`.slice(0, 160);
}

/**
 * Exact largest-remainder equal split in paise so sum(shares) === total EXACTLY.
 */
export function calculateEqualSplitShares(totalAmount: number, peopleCount: number): number[] {
  const count = Math.max(1, Math.min(20, Math.floor(peopleCount)));
  const totalPaise = Math.max(0, toPaise(totalAmount));
  const base = Math.floor(totalPaise / count);
  const remainder = totalPaise - base * count;

  const shares: number[] = [];
  for (let i = 0; i < count; i += 1) {
    shares.push(fromPaise(base + (i < remainder ? 1 : 0)));
  }
  return shares;
}

/**
 * Distributes tax, discount, and other charges proportionately across food subtotals
 * with largest-remainder rounding so NO participant is double-taxed and totals match EXACTLY.
 */
export function allocateProportionateAmount(
  targetTotal: number,
  weights: number[]
): number[] {
  const n = weights.length;
  if (n === 0) return [];
  const targetPaise = toPaise(targetTotal);
  if (targetPaise === 0) return weights.map(() => 0);

  const safeWeights = weights.map((w) => Math.max(0, toPaise(w)));
  const weightSum = safeWeights.reduce((a, b) => a + b, 0);
  if (weightSum === 0) {
    return calculateEqualSplitShares(fromPaise(targetPaise), n);
  }

  const raw = safeWeights.map((w, idx) => {
    const exact = (targetPaise * w) / weightSum;
    const floored = Math.floor(exact);
    return { idx, floored, frac: exact - floored };
  });

  const used = raw.reduce((s, r) => s + r.floored, 0);
  let rem = targetPaise - used;
  const sorted = [...raw].sort((a, b) => b.frac - a.frac || a.idx - b.idx);
  for (let i = 0; i < sorted.length && rem > 0; i += 1) {
    sorted[i].floored += 1;
    rem -= 1;
  }

  const out = new Array<number>(n).fill(0);
  for (const r of raw) out[r.idx] = fromPaise(r.floored);
  return out;
}

export interface BillLineSource {
  itemKey: string;
  menuItemId: string;
  itemName: string;
  variantLabel?: string;
  quantity: number;
  unitPrice: number;
  totalLineAmount: number;
}

export function extractBillLinesFromOrders(orders: Order[]): BillLineSource[] {
  const lines: BillLineSource[] = [];
  for (const ord of orders) {
    ord.items.forEach((item: OrderItem, idx: number) => {
      const unitPrice = fromPaise(toPaise(item.price));
      const qty = Math.max(1, item.quantity);
      lines.push({
        itemKey: `${ord.id}:${idx}:${item.menuItemId}`,
        menuItemId: item.menuItemId,
        itemName: item.name,
        variantLabel: item.variantLabel,
        quantity: qty,
        unitPrice,
        totalLineAmount: fromPaise(toPaise(unitPrice * qty)),
      });
    });
  }
  return lines;
}

export interface ConsolidatedTotalsInput {
  foodSubtotal: number;
  taxAmount: number;
  discountAmount: number;
  otherCharges: number;
}

export function computeConsolidatedGrandTotal(totals: ConsolidatedTotalsInput): number {
  const grandPaise = Math.max(
    0,
    toPaise(totals.foodSubtotal) +
      toPaise(totals.taxAmount) +
      toPaise(totals.otherCharges) -
      toPaise(totals.discountAmount)
  );
  return fromPaise(grandPaise);
}

export function deriveOverallSplitBillStatus(
  grandTotal: number,
  totalVerifiedPayment: number
): SplitBillOverallStatus {
  const grandPaise = toPaise(grandTotal);
  const paidPaise = toPaise(totalVerifiedPayment);
  if (grandPaise > 0 && paidPaise >= grandPaise) return 'paid';
  if (paidPaise > 0) return 'partially_paid';
  return 'unpaid';
}

export function computeEqualSplitParticipants(params: {
  splitBillId: string;
  restaurantId: string;
  sessionId: string;
  billNumber: string;
  participantNames: string[];
  seatLabels?: string[];
  totals: ConsolidatedTotalsInput;
  existingParticipants?: SplitBillParticipantRecord[];
}): SplitBillParticipantRecord[] {
  const now = Date.now();
  const count = Math.max(1, Math.min(20, params.participantNames.length));
  const grandTotal = computeConsolidatedGrandTotal(params.totals);
  const grandShares = calculateEqualSplitShares(grandTotal, count);
  const foodShares = calculateEqualSplitShares(params.totals.foodSubtotal, count);
  const taxShares = calculateEqualSplitShares(params.totals.taxAmount, count);
  const discountShares = calculateEqualSplitShares(params.totals.discountAmount, count);
  const otherShares = calculateEqualSplitShares(params.totals.otherCharges, count);

  const existingByPid = new Map(
    (params.existingParticipants || []).map((p) => [p.participantId, p])
  );

  return params.participantNames.slice(0, count).map((rawName, idx) => {
    const participantId = `p-${idx + 1}`;
    const prev = existingByPid.get(participantId);
    const allocatedAmount = grandShares[idx];
    const paidAmount = prev ? prev.paidAmount : 0;
    const remainingBalance = fromPaise(Math.max(0, toPaise(allocatedAmount) - toPaise(paidAmount)));
    const paymentStatus: SplitParticipantPaymentStatus = prev
      ? deriveParticipantStatusAfterRecalc(prev.paymentStatus, allocatedAmount, paidAmount)
      : 'unpaid';
    const kitchenEligible = allocatedAmount > 0 && remainingBalance === 0 && paymentStatus === 'verified';

    return {
      id: buildParticipantDocId(params.splitBillId, participantId),
      splitBillId: params.splitBillId,
      restaurantId: params.restaurantId,
      sessionId: params.sessionId,
      participantId,
      displayName: (rawName.trim() || `Person ${idx + 1}`).slice(0, 60),
      seatLabel: params.seatLabels?.[idx] || prev?.seatLabel || `Seat ${idx + 1}`,
      customerUid: prev?.customerUid ?? null,
      allocatedItems: prev?.allocatedItems ?? [],
      foodSubtotal: foodShares[idx],
      taxShare: taxShares[idx],
      discountShare: discountShares[idx],
      otherChargeShare: otherShares[idx],
      allocatedAmount,
      submittedAmount: prev?.submittedAmount ?? 0,
      paidAmount,
      remainingBalance,
      paymentStatus,
      paymentReference: prev?.paymentReference ?? '',
      verificationStatus: prev?.verificationStatus ?? 'not_submitted',
      verifiedByUid: prev?.verifiedByUid ?? null,
      verifiedAt: prev?.verifiedAt ?? null,
      kitchenEligible,
      kitchenApproved: prev?.kitchenApproved ?? false,
      kitchenApprovedAt: prev?.kitchenApprovedAt ?? null,
      receiptNumber: prev?.receiptNumber ?? `${params.billNumber}-P${idx + 1}`,
      rejectionReason: prev?.rejectionReason,
      refundAmount: prev?.refundAmount,
      refundReason: prev?.refundReason,
      updatedAt: now,
    };
  });
}

export function deriveParticipantStatusAfterRecalc(
  prevStatus: SplitParticipantPaymentStatus,
  allocatedAmount: number,
  paidAmount: number
): SplitParticipantPaymentStatus {
  if (prevStatus === 'refunded') return 'refunded';
  const allocP = toPaise(allocatedAmount);
  const paidP = toPaise(paidAmount);
  if (allocP > 0 && paidP >= allocP) return 'verified';
  if (paidP > 0) return 'partially_paid';
  if (prevStatus === 'payment_submitted' || prevStatus === 'verification_pending') return prevStatus;
  if (prevStatus === 'failed') return 'failed';
  return 'unpaid';
}

export interface ItemAssignmentInput {
  itemKey: string;
  participantShares: Record<string, number>; // participantId -> share units (supports fractional shares for shared dish!)
}

export function computeItemWiseSplit(params: {
  splitBillId: string;
  restaurantId: string;
  sessionId: string;
  billNumber: string;
  participantNames: string[];
  seatLabels?: string[];
  lines: BillLineSource[];
  assignments: ItemAssignmentInput[];
  totals: ConsolidatedTotalsInput;
  existingParticipants?: SplitBillParticipantRecord[];
}): {
  participants: SplitBillParticipantRecord[];
  sharedItemsSummary: SharedDishAssignment[];
  unassignedLineCount: number;
  isValidCompleteAllocation: boolean;
  validationError: string | null;
} {
  const now = Date.now();
  const count = Math.max(1, Math.min(20, params.participantNames.length));
  const pids = params.participantNames.slice(0, count).map((_, idx) => `p-${idx + 1}`);
  const existingByPid = new Map(
    (params.existingParticipants || []).map((p) => [p.participantId, p])
  );

  const allocMap = new Map<string, SplitBillAllocatedLine[]>();
  const foodPaiseByPid = new Map<string, number>();
  for (const pid of pids) {
    allocMap.set(pid, []);
    foodPaiseByPid.set(pid, 0);
  }

  const assignmentByKey = new Map(params.assignments.map((a) => [a.itemKey, a]));
  const sharedItemsSummary: SharedDishAssignment[] = [];
  let unassignedLineCount = 0;

  for (const line of params.lines) {
    const asgn = assignmentByKey.get(line.itemKey);
    const entries = asgn
      ? Object.entries(asgn.participantShares).filter(([pid, units]) => pids.includes(pid) && units > 0)
      : [];

    const assignedUnits = entries.reduce((sum, [, units]) => sum + units, 0);
    const unassignedUnits = Math.max(0, Math.round((line.quantity - assignedUnits) * 1000) / 1000);
    if (unassignedUnits > 0.001) {
      unassignedLineCount += 1;
    }

    const totalAssignedForLine = assignedUnits > 0 ? assignedUnits : line.quantity;
    const isShared = entries.length > 1;
    const linePaise = toPaise(line.totalLineAmount);

    // Split line cost strictly in proportion to share units (no rounding loss)
    const shareWeights = entries.map(([, units]) => (units / totalAssignedForLine) * line.quantity);
    const allocatedPaiseAmounts =
      entries.length > 0 && unassignedUnits <= 0.001
        ? allocateProportionateAmount(line.totalLineAmount, shareWeights).map(toPaise)
        : entries.map(([, units]) => Math.round((linePaise * units) / line.quantity));

    const summaryAssignments: SharedDishAssignment['assignments'] = [];
    entries.forEach(([pid, units], idx) => {
      const sharePaise = allocatedPaiseAmounts[idx] ?? 0;
      const shareAmount = fromPaise(sharePaise);
      foodPaiseByPid.set(pid, (foodPaiseByPid.get(pid) ?? 0) + sharePaise);
      allocMap.get(pid)!.push({
        itemKey: line.itemKey,
        menuItemId: line.menuItemId,
        itemName: line.itemName,
        variantLabel: line.variantLabel,
        quantityPortion: Math.round(units * 100) / 100,
        unitPrice: line.unitPrice,
        foodAmount: shareAmount,
        isShared,
      });
      summaryAssignments.push({
        participantId: pid,
        shareUnits: Math.round(units * 100) / 100,
        shareAmount,
      });
    });

    sharedItemsSummary.push({
      itemKey: line.itemKey,
      menuItemId: line.menuItemId,
      itemName: line.itemName,
      unitPrice: line.unitPrice,
      totalQuantity: line.quantity,
      totalLineAmount: line.totalLineAmount,
      assignments: summaryAssignments,
      unassignedUnits,
      isFullyPaidAndVerified: false, // recalculated once participant payment statuses are known
    });
  }

  const foodSubtotals = pids.map((pid) => fromPaise(foodPaiseByPid.get(pid) ?? 0));
  const taxShares = allocateProportionateAmount(params.totals.taxAmount, foodSubtotals);
  const discountShares = allocateProportionateAmount(params.totals.discountAmount, foodSubtotals);
  const otherShares = allocateProportionateAmount(params.totals.otherCharges, foodSubtotals);

  const participants: SplitBillParticipantRecord[] = pids.map((participantId, idx) => {
    const prev = existingByPid.get(participantId);
    const allocatedAmount = computeConsolidatedGrandTotal({
      foodSubtotal: foodSubtotals[idx],
      taxAmount: taxShares[idx],
      discountAmount: discountShares[idx],
      otherCharges: otherShares[idx],
    });
    const paidAmount = prev ? prev.paidAmount : 0;
    const remainingBalance = fromPaise(Math.max(0, toPaise(allocatedAmount) - toPaise(paidAmount)));
    const paymentStatus: SplitParticipantPaymentStatus = prev
      ? deriveParticipantStatusAfterRecalc(prev.paymentStatus, allocatedAmount, paidAmount)
      : 'unpaid';
    const kitchenEligible = allocatedAmount > 0 && remainingBalance === 0 && paymentStatus === 'verified';

    return {
      id: buildParticipantDocId(params.splitBillId, participantId),
      splitBillId: params.splitBillId,
      restaurantId: params.restaurantId,
      sessionId: params.sessionId,
      participantId,
      displayName: (params.participantNames[idx]?.trim() || `Person ${idx + 1}`).slice(0, 60),
      seatLabel: params.seatLabels?.[idx] || prev?.seatLabel || `Seat ${idx + 1}`,
      customerUid: prev?.customerUid ?? null,
      allocatedItems: allocMap.get(participantId) ?? [],
      foodSubtotal: foodSubtotals[idx],
      taxShare: taxShares[idx],
      discountShare: discountShares[idx],
      otherChargeShare: otherShares[idx],
      allocatedAmount,
      submittedAmount: prev?.submittedAmount ?? 0,
      paidAmount,
      remainingBalance,
      paymentStatus,
      paymentReference: prev?.paymentReference ?? '',
      verificationStatus: prev?.verificationStatus ?? 'not_submitted',
      verifiedByUid: prev?.verifiedByUid ?? null,
      verifiedAt: prev?.verifiedAt ?? null,
      kitchenEligible,
      kitchenApproved: prev?.kitchenApproved ?? false,
      kitchenApprovedAt: prev?.kitchenApprovedAt ?? null,
      receiptNumber: prev?.receiptNumber ?? `${params.billNumber}-P${idx + 1}`,
      rejectionReason: prev?.rejectionReason,
      refundAmount: prev?.refundAmount,
      refundReason: prev?.refundReason,
      updatedAt: now,
    };
  });

  // Update shared dish verification flags strictly based on ALL co-payers being fully paid & verified!
  const enrichedShared = evaluateSharedDishReadiness(sharedItemsSummary, participants);

  // Enforce: a participant cannot be kitchenEligible if ANY shared dish assigned to them is NOT 100% paid & verified
  const blockedPids = new Set<string>();
  for (const sh of enrichedShared) {
    if (sh.assignments.length > 1 && !sh.isFullyPaidAndVerified) {
      sh.assignments.forEach((a) => blockedPids.add(a.participantId));
    }
  }
  for (const p of participants) {
    if (blockedPids.has(p.participantId)) {
      p.kitchenEligible = false;
    }
  }

  return {
    participants,
    sharedItemsSummary: enrichedShared,
    unassignedLineCount,
    isValidCompleteAllocation: unassignedLineCount === 0,
    validationError:
      unassignedLineCount > 0
        ? `${unassignedLineCount} item(s) still have unassigned quantities. Assign every item before confirming.`
        : null,
  };
}

export function evaluateSharedDishReadiness(
  sharedItems: SharedDishAssignment[],
  participants: SplitBillParticipantRecord[]
): SharedDishAssignment[] {
  const byPid = new Map(participants.map((p) => [p.participantId, p]));
  return sharedItems.map((sh) => {
    if (sh.unassignedUnits > 0.001 || sh.assignments.length === 0) {
      return { ...sh, isFullyPaidAndVerified: false };
    }
    const allPaid = sh.assignments.every((a) => {
      const p = byPid.get(a.participantId);
      return Boolean(p && p.paymentStatus === 'verified' && p.remainingBalance === 0);
    });
    return { ...sh, isFullyPaidAndVerified: allPaid };
  });
}

export function computeCustomAmountSplit(params: {
  splitBillId: string;
  restaurantId: string;
  sessionId: string;
  billNumber: string;
  entries: Array<{ displayName: string; seatLabel?: string; customAmount: number | null }>;
  totals: ConsolidatedTotalsInput;
  existingParticipants?: SplitBillParticipantRecord[];
}): {
  participants: SplitBillParticipantRecord[];
  remainingUnallocated: number;
  isValid: boolean;
  validationError: string | null;
} {
  const now = Date.now();
  const grandTotal = computeConsolidatedGrandTotal(params.totals);
  const grandPaise = toPaise(grandTotal);
  const existingByPid = new Map(
    (params.existingParticipants || []).map((p) => [p.participantId, p])
  );

  // Sum explicit custom amounts; auto-assign remaining to entries with customAmount === null
  const explicitSumPaise = params.entries.reduce(
    (sum, e) => sum + (e.customAmount !== null && Number.isFinite(e.customAmount) ? Math.max(0, toPaise(e.customAmount)) : 0),
    0
  );
  if (explicitSumPaise > grandPaise) {
    return {
      participants: [],
      remainingUnallocated: fromPaise(grandPaise - explicitSumPaise),
      isValid: false,
      validationError: `Custom amounts (₹${fromPaise(explicitSumPaise)}) exceed the bill total (₹${grandTotal}).`,
    };
  }

  const nullEntriesCount = params.entries.filter((e) => e.customAmount === null).length;
  const remainingPaise = grandPaise - explicitSumPaise;
  const autoShares =
    nullEntriesCount > 0 ? calculateEqualSplitShares(fromPaise(remainingPaise), nullEntriesCount) : [];
  let autoIdx = 0;

  const finalAmounts = params.entries.map((e) => {
    if (e.customAmount !== null && Number.isFinite(e.customAmount)) {
      return fromPaise(Math.max(0, toPaise(e.customAmount)));
    }
    const amt = autoShares[autoIdx] ?? 0;
    autoIdx += 1;
    return amt;
  });

  const allocatedSumPaise = finalAmounts.reduce((s, a) => s + toPaise(a), 0);
  const remainingUnallocated = fromPaise(grandPaise - allocatedSumPaise);

  const foodShares = allocateProportionateAmount(params.totals.foodSubtotal, finalAmounts);
  const taxShares = allocateProportionateAmount(params.totals.taxAmount, finalAmounts);
  const discountShares = allocateProportionateAmount(params.totals.discountAmount, finalAmounts);
  const otherShares = allocateProportionateAmount(params.totals.otherCharges, finalAmounts);

  const participants: SplitBillParticipantRecord[] = params.entries.map((entry, idx) => {
    const participantId = `p-${idx + 1}`;
    const prev = existingByPid.get(participantId);
    const allocatedAmount = finalAmounts[idx];
    const paidAmount = prev ? prev.paidAmount : 0;
    const remainingBalance = fromPaise(Math.max(0, toPaise(allocatedAmount) - toPaise(paidAmount)));
    const paymentStatus: SplitParticipantPaymentStatus = prev
      ? deriveParticipantStatusAfterRecalc(prev.paymentStatus, allocatedAmount, paidAmount)
      : 'unpaid';
    const kitchenEligible = allocatedAmount > 0 && remainingBalance === 0 && paymentStatus === 'verified';

    return {
      id: buildParticipantDocId(params.splitBillId, participantId),
      splitBillId: params.splitBillId,
      restaurantId: params.restaurantId,
      sessionId: params.sessionId,
      participantId,
      displayName: (entry.displayName.trim() || `Person ${idx + 1}`).slice(0, 60),
      seatLabel: entry.seatLabel || prev?.seatLabel || `Seat ${idx + 1}`,
      customerUid: prev?.customerUid ?? null,
      allocatedItems: prev?.allocatedItems ?? [],
      foodSubtotal: foodShares[idx],
      taxShare: taxShares[idx],
      discountShare: discountShares[idx],
      otherChargeShare: otherShares[idx],
      allocatedAmount,
      submittedAmount: prev?.submittedAmount ?? 0,
      paidAmount,
      remainingBalance,
      paymentStatus,
      paymentReference: prev?.paymentReference ?? '',
      verificationStatus: prev?.verificationStatus ?? 'not_submitted',
      verifiedByUid: prev?.verifiedByUid ?? null,
      verifiedAt: prev?.verifiedAt ?? null,
      kitchenEligible,
      kitchenApproved: prev?.kitchenApproved ?? false,
      kitchenApprovedAt: prev?.kitchenApprovedAt ?? null,
      receiptNumber: prev?.receiptNumber ?? `${params.billNumber}-P${idx + 1}`,
      rejectionReason: prev?.rejectionReason,
      refundAmount: prev?.refundAmount,
      refundReason: prev?.refundReason,
      updatedAt: now,
    };
  });

  const isBalanced = Math.abs(grandPaise - allocatedSumPaise) <= 1;
  return {
    participants,
    remainingUnallocated,
    isValid: isBalanced,
    validationError: isBalanced
      ? null
      : `₹${remainingUnallocated.toFixed(2)} still unallocated. Assign the remaining balance before submitting.`,
  };
}

export function evaluateParticipantPaymentSubmission(params: {
  participant: SplitBillParticipantRecord;
  submittedAmount: number;
  paymentReference: string;
  usedPaymentReferences: string[];
}): { allowed: boolean; normalizedRef: string; error?: string } {
  const amtPaise = toPaise(params.submittedAmount);
  const remPaise = toPaise(params.participant.remainingBalance);
  if (amtPaise <= 0) {
    return { allowed: false, normalizedRef: '', error: 'Enter a valid payment amount greater than ₹0.' };
  }
  if (amtPaise > remPaise) {
    return {
      allowed: false,
      normalizedRef: '',
      error: `Payment exceeds ${params.participant.displayName}'s remaining balance of ₹${params.participant.remainingBalance.toFixed(2)}.`,
    };
  }
  const normalizedRef = normalizePaymentReference(params.paymentReference);
  if (normalizedRef.length < 4) {
    return { allowed: false, normalizedRef, error: 'Enter a valid bank UTR / payment reference (min 4 characters).' };
  }
  const duplicate = params.usedPaymentReferences.some(
    (ref) => normalizePaymentReference(ref) === normalizedRef
  );
  if (duplicate) {
    return {
      allowed: false,
      normalizedRef,
      error: `Duplicate payment reference "${normalizedRef}" has already been submitted on this bill.`,
    };
  }
  return { allowed: true, normalizedRef };
}

export function evaluateOwnerParticipantVerification(params: {
  participant: SplitBillParticipantRecord;
  verifiedCreditAmount: number;
  sharedItemsSummary: SharedDishAssignment[];
  allParticipants: SplitBillParticipantRecord[];
}): {
  newPaidAmount: number;
  newRemainingBalance: number;
  newPaymentStatus: SplitParticipantPaymentStatus;
  newVerificationStatus: SplitBillParticipantRecord['verificationStatus'];
  kitchenEligible: boolean;
  sharedItemsUpdated: SharedDishAssignment[];
  isFullVerification: boolean;
  error?: string;
} {
  const addPaise = toPaise(params.verifiedCreditAmount);
  if (addPaise <= 0) {
    return {
      newPaidAmount: params.participant.paidAmount,
      newRemainingBalance: params.participant.remainingBalance,
      newPaymentStatus: params.participant.paymentStatus,
      newVerificationStatus: params.participant.verificationStatus,
      kitchenEligible: params.participant.kitchenEligible,
      sharedItemsUpdated: params.sharedItemsSummary,
      isFullVerification: false,
      error: 'Verified bank credit amount must be greater than ₹0.',
    };
  }
  const allocPaise = toPaise(params.participant.allocatedAmount);
  const currentPaidPaise = toPaise(params.participant.paidAmount);
  if (currentPaidPaise + addPaise > allocPaise) {
    return {
      newPaidAmount: params.participant.paidAmount,
      newRemainingBalance: params.participant.remainingBalance,
      newPaymentStatus: params.participant.paymentStatus,
      newVerificationStatus: params.participant.verificationStatus,
      kitchenEligible: params.participant.kitchenEligible,
      sharedItemsUpdated: params.sharedItemsSummary,
      isFullVerification: false,
      error: `Cannot verify more than the allocated amount of ₹${params.participant.allocatedAmount.toFixed(2)}.`,
    };
  }

  const newPaidPaise = currentPaidPaise + addPaise;
  const newRemainingPaise = Math.max(0, allocPaise - newPaidPaise);
  const isFullVerification = newRemainingPaise === 0;
  const newPaymentStatus: SplitParticipantPaymentStatus = isFullVerification
    ? 'verified'
    : 'partially_paid';

  const simulatedParticipants = params.allParticipants.map((p) =>
    p.participantId === params.participant.participantId
      ? {
          ...p,
          paidAmount: fromPaise(newPaidPaise),
          remainingBalance: fromPaise(newRemainingPaise),
          paymentStatus: newPaymentStatus,
        }
      : p
  );
  const sharedItemsUpdated = evaluateSharedDishReadiness(
    params.sharedItemsSummary,
    simulatedParticipants
  );

  // Critical kitchen rule: partially paid NEVER unlocks kitchen.
  // Shared dish MUST be 100% paid across ALL co-payers before sending to kitchen.
  const hasBlockedSharedDish = sharedItemsUpdated.some(
    (sh) =>
      sh.assignments.length > 1 &&
      sh.assignments.some((a) => a.participantId === params.participant.participantId) &&
      !sh.isFullyPaidAndVerified
  );
  const kitchenEligible = isFullVerification && !hasBlockedSharedDish;

  return {
    newPaidAmount: fromPaise(newPaidPaise),
    newRemainingBalance: fromPaise(newRemainingPaise),
    newPaymentStatus,
    newVerificationStatus: isFullVerification ? 'verified' : 'pending_owner_check',
    kitchenEligible,
    sharedItemsUpdated,
    isFullVerification,
  };
}

/**
 * Reconciles a live session bill when a customer adds NEW food items during an active session.
 * Strictly preserves EVERY already verified payment and receipt record.
 */
export function appendNewItemsToSplitBill(params: {
  session: SplitBillSessionRecord;
  participants: SplitBillParticipantRecord[];
  newOrder: Order;
  assignToParticipantId: string;
}): {
  updatedSession: SplitBillSessionRecord;
  updatedParticipants: SplitBillParticipantRecord[];
} {
  const now = Date.now();
  const newFoodSubtotal = fromPaise(toPaise(params.session.foodSubtotal) + toPaise(params.newOrder.subtotal));
  const newTaxAmount = fromPaise(toPaise(params.session.taxAmount) + toPaise(params.newOrder.taxAmount));
  const newDiscountAmount = fromPaise(
    toPaise(params.session.discountAmount) + toPaise(params.newOrder.discountAmount ?? 0)
  );
  const newOtherCharges = fromPaise(
    toPaise(params.session.otherCharges) + toPaise(params.newOrder.deliveryCharge ?? 0)
  );
  const newGrandTotal = computeConsolidatedGrandTotal({
    foodSubtotal: newFoodSubtotal,
    taxAmount: newTaxAmount,
    discountAmount: newDiscountAmount,
    otherCharges: newOtherCharges,
  });

  const targetLines = extractBillLinesFromOrders([params.newOrder]);
  const addedOrderTotal = computeConsolidatedGrandTotal({
    foodSubtotal: params.newOrder.subtotal,
    taxAmount: params.newOrder.taxAmount,
    discountAmount: params.newOrder.discountAmount ?? 0,
    otherCharges: params.newOrder.deliveryCharge ?? 0,
  });

  const updatedParticipants = params.participants.map((p) => {
    if (p.participantId !== params.assignToParticipantId) return p;

    const newAllocatedItems: SplitBillAllocatedLine[] = [
      ...p.allocatedItems,
      ...targetLines.map((l) => ({
        itemKey: l.itemKey,
        menuItemId: l.menuItemId,
        itemName: l.itemName,
        variantLabel: l.variantLabel,
        quantityPortion: l.quantity,
        unitPrice: l.unitPrice,
        foodAmount: l.totalLineAmount,
        isShared: false,
      })),
    ];

    const newAlloc = fromPaise(toPaise(p.allocatedAmount) + toPaise(addedOrderTotal));
    // Strictly preserve verified paidAmount!
    const preservedPaid = p.paidAmount;
    const newRemaining = fromPaise(Math.max(0, toPaise(newAlloc) - toPaise(preservedPaid)));
    const newStatus: SplitParticipantPaymentStatus =
      newRemaining === 0 && preservedPaid > 0
        ? 'verified'
        : preservedPaid > 0
        ? 'partially_paid'
        : p.paymentStatus;

    return {
      ...p,
      allocatedItems: newAllocatedItems,
      foodSubtotal: fromPaise(toPaise(p.foodSubtotal) + toPaise(params.newOrder.subtotal)),
      taxShare: fromPaise(toPaise(p.taxShare) + toPaise(params.newOrder.taxAmount)),
      discountShare: fromPaise(toPaise(p.discountShare) + toPaise(params.newOrder.discountAmount ?? 0)),
      otherChargeShare: fromPaise(toPaise(p.otherChargeShare) + toPaise(params.newOrder.deliveryCharge ?? 0)),
      allocatedAmount: newAlloc,
      paidAmount: preservedPaid,
      remainingBalance: newRemaining,
      paymentStatus: newStatus,
      kitchenEligible: newRemaining === 0 && newStatus === 'verified',
      updatedAt: now,
    };
  });

  const totalVerified = fromPaise(
    updatedParticipants.reduce((sum, p) => sum + toPaise(p.paidAmount), 0)
  );
  const pendingPayment = fromPaise(Math.max(0, toPaise(newGrandTotal) - toPaise(totalVerified)));

  const updatedSession: SplitBillSessionRecord = {
    ...params.session,
    primaryOrderIds: params.session.primaryOrderIds.includes(params.newOrder.id)
      ? params.session.primaryOrderIds
      : [...params.session.primaryOrderIds, params.newOrder.id],
    foodSubtotal: newFoodSubtotal,
    taxAmount: newTaxAmount,
    discountAmount: newDiscountAmount,
    otherCharges: newOtherCharges,
    grandTotal: newGrandTotal,
    totalVerifiedPayment: totalVerified,
    pendingPayment,
    overallStatus: deriveOverallSplitBillStatus(newGrandTotal, totalVerified),
    finalReceiptIssued: pendingPayment === 0 && newGrandTotal > 0,
    updatedAt: now,
  };

  return { updatedSession, updatedParticipants };
}

export function buildSplitBillSummaryTotals(
  grandTotal: number,
  participants: SplitBillParticipantRecord[]
): {
  totalAllocated: number;
  totalVerifiedPayment: number;
  pendingPayment: number;
  overallStatus: SplitBillOverallStatus;
  readyForFinalReceipt: boolean;
} {
  const totalAllocated = fromPaise(participants.reduce((s, p) => s + toPaise(p.allocatedAmount), 0));
  const totalVerifiedPayment = fromPaise(participants.reduce((s, p) => s + toPaise(p.paidAmount), 0));
  const pendingPayment = fromPaise(Math.max(0, toPaise(grandTotal) - toPaise(totalVerifiedPayment)));
  const overallStatus = deriveOverallSplitBillStatus(grandTotal, totalVerifiedPayment);
  return {
    totalAllocated,
    totalVerifiedPayment,
    pendingPayment,
    overallStatus,
    readyForFinalReceipt: overallStatus === 'paid',
  };
}

export const SPLIT_PAYMENT_STATUS_META: Record<
  SplitParticipantPaymentStatus,
  { label: string; tone: string }
> = {
  unpaid: { label: 'Unpaid', tone: 'text-[#5B677B] bg-[#F5F7FA] border-[#DCE3EC]' },
  partially_paid: { label: 'Partially Paid', tone: 'text-[#9A3412] bg-[#FFF7ED] border-[#FDBA74]' },
  payment_submitted: { label: 'Payment Submitted', tone: 'text-[#8A6118] bg-[#FBF5E8] border-[#D9AD63]/50' },
  verification_pending: { label: 'Verification Pending', tone: 'text-[#8A6118] bg-[#FBF5E8] border-[#D9AD63]/50' },
  verified: { label: 'Verified', tone: 'text-[#086E5F] bg-[#DDF5EF] border-[#0E9F8A]/40' },
  failed: { label: 'Failed', tone: 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]' },
  refunded: { label: 'Refunded', tone: 'text-[#475569] bg-[#F1F5F9] border-[#CBD5E1]' },
};
