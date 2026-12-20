import {
  DerivedTableStatus,
  DiningSession,
  KitchenStatus,
  MenuItem,
  MenuVariant,
  Order,
  OrderItem,
  OrderStatus,
  PaymentStatus,
  SessionBillItem,
  SessionBillPaymentStatus,
  SessionOrderSummary,
  StockStatus,
  TableManualState,
  TableSeat,
} from '../types/vendorease';

export const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; tone: string }
> = {
  unpaid: {
    label: 'Unpaid',
    tone: 'border-[#CBD5E1] bg-[#F5F7FA] text-[#182435]',
  },
  payment_submitted: {
    label: 'Payment Submitted',
    tone: 'border-[#D9AD63]/50 bg-[#FBF5E8] text-[#8A6118]',
  },
  partially_paid: {
    label: 'Partially Paid',
    tone: 'border-orange-300 bg-orange-50 text-orange-900',
  },
  paid_awaiting_approval: {
    label: 'Paid – Awaiting Owner Approval',
    tone: 'border-[#17263D]/25 bg-[#EEF2F7] text-[#17263D]',
  },
  verified: {
    label: 'Verified',
    tone: 'border-[#0E9F8A]/35 bg-[#DDF5EF] text-[#0A6E5F]',
  },
  rejected: {
    label: 'Rejected',
    tone: 'border-red-300 bg-red-50 text-red-800',
  },
};

export const KITCHEN_STATUS_META: Record<
  KitchenStatus,
  { label: string; tone: string }
> = {
  awaiting_payment: {
    label: 'Awaiting Payment',
    tone: 'border-[#E3E8F0] bg-[#F5F7FA] text-[#738094]',
  },
  awaiting_owner_approval: {
    label: 'Awaiting Owner Approval',
    tone: 'border-[#D9AD63]/50 bg-[#FBF5E8] text-[#8A6118]',
  },
  approved_sent_to_kitchen: {
    label: 'Approved – Sent to Kitchen',
    tone: 'border-[#0E9F8A]/35 bg-[#DDF5EF] text-[#0A6E5F]',
  },
  preparing: {
    label: 'Preparing',
    tone: 'border-sky-300 bg-sky-50 text-sky-900',
  },
  ready: {
    label: 'Ready',
    tone: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  },
  served: {
    label: 'Served',
    tone: 'border-[#CBD5E1] bg-[#F5F7FA] text-[#182435]',
  },
};

export const SESSION_BILL_STATUS_META: Record<
  SessionBillPaymentStatus,
  { label: string; tone: string }
> = {
  unpaid: {
    label: 'Unpaid',
    tone: 'border-[#CBD5E1] bg-[#F5F7FA] text-[#182435]',
  },
  partially_paid: {
    label: 'Partially Paid',
    tone: 'border-orange-300 bg-orange-50 text-orange-900',
  },
  paid: {
    label: 'Paid',
    tone: 'border-[#0E9F8A]/35 bg-[#DDF5EF] text-[#0A6E5F]',
  },
};

export function mapToLegacyOrderStatus(
  paymentStatus: PaymentStatus,
  kitchenStatus: KitchenStatus
): OrderStatus {
  if (paymentStatus === 'rejected') return 'payment_rejected';
  if (
    paymentStatus === 'unpaid' ||
    paymentStatus === 'payment_submitted' ||
    paymentStatus === 'partially_paid' ||
    paymentStatus === 'paid_awaiting_approval'
  ) {
    return 'awaiting_payment_verification';
  }
  if (kitchenStatus === 'preparing') return 'preparing';
  if (kitchenStatus === 'ready') return 'ready';
  if (kitchenStatus === 'served') return 'completed';
  return 'payment_verified';
}

export function normalizeLegacyOrderFields(raw: {
  totalAmount: number;
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  kitchenStatus?: KitchenStatus;
  submittedAmount?: number;
  verifiedPaidAmount?: number;
  outstandingAmount?: number;
  kitchenTicketIssued?: boolean;
  upiReferenceInput?: string;
}): {
  paymentStatus: PaymentStatus;
  kitchenStatus: KitchenStatus;
  submittedAmount: number;
  verifiedPaidAmount: number;
  outstandingAmount: number;
  kitchenTicketIssued: boolean;
} {
  const total = Math.max(0, Number(raw.totalAmount) || 0);

  if (raw.paymentStatus && raw.kitchenStatus) {
    const verifiedPaidAmount = Math.max(
      0,
      Math.min(total, Number(raw.verifiedPaidAmount ?? 0))
    );
    const outstandingAmount =
      typeof raw.outstandingAmount === 'number'
        ? Math.max(0, raw.outstandingAmount)
        : Math.max(0, total - verifiedPaidAmount);
    return {
      paymentStatus: raw.paymentStatus,
      kitchenStatus: raw.kitchenStatus,
      submittedAmount: Math.max(0, Number(raw.submittedAmount ?? 0)),
      verifiedPaidAmount,
      outstandingAmount,
      kitchenTicketIssued: Boolean(raw.kitchenTicketIssued),
    };
  }

  // Fallback mapping for any pre-upgrade Firestore order docs
  switch (raw.status) {
    case 'payment_rejected':
      return {
        paymentStatus: 'rejected',
        kitchenStatus: 'awaiting_payment',
        submittedAmount: 0,
        verifiedPaidAmount: 0,
        outstandingAmount: total,
        kitchenTicketIssued: false,
      };
    case 'payment_verified':
      return {
        paymentStatus: 'verified',
        kitchenStatus: 'approved_sent_to_kitchen',
        submittedAmount: total,
        verifiedPaidAmount: total,
        outstandingAmount: 0,
        kitchenTicketIssued: true,
      };
    case 'preparing':
      return {
        paymentStatus: 'verified',
        kitchenStatus: 'preparing',
        submittedAmount: total,
        verifiedPaidAmount: total,
        outstandingAmount: 0,
        kitchenTicketIssued: true,
      };
    case 'ready':
      return {
        paymentStatus: 'verified',
        kitchenStatus: 'ready',
        submittedAmount: total,
        verifiedPaidAmount: total,
        outstandingAmount: 0,
        kitchenTicketIssued: true,
      };
    case 'completed':
      return {
        paymentStatus: 'verified',
        kitchenStatus: 'served',
        submittedAmount: total,
        verifiedPaidAmount: total,
        outstandingAmount: 0,
        kitchenTicketIssued: true,
      };
    default:
      return {
        paymentStatus: raw.upiReferenceInput ? 'payment_submitted' : 'unpaid',
        kitchenStatus: 'awaiting_payment',
        submittedAmount: raw.upiReferenceInput ? total : 0,
        verifiedPaidAmount: 0,
        outstandingAmount: total,
        kitchenTicketIssued: false,
      };
  }
}

export function computeOrderTotals(items: OrderItem[], gstPercent: number) {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const taxAmount = Math.round(subtotal * (Math.max(0, gstPercent) / 100));
  const totalAmount = subtotal + taxAmount;
  return { subtotal, taxAmount, totalAmount };
}

export function buildPayerLabel(
  customerName: string,
  seatLabels?: string[],
  isJointOrder?: boolean
): string {
  const firstName = customerName.trim().split(/\s+/)[0] || 'Guest';
  const seatStr =
    seatLabels && seatLabels.length > 0 ? ` (${seatLabels.join(', ')})` : '';
  const jointTag = isJointOrder ? ' · Joint' : '';
  return `${firstName}${seatStr}${jointTag}`.slice(0, 48);
}

export function canApproveOrderForKitchen(order: Pick<
  Order,
  | 'totalAmount'
  | 'verifiedPaidAmount'
  | 'outstandingAmount'
  | 'paymentStatus'
  | 'kitchenStatus'
  | 'kitchenTicketIssued'
>): { allowed: boolean; reason?: string } {
  if (order.kitchenTicketIssued) {
    return {
      allowed: false,
      reason: 'Kitchen ticket already issued for this order.',
    };
  }
  if (order.paymentStatus === 'rejected') {
    return {
      allowed: false,
      reason: 'Rejected orders cannot be sent to the kitchen.',
    };
  }
  if (order.paymentStatus === 'unpaid' || order.paymentStatus === 'payment_submitted') {
    return {
      allowed: false,
      reason: 'Verify 100% bank payment receipt before approving for kitchen.',
    };
  }
  if (order.paymentStatus === 'partially_paid' || order.outstandingAmount > 0) {
    return {
      allowed: false,
      reason: `Partial payment only (₹${order.outstandingAmount} remaining). 100% full payment is mandatory before kitchen approval.`,
    };
  }
  if (order.verifiedPaidAmount < order.totalAmount) {
    return {
      allowed: false,
      reason: 'Verified paid amount is less than the complete order total.',
    };
  }
  if (
    order.paymentStatus !== 'paid_awaiting_approval' ||
    order.kitchenStatus !== 'awaiting_owner_approval'
  ) {
    return {
      allowed: false,
      reason: 'Order is not awaiting owner kitchen approval.',
    };
  }
  return { allowed: true };
}

export function validateCustomerPaymentSubmission(
  order: Pick<
    Order,
    'paymentStatus' | 'outstandingAmount' | 'kitchenTicketIssued'
  >,
  submittedAmount: number
): { nextPaymentStatus: PaymentStatus; cleanSubmittedAmount: number } {
  if (
    order.paymentStatus === 'paid_awaiting_approval' ||
    order.paymentStatus === 'verified' ||
    order.kitchenTicketIssued
  ) {
    throw new Error('This order is already 100% paid and verified.');
  }
  const cleanAmt = Math.round(Number(submittedAmount) * 100) / 100;
  if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) {
    throw new Error('Enter a valid payment amount greater than ₹0.');
  }
  return {
    nextPaymentStatus: 'payment_submitted',
    cleanSubmittedAmount: cleanAmt,
  };
}

export function evaluateOwnerPaymentVerification(
  order: Pick<
    Order,
    | 'totalAmount'
    | 'verifiedPaidAmount'
    | 'outstandingAmount'
    | 'paymentStatus'
    | 'kitchenStatus'
    | 'kitchenTicketIssued'
  >,
  confirmedBankAmount: number
): {
  confirmedAmount: number;
  nextVerifiedPaidAmount: number;
  nextOutstandingAmount: number;
  nextPaymentStatus: PaymentStatus;
  nextKitchenStatus: KitchenStatus;
  isFullPayment: boolean;
} {
  if (
    order.paymentStatus === 'verified' ||
    order.paymentStatus === 'paid_awaiting_approval' ||
    order.kitchenTicketIssued
  ) {
    throw new Error('Full payment is already verified for this order.');
  }

  const cleanConfirmed = Math.round(Number(confirmedBankAmount) * 100) / 100;
  if (!Number.isFinite(cleanConfirmed) || cleanConfirmed <= 0) {
    throw new Error('Confirmed bank credit amount must be greater than ₹0.');
  }

  const remaining = Math.max(0, order.totalAmount - order.verifiedPaidAmount);
  if (remaining <= 0) {
    throw new Error('No outstanding balance remains on this order.');
  }
  if (cleanConfirmed > remaining) {
    throw new Error(
      `Confirmed bank amount (₹${cleanConfirmed}) cannot exceed remaining balance (₹${remaining}).`
    );
  }

  const nextVerifiedPaidAmount = order.verifiedPaidAmount + cleanConfirmed;
  const nextOutstandingAmount = Math.max(0, order.totalAmount - nextVerifiedPaidAmount);
  const isFullPayment = nextOutstandingAmount === 0 && nextVerifiedPaidAmount >= order.totalAmount;

  return {
    confirmedAmount: cleanConfirmed,
    nextVerifiedPaidAmount,
    nextOutstandingAmount,
    nextPaymentStatus: isFullPayment ? 'paid_awaiting_approval' : 'partially_paid',
    nextKitchenStatus: isFullPayment ? 'awaiting_owner_approval' : 'awaiting_payment',
    isFullPayment,
  };
}

export function evaluateOwnerPaymentRejection(
  order: Pick<
    Order,
    'paymentStatus' | 'verifiedPaidAmount' | 'kitchenTicketIssued'
  >
): {
  nextPaymentStatus: PaymentStatus;
  nextKitchenStatus: KitchenStatus;
} {
  if (
    order.kitchenTicketIssued ||
    order.paymentStatus === 'verified' ||
    order.paymentStatus === 'paid_awaiting_approval'
  ) {
    throw new Error('Cannot reject an order whose full payment is already verified.');
  }
  if (order.paymentStatus === 'rejected') {
    throw new Error('Order payment is already marked rejected.');
  }
  return {
    nextPaymentStatus: order.verifiedPaidAmount > 0 ? 'partially_paid' : 'rejected',
    nextKitchenStatus: 'awaiting_payment',
  };
}

export function evaluateKitchenTransition(
  order: Pick<
    Order,
    | 'totalAmount'
    | 'verifiedPaidAmount'
    | 'outstandingAmount'
    | 'paymentStatus'
    | 'kitchenStatus'
    | 'kitchenTicketIssued'
  >,
  targetStatus: Extract<KitchenStatus, 'preparing' | 'ready' | 'served'>
): void {
  if (
    order.paymentStatus !== 'verified' ||
    !order.kitchenTicketIssued ||
    order.verifiedPaidAmount < order.totalAmount ||
    order.outstandingAmount > 0
  ) {
    throw new Error(
      'Order cannot advance in kitchen without 100% verified payment and owner approval.'
    );
  }

  const validTransitions: Record<string, KitchenStatus> = {
    approved_sent_to_kitchen: 'preparing',
    preparing: 'ready',
    ready: 'served',
  };

  if (validTransitions[order.kitchenStatus] !== targetStatus) {
    throw new Error(
      `Invalid kitchen transition from "${order.kitchenStatus}" to "${targetStatus}".`
    );
  }
}

export function upsertSessionSummaryAndRecompute(
  existingSummaries: SessionOrderSummary[],
  updatedOrder: SessionOrderSummary
): {
  orderSummaries: SessionOrderSummary[];
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  consolidatedTotal: number;
  verifiedPaidTotal: number;
  outstandingTotal: number;
  orderCount: number;
  verifiedOrderCount: number;
  billPaymentStatus: SessionBillPaymentStatus;
} {
  const idx = existingSummaries.findIndex((s) => s.orderId === updatedOrder.orderId);
  const nextSummaries =
    idx >= 0
      ? existingSummaries.map((s, i) => (i === idx ? updatedOrder : s))
      : [...existingSummaries, updatedOrder];

  const activeSummaries = nextSummaries.filter((s) => s.paymentStatus !== 'rejected');
  const subtotal = activeSummaries.reduce(
    (sum, s) => sum + Math.max(0, Number(s.subtotal ?? 0)),
    0
  );
  const discountAmount = activeSummaries.reduce(
    (sum, s) => sum + Math.max(0, Number(s.discountAmount ?? 0)),
    0
  );
  const taxAmount = activeSummaries.reduce(
    (sum, s) => sum + Math.max(0, Number(s.taxAmount ?? 0)),
    0
  );
  const consolidatedTotal = activeSummaries.reduce(
    (sum, s) => sum + Math.max(0, s.totalAmount),
    0
  );
  const verifiedPaidTotal = activeSummaries.reduce(
    (sum, s) => sum + Math.max(0, Math.min(s.totalAmount, s.verifiedPaidAmount)),
    0
  );
  const outstandingTotal = Math.max(0, consolidatedTotal - verifiedPaidTotal);
  const orderCount = activeSummaries.length;
  const verifiedOrderCount = activeSummaries.filter(
    (s) =>
      s.outstandingAmount === 0 &&
      (s.paymentStatus === 'paid_awaiting_approval' || s.paymentStatus === 'verified')
  ).length;

  let billPaymentStatus: SessionBillPaymentStatus = 'unpaid';
  if (consolidatedTotal > 0 && verifiedPaidTotal >= consolidatedTotal && outstandingTotal === 0) {
    billPaymentStatus = 'paid';
  } else if (verifiedPaidTotal > 0) {
    billPaymentStatus = 'partially_paid';
  }

  return {
    orderSummaries: nextSummaries.slice(-40),
    subtotal,
    discountAmount,
    taxAmount,
    consolidatedTotal,
    verifiedPaidTotal,
    outstandingTotal,
    orderCount,
    verifiedOrderCount,
    billPaymentStatus,
  };
}

export function isOrderKitchenVisible(order: Pick<
  Order,
  'paymentStatus' | 'kitchenStatus' | 'kitchenTicketIssued'
>): boolean {
  return (
    order.paymentStatus === 'verified' &&
    order.kitchenTicketIssued === true &&
    (order.kitchenStatus === 'approved_sent_to_kitchen' ||
      order.kitchenStatus === 'preparing' ||
      order.kitchenStatus === 'ready' ||
      order.kitchenStatus === 'served')
  );
}

export function buildSessionSummaryFromOrder(order: Order): SessionOrderSummary {
  const billItems: SessionBillItem[] = order.items.map((item) => {
    const clean: SessionBillItem = {
      menuItemId: item.menuItemId,
      name: item.name,
      price: item.price,
      quantity: item.quantity,
    };
    if (item.variantLabel) clean.variantLabel = item.variantLabel;
    if (item.toppingNames && item.toppingNames.length > 0) {
      clean.toppingNames = [...item.toppingNames];
    }
    if (item.notes) clean.notes = item.notes;
    return clean;
  });

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    payerLabel: buildPayerLabel(
      order.customerName,
      order.seatLabels,
      order.isJointOrder
    ),
    seatIds: order.seatIds ?? [],
    seatLabels: order.seatLabels ?? [],
    isJointOrder: order.isJointOrder,
    items: billItems,
    subtotal: order.subtotal,
    discountAmount: order.discountAmount ?? 0,
    taxAmount: order.taxAmount,
    totalAmount: order.totalAmount,
    verifiedPaidAmount: order.verifiedPaidAmount,
    outstandingAmount: order.outstandingAmount,
    paymentStatus: order.paymentStatus,
    kitchenStatus: order.kitchenStatus,
    createdAt: order.createdAt,
  };
}

export function deriveTableOccupancyStatus(
  manualState: TableManualState,
  seats: Pick<TableSeat, 'status'>[]
): DerivedTableStatus {
  if (manualState === 'cleaning') return 'cleaning';
  if (manualState === 'reserved') return 'reserved';
  if (seats.length === 0) return 'free';
  const occupiedCount = seats.filter((s) => s.status === 'occupied').length;
  const cleaningCount = seats.filter((s) => s.status === 'cleaning').length;
  const reservedCount = seats.filter((s) => s.status === 'reserved').length;
  const freeCount = seats.filter((s) => s.status === 'free').length;

  if (
    occupiedCount > 0 &&
    freeCount === 0 &&
    cleaningCount === 0 &&
    reservedCount === 0
  ) {
    return 'fully_occupied';
  }
  if (occupiedCount > 0) return 'partially_occupied';
  if (cleaningCount > 0) return 'cleaning';
  if (reservedCount > 0) return 'reserved';
  return 'free';
}

export function canMarkTableFree(
  seats: Pick<TableSeat, 'status'>[]
): { allowed: boolean; reason?: string } {
  const occupied = seats.filter((s) => s.status === 'occupied').length;
  const cleaning = seats.filter((s) => s.status === 'cleaning').length;
  const reserved = seats.filter((s) => s.status === 'reserved').length;
  if (occupied > 0) {
    return {
      allowed: false,
      reason: `Cannot mark table Free while ${occupied} seat(s) are occupied. Mark vacated seats as cleaning first.`,
    };
  }
  if (cleaning > 0) {
    return {
      allowed: false,
      reason: `Cannot mark table Free while ${cleaning} seat(s) are still being cleaned. Complete cleaning on each seat first.`,
    };
  }
  if (reserved > 0) {
    return {
      allowed: false,
      reason: `Cannot mark table Free while ${reserved} seat(s) are reserved.`,
    };
  }
  return { allowed: true };
}

export function getDefaultSessionTotals(session: Partial<DiningSession>) {
  const consolidatedTotal = Math.max(0, Number(session.consolidatedTotal ?? 0));
  const verifiedPaidTotal = Math.max(
    0,
    Number(session.verifiedPaidTotal ?? consolidatedTotal)
  );
  const outstandingTotal =
    typeof session.outstandingTotal === 'number'
      ? Math.max(0, session.outstandingTotal)
      : Math.max(0, consolidatedTotal - verifiedPaidTotal);

  const billPaymentStatus: SessionBillPaymentStatus =
    session.billPaymentStatus ??
    (consolidatedTotal > 0 && verifiedPaidTotal >= consolidatedTotal
      ? 'paid'
      : verifiedPaidTotal > 0
      ? 'partially_paid'
      : 'unpaid');

  return {
    consolidatedTotal,
    verifiedPaidTotal,
    outstandingTotal,
    billPaymentStatus,
    orderCount: Number(session.orderCount ?? session.verifiedOrderCount ?? 0),
    verifiedOrderCount: Number(session.verifiedOrderCount ?? 0),
  };
}

export function computeStockStatusFromQty(qty: number, threshold: number): StockStatus {
  if (qty <= 0) return 'out_of_stock';
  if (qty <= Math.max(0, threshold)) return 'low_stock';
  return 'in_stock';
}

export function computeOrderTotalsWithDiscounts(
  items: OrderItem[],
  gstPercent: number
): {
  subtotal: number;
  discountAmount: number;
  discountLabel?: string;
  taxAmount: number;
  totalAmount: number;
} {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discountAmount = items.reduce(
    (sum, item) => sum + Math.max(0, Number(item.discountSavings ?? 0)),
    0
  );
  const taxAmount = Math.round(subtotal * (Math.max(0, gstPercent) / 100));
  const totalAmount = subtotal + taxAmount;
  return {
    subtotal,
    discountAmount,
    discountLabel: discountAmount > 0 ? 'Menu Offer Savings' : undefined,
    taxAmount,
    totalAmount,
  };
}

export interface PlannedStockDeduction {
  menuItemId: string;
  menuItemName: string;
  previousQty: number;
  deductQty: number;
  newQty: number;
  newStatus: StockStatus;
  nextVariants?: MenuVariant[];
  variantDetails: Array<{
    variantId: string;
    variantLabel: string;
    previousQty: number;
    deductQty: number;
    newQty: number;
  }>;
}

export function evaluateStockDeductionPlan(
  menuItemsById: Record<string, MenuItem | undefined>,
  orderItems: OrderItem[],
  options: { requireAvailable?: boolean } = {}
): PlannedStockDeduction[] {
  const baseQtyByItem = new Map<string, number>();
  const variantQtyByItem = new Map<string, Map<string, number>>();

  for (const oi of orderItems) {
    const qty = Math.max(0, Math.floor(Number(oi.quantity) || 0));
    if (qty <= 0) continue;
    baseQtyByItem.set(oi.menuItemId, (baseQtyByItem.get(oi.menuItemId) ?? 0) + qty);
    if (oi.variantId) {
      let vMap = variantQtyByItem.get(oi.menuItemId);
      if (!vMap) {
        vMap = new Map<string, number>();
        variantQtyByItem.set(oi.menuItemId, vMap);
      }
      vMap.set(oi.variantId, (vMap.get(oi.variantId) ?? 0) + qty);
    }
  }

  const plans: PlannedStockDeduction[] = [];

  for (const [menuItemId, totalDeductQty] of baseQtyByItem.entries()) {
    const item = menuItemsById[menuItemId];
    if (!item) {
      throw new Error(`Menu item (${menuItemId}) is no longer on the catalog.`);
    }
    if (options.requireAvailable && item.isAvailable === false) {
      throw new Error(`"${item.name}" is currently marked unavailable.`);
    }

    const vRequests = variantQtyByItem.get(menuItemId);
    const variantDetails: PlannedStockDeduction['variantDetails'] = [];
    let nextVariants: MenuVariant[] | undefined = item.variants ? [...item.variants] : undefined;

    if (item.hasVariants && item.variants && item.variants.length > 0 && vRequests && vRequests.size > 0) {
      nextVariants = item.variants.map((variant) => {
        const vReq = vRequests.get(variant.id) ?? 0;
        if (vReq <= 0) return variant;
        if (variant.stockQty < vReq) {
          throw new Error(
            `Insufficient stock for "${item.name} (${variant.label})". Available: ${variant.stockQty}, ordered: ${vReq}.`
          );
        }
        const nextVQty = Math.max(0, variant.stockQty - vReq);
        variantDetails.push({
          variantId: variant.id,
          variantLabel: variant.label,
          previousQty: variant.stockQty,
          deductQty: vReq,
          newQty: nextVQty,
        });
        return { ...variant, stockQty: nextVQty };
      });

      const aggregateVariantQty = nextVariants.reduce((sum, v) => sum + Math.max(0, v.stockQty), 0);
      const prevAggregate = item.variants.reduce((sum, v) => sum + Math.max(0, v.stockQty), 0);
      const effectivePrev = prevAggregate > 0 ? prevAggregate : item.stockQty;
      const newQty = Math.max(0, aggregateVariantQty);
      plans.push({
        menuItemId,
        menuItemName: item.name,
        previousQty: effectivePrev,
        deductQty: totalDeductQty,
        newQty,
        newStatus: computeStockStatusFromQty(newQty, item.lowStockThreshold),
        nextVariants,
        variantDetails,
      });
    } else {
      if (item.stockQty < totalDeductQty || item.stockStatus === 'out_of_stock') {
        throw new Error(
          `Insufficient stock for "${item.name}". Available: ${item.stockQty}, ordered: ${totalDeductQty}.`
        );
      }
      const newQty = Math.max(0, item.stockQty - totalDeductQty);
      plans.push({
        menuItemId,
        menuItemName: item.name,
        previousQty: item.stockQty,
        deductQty: totalDeductQty,
        newQty,
        newStatus: computeStockStatusFromQty(newQty, item.lowStockThreshold),
        nextVariants,
        variantDetails,
      });
    }
  }

  return plans;
}

