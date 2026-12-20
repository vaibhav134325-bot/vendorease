import {
  DeliveryFailureReason,
  DeliveryFulfillmentMode,
  DeliveryOrderRecord,
  DeliverySettingsRecord,
  DeliveryStaffRecord,
  DeliveryStatus,
  DeliveryZoneRecord,
} from '../types/vendorease';

export const DELIVERY_STAGE_FLOW: DeliveryStatus[] = [
  'order_received',
  'payment_verified',
  'accepted',
  'preparing',
  'ready_for_pickup',
  'assigned',
  'picked_up',
  'out_for_delivery',
  'arriving_soon',
  'delivered',
];

export const DELIVERY_STATUS_META: Record<
  DeliveryStatus,
  { label: string; shortLabel: string; tone: 'neutral' | 'teal' | 'gold' | 'navy' | 'danger' }
> = {
  order_received: { label: 'Order Received', shortLabel: 'Received', tone: 'neutral' },
  payment_verified: { label: 'Payment Verified / COD Authorized', shortLabel: 'Paid/COD', tone: 'teal' },
  accepted: { label: 'Accepted', shortLabel: 'Accepted', tone: 'teal' },
  preparing: { label: 'Preparing', shortLabel: 'Preparing', tone: 'gold' },
  ready_for_pickup: { label: 'Ready for Pickup', shortLabel: 'Ready', tone: 'gold' },
  assigned: { label: 'Delivery Person Assigned', shortLabel: 'Assigned', tone: 'navy' },
  picked_up: { label: 'Picked Up', shortLabel: 'Picked Up', tone: 'navy' },
  out_for_delivery: { label: 'Out for Delivery', shortLabel: 'En Route', tone: 'teal' },
  arriving_soon: { label: 'Arriving Soon', shortLabel: 'Arriving', tone: 'teal' },
  delivered: { label: 'Delivered', shortLabel: 'Delivered', tone: 'teal' },
  failed: { label: 'Delivery Failed', shortLabel: 'Failed', tone: 'danger' },
  cancelled: { label: 'Cancelled', shortLabel: 'Cancelled', tone: 'danger' },
};

export const DELIVERY_MODE_META: Record<
  DeliveryFulfillmentMode,
  { label: string; description: string }
> = {
  own_delivery: {
    label: 'Own Delivery Staff',
    description: 'In-house riders managed inside the VendorEase Delivery Staff portal.',
  },
  third_party: {
    label: 'Third-Party Delivery Partner',
    description: 'External fleet integration (requires API credentials to go live).',
  },
  self_pickup: {
    label: 'Self Pickup / Takeaway',
    description: 'Customer collects directly from counter using pickup token.',
  },
  restaurant_managed: {
    label: 'Restaurant Managed Delivery',
    description: 'Owner dispatches directly via local runner or phone coordination.',
  },
};

export const DELIVERY_FAILURE_REASONS: Array<{ value: DeliveryFailureReason; label: string }> = [
  { value: 'customer_unreachable', label: 'Customer unreachable' },
  { value: 'wrong_address', label: 'Wrong or incomplete address' },
  { value: 'customer_rejected_order', label: 'Customer rejected order' },
  { value: 'delivery_delay', label: 'Delivery delay' },
  { value: 'item_unavailable', label: 'Item unavailable' },
  { value: 'payment_failed', label: 'Payment failed' },
  { value: 'staff_unavailable', label: 'Delivery staff unavailable' },
  { value: 'restaurant_cancelled', label: 'Restaurant cancelled' },
  { value: 'other', label: 'Other' },
];

export const DEFAULT_DELIVERY_PARTNER_TEMPLATES = [
  {
    providerKey: 'shiprocket_quick' as const,
    name: 'Shiprocket Quick',
    baseFeeNote: 'Requires Shiprocket Quick API token in backend config',
  },
  {
    providerKey: 'borzo' as const,
    name: 'Borzo (WeFast)',
    baseFeeNote: 'Requires Borzo Business API key',
  },
  {
    providerKey: 'porter' as const,
    name: 'Porter Enterprise',
    baseFeeNote: 'Requires Porter API credentials',
  },
  {
    providerKey: 'shadowfax' as const,
    name: 'Shadowfax Hyperlocal',
    baseFeeNote: 'Requires Shadowfax merchant onboarding & API key',
  },
];

export interface DeliveryChargeBreakdown {
  baseCharge: number;
  surgeCharge: number;
  promoDiscount: number;
  finalDeliveryCharge: number;
  isFreeDelivery: boolean;
  reason: string;
}

/**
 * Calculates transparent delivery fees with ZERO double tax counting.
 * Tax is strictly computed on food subtotal inside checkout.
 */
export function calculateDeliveryCharge(params: {
  fulfillmentMode: DeliveryFulfillmentMode;
  foodSubtotal: number;
  zone?: DeliveryZoneRecord | null;
  settings?: DeliverySettingsRecord | null;
  estimatedDistanceKm?: number;
}): DeliveryChargeBreakdown {
  const { fulfillmentMode, zone, settings } = params;
  const foodSubtotal = Math.max(0, Number(params.foodSubtotal) || 0);

  if (fulfillmentMode === 'self_pickup') {
    return {
      baseCharge: 0,
      surgeCharge: 0,
      promoDiscount: 0,
      finalDeliveryCharge: 0,
      isFreeDelivery: true,
      reason: 'Self pickup — no delivery fee',
    };
  }

  let baseCharge = settings?.fixedDeliveryCharge ?? 35;
  let freeAbove = settings?.freeDeliveryAbove ?? 499;
  let surgeCharge = 0;

  if (settings?.chargeStrategy === 'zone' && zone) {
    baseCharge = Math.max(0, zone.deliveryCharge);
    freeAbove = Math.max(0, zone.freeAboveAmount);
    if (zone.surgeActive && zone.surgeCharge > 0) {
      surgeCharge = Math.max(0, zone.surgeCharge);
    }
  } else if (settings?.chargeStrategy === 'distance_slab' && zone && zone.distanceSlabs.length > 0) {
    const km = Math.max(0, params.estimatedDistanceKm ?? zone.radiusKm / 2);
    const sortedSlabs = [...zone.distanceSlabs].sort((a, b) => a.maxKm - b.maxKm);
    const matched = sortedSlabs.find((s) => km <= s.maxKm) || sortedSlabs[sortedSlabs.length - 1];
    baseCharge = Math.max(0, matched.charge);
    freeAbove = Math.max(0, zone.freeAboveAmount);
    if (zone.surgeActive && zone.surgeCharge > 0) {
      surgeCharge = Math.max(0, zone.surgeCharge);
    }
  } else if (zone) {
    if (zone.surgeActive && zone.surgeCharge > 0) {
      surgeCharge = Math.max(0, zone.surgeCharge);
    }
  }

  if (freeAbove > 0 && foodSubtotal >= freeAbove) {
    return {
      baseCharge,
      surgeCharge: 0,
      promoDiscount: baseCharge,
      finalDeliveryCharge: 0,
      isFreeDelivery: true,
      reason: `Free delivery unlocked on orders ₹${freeAbove}+`,
    };
  }

  const rawPromo = Math.max(0, settings?.promoDeliveryDiscount ?? 0);
  const gross = baseCharge + surgeCharge;
  const promoDiscount = Math.min(gross, rawPromo);
  const finalDeliveryCharge = Math.max(0, Math.round((gross - promoDiscount) * 100) / 100);

  return {
    baseCharge,
    surgeCharge,
    promoDiscount,
    finalDeliveryCharge,
    isFreeDelivery: finalDeliveryCharge === 0,
    reason:
      promoDiscount > 0
        ? `Includes ₹${promoDiscount} delivery discount`
        : surgeCharge > 0
        ? `Includes ₹${surgeCharge} peak-hour surge`
        : zone
        ? `Zone fee (${zone.name})`
        : 'Standard delivery fee',
  };
}

export function validateDeliveryServiceability(params: {
  zones: DeliveryZoneRecord[];
  pinCode: string;
  foodSubtotal: number;
  settings?: DeliverySettingsRecord | null;
}): {
  serviceable: boolean;
  matchedZone: DeliveryZoneRecord | null;
  reason: string;
} {
  const cleanPin = params.pinCode.trim();
  const activeZones = params.zones.filter((z) => z.isActive);
  const minGlobal = params.settings?.minDeliveryOrder ?? 0;

  if (params.foodSubtotal < minGlobal) {
    return {
      serviceable: false,
      matchedZone: null,
      reason: `Minimum order for delivery is ₹${minGlobal}.`,
    };
  }

  if (activeZones.length === 0) {
    return {
      serviceable: true,
      matchedZone: null,
      reason: 'Restaurant accepts delivery orders.',
    };
  }

  const matched =
    cleanPin.length > 0
      ? activeZones.find((z) =>
          z.pinCodes.length === 0 ? true : z.pinCodes.map((p) => p.trim()).includes(cleanPin)
        )
      : activeZones[0];

  if (!matched) {
    return {
      serviceable: false,
      matchedZone: null,
      reason: `PIN code ${cleanPin} is currently outside active delivery zones.`,
    };
  }

  if (params.foodSubtotal < matched.minOrderAmount) {
    return {
      serviceable: false,
      matchedZone: matched,
      reason: `Minimum order for ${matched.name} is ₹${matched.minOrderAmount}.`,
    };
  }

  return {
    serviceable: true,
    matchedZone: matched,
    reason: `Delivering to ${matched.name} (~${matched.etaMinutes} mins).`,
  };
}

export function selectBestDeliveryStaff(params: {
  staffList: DeliveryStaffRecord[];
  activeOrderCountsByStaffId: Record<string, number>;
  zoneName?: string | null;
}): DeliveryStaffRecord | null {
  const eligible = params.staffList.filter(
    (s) => s.isActive && s.shiftStatus === 'on_shift' && s.isAvailable
  );
  if (eligible.length === 0) return null;

  const zoneLower = (params.zoneName || '').trim().toLowerCase();

  return [...eligible].sort((a, b) => {
    const loadA = params.activeOrderCountsByStaffId[a.id] ?? 0;
    const loadB = params.activeOrderCountsByStaffId[b.id] ?? 0;
    if (loadA !== loadB) return loadA - loadB;

    const areaMatchA = zoneLower && a.assignedArea.toLowerCase().includes(zoneLower) ? 1 : 0;
    const areaMatchB = zoneLower && b.assignedArea.toLowerCase().includes(zoneLower) ? 1 : 0;
    if (areaMatchA !== areaMatchB) return areaMatchB - areaMatchA;

    if (b.ratingAvg !== a.ratingAvg) return b.ratingAvg - a.ratingAvg;
    return a.completedCount - b.completedCount;
  })[0];
}

export function evaluateDeliveryStatusTransition(
  current: DeliveryStatus,
  next: DeliveryStatus
): { allowed: boolean; reason: string } {
  if (current === next) return { allowed: true, reason: 'No change' };
  if (current === 'delivered') {
    return { allowed: false, reason: 'Delivered orders cannot change status.' };
  }
  if (current === 'cancelled') {
    return { allowed: false, reason: 'Cancelled orders cannot be reopened directly.' };
  }
  if (next === 'failed' || next === 'cancelled') {
    return { allowed: true, reason: 'Exception status transition allowed.' };
  }
  if (current === 'failed' && (next === 'assigned' || next === 'ready_for_pickup' || next === 'out_for_delivery')) {
    return { allowed: true, reason: 'Reattempt / reassignment allowed.' };
  }

  const curIdx = DELIVERY_STAGE_FLOW.indexOf(current);
  const nextIdx = DELIVERY_STAGE_FLOW.indexOf(next);
  if (curIdx === -1 || nextIdx === -1) {
    return { allowed: false, reason: 'Unknown delivery status.' };
  }
  if (nextIdx >= curIdx) {
    return { allowed: true, reason: 'Valid forward progression.' };
  }
  return { allowed: false, reason: `Cannot move backwards from ${current} to ${next}.` };
}

export function reconcileCodSettlement(
  expectedTotal: number,
  submittedCash: number
): {
  status: 'verified' | 'short';
  collected: number;
  shortAmount: number;
  surplusAmount: number;
} {
  const expected = Math.max(0, Math.round(expectedTotal * 100) / 100);
  const collected = Math.max(0, Math.round(submittedCash * 100) / 100);
  const diff = Math.round((expected - collected) * 100) / 100;

  if (diff <= 0) {
    return {
      status: 'verified',
      collected,
      shortAmount: 0,
      surplusAmount: Math.abs(diff),
    };
  }
  return {
    status: 'short',
    collected,
    shortAmount: diff,
    surplusAmount: 0,
  };
}

export function maskPhoneForPrivacy(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length < 4) return 'Hidden';
  return `••••••${digits.slice(-4)}`;
}

export function buildMapsNavigationUrl(params: {
  address: string;
  destLat?: number | null;
  destLng?: number | null;
  origLat?: number | null;
  origLng?: number | null;
}): string {
  const destination =
    params.destLat != null && params.destLng != null
      ? `${params.destLat},${params.destLng}`
      : params.address.trim();
  const base = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
  if (params.origLat != null && params.origLng != null) {
    return `${base}&origin=${encodeURIComponent(`${params.origLat},${params.origLng}`)}`;
  }
  return base;
}

export function generatePickupToken(orderNumber: string): string {
  const clean = (orderNumber || 'PK').replace(/[^A-Z0-9]/gi, '').slice(-4).toUpperCase();
  const rand = Math.floor(10 + Math.random() * 89);
  return `PK-${clean}-${rand}`;
}

export type DeliveryDatePreset = 'today' | 'yesterday' | '7d' | '30d' | 'all' | 'custom';

export interface DeliveryAnalyticsSummary {
  totalDeliveries: number;
  activeDeliveries: number;
  pendingAcceptance: number;
  preparingOrders: number;
  readyForPickup: number;
  outForDelivery: number;
  completedDeliveries: number;
  failedDeliveries: number;
  cancelledDeliveries: number;
  ownDeliveryOrders: number;
  thirdPartyOrders: number;
  selfPickupOrders: number;
  restaurantManagedOrders: number;
  totalRevenue: number;
  codCollected: number;
  onlinePrepaidCollected: number;
  codPendingReconciliation: number;
  avgDeliveryTimeMinutes: number;
  successRatePercent: number;
  delayedDeliveries: number;
  hourlyBuckets: Array<{ hourLabel: string; count: number; revenue: number }>;
  dailyBuckets: Array<{ dateLabel: string; completed: number; failed: number; revenue: number }>;
  modeBreakdown: Array<{ mode: DeliveryFulfillmentMode; label: string; count: number; revenue: number }>;
  staffPerformance: Array<{
    staffId: string;
    name: string;
    completed: number;
    failed: number;
    avgMinutes: number;
    codPending: number;
  }>;
}

export function filterDeliveryOrdersByDate(
  orders: DeliveryOrderRecord[],
  preset: DeliveryDatePreset,
  customStart?: string,
  customEnd?: string,
  nowMs = Date.now()
): DeliveryOrderRecord[] {
  if (preset === 'all') return orders;

  const now = new Date(nowMs);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMs = 24 * 60 * 60 * 1000;

  let minMs = 0;
  let maxMs = Number.MAX_SAFE_INTEGER;

  if (preset === 'today') {
    minMs = startOfToday;
    maxMs = startOfToday + dayMs - 1;
  } else if (preset === 'yesterday') {
    minMs = startOfToday - dayMs;
    maxMs = startOfToday - 1;
  } else if (preset === '7d') {
    minMs = startOfToday - 6 * dayMs;
  } else if (preset === '30d') {
    minMs = startOfToday - 29 * dayMs;
  } else if (preset === 'custom') {
    if (customStart) minMs = new Date(`${customStart}T00:00:00`).getTime();
    if (customEnd) maxMs = new Date(`${customEnd}T23:59:59.999`).getTime();
  }

  return orders.filter((o) => o.createdAt >= minMs && o.createdAt <= maxMs);
}

export function computeDeliveryAnalytics(
  orders: DeliveryOrderRecord[],
  preset: DeliveryDatePreset = 'all',
  customStart?: string,
  customEnd?: string,
  nowMs = Date.now()
): DeliveryAnalyticsSummary {
  const filtered = filterDeliveryOrdersByDate(orders, preset, customStart, customEnd, nowMs);

  let activeDeliveries = 0;
  let pendingAcceptance = 0;
  let preparingOrders = 0;
  let readyForPickup = 0;
  let outForDelivery = 0;
  let completedDeliveries = 0;
  let failedDeliveries = 0;
  let cancelledDeliveries = 0;
  let ownDeliveryOrders = 0;
  let thirdPartyOrders = 0;
  let selfPickupOrders = 0;
  let restaurantManagedOrders = 0;
  let totalRevenue = 0;
  let codCollected = 0;
  let onlinePrepaidCollected = 0;
  let codPendingReconciliation = 0;
  let deliveryTimeSum = 0;
  let deliveryTimeCount = 0;
  let delayedDeliveries = 0;

  const hourMap = new Map<number, { count: number; revenue: number }>();
  const dayMap = new Map<string, { completed: number; failed: number; revenue: number }>();
  const modeMap = new Map<DeliveryFulfillmentMode, { count: number; revenue: number }>([
    ['own_delivery', { count: 0, revenue: 0 }],
    ['third_party', { count: 0, revenue: 0 }],
    ['self_pickup', { count: 0, revenue: 0 }],
    ['restaurant_managed', { count: 0, revenue: 0 }],
  ]);
  const staffMap = new Map<
    string,
    { name: string; completed: number; failed: number; minsSum: number; minsCnt: number; codPending: number }
  >();

  for (const o of filtered) {
    const modeBucket = modeMap.get(o.fulfillmentMode);
    if (modeBucket) {
      modeBucket.count += 1;
      if (o.deliveryStatus !== 'cancelled') modeBucket.revenue += o.totalAmount;
    }

    if (o.fulfillmentMode === 'own_delivery') ownDeliveryOrders += 1;
    if (o.fulfillmentMode === 'third_party') thirdPartyOrders += 1;
    if (o.fulfillmentMode === 'self_pickup') selfPickupOrders += 1;
    if (o.fulfillmentMode === 'restaurant_managed') restaurantManagedOrders += 1;

    if (o.deliveryStatus === 'delivered') completedDeliveries += 1;
    else if (o.deliveryStatus === 'failed') failedDeliveries += 1;
    else if (o.deliveryStatus === 'cancelled') cancelledDeliveries += 1;
    else activeDeliveries += 1;

    if (o.deliveryStatus === 'order_received' || o.deliveryStatus === 'payment_verified') pendingAcceptance += 1;
    if (o.deliveryStatus === 'preparing') preparingOrders += 1;
    if (o.deliveryStatus === 'ready_for_pickup' || o.deliveryStatus === 'assigned') readyForPickup += 1;
    if (o.deliveryStatus === 'picked_up' || o.deliveryStatus === 'out_for_delivery' || o.deliveryStatus === 'arriving_soon') {
      outForDelivery += 1;
    }

    if (o.deliveryStatus !== 'cancelled' && o.deliveryStatus !== 'failed') {
      totalRevenue += o.totalAmount;
    }

    if (o.paymentMethod === 'cod') {
      if (o.codStatus === 'verified') codCollected += o.codCollectedAmount;
      else if (o.codStatus === 'pending' || o.codStatus === 'submitted' || o.codStatus === 'short') {
        codPendingReconciliation += Math.max(0, o.totalAmount - (o.codStatus === 'short' ? o.codCollectedAmount : 0));
      }
    } else if (o.paymentStatus === 'verified' || o.paymentStatus === 'paid_awaiting_approval') {
      onlinePrepaidCollected += o.totalAmount;
    }

    if (o.deliveredAt && o.createdAt && o.deliveredAt > o.createdAt) {
      const mins = Math.round((o.deliveredAt - o.createdAt) / 60000);
      deliveryTimeSum += mins;
      deliveryTimeCount += 1;
      if (o.etaMinutes > 0 && mins > o.etaMinutes + 10) delayedDeliveries += 1;
    } else if (
      o.deliveryStatus !== 'delivered' &&
      o.deliveryStatus !== 'cancelled' &&
      o.deliveryStatus !== 'failed' &&
      o.etaMinutes > 0 &&
      nowMs - o.createdAt > (o.etaMinutes + 10) * 60000
    ) {
      delayedDeliveries += 1;
    }

    const dt = new Date(o.createdAt);
    const hr = dt.getHours();
    const hPrev = hourMap.get(hr) ?? { count: 0, revenue: 0 };
    hourMap.set(hr, { count: hPrev.count + 1, revenue: hPrev.revenue + (o.deliveryStatus !== 'cancelled' ? o.totalAmount : 0) });

    const dayKey = `${dt.getMonth() + 1}/${dt.getDate()}`;
    const dPrev = dayMap.get(dayKey) ?? { completed: 0, failed: 0, revenue: 0 };
    dayMap.set(dayKey, {
      completed: dPrev.completed + (o.deliveryStatus === 'delivered' ? 1 : 0),
      failed: dPrev.failed + (o.deliveryStatus === 'failed' || o.deliveryStatus === 'cancelled' ? 1 : 0),
      revenue: dPrev.revenue + (o.deliveryStatus !== 'cancelled' ? o.totalAmount : 0),
    });

    if (o.assignedStaffId) {
      const prev = staffMap.get(o.assignedStaffId) ?? {
        name: o.assignedStaffName || 'Rider',
        completed: 0,
        failed: 0,
        minsSum: 0,
        minsCnt: 0,
        codPending: 0,
      };
      if (o.deliveryStatus === 'delivered') {
        prev.completed += 1;
        if (o.deliveredAt && o.deliveredAt > o.createdAt) {
          prev.minsSum += (o.deliveredAt - o.createdAt) / 60000;
          prev.minsCnt += 1;
        }
      }
      if (o.deliveryStatus === 'failed') prev.failed += 1;
      if (o.paymentMethod === 'cod' && (o.codStatus === 'pending' || o.codStatus === 'submitted' || o.codStatus === 'short')) {
        prev.codPending += o.totalAmount;
      }
      staffMap.set(o.assignedStaffId, prev);
    }
  }

  const finishedCount = completedDeliveries + failedDeliveries;
  const successRatePercent =
    finishedCount > 0 ? Math.round((completedDeliveries / finishedCount) * 100) : filtered.length > 0 ? 100 : 0;

  const hourlyBuckets = Array.from({ length: 12 }, (_, idx) => {
    const h = (idx * 2) % 24;
    const h1 = hourMap.get(h) ?? { count: 0, revenue: 0 };
    const h2 = hourMap.get(h + 1) ?? { count: 0, revenue: 0 };
    return {
      hourLabel: `${String(h).padStart(2, '0')}h`,
      count: h1.count + h2.count,
      revenue: Math.round(h1.revenue + h2.revenue),
    };
  });

  const dailyBuckets = Array.from(dayMap.entries()).slice(-7).map(([dateLabel, v]) => ({
    dateLabel,
    completed: v.completed,
    failed: v.failed,
    revenue: Math.round(v.revenue),
  }));

  const modeBreakdown = (Array.from(modeMap.entries()) as Array<[DeliveryFulfillmentMode, { count: number; revenue: number }]>).map(
    ([mode, v]) => ({
      mode,
      label: DELIVERY_MODE_META[mode].label,
      count: v.count,
      revenue: Math.round(v.revenue),
    })
  );

  const staffPerformance = Array.from(staffMap.entries()).map(([staffId, v]) => ({
    staffId,
    name: v.name,
    completed: v.completed,
    failed: v.failed,
    avgMinutes: v.minsCnt > 0 ? Math.round(v.minsSum / v.minsCnt) : 0,
    codPending: Math.round(v.codPending),
  }));

  return {
    totalDeliveries: filtered.length,
    activeDeliveries,
    pendingAcceptance,
    preparingOrders,
    readyForPickup,
    outForDelivery,
    completedDeliveries,
    failedDeliveries,
    cancelledDeliveries,
    ownDeliveryOrders,
    thirdPartyOrders,
    selfPickupOrders,
    restaurantManagedOrders,
    totalRevenue: Math.round(totalRevenue),
    codCollected: Math.round(codCollected),
    onlinePrepaidCollected: Math.round(onlinePrepaidCollected),
    codPendingReconciliation: Math.round(codPendingReconciliation),
    avgDeliveryTimeMinutes: deliveryTimeCount > 0 ? Math.round(deliveryTimeSum / deliveryTimeCount) : 0,
    successRatePercent,
    delayedDeliveries,
    hourlyBuckets,
    dailyBuckets,
    modeBreakdown,
    staffPerformance,
  };
}

export function exportDeliveryReportCsv(orders: DeliveryOrderRecord[]): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = [
    'OrderNumber',
    'BillNumber',
    'Date',
    'Mode',
    'Status',
    'PaymentMethod',
    'CodStatus',
    'Zone',
    'Staff',
    'FoodSubtotal',
    'Tax',
    'DeliveryFee',
    'TotalAmount',
    'FailureReason',
  ].join(',');

  const rows = orders.map((o) =>
    [
      o.orderNumber,
      o.billNumber || '',
      new Date(o.createdAt).toISOString(),
      o.fulfillmentMode,
      o.deliveryStatus,
      o.paymentMethod,
      o.codStatus,
      o.zoneName || '',
      o.assignedStaffName || '',
      o.foodSubtotal,
      o.taxAmount,
      o.deliveryCharge,
      o.totalAmount,
      o.failureReason || '',
    ]
      .map(esc)
      .join(',')
  );
  return [header, ...rows].join('\n');
}
