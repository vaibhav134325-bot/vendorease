import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  FIREBASE_META,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../lib/firebase';
import {
  buildPayerLabel,
  buildSessionSummaryFromOrder,
  canApproveOrderForKitchen,
  canMarkTableFree,
  computeOrderTotalsWithDiscounts,
  deriveTableOccupancyStatus,
  evaluateKitchenTransition,
  evaluateOwnerPaymentRejection,
  evaluateOwnerPaymentVerification,
  evaluateStockDeductionPlan,
  getDefaultSessionTotals,
  mapToLegacyOrderStatus,
  normalizeLegacyOrderFields,
  upsertSessionSummaryAndRecompute,
  validateCustomerPaymentSubmission,
} from '../lib/orderPaymentEngine';
import {
  generateSessionBillNumber,
  generateUniqueBillNumber,
} from '../lib/billEngine';
import {
  DEFAULT_CATEGORIES_SEED,
  DEFAULT_LOGO_PATH,
  SAMPLE_MENU_SEED,
  SAMPLE_RESTAURANT_TEMPLATE,
  SAMPLE_TABLES_TEMPLATE,
  SAMPLE_WIFI_TEMPLATE,
} from '../data/demoData';
import {
  generateFallbackHindiPunchlines,
  prepareCheckoutPunchlineCandidates,
  replenishPunchlinesPool,
  seedMissingCuratedPunchlines,
  addCustomOwnerPunchline,
} from '../lib/punchlineEngine';
import {
  hashNormalizedPunchline,
} from '../data/hindiPunchlines';
import {
  AuditAction,
  BeverageBrand,
  BeverageCategory,
  BeverageContainerType,
  BeverageLogoStatus,
  BeverageProduct,
  BeverageStockHistoryEntry,
  BeverageStockReason,
  BeverageVariant,
  CartItem,
  CatalogueApprovalStatus,
  CategoryGroup,
  CategoryIconName,
  CustomerSummary,
  DerivedTableStatus,
  DiningSession,
  KitchenStatus,
  MenuCategory,
  MenuItem,
  MenuTopping,
  MenuVariant,
  Order,
  OrderAuditLog,
  OrderItem,
  OrderStatus,
  OrderType,
  PaymentStatus,
  PunchlineCategory,
  PunchlineDocument,
  QrTableSession,
  RestaurantBeverageInventoryItem,
  CustomerProfileRecord,
  KitchenTicketItem,
  KitchenTicketRecord,
  OwnerPrivateSettings,
  RestaurantProfile,
  RestaurantTable,
  RoleView,
  SeatStatus,
  SessionOrderSummary,
  SplitMode,
  StaffActivityAction,
  StaffActivityLog,
  StaffMember,
  StaffPermissionKey,
  StaffPermissions,
  StaffPrivateRecord,
  StaffRole,
  StockMovement,
  StockMovementReason,
  StockStatus,
  TableSeat,
  WifiEncryption,
  WifiSettings,
  ArchivedMenuItemRecord,
  CodCollectionStatus,
  CustomerAddressRecord,
  DeliveryFailureReason,
  DeliveryFulfillmentMode,
  DeliveryOrderRecord,
  DeliveryPartnerRecord,
  DeliveryPaymentMethod,
  DeliveryResolutionAction,
  DeliverySettingsRecord,
  DeliveryStaffRecord,
  DeliveryStatus,
  DeliveryStatusHistoryEntry,
  DeliveryZoneRecord,
  ImageLicenseStatus,
  ImageVerificationStatus,
  ItemDeletionAuditLog,
  MasterFoodCategory,
  MasterFoodProduct,
  MasterFoodVariant,
  RestaurantItemVariantRecord,
  RestaurantMenuItemRecord,
  RestaurantStockRecord,
} from '../types/vendorease';
import {
  BEVERAGE_CATALOGUE_VERSION,
  CATEGORY_DEFAULT_PHOTO,
  MASTER_INDIA_BEVERAGE_SEED,
  buildRestaurantInventoryDocId,
  deriveBeverageStockStatus,
  detectDuplicateBeverageVariant,
  exportBeverageVariantsToCsv,
  isSafeApprovedLogoUrl,
  normalizeCatalogKey,
  parseBeverageCsvImport,
} from '../data/indiaBeverageCatalogue';
import {
  computeManualBeverageStockUpdate,
  evaluateBeverageInventoryDeductionPlan,
  mergeMasterAndFirestoreCatalogue,
} from '../lib/beverageEngine';
import { MASTER_INDIA_FOOD_SEED, normalizeFoodSlug } from '../data/indiaFoodCatalogue';
import {
  FoodItemActivationInput,
  buildArchiveSnapshotRecord,
  buildItemDeletionAuditEntry,
  buildRestaurantFoodActivationPlan,
  buildRestaurantFoodDocId,
  buildRestoreFromArchivePlan,
  checkItemDeletionSafety,
  computeFoodStockUpdate,
  isConfirmedDeletionNameMatch,
  mergeMasterFoodWithFirestore,
} from '../lib/foodCatalogEngine';
import {
  DEFAULT_DELIVERY_PARTNER_TEMPLATES,
  evaluateDeliveryStatusTransition,
  generatePickupToken,
  reconcileCodSettlement,
  selectBestDeliveryStaff,
} from '../lib/deliveryEngine';
import {
  DEFAULT_DENY_PERMISSIONS,
  FULL_OWNER_PERMISSIONS,
  getSuggestedRolePermissions,
  normalizeStaffPermissions,
} from '../lib/rbacEngine';

const ADMIN_EMAIL = 'vaibhav134325@gmail.com';
const UPI_REGEX = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/;

interface DeliveryOrderMetaPayload {
  addressLabel?: 'Home' | 'Work' | 'Other';
  deliveryAddress: string;
  landmark?: string;
  instructions?: string;
  pinCode: string;
  destLat?: number | null;
  destLng?: number | null;
  zoneId?: string | null;
  zoneName?: string | null;
  fulfillmentMode: DeliveryFulfillmentMode;
  paymentMethod: DeliveryPaymentMethod;
  deliveryCharge: number;
  deliveryDiscount: number;
  surgeCharge: number;
  etaMinutes: number;
}

interface PlaceOrderPayload {
  customerName: string;
  customerPhone: string;
  orderType: OrderType;
  tableId?: string;
  tableNumber?: string;
  seatIds?: string[];
  seatLabels?: string[];
  partySize?: number;
  qrToken?: string;
  upiReferenceInput?: string;
  kitchenNotes?: string;
  isJointOrder?: boolean;
  jointParticipants?: string[];
  submittedAmount?: number;
  payLater?: boolean;
  deliveryMeta?: DeliveryOrderMetaPayload;
}

interface CreateRestaurantPayload {
  id: string;
  name: string;
  tagline: string;
  address: string;
  phone: string;
  logoUrl: string;
  gstPercent: number;
  merchantUpiId: string;
  merchantAccountName: string;
}

interface VendorEaseContextValue {
  activeRole: RoleView;
  setActiveRole: (role: RoleView) => void;
  authReady: boolean;
  currentUser: User | null;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  isAdmin: boolean;
  isOwner: boolean;
  isKitchen: boolean;
  isDeliveryStaff: boolean;
  isActiveStaff: boolean;
  isDeactivatedStaff: boolean;
  currentStaffRole: StaffRole | null;
  staffPermissions: StaffPermissions;
  hasPermission: (key: StaffPermissionKey) => boolean;
  staffRoleLoaded: boolean;
  restaurants: RestaurantProfile[];
  restaurantsLoading: boolean;
  selectedRestaurantId: string | null;
  setSelectedRestaurantId: (id: string) => void;
  restaurant: RestaurantProfile | null;
  categories: MenuCategory[];
  categoriesLoading: boolean;
  menuItems: MenuItem[];
  menuLoading: boolean;
  stockMovements: StockMovement[];
  tables: RestaurantTable[];
  seats: TableSeat[];
  diningSessions: DiningSession[];
  activeCustomerTableSession: DiningSession | null;
  setCustomerLookupTableId: (tableId: string | null) => void;
  wifiSettings: WifiSettings | null;
  orders: Order[];
  ordersLoading: boolean;
  kitchenTickets: KitchenTicketRecord[];
  auditLogs: OrderAuditLog[];
  staffMembers: StaffMember[];
  ownerPrivateSettings: OwnerPrivateSettings | null;
  staffPrivateRecords: StaffPrivateRecord[];
  staffActivityLogs: StaffActivityLog[];
  myCustomerProfile: CustomerProfileRecord | null;
  customerProfiles: CustomerProfileRecord[];
  upsertMyCustomerProfile: (input: {
    displayName: string;
    phone: string;
    defaultAddress?: string;
    consentAccepted: boolean;
  }) => Promise<void>;
  requestMyDataDeletion: () => Promise<void>;
  deleteMyCustomerProfile: () => Promise<void>;
  updateCustomerOwnerNotes: (customerUid: string, ownerNotes: string) => Promise<void>;
  deleteCustomerRecordAsOwner: (customerUid: string) => Promise<void>;
  punchlines: PunchlineDocument[];
  replenishPunchlines: (preferAi?: boolean) => Promise<{ added: number; source: string }>;
  addCustomPunchline: (text: string, category: PunchlineCategory) => Promise<void>;
  cart: CartItem[];
  customers: CustomerSummary[];
  qrTableSession: QrTableSession | null;
  isQrLockedTable: boolean;
  simulateTableQrScan: (table: RestaurantTable) => void;
  clearQrSimulation: () => void;
  firebaseMeta: typeof FIREBASE_META;
  createRestaurant: (payload: CreateRestaurantPayload) => Promise<string>;
  seedSampleRestaurant: () => Promise<void>;
  seedDefaultCategories: () => Promise<void>;
  seedSampleTablesAndWifi: () => Promise<void>;
  updateRestaurantProfile: (
    patch: Pick<
      RestaurantProfile,
      'name' | 'tagline' | 'address' | 'phone' | 'logoUrl' | 'gstPercent'
    >
  ) => Promise<void>;
  updateMerchantUpiSettings: (
    merchantUpiId: string,
    merchantAccountName: string
  ) => Promise<void>;
  saveWifiSettings: (
    ssid: string,
    password: string,
    encryption: WifiEncryption,
    hidden: boolean
  ) => Promise<void>;
  createCategory: (payload: {
    name: string;
    group: CategoryGroup;
    iconName: CategoryIconName;
    imageUrl: string;
    isActive?: boolean;
  }) => Promise<void>;
  updateCategory: (
    categoryId: string,
    patch: Partial<
      Pick<MenuCategory, 'name' | 'group' | 'iconName' | 'imageUrl' | 'sortOrder' | 'isActive'>
    >
  ) => Promise<void>;
  reorderCategories: (categoryId: string, direction: 'up' | 'down') => Promise<void>;
  deleteCategory: (categoryId: string) => Promise<void>;
  createTable: (tableNumber: string, section: string, capacity: number) => Promise<void>;
  updateTableDetails: (
    tableId: string,
    tableNumber: string,
    section: string,
    newCapacity: number
  ) => Promise<void>;
  deleteTable: (tableId: string) => Promise<void>;
  regenerateTableQr: (tableId: string) => Promise<void>;
  updateSeatStatus: (seatId: string, nextStatus: SeatStatus) => Promise<void>;
  vacateSeatToCleaning: (seatId: string) => Promise<void>;
  completeSeatCleaning: (seatId: string) => Promise<void>;
  markTableCleaning: (tableId: string) => Promise<void>;
  markTableFree: (tableId: string) => Promise<void>;
  markTableReserved: (tableId: string) => Promise<void>;
  updateSessionSplit: (
    sessionId: string,
    splitMode: SplitMode,
    splitCount: number
  ) => Promise<void>;
  upsertStaffMember: (
    uid: string,
    email: string,
    displayName: string,
    role: StaffRole,
    options?: { phone?: string; isActive?: boolean; permissions?: StaffPermissions }
  ) => Promise<void>;
  toggleStaffActive: (uid: string, nextActive: boolean) => Promise<void>;
  updateStaffPermissions: (uid: string, permissions: StaffPermissions) => Promise<void>;
  removeStaffMember: (uid: string) => Promise<void>;
  saveOwnerPrivateSettings: (patch: Partial<OwnerPrivateSettings>) => Promise<void>;
  saveStaffPrivateRecord: (staffUid: string, patch: Partial<StaffPrivateRecord>) => Promise<void>;
  logStaffActivity: (
    action: StaffActivityAction,
    detail: string,
    target?: { uid?: string; name?: string }
  ) => Promise<void>;
  addMenuItem: (
    item: Omit<MenuItem, 'id' | 'stockStatus' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  updateMenuItem: (id: string, patch: Partial<MenuItem>) => Promise<void>;
  deleteMenuItem: (id: string) => Promise<void>;
  updateItemStock: (
    id: string,
    nextQty: number,
    explicitStatus?: StockStatus,
    note?: string
  ) => Promise<void>;
  updateItemAvailability: (id: string, isAvailable: boolean) => Promise<void>;
  addToCart: (
    menuItemId: string,
    options?: {
      variantId?: string;
      variantLabel?: string;
      toppingIds?: string[];
      toppingNames?: string[];
      unitPrice?: number;
      regularUnitPrice?: number;
      notes?: string;
    }
  ) => void;
  updateCartQuantity: (cartKeyOrMenuItemId: string, quantity: number) => void;
  clearCart: () => void;
  placeCustomerOrder: (payload: PlaceOrderPayload) => Promise<Order | null>;
  submitCustomerPayment: (
    orderId: string,
    submittedAmount: number,
    upiReferenceInput?: string
  ) => Promise<void>;
  verifyOrderPaymentAmount: (
    orderId: string,
    confirmedBankAmount?: number
  ) => Promise<void>;
  verifyOrderPayment: (orderId: string) => Promise<void>;
  approveOrderForKitchen: (orderId: string) => Promise<void>;
  rejectOrderPayment: (orderId: string, reason?: string) => Promise<void>;
  advanceKitchenOrder: (
    orderId: string,
    nextStatus: Extract<KitchenStatus, 'preparing' | 'ready' | 'served'>
  ) => Promise<void>;
  beverageBrands: BeverageBrand[];
  beverageProducts: BeverageProduct[];
  beverageVariants: BeverageVariant[];
  beverageInventory: RestaurantBeverageInventoryItem[];
  beverageStockHistory: BeverageStockHistoryEntry[];
  activateBeverageVariants: (
    entries: Array<{
      variant: BeverageVariant;
      sellingPrice: number;
      stockQty: number;
      lowStockThreshold: number;
      isAvailable: boolean;
    }>
  ) => Promise<{ activatedCount: number }>;
  updateBeverageInventoryItem: (
    inventoryId: string,
    patch: Partial<
      Pick<
        RestaurantBeverageInventoryItem,
        | 'sellingPrice'
        | 'lowStockThreshold'
        | 'isActive'
        | 'description'
        | 'logoUrl'
        | 'logoStatus'
      >
    >
  ) => Promise<void>;
  adjustBeverageStock: (
    inventoryId: string,
    nextQty: number,
    reason: BeverageStockReason,
    note?: string,
    explicitAvailable?: boolean
  ) => Promise<void>;
  bulkAdjustBeverageStock: (
    entries: Array<{
      inventoryId: string;
      nextQty: number;
      reason: BeverageStockReason;
      note?: string;
      explicitAvailable?: boolean;
    }>
  ) => Promise<number>;
  createCustomBeverageEntry: (payload: {
    brandName: string;
    productName: string;
    category: BeverageCategory;
    packSize: string;
    containerType: BeverageContainerType;
    barcodeGtin?: string;
    description?: string;
    logoUrl?: string;
    sellingPrice?: number;
    initialStock?: number;
    lowStockThreshold?: number;
    alsoActivate?: boolean;
  }) => Promise<{ variant: BeverageVariant; activated: boolean }>;
  approveCustomBeverageEntry: (
    kind: 'brand' | 'product' | 'variant',
    docId: string
  ) => Promise<void>;
  importBeverageCatalogCsv: (
    csvText: string
  ) => Promise<{ importedCount: number; skippedDuplicates: number; errors: string[] }>;
  exportBeverageCatalogCsv: () => string;
  addBeverageToCart: (inventoryItem: RestaurantBeverageInventoryItem) => void;
  // Ready-Made Food Catalogue & Lifecycle
  masterFoodCategories: MasterFoodCategory[];
  masterFoodProducts: MasterFoodProduct[];
  masterFoodVariants: MasterFoodVariant[];
  restaurantFoodItems: RestaurantMenuItemRecord[];
  restaurantFoodVariants: RestaurantItemVariantRecord[];
  restaurantFoodStock: RestaurantStockRecord[];
  archivedMenuItems: ArchivedMenuItemRecord[];
  itemDeletionAuditLogs: ItemDeletionAuditLog[];
  bulkActivateMasterFoodItems: (
    inputs: FoodItemActivationInput[]
  ) => Promise<{ activatedCount: number }>;
  replaceMenuItemImage: (
    menuItemId: string,
    imageUrl: string,
    altText?: string
  ) => Promise<void>;
  toggleRestaurantFoodItemActive: (
    menuItemId: string,
    nextActive: boolean
  ) => Promise<void>;
  archiveMenuItem: (menuItemId: string, reason?: string) => Promise<void>;
  restoreArchivedMenuItem: (archiveIdOrMenuItemId: string) => Promise<void>;
  permanentlyDeleteMenuItem: (
    menuItemId: string,
    typedConfirmName: string,
    reason?: string
  ) => Promise<void>;
  // Delivery Management System
  currentDeliveryStaffProfile: DeliveryStaffRecord | null;
  deliverySettings: DeliverySettingsRecord | null;
  deliveryZones: DeliveryZoneRecord[];
  deliveryPartners: DeliveryPartnerRecord[];
  deliveryStaff: DeliveryStaffRecord[];
  deliveryOrders: DeliveryOrderRecord[];
  customerAddresses: CustomerAddressRecord[];
  saveDeliverySettings: (
    patch: Partial<Omit<DeliverySettingsRecord, 'id' | 'restaurantId' | 'updatedByUid' | 'updatedAt'>>
  ) => Promise<void>;
  upsertDeliveryZone: (
    zone: Partial<DeliveryZoneRecord> & Pick<DeliveryZoneRecord, 'name' | 'deliveryCharge'>
  ) => Promise<void>;
  deleteDeliveryZone: (zoneId: string) => Promise<void>;
  upsertDeliveryPartner: (
    partner: Partial<DeliveryPartnerRecord> & Pick<DeliveryPartnerRecord, 'providerKey' | 'name'>
  ) => Promise<void>;
  upsertDeliveryStaff: (
    staff: Partial<DeliveryStaffRecord> & Pick<DeliveryStaffRecord, 'name' | 'phone'>
  ) => Promise<void>;
  toggleDeliveryStaffShift: (
    staffId: string,
    shiftStatus: 'on_shift' | 'off_shift',
    isAvailable: boolean
  ) => Promise<void>;
  updateDeliveryStaffLocationConsent: (
    staffId: string,
    enabled: boolean,
    lat?: number | null,
    lng?: number | null
  ) => Promise<void>;
  saveCustomerAddress: (
    addr: Partial<CustomerAddressRecord> &
      Pick<CustomerAddressRecord, 'label' | 'fullAddress' | 'pinCode' | 'contactPhone'>
  ) => Promise<CustomerAddressRecord>;
  deleteCustomerAddress: (addressId: string) => Promise<void>;
  assignDeliveryStaff: (orderId: string, staffId: string) => Promise<void>;
  autoAssignDeliveryOrder: (orderId: string) => Promise<DeliveryStaffRecord | null>;
  respondToDeliveryAssignment: (
    orderId: string,
    accept: boolean,
    rejectReason?: string
  ) => Promise<void>;
  updateDeliveryStatus: (
    orderId: string,
    nextStatus: DeliveryStatus,
    note?: string
  ) => Promise<void>;
  submitCodCollection: (orderId: string, collectedAmount: number) => Promise<void>;
  verifyCodCollection: (
    orderId: string,
    verifiedAmount: number,
    note?: string
  ) => Promise<void>;
  reportDeliveryFailureOrCancel: (
    orderId: string,
    status: 'failed' | 'cancelled',
    reason: DeliveryFailureReason,
    note: string,
    resolutionAction?: DeliveryResolutionAction
  ) => Promise<void>;
  submitDeliveryFeedback: (
    orderId: string,
    rating: number,
    feedback: string
  ) => Promise<void>;
}

const VendorEaseContext = createContext<VendorEaseContextValue | null>(null);

export function deriveStockStatus(qty: number, threshold: number): StockStatus {
  if (qty <= 0) return 'out_of_stock';
  if (qty <= threshold) return 'low_stock';
  return 'in_stock';
}

export function deriveTableStatus(
  table: RestaurantTable,
  tableSeats: TableSeat[]
): DerivedTableStatus {
  return deriveTableOccupancyStatus(table.manualState, tableSeats);
}

export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function isValidUpiId(upiId: string): boolean {
  return UPI_REGEX.test(upiId.trim());
}

function generateQrToken(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = 'qr-';
  for (let i = 0; i < 12; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function generateLogId(): string {
  return `log-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function slugifyId(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || `restaurant-${Date.now()}`;
}

function parseInitialQrParams(): QrTableSession | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const r = params.get('r');
    const t = params.get('t');
    const k = params.get('k');
    if (r && t && k) {
      return { restaurantId: r, tableId: t, qrToken: k };
    }
  } catch {
    // Ignore URL parse issues
  }
  return null;
}

function mapFirestoreOrder(
  id: string,
  restaurantIdFallback: string,
  data: Record<string, unknown>
): Order {
  const totalAmount = Number(data.totalAmount ?? 0);
  const norm = normalizeLegacyOrderFields({
    totalAmount,
    status: data.status as OrderStatus | undefined,
    paymentStatus: data.paymentStatus as PaymentStatus | undefined,
    kitchenStatus: data.kitchenStatus as KitchenStatus | undefined,
    submittedAmount:
      typeof data.submittedAmount === 'number' ? data.submittedAmount : undefined,
    verifiedPaidAmount:
      typeof data.verifiedPaidAmount === 'number' ? data.verifiedPaidAmount : undefined,
    outstandingAmount:
      typeof data.outstandingAmount === 'number' ? data.outstandingAmount : undefined,
    kitchenTicketIssued:
      typeof data.kitchenTicketIssued === 'boolean'
        ? data.kitchenTicketIssued
        : undefined,
    upiReferenceInput:
      typeof data.upiReferenceInput === 'string' ? data.upiReferenceInput : undefined,
  });

  return {
    id,
    restaurantId: String(data.restaurantId ?? restaurantIdFallback),
    orderNumber: String(data.orderNumber ?? id),
    billNumber: typeof data.billNumber === 'string' ? data.billNumber : undefined,
    punchlineId: typeof data.punchlineId === 'string' ? data.punchlineId : undefined,
    punchlineText:
      typeof data.punchlineText === 'string' ? data.punchlineText : undefined,
    punchlineCategory:
      typeof data.punchlineCategory === 'string'
        ? (data.punchlineCategory as PunchlineCategory)
        : undefined,
    customerUid: String(data.customerUid ?? ''),
    customerName: String(data.customerName ?? 'Guest'),
    customerPhone: String(data.customerPhone ?? ''),
    orderType:
      data.orderType === 'takeaway'
        ? 'takeaway'
        : data.orderType === 'delivery'
        ? 'delivery'
        : 'dine_in',
    tableId: typeof data.tableId === 'string' ? data.tableId : undefined,
    tableNumber: typeof data.tableNumber === 'string' ? data.tableNumber : undefined,
    seatIds: Array.isArray(data.seatIds) ? (data.seatIds as string[]) : undefined,
    seatLabels: Array.isArray(data.seatLabels)
      ? (data.seatLabels as string[])
      : undefined,
    partySize: typeof data.partySize === 'number' ? data.partySize : undefined,
    sessionId: typeof data.sessionId === 'string' ? data.sessionId : undefined,
    qrToken: typeof data.qrToken === 'string' ? data.qrToken : undefined,
    isJointOrder: Boolean(data.isJointOrder),
    jointParticipants: Array.isArray(data.jointParticipants)
      ? (data.jointParticipants as string[])
      : undefined,
    items: Array.isArray(data.items) ? (data.items as Order['items']) : [],
    subtotal: Number(data.subtotal ?? 0),
    discountAmount:
      typeof data.discountAmount === 'number' ? data.discountAmount : undefined,
    discountLabel:
      typeof data.discountLabel === 'string' ? data.discountLabel : undefined,
    taxAmount: Number(data.taxAmount ?? 0),
    totalAmount,
    submittedAmount: norm.submittedAmount,
    verifiedPaidAmount: norm.verifiedPaidAmount,
    outstandingAmount: norm.outstandingAmount,
    paymentStatus: norm.paymentStatus,
    kitchenStatus: norm.kitchenStatus,
    kitchenTicketIssued: norm.kitchenTicketIssued,
    status: mapToLegacyOrderStatus(norm.paymentStatus, norm.kitchenStatus),
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
    verifiedByUid:
      typeof data.verifiedByUid === 'string' ? data.verifiedByUid : undefined,
    approvedByUid:
      typeof data.approvedByUid === 'string' ? data.approvedByUid : undefined,
    paymentVerifiedAt: data.paymentVerifiedAt
      ? toMillis(data.paymentVerifiedAt)
      : undefined,
    kitchenApprovedAt: data.kitchenApprovedAt
      ? toMillis(data.kitchenApprovedAt)
      : undefined,
    acceptedAt: data.acceptedAt ? toMillis(data.acceptedAt) : undefined,
    prepStartedAt: data.prepStartedAt ? toMillis(data.prepStartedAt) : undefined,
    readyAt: data.readyAt ? toMillis(data.readyAt) : undefined,
    completedAt: data.completedAt ? toMillis(data.completedAt) : undefined,
    upiReferenceInput:
      typeof data.upiReferenceInput === 'string' ? data.upiReferenceInput : undefined,
    rejectionReason:
      typeof data.rejectionReason === 'string' ? data.rejectionReason : undefined,
    kitchenNotes:
      typeof data.kitchenNotes === 'string' ? data.kitchenNotes : undefined,
    deliveryCharge:
      typeof data.deliveryCharge === 'number' ? data.deliveryCharge : undefined,
    deliveryDiscount:
      typeof data.deliveryDiscount === 'number' ? data.deliveryDiscount : undefined,
    paymentMethod:
      data.paymentMethod === 'cod' ||
      data.paymentMethod === 'online_prepaid' ||
      data.paymentMethod === 'upi_qr'
        ? data.paymentMethod
        : undefined,
    deliveryAddress:
      typeof data.deliveryAddress === 'string' ? data.deliveryAddress : undefined,
    pickupToken:
      typeof data.pickupToken === 'string' ? data.pickupToken : undefined,
    deliveryStatus:
      typeof data.deliveryStatus === 'string'
        ? (data.deliveryStatus as DeliveryStatus)
        : undefined,
  };
}

function mapFirestoreDiningSession(
  id: string,
  restaurantIdFallback: string,
  data: Record<string, unknown>
): DiningSession {
  const defaults = getDefaultSessionTotals({
    consolidatedTotal: Number(data.consolidatedTotal ?? 0),
    verifiedPaidTotal:
      typeof data.verifiedPaidTotal === 'number' ? data.verifiedPaidTotal : undefined,
    outstandingTotal:
      typeof data.outstandingTotal === 'number' ? data.outstandingTotal : undefined,
    billPaymentStatus: data.billPaymentStatus as DiningSession['billPaymentStatus'],
    orderCount: typeof data.orderCount === 'number' ? data.orderCount : undefined,
    verifiedOrderCount: Number(data.verifiedOrderCount ?? 0),
  });

  return {
    id,
    restaurantId: String(data.restaurantId ?? restaurantIdFallback),
    tableId: String(data.tableId ?? ''),
    tableNumber: String(data.tableNumber ?? ''),
    billNumber: typeof data.billNumber === 'string' ? data.billNumber : undefined,
    punchlineId: typeof data.punchlineId === 'string' ? data.punchlineId : undefined,
    punchlineText:
      typeof data.punchlineText === 'string' ? data.punchlineText : undefined,
    punchlineCategory:
      typeof data.punchlineCategory === 'string'
        ? (data.punchlineCategory as PunchlineCategory)
        : undefined,
    status: data.status === 'closed' ? 'closed' : 'active',
    splitMode:
      data.splitMode === 'equal' || data.splitMode === 'by_seat'
        ? data.splitMode
        : 'consolidated',
    splitCount: Number(data.splitCount ?? 1),
    subtotal: typeof data.subtotal === 'number' ? data.subtotal : undefined,
    discountAmount:
      typeof data.discountAmount === 'number' ? data.discountAmount : undefined,
    taxAmount: typeof data.taxAmount === 'number' ? data.taxAmount : undefined,
    consolidatedTotal: defaults.consolidatedTotal,
    verifiedPaidTotal: defaults.verifiedPaidTotal,
    outstandingTotal: defaults.outstandingTotal,
    billPaymentStatus: defaults.billPaymentStatus,
    orderCount: defaults.orderCount,
    verifiedOrderCount: defaults.verifiedOrderCount,
    lastOrderId:
      typeof data.lastOrderId === 'string' ? data.lastOrderId : undefined,
    orderSummaries: Array.isArray(data.orderSummaries)
      ? (data.orderSummaries as SessionOrderSummary[])
      : [],
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
    closedAt: data.closedAt ? toMillis(data.closedAt) : undefined,
  };
}

export function VendorEaseProvider({ children }: { children: React.ReactNode }) {
  const initialQr = useMemo(parseInitialQrParams, []);
  const [qrTableSession, setQrTableSession] = useState<QrTableSession | null>(initialQr);
  const [activeRole, setActiveRole] = useState<RoleView>('customer');
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [restaurants, setRestaurants] = useState<RestaurantProfile[]>([]);
  const [restaurantsLoading, setRestaurantsLoading] = useState(true);
  const [selectedRestaurantId, setSelectedRestaurantIdState] = useState<string | null>(() => {
    if (initialQr?.restaurantId) return initialQr.restaurantId;
    try {
      return window.localStorage.getItem('vendorease_selected_restaurant_id');
    } catch {
      return null;
    }
  });

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [menuLoading, setMenuLoading] = useState(false);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);

  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [seats, setSeats] = useState<TableSeat[]>([]);
  const [diningSessions, setDiningSessions] = useState<DiningSession[]>([]);
  const [activeCustomerTableSession, setActiveCustomerTableSession] =
    useState<DiningSession | null>(null);
  const [customerLookupTableId, setCustomerLookupTableId] = useState<string | null>(null);
  const [wifiSettings, setWifiSettings] = useState<WifiSettings | null>(null);

  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [kitchenTickets, setKitchenTickets] = useState<KitchenTicketRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<OrderAuditLog[]>([]);
  const syncedKitchenRef = useRef<Set<string>>(new Set());

  const [currentStaffDoc, setCurrentStaffDoc] = useState<StaffMember | null>(null);
  const [staffRoleLoaded, setStaffRoleLoaded] = useState(false);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [ownerPrivateSettings, setOwnerPrivateSettings] = useState<OwnerPrivateSettings | null>(null);
  const [staffPrivateRecords, setStaffPrivateRecords] = useState<StaffPrivateRecord[]>([]);
  const [staffActivityLogs, setStaffActivityLogs] = useState<StaffActivityLog[]>([]);
  const [myCustomerProfile, setMyCustomerProfile] = useState<CustomerProfileRecord | null>(null);
  const [customerProfiles, setCustomerProfiles] = useState<CustomerProfileRecord[]>([]);
  const [punchlines, setPunchlines] = useState<PunchlineDocument[]>([]);

  const [fsMasterBrands, setFsMasterBrands] = useState<BeverageBrand[]>([]);
  const [fsMasterProducts, setFsMasterProducts] = useState<BeverageProduct[]>([]);
  const [fsMasterVariants, setFsMasterVariants] = useState<BeverageVariant[]>([]);
  const [fsCustomBrands, setFsCustomBrands] = useState<BeverageBrand[]>([]);
  const [fsCustomProducts, setFsCustomProducts] = useState<BeverageProduct[]>([]);
  const [fsCustomVariants, setFsCustomVariants] = useState<BeverageVariant[]>([]);
  const [beverageInventory, setBeverageInventory] = useState<
    RestaurantBeverageInventoryItem[]
  >([]);
  const [beverageStockHistory, setBeverageStockHistory] = useState<
    BeverageStockHistoryEntry[]
  >([]);

  const [fsMasterFoodCategories, setFsMasterFoodCategories] = useState<MasterFoodCategory[]>([]);
  const [fsMasterFoodProducts, setFsMasterFoodProducts] = useState<MasterFoodProduct[]>([]);
  const [fsMasterFoodVariants, setFsMasterFoodVariants] = useState<MasterFoodVariant[]>([]);
  const [restaurantFoodItems, setRestaurantFoodItems] = useState<RestaurantMenuItemRecord[]>([]);
  const [restaurantFoodVariants, setRestaurantFoodVariants] = useState<RestaurantItemVariantRecord[]>([]);
  const [restaurantFoodStock, setRestaurantFoodStock] = useState<RestaurantStockRecord[]>([]);
  const [archivedMenuItems, setArchivedMenuItems] = useState<ArchivedMenuItemRecord[]>([]);
  const [itemDeletionAuditLogs, setItemDeletionAuditLogs] = useState<ItemDeletionAuditLog[]>([]);

  const [deliverySettings, setDeliverySettings] = useState<DeliverySettingsRecord | null>(null);
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZoneRecord[]>([]);
  const [deliveryPartners, setDeliveryPartners] = useState<DeliveryPartnerRecord[]>([]);
  const [deliveryStaff, setDeliveryStaff] = useState<DeliveryStaffRecord[]>([]);
  const [deliveryOrders, setDeliveryOrders] = useState<DeliveryOrderRecord[]>([]);
  const [customerAddresses, setCustomerAddresses] = useState<CustomerAddressRecord[]>([]);

  const [cart, setCart] = useState<CartItem[]>([]);

  const setSelectedRestaurantId = (id: string) => {
    setSelectedRestaurantIdState(id);
    setCart([]);
    try {
      window.localStorage.setItem('vendorease_selected_restaurant_id', id);
    } catch {
      // Ignore storage error
    }
  };

  // 1. Auth subscription & user profile sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      setAuthReady(true);
      if (user && user.emailVerified) {
        const userPath = `users/${user.uid}`;
        try {
          const userRef = doc(db, 'users', user.uid);
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            await setDoc(userRef, {
              uid: user.uid,
              email: (user.email ?? 'unknown@user').slice(0, 200),
              displayName: (user.displayName ?? user.email ?? 'User').slice(0, 120),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            await updateDoc(userRef, {
              email: (user.email ?? 'unknown@user').slice(0, 200),
              displayName: (user.displayName ?? user.email ?? 'User').slice(0, 120),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.error('Failed to sync user profile:', err, userPath);
        }
      }
    });
    return unsub;
  }, []);

  // 2. Subscribe to restaurants collection
  useEffect(() => {
    const path = 'restaurants';
    const q = query(
      collection(db, path),
      where('qrMode', '==', 'upi_generated'),
      limit(20)
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: RestaurantProfile[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerUid: String(data.ownerUid ?? ''),
            name: String(data.name ?? 'Restaurant'),
            tagline: String(data.tagline ?? ''),
            address: String(data.address ?? ''),
            phone: String(data.phone ?? ''),
            logoUrl: String(data.logoUrl ?? DEFAULT_LOGO_PATH),
            gstPercent: Number(data.gstPercent ?? 5),
            merchantUpiId: String(data.merchantUpiId ?? ''),
            merchantAccountName: String(data.merchantAccountName ?? ''),
            qrMode: 'upi_generated',
            qrUpdatedAt: toMillis(data.qrUpdatedAt),
            isDemoSeed: Boolean(data.isDemoSeed),
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        });
        list.sort((a, b) => a.createdAt - b.createdAt);
        setRestaurants(list);
        setRestaurantsLoading(false);
      },
      (err) => {
        setRestaurantsLoading(false);
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsub;
  }, []);

  useEffect(() => {
    if (restaurantsLoading) return;
    if (restaurants.length === 0) {
      if (selectedRestaurantId !== null) setSelectedRestaurantIdState(null);
      return;
    }
    const exists = restaurants.some((r) => r.id === selectedRestaurantId);
    if (!exists) {
      setSelectedRestaurantIdState(restaurants[0].id);
    }
  }, [restaurants, restaurantsLoading, selectedRestaurantId]);

  const restaurant = useMemo(
    () => restaurants.find((r) => r.id === selectedRestaurantId) ?? null,
    [restaurants, selectedRestaurantId]
  );

  // 3. Subscribe to current user's staff role
  useEffect(() => {
    if (!authReady) return;
    if (!currentUser || !currentUser.emailVerified || !selectedRestaurantId) {
      setCurrentStaffDoc(null);
      setStaffRoleLoaded(true);
      return;
    }

    setStaffRoleLoaded(false);
    const staffRef = doc(db, 'restaurants', selectedRestaurantId, 'staff', currentUser.uid);

    const unsub = onSnapshot(
      staffRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const parsedRole: StaffRole =
            data.role === 'owner'
              ? 'owner'
              : data.role === 'delivery'
              ? 'delivery'
              : 'kitchen';
          const parsedActive = data.isActive === true;
          setCurrentStaffDoc({
            uid: snap.id,
            restaurantId: typeof data.restaurantId === 'string' ? data.restaurantId : selectedRestaurantId,
            email: String(data.email ?? ''),
            displayName: String(data.displayName ?? ''),
            phone: typeof data.phone === 'string' ? data.phone : undefined,
            role: parsedRole,
            isActive: parsedActive,
            permissions: normalizeStaffPermissions(
              data.permissions as Partial<StaffPermissions> | undefined,
              parsedRole
            ),
            lastLoginAt: data.lastLoginAt ? toMillis(data.lastLoginAt) : undefined,
            addedByUid: String(data.addedByUid ?? ''),
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          });
        } else {
          setCurrentStaffDoc(null);
        }
        setStaffRoleLoaded(true);
      },
      () => {
        setCurrentStaffDoc(null);
        setStaffRoleLoaded(true);
      }
    );
    return unsub;
  }, [authReady, currentUser, selectedRestaurantId]);

  const isAdmin = Boolean(
    currentUser?.emailVerified && currentUser.email === ADMIN_EMAIL
  );

  const isOwner = Boolean(
    currentUser?.emailVerified &&
      restaurant &&
      (isAdmin ||
        restaurant.ownerUid === currentUser.uid ||
        (currentStaffDoc?.role === 'owner' && currentStaffDoc.isActive))
  );

  const isKitchen = Boolean(
    currentUser?.emailVerified &&
      restaurant &&
      (isOwner || (currentStaffDoc?.role === 'kitchen' && currentStaffDoc.isActive))
  );

  const currentDeliveryStaffProfile = useMemo(() => {
    if (!currentUser?.emailVerified) return null;
    return (
      deliveryStaff.find(
        (s) =>
          s.isActive &&
          ((s.uid && s.uid === currentUser.uid) ||
            (currentUser.email &&
              s.email &&
              s.email.toLowerCase() === currentUser.email.toLowerCase()))
      ) ?? null
    );
  }, [deliveryStaff, currentUser]);

  const isDeliveryStaff = Boolean(
    currentUser?.emailVerified &&
      restaurant &&
      (isOwner ||
        (currentStaffDoc?.role === 'delivery' && currentStaffDoc.isActive) ||
        Boolean(currentDeliveryStaffProfile && currentStaffDoc?.isActive !== false))
  );

  const isActiveStaff = Boolean(isOwner || isKitchen || isDeliveryStaff);
  const isDeactivatedStaff = Boolean(
    currentStaffDoc && !currentStaffDoc.isActive && !isOwner && !isAdmin
  );
  const currentStaffRole: StaffRole | null = isOwner
    ? 'owner'
    : currentStaffDoc?.isActive
    ? currentStaffDoc.role
    : currentDeliveryStaffProfile
    ? 'delivery'
    : null;

  const staffPermissions: StaffPermissions = useMemo(() => {
    if (isOwner || isAdmin) return { ...FULL_OWNER_PERMISSIONS };
    if (currentStaffDoc && currentStaffDoc.isActive) {
      return normalizeStaffPermissions(currentStaffDoc.permissions, currentStaffDoc.role);
    }
    return { ...DEFAULT_DENY_PERMISSIONS };
  }, [isOwner, isAdmin, currentStaffDoc]);

  const hasPermission = useMemo(() => {
    return (key: StaffPermissionKey): boolean => {
      if (isOwner || isAdmin) return true;
      if (!currentStaffDoc || !currentStaffDoc.isActive) return false;
      return staffPermissions[key] === true;
    };
  }, [isOwner, isAdmin, currentStaffDoc, staffPermissions]);

  // 4a. Subscribe to categories (staff sees all; customers see active only matching firestore.rules)
  useEffect(() => {
    if (!selectedRestaurantId) {
      setCategories([]);
      setCategoriesLoading(false);
      return;
    }

    setCategoriesLoading(true);
    const catPath = `restaurants/${selectedRestaurantId}/categories`;
    const q =
      isOwner || isKitchen
        ? query(collection(db, catPath), limit(80))
        : query(collection(db, catPath), where('isActive', '==', true), limit(80));

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: MenuCategory[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            restaurantId: String(data.restaurantId ?? selectedRestaurantId),
            name: String(data.name ?? 'Category'),
            group: data.group === 'beverage' ? 'beverage' : 'food',
            iconName: (data.iconName as CategoryIconName) || 'utensils',
            imageUrl: String(data.imageUrl ?? ''),
            sortOrder: Number(data.sortOrder ?? 99),
            isActive: data.isActive !== false,
            isDefault: Boolean(data.isDefault),
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        });
        list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
        setCategories(list);
        setCategoriesLoading(false);
      },
      (err) => {
        setCategoriesLoading(false);
        handleFirestoreError(err, OperationType.LIST, catPath);
      }
    );
    return unsub;
  }, [selectedRestaurantId, isOwner, isKitchen]);

  // 4b. Subscribe to menuItems (public read)
  useEffect(() => {
    if (!selectedRestaurantId) {
      setMenuItems([]);
      setMenuLoading(false);
      return;
    }

    setMenuLoading(true);
    const menuPath = `restaurants/${selectedRestaurantId}/menuItems`;
    const q = query(collection(db, menuPath), where('price', '>', 0), limit(150));

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const items: MenuItem[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            category: String(data.category ?? 'Specials'),
            categoryId: typeof data.categoryId === 'string' ? data.categoryId : undefined,
            description: String(data.description ?? ''),
            price: Number(data.price ?? 0),
            regularPrice:
              typeof data.regularPrice === 'number' ? data.regularPrice : undefined,
            discountPrice:
              typeof data.discountPrice === 'number' ? data.discountPrice : undefined,
            prepTimeMinutes: Number(data.prepTimeMinutes ?? 8),
            dietary: data.dietary === 'non_veg' ? 'non_veg' : 'veg',
            isAvailable: data.isAvailable !== false,
            stockQty: Number(data.stockQty ?? 0),
            lowStockThreshold: Number(data.lowStockThreshold ?? 5),
            stockStatus:
              data.stockStatus === 'out_of_stock' || data.stockStatus === 'low_stock'
                ? data.stockStatus
                : 'in_stock',
            imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
            visualVariant: data.visualVariant,
            isFeatured: Boolean(data.isFeatured),
            isPopular: Boolean(data.isPopular),
            isBestseller: Boolean(data.isBestseller),
            hasVariants: Boolean(data.hasVariants),
            variants: Array.isArray(data.variants)
              ? (data.variants as MenuVariant[])
              : undefined,
            toppings: Array.isArray(data.toppings)
              ? (data.toppings as MenuTopping[])
              : undefined,
            sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : undefined,
            officialProductName:
              typeof data.officialProductName === 'string'
                ? data.officialProductName
                : undefined,
            primaryImageUrl:
              typeof data.primaryImageUrl === 'string' ? data.primaryImageUrl : undefined,
            secondaryImageUrl:
              typeof data.secondaryImageUrl === 'string'
                ? data.secondaryImageUrl
                : undefined,
            officialLogoUrl:
              typeof data.officialLogoUrl === 'string' ? data.officialLogoUrl : undefined,
            imageSource:
              typeof data.imageSource === 'string' ? data.imageSource : undefined,
            imageLicenseStatus:
              typeof data.imageLicenseStatus === 'string'
                ? (data.imageLicenseStatus as ImageLicenseStatus)
                : undefined,
            imageVerificationStatus:
              typeof data.imageVerificationStatus === 'string'
                ? (data.imageVerificationStatus as ImageVerificationStatus)
                : undefined,
            imageAltText:
              typeof data.imageAltText === 'string' ? data.imageAltText : undefined,
            imageUpdatedAt:
              typeof data.imageUpdatedAt === 'number' ? data.imageUpdatedAt : undefined,
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        });
        items.sort(
          (a, b) =>
            (a.sortOrder ?? 999) - (b.sortOrder ?? 999) ||
            a.category.localeCompare(b.category) ||
            a.name.localeCompare(b.name)
        );
        setMenuItems(items);
        setMenuLoading(false);
      },
      (err) => {
        setMenuLoading(false);
        handleFirestoreError(err, OperationType.LIST, menuPath);
      }
    );
    return unsub;
  }, [selectedRestaurantId]);

  // 5. Subscribe to tables & seats
  useEffect(() => {
    if (!selectedRestaurantId) {
      setTables([]);
      setSeats([]);
      return;
    }

    const tablesPath = `restaurants/${selectedRestaurantId}/tables`;
    const seatsPath = `restaurants/${selectedRestaurantId}/seats`;

    const unsubTables = onSnapshot(
      query(collection(db, tablesPath), where('capacity', '>', 0), limit(60)),
      (snapshot) => {
        const list: RestaurantTable[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            restaurantId: String(data.restaurantId ?? selectedRestaurantId),
            tableNumber: String(data.tableNumber ?? d.id),
            section: String(data.section ?? 'Indoor'),
            capacity: Number(data.capacity ?? 4),
            manualState:
              data.manualState === 'reserved' || data.manualState === 'cleaning'
                ? data.manualState
                : 'active',
            qrToken: String(data.qrToken ?? ''),
            activeSessionId:
              typeof data.activeSessionId === 'string' ? data.activeSessionId : null,
            isDemoSeed: Boolean(data.isDemoSeed),
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        });
        list.sort((a, b) =>
          a.tableNumber.localeCompare(b.tableNumber, undefined, { numeric: true })
        );
        setTables(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, tablesPath);
      }
    );

    const unsubSeats = onSnapshot(
      query(collection(db, seatsPath), where('seatNumber', '>=', 1), limit(300)),
      (snapshot) => {
        const list: TableSeat[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            restaurantId: String(data.restaurantId ?? selectedRestaurantId),
            tableId: String(data.tableId ?? ''),
            seatNumber: Number(data.seatNumber ?? 1),
            label: String(data.label ?? `Seat ${data.seatNumber ?? 1}`),
            status:
              data.status === 'occupied' ||
              data.status === 'reserved' ||
              data.status === 'cleaning'
                ? data.status
                : 'free',
            currentOrderId:
              typeof data.currentOrderId === 'string' ? data.currentOrderId : null,
            currentSessionId:
              typeof data.currentSessionId === 'string' ? data.currentSessionId : null,
            occupiedAt: data.occupiedAt ? toMillis(data.occupiedAt) : null,
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        });
        list.sort((a, b) => a.seatNumber - b.seatNumber);
        setSeats(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, seatsPath);
      }
    );

    return () => {
      unsubTables();
      unsubSeats();
    };
  }, [selectedRestaurantId]);

  const isQrLockedTable = useMemo(() => {
    if (!qrTableSession || !selectedRestaurantId) return false;
    if (qrTableSession.restaurantId !== selectedRestaurantId) return false;
    const matched = tables.find((t) => t.id === qrTableSession.tableId);
    return Boolean(matched && matched.qrToken === qrTableSession.qrToken);
  }, [qrTableSession, selectedRestaurantId, tables]);

  // 6. Subscribe to orders (STRICTLY Owner OR Customer own — Kitchen uses /kitchenTickets ONLY!)
  useEffect(() => {
    if (!authReady || !currentUser || !currentUser.emailVerified || !selectedRestaurantId) {
      setOrders([]);
      setOrdersLoading(false);
      return;
    }
    if (!staffRoleLoaded) return;

    // Kitchen staff MUST NOT read /orders (contains phone, address, prices, UPI refs, verified totals)
    if (isKitchen && !isOwner) {
      setOrders([]);
      setOrdersLoading(false);
      return;
    }

    setOrdersLoading(true);
    const ordersPath = `restaurants/${selectedRestaurantId}/orders`;
    const q = isOwner
      ? query(collection(db, ordersPath), limit(150))
      : query(
          collection(db, ordersPath),
          where('customerUid', '==', currentUser.uid),
          limit(50)
        );

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) =>
          mapFirestoreOrder(d.id, selectedRestaurantId, d.data())
        );
        list.sort((a, b) => b.createdAt - a.createdAt);
        setOrders(list);
        setOrdersLoading(false);
      },
      (err) => {
        setOrdersLoading(false);
        handleFirestoreError(err, OperationType.LIST, ordersPath);
      }
    );
    return unsub;
  }, [authReady, currentUser, selectedRestaurantId, staffRoleLoaded, isOwner, isKitchen]);

  // 6b. Subscribe to kitchen-safe tickets (Zero prices, zero payment data, zero customer phone/email/address)
  useEffect(() => {
    if (!authReady || !currentUser?.emailVerified || !selectedRestaurantId || !staffRoleLoaded) {
      setKitchenTickets([]);
      return;
    }

    const ticketsPath = `restaurants/${selectedRestaurantId}/kitchenTickets`;
    const q = isOwner
      ? query(collection(db, ticketsPath), limit(150))
      : isKitchen && staffPermissions.canViewOrders
      ? query(collection(db, ticketsPath), limit(150))
      : query(
          collection(db, ticketsPath),
          where('customerUid', '==', currentUser.uid),
          limit(50)
        );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: KitchenTicketRecord[] = snap.docs.map((d) => {
          const x = d.data();
          const rawItems = Array.isArray(x.items) ? x.items : [];
          const safeItems: KitchenTicketItem[] = rawItems.map((it) => {
            const o = (it ?? {}) as Record<string, unknown>;
            return {
              name: String(o.name ?? 'Item'),
              quantity: Math.max(1, Number(o.quantity ?? 1)),
              ...(typeof o.variantLabel === 'string' ? { variantLabel: o.variantLabel } : {}),
              ...(Array.isArray(o.toppings)
                ? { toppings: o.toppings.filter((t): t is string => typeof t === 'string') }
                : {}),
              ...(typeof o.note === 'string' && o.note ? { note: o.note } : {}),
            };
          });
          return {
            orderId: d.id,
            restaurantId: String(x.restaurantId ?? selectedRestaurantId),
            customerUid: String(x.customerUid ?? ''),
            orderNumber: String(x.orderNumber ?? ''),
            orderType:
              x.orderType === 'takeaway' || x.orderType === 'delivery' ? x.orderType : 'dine_in',
            ...(typeof x.tableNumber === 'string' ? { tableNumber: x.tableNumber } : {}),
            ...(Array.isArray(x.seatLabels)
              ? { seatLabels: x.seatLabels.filter((s): s is string => typeof s === 'string') }
              : {}),
            items: safeItems,
            ...(typeof x.kitchenNotes === 'string' && x.kitchenNotes
              ? { kitchenNotes: x.kitchenNotes }
              : {}),
            ...(typeof x.pickupToken === 'string' && x.pickupToken
              ? { pickupToken: x.pickupToken }
              : {}),
            kitchenStatus:
              x.kitchenStatus === 'preparing' ||
              x.kitchenStatus === 'ready' ||
              x.kitchenStatus === 'served'
                ? x.kitchenStatus
                : 'approved_sent_to_kitchen',
            ...(x.prepStartedAt ? { prepStartedAt: toMillis(x.prepStartedAt) } : {}),
            ...(x.readyAt ? { readyAt: toMillis(x.readyAt) } : {}),
            ...(x.completedAt ? { completedAt: toMillis(x.completedAt) } : {}),
            ...(typeof x.approvedByUid === 'string' ? { approvedByUid: x.approvedByUid } : {}),
            createdAt: toMillis(x.createdAt),
            updatedAt: toMillis(x.updatedAt),
          };
        });
        list.sort((a, b) => a.createdAt - b.createdAt);
        setKitchenTickets(list);
      },
      () => setKitchenTickets([])
    );
    return unsub;
  }, [authReady, currentUser, selectedRestaurantId, staffRoleLoaded, isOwner, isKitchen, staffPermissions.canViewOrders]);

  // 6c. Owner auto-sync: mirror KitchenTicket status advances back to /orders
  useEffect(() => {
    if (!isOwner || !selectedRestaurantId || kitchenTickets.length === 0 || orders.length === 0) {
      return;
    }
    const rank: Record<string, number> = {
      approved_sent_to_kitchen: 1,
      preparing: 2,
      ready: 3,
      served: 4,
    };
    const orderById = new Map(orders.map((o) => [o.id, o]));
    for (const ticket of kitchenTickets) {
      const ord = orderById.get(ticket.orderId);
      if (!ord || ord.paymentStatus !== 'verified' || !ord.kitchenTicketIssued) continue;
      if ((rank[ticket.kitchenStatus] ?? 0) <= (rank[ord.kitchenStatus] ?? 0)) continue;
      const syncKey = `${ticket.orderId}:${ticket.kitchenStatus}`;
      if (syncedKitchenRef.current.has(syncKey)) continue;
      syncedKitchenRef.current.add(syncKey);
      const patch: Record<string, unknown> = {
        kitchenStatus: ticket.kitchenStatus,
        status: mapToLegacyOrderStatus(ord.paymentStatus, ticket.kitchenStatus),
        updatedAt: serverTimestamp(),
      };
      if (ticket.kitchenStatus === 'preparing') {
        patch.acceptedAt = serverTimestamp();
        patch.prepStartedAt = serverTimestamp();
      } else if (ticket.kitchenStatus === 'ready') {
        patch.readyAt = serverTimestamp();
      } else if (ticket.kitchenStatus === 'served') {
        patch.completedAt = serverTimestamp();
      }
      updateDoc(doc(db, 'restaurants', selectedRestaurantId, 'orders', ticket.orderId), patch).catch(
        () => {
          syncedKitchenRef.current.delete(syncKey);
        }
      );
    }
  }, [isOwner, selectedRestaurantId, kitchenTickets, orders]);

  // 7. Subscribe to diningSessions (Owner-only full list; Kitchen uses stripped kitchenTickets ONLY!)
  useEffect(() => {
    if (!authReady || !currentUser || !currentUser.emailVerified || !selectedRestaurantId) {
      setDiningSessions([]);
      return;
    }
    if (!staffRoleLoaded || !isOwner) {
      setDiningSessions([]);
      return;
    }

    const sessionsPath = `restaurants/${selectedRestaurantId}/diningSessions`;
    const unsub = onSnapshot(
      query(collection(db, sessionsPath), limit(60)),
      (snapshot) => {
        const list = snapshot.docs.map((d) =>
          mapFirestoreDiningSession(d.id, selectedRestaurantId, d.data())
        );
        list.sort((a, b) => b.updatedAt - a.updatedAt);
        setDiningSessions(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, sessionsPath);
      }
    );
    return unsub;
  }, [authReady, currentUser, selectedRestaurantId, staffRoleLoaded, isOwner]);

  const activeLookupTableId = useMemo(() => {
    if (isQrLockedTable && qrTableSession) return qrTableSession.tableId;
    if (customerLookupTableId) return customerLookupTableId;
    const latestDineIn = orders.find(
      (o) => o.orderType === 'dine_in' && o.tableId && o.paymentStatus !== 'rejected'
    );
    return latestDineIn?.tableId ?? null;
  }, [isQrLockedTable, qrTableSession, customerLookupTableId, orders]);

  const customerTableSessionId = useMemo(() => {
    if (isQrLockedTable && qrTableSession) {
      const t = tables.find((tbl) => tbl.id === qrTableSession.tableId);
      if (t?.activeSessionId) return t.activeSessionId;
    }
    if (activeLookupTableId) {
      const lookupTable = tables.find((tbl) => tbl.id === activeLookupTableId);
      if (lookupTable?.activeSessionId) return lookupTable.activeSessionId;
      const matchingOrder = orders.find(
        (o) =>
          o.tableId === activeLookupTableId &&
          o.sessionId &&
          o.paymentStatus !== 'rejected'
      );
      if (matchingOrder?.sessionId) return matchingOrder.sessionId;
      return null;
    }
    const latestDineInWithSession = orders.find(
      (o) => o.sessionId && o.paymentStatus !== 'rejected'
    );
    return latestDineInWithSession?.sessionId ?? null;
  }, [isQrLockedTable, qrTableSession, activeLookupTableId, tables, orders]);

  useEffect(() => {
    if (
      !authReady ||
      !currentUser?.emailVerified ||
      !selectedRestaurantId ||
      (!customerTableSessionId && !activeLookupTableId)
    ) {
      setActiveCustomerTableSession(null);
      return;
    }

    if (customerTableSessionId) {
      const sessionRef = doc(
        db,
        'restaurants',
        selectedRestaurantId,
        'diningSessions',
        customerTableSessionId
      );
      const unsub = onSnapshot(
        sessionRef,
        (snap) => {
          if (!snap.exists()) {
            setActiveCustomerTableSession(null);
            return;
          }
          setActiveCustomerTableSession(
            mapFirestoreDiningSession(snap.id, selectedRestaurantId, snap.data())
          );
        },
        () => setActiveCustomerTableSession(null)
      );
      return unsub;
    }

    if (activeLookupTableId) {
      const sessionsPath = `restaurants/${selectedRestaurantId}/diningSessions`;
      const q = query(
        collection(db, sessionsPath),
        where('tableId', '==', activeLookupTableId),
        where('status', '==', 'active'),
        limit(1)
      );
      const unsub = onSnapshot(
        q,
        (snap) => {
          if (snap.empty) {
            setActiveCustomerTableSession(null);
            return;
          }
          const d = snap.docs[0];
          setActiveCustomerTableSession(
            mapFirestoreDiningSession(d.id, selectedRestaurantId, d.data())
          );
        },
        () => setActiveCustomerTableSession(null)
      );
      return unsub;
    }
  }, [
    authReady,
    currentUser,
    selectedRestaurantId,
    customerTableSessionId,
    activeLookupTableId,
  ]);

  // 8. Private Wi-Fi Credentials listener (ONLY for staff OR customers with 100% verified order)
  const hasVerifiedOrder = useMemo(
    () =>
      orders.some(
        (o) =>
          o.customerUid === currentUser?.uid &&
          (o.paymentStatus === 'paid_awaiting_approval' || o.paymentStatus === 'verified')
      ),
    [orders, currentUser?.uid]
  );

  useEffect(() => {
    if (!authReady || !currentUser?.emailVerified || !selectedRestaurantId || !staffRoleLoaded) {
      setWifiSettings(null);
      return;
    }

    const canReadWifi = isOwner || hasVerifiedOrder;
    if (!canReadWifi) {
      setWifiSettings(null);
      return;
    }

    let cancelled = false;
    let unsubWifi: (() => void) | undefined;

    async function subscribeWifiIfPermitted() {
      if (!selectedRestaurantId || !currentUser) return;
      if (!isOwner) {
        try {
          const passSnap = await getDoc(
            doc(db, 'restaurants', selectedRestaurantId, 'wifiPasses', currentUser.uid)
          );
          if (!passSnap.exists() || cancelled) {
            setWifiSettings(null);
            return;
          }
        } catch {
          setWifiSettings(null);
          return;
        }
      }

      if (cancelled) return;
      const wifiRef = doc(db, 'restaurants', selectedRestaurantId, 'privateSettings', 'wifi');
      unsubWifi = onSnapshot(
        wifiRef,
        (snap) => {
          if (!snap.exists()) {
            setWifiSettings(null);
            return;
          }
          const data = snap.data();
          setWifiSettings({
            ssid: String(data.ssid ?? ''),
            password: String(data.password ?? ''),
            encryption:
              data.encryption === 'WEP' || data.encryption === 'nopass'
                ? data.encryption
                : 'WPA',
            hidden: Boolean(data.hidden),
            updatedByUid: String(data.updatedByUid ?? ''),
            updatedAt: toMillis(data.updatedAt),
          });
        },
        () => {
          setWifiSettings(null);
        }
      );
    }

    void subscribeWifiIfPermitted();
    return () => {
      cancelled = true;
      unsubWifi?.();
    };
  }, [
    authReady,
    currentUser,
    selectedRestaurantId,
    staffRoleLoaded,
    isOwner,
    isKitchen,
    hasVerifiedOrder,
  ]);

  // 9. Subscribe to staff members (Owner only)
  useEffect(() => {
    if (!authReady || !isOwner || !selectedRestaurantId) {
      setStaffMembers([]);
      return;
    }

    const staffPath = `restaurants/${selectedRestaurantId}/staff`;
    const q = query(collection(db, staffPath), limit(50));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: StaffMember[] = snapshot.docs.map((d) => {
          const data = d.data();
          const role: StaffRole =
            data.role === 'owner'
              ? 'owner'
              : data.role === 'delivery'
              ? 'delivery'
              : 'kitchen';
          const isActive = role === 'owner' ? data.isActive !== false : data.isActive === true;
          return {
            uid: d.id,
            restaurantId: typeof data.restaurantId === 'string' ? data.restaurantId : selectedRestaurantId,
            email: String(data.email ?? ''),
            displayName: String(data.displayName ?? ''),
            phone: typeof data.phone === 'string' ? data.phone : undefined,
            role,
            isActive,
            permissions: normalizeStaffPermissions(
              data.permissions as Partial<StaffPermissions> | undefined,
              role
            ),
            lastLoginAt: data.lastLoginAt ? toMillis(data.lastLoginAt) : undefined,
            addedByUid: String(data.addedByUid ?? ''),
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        });
        setStaffMembers(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, staffPath);
      }
    );
    return unsub;
  }, [authReady, isOwner, selectedRestaurantId]);

  // 9b. Subscribe to Owner-Only Private Settings, Staff HR Records & Activity Logs
  useEffect(() => {
    if (!authReady || !isOwner || !selectedRestaurantId) {
      setOwnerPrivateSettings(null);
      setStaffPrivateRecords([]);
      setStaffActivityLogs([]);
      return;
    }

    const unsubPrivate = onSnapshot(
      doc(db, 'restaurants', selectedRestaurantId, 'ownerPrivate', 'settings'),
      (snap) => {
        if (!snap.exists()) {
          setOwnerPrivateSettings(null);
          return;
        }
        const d = snap.data();
        setOwnerPrivateSettings({
          restaurantId: String(d.restaurantId ?? selectedRestaurantId),
          ownerLegalName: typeof d.ownerLegalName === 'string' ? d.ownerLegalName : '',
          ownerPersonalPhone: typeof d.ownerPersonalPhone === 'string' ? d.ownerPersonalPhone : '',
          ownerPersonalEmail: typeof d.ownerPersonalEmail === 'string' ? d.ownerPersonalEmail : '',
          bankName: typeof d.bankName === 'string' ? d.bankName : '',
          bankAccountNumber: typeof d.bankAccountNumber === 'string' ? d.bankAccountNumber : '',
          bankIfsc: typeof d.bankIfsc === 'string' ? d.bankIfsc : '',
          accountHolderName: typeof d.accountHolderName === 'string' ? d.accountHolderName : '',
          payoutNotes: typeof d.payoutNotes === 'string' ? d.payoutNotes : '',
          confidentialNotes: typeof d.confidentialNotes === 'string' ? d.confidentialNotes : '',
          updatedByUid: String(d.updatedByUid ?? ''),
          updatedAt: toMillis(d.updatedAt),
        });
      },
      () => setOwnerPrivateSettings(null)
    );

    const unsubStaffPrivate = onSnapshot(
      query(collection(db, 'restaurants', selectedRestaurantId, 'staffPrivate'), limit(60)),
      (snap) => {
        setStaffPrivateRecords(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              uid: docSnap.id,
              restaurantId: String(d.restaurantId ?? selectedRestaurantId),
              employeeCode: typeof d.employeeCode === 'string' ? d.employeeCode : '',
              monthlySalary: typeof d.monthlySalary === 'number' ? d.monthlySalary : undefined,
              payoutAccountMasked: typeof d.payoutAccountMasked === 'string' ? d.payoutAccountMasked : '',
              emergencyContact: typeof d.emergencyContact === 'string' ? d.emergencyContact : '',
              hrNotes: typeof d.hrNotes === 'string' ? d.hrNotes : '',
              updatedByUid: String(d.updatedByUid ?? ''),
              updatedAt: toMillis(d.updatedAt),
            };
          })
        );
      },
      () => setStaffPrivateRecords([])
    );

    const unsubActivity = onSnapshot(
      query(collection(db, 'restaurants', selectedRestaurantId, 'staffActivityLogs'), limit(120)),
      (snap) => {
        const logs: StaffActivityLog[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            restaurantId: String(d.restaurantId ?? selectedRestaurantId),
            actorUid: String(d.actorUid ?? ''),
            actorEmail: typeof d.actorEmail === 'string' ? d.actorEmail : undefined,
            actorName: typeof d.actorName === 'string' ? d.actorName : undefined,
            actorRole: (d.actorRole as StaffActivityLog['actorRole']) ?? 'customer',
            targetUid: typeof d.targetUid === 'string' ? d.targetUid : undefined,
            targetName: typeof d.targetName === 'string' ? d.targetName : undefined,
            action: (d.action as StaffActivityAction) ?? 'staff_login',
            detail: String(d.detail ?? ''),
            createdAt: toMillis(d.createdAt),
          };
        });
        logs.sort((a, b) => b.createdAt - a.createdAt);
        setStaffActivityLogs(logs);
      },
      () => setStaffActivityLogs([])
    );

    return () => {
      unsubPrivate();
      unsubStaffPrivate();
      unsubActivity();
    };
  }, [authReady, isOwner, selectedRestaurantId]);

  // 9b. Restaurant-scoped Customer Profiles (Owner sees all for their restaurant; Customer sees ONLY self; Kitchen blocked)
  useEffect(() => {
    if (!authReady || !currentUser?.emailVerified || !selectedRestaurantId || !staffRoleLoaded) {
      setMyCustomerProfile(null);
      setCustomerProfiles([]);
      return;
    }
    if (isKitchen && !isOwner) {
      setMyCustomerProfile(null);
      setCustomerProfiles([]);
      return;
    }

    const mapCust = (uid: string, d: Record<string, unknown>): CustomerProfileRecord => ({
      customerUid: String(d.customerUid ?? uid),
      restaurantId: String(d.restaurantId ?? selectedRestaurantId),
      displayName: String(d.displayName ?? ''),
      email: String(d.email ?? ''),
      phone: String(d.phone ?? ''),
      ...(typeof d.defaultAddress === 'string' ? { defaultAddress: d.defaultAddress } : {}),
      consentAccepted: d.consentAccepted === true,
      ...(d.consentAcceptedAt ? { consentAcceptedAt: toMillis(d.consentAcceptedAt) } : {}),
      ...(d.privacyDeletionRequested === true ? { privacyDeletionRequested: true } : {}),
      ...(d.privacyDeletionRequestedAt
        ? { privacyDeletionRequestedAt: toMillis(d.privacyDeletionRequestedAt) }
        : {}),
      totalOrders: Number(d.totalOrders ?? 0),
      verifiedOrders: Number(d.verifiedOrders ?? 0),
      totalSpend: Number(d.totalSpend ?? 0),
      ...(d.lastOrderAt ? { lastOrderAt: toMillis(d.lastOrderAt) } : {}),
      ...(typeof d.ownerNotes === 'string' ? { ownerNotes: d.ownerNotes } : {}),
      createdAt: toMillis(d.createdAt),
      updatedAt: toMillis(d.updatedAt),
    });

    const unsubSelf = onSnapshot(
      doc(db, 'restaurants', selectedRestaurantId, 'customers', currentUser.uid),
      (snap) => {
        if (!snap.exists()) {
          setMyCustomerProfile(null);
          return;
        }
        setMyCustomerProfile(mapCust(snap.id, snap.data()));
      },
      () => setMyCustomerProfile(null)
    );

    let unsubList = () => {};
    if (isOwner) {
      unsubList = onSnapshot(
        query(collection(db, 'restaurants', selectedRestaurantId, 'customers'), limit(250)),
        (snap) => {
          const rows = snap.docs.map((d) => mapCust(d.id, d.data()));
          rows.sort((a, b) => (b.lastOrderAt || b.updatedAt) - (a.lastOrderAt || a.updatedAt));
          setCustomerProfiles(rows);
        },
        () => setCustomerProfiles([])
      );
    } else {
      setCustomerProfiles([]);
    }

    return () => {
      unsubSelf();
      unsubList();
    };
  }, [authReady, currentUser, selectedRestaurantId, staffRoleLoaded, isOwner, isKitchen]);

  // 10. Subscribe to Audit Logs (Owner ONLY — contains payment verification & financial amounts)
  useEffect(() => {
    if (!authReady || !isOwner || !selectedRestaurantId) {
      setAuditLogs([]);
      return;
    }

    const auditPath = `restaurants/${selectedRestaurantId}/auditLogs`;
    const unsub = onSnapshot(
      query(collection(db, auditPath), limit(120)),
      (snapshot) => {
        const list: OrderAuditLog[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            restaurantId: String(data.restaurantId ?? selectedRestaurantId),
            orderId: String(data.orderId ?? ''),
            orderNumber: String(data.orderNumber ?? ''),
            sessionId: typeof data.sessionId === 'string' ? data.sessionId : undefined,
            actorUid: String(data.actorUid ?? ''),
            actorRole: (data.actorRole as OrderAuditLog['actorRole']) ?? 'owner',
            action: (data.action as AuditAction) ?? 'order_created',
            amount: Number(data.amount ?? 0),
            previousPaymentStatus:
              (data.previousPaymentStatus as PaymentStatus) ?? 'unpaid',
            newPaymentStatus: (data.newPaymentStatus as PaymentStatus) ?? 'unpaid',
            previousKitchenStatus:
              (data.previousKitchenStatus as KitchenStatus) ?? 'awaiting_payment',
            newKitchenStatus:
              (data.newKitchenStatus as KitchenStatus) ?? 'awaiting_payment',
            note: String(data.note ?? ''),
            createdAt: toMillis(data.createdAt),
          };
        });
        list.sort((a, b) => b.createdAt - a.createdAt);
        setAuditLogs(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, auditPath);
      }
    );
    return unsub;
  }, [authReady, isOwner, selectedRestaurantId]);

  // 11. Subscribe to Stock Movements (Owner or Kitchen Staff with canViewStock)
  useEffect(() => {
    if (
      !authReady ||
      !selectedRestaurantId ||
      (!isOwner && !(isKitchen && staffPermissions.canViewStock))
    ) {
      setStockMovements([]);
      return;
    }

    const stockPath = `restaurants/${selectedRestaurantId}/stockMovements`;
    const unsub = onSnapshot(
      query(collection(db, stockPath), limit(150)),
      (snapshot) => {
        const list: StockMovement[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            restaurantId: String(data.restaurantId ?? selectedRestaurantId),
            menuItemId: String(data.menuItemId ?? ''),
            menuItemName: String(data.menuItemName ?? ''),
            variantId: typeof data.variantId === 'string' ? data.variantId : undefined,
            variantLabel:
              typeof data.variantLabel === 'string' ? data.variantLabel : undefined,
            actorUid: String(data.actorUid ?? ''),
            actorName: String(data.actorName ?? 'Staff'),
            actorRole:
              data.actorRole === 'kitchen' || data.actorRole === 'admin'
                ? data.actorRole
                : 'owner',
            reason: (data.reason as StockMovementReason) ?? 'manual_adjustment',
            previousQty: Number(data.previousQty ?? 0),
            changeQty: Number(data.changeQty ?? 0),
            newQty: Number(data.newQty ?? 0),
            orderId: typeof data.orderId === 'string' ? data.orderId : undefined,
            orderNumber: typeof data.orderNumber === 'string' ? data.orderNumber : undefined,
            note: String(data.note ?? ''),
            createdAt: toMillis(data.createdAt),
          };
        });
        list.sort((a, b) => b.createdAt - a.createdAt);
        setStockMovements(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, stockPath);
      }
    );
    return unsub;
  }, [authReady, isOwner, isKitchen, staffPermissions.canViewStock, selectedRestaurantId]);

  // 12. Subscribe to Hindi Bill Punchline Bank (Owner only; auto-seed & auto-replenish unused pool)
  useEffect(() => {
    if (!authReady || !isOwner || !selectedRestaurantId) {
      setPunchlines([]);
      return;
    }

    let autoSeedTriggered = false;
    const punchPath = `restaurants/${selectedRestaurantId}/punchlines`;
    const unsub = onSnapshot(
      query(collection(db, punchPath), limit(800)),
      (snapshot) => {
        const list: PunchlineDocument[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            restaurantId: String(data.restaurantId ?? selectedRestaurantId),
            text: String(data.text ?? ''),
            normalizedText: String(data.normalizedText ?? ''),
            category: (data.category as PunchlineCategory) || 'food_humor',
            status: data.status === 'used' ? 'used' : 'unused',
            source: (data.source as PunchlineDocument['source']) || 'curated',
            createdAt: toMillis(data.createdAt),
            usedAt: data.usedAt ? toMillis(data.usedAt) : undefined,
            noRepeatUntil:
              typeof data.noRepeatUntil === 'number' ? data.noRepeatUntil : undefined,
            assignedBillNumber:
              typeof data.assignedBillNumber === 'string'
                ? data.assignedBillNumber
                : undefined,
            assignedTargetId:
              typeof data.assignedTargetId === 'string' ? data.assignedTargetId : undefined,
            assignedByUid:
              typeof data.assignedByUid === 'string' ? data.assignedByUid : undefined,
          };
        });
        list.sort((a, b) => (b.usedAt ?? b.createdAt) - (a.usedAt ?? a.createdAt));
        setPunchlines(list);

        if (!autoSeedTriggered) {
          const unusedCount = list.filter((p) => p.status === 'unused').length;
          if (list.length === 0) {
            autoSeedTriggered = true;
            void seedMissingCuratedPunchlines(selectedRestaurantId, 120).catch(() => {});
          } else if (unusedCount < 15) {
            autoSeedTriggered = true;
            void replenishPunchlinesPool(selectedRestaurantId, {
              targetUnused: 40,
              batchSize: 30,
            }).catch(() => {});
          }
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, punchPath);
      }
    );
    return unsub;
  }, [authReady, isOwner, selectedRestaurantId]);

  // 13a. Subscribe to verified/approved Master Beverage Brands, Products, Variants
  useEffect(() => {
    const mapBrand = (id: string, data: Record<string, unknown>): BeverageBrand => ({
      id,
      name: String(data.name ?? ''),
      normalizedName: String(data.normalizedName ?? normalizeCatalogKey(String(data.name ?? ''))),
      primaryCategory: (data.primaryCategory as BeverageCategory) || 'Cold Drinks',
      logoUrl: String(data.logoUrl ?? ''),
      logoStatus: (data.logoStatus as BeverageLogoStatus) || 'brand_fallback',
      brandAccentHex: String(data.brandAccentHex ?? '#0E9F8A'),
      approvalStatus: (data.approvalStatus as CatalogueApprovalStatus) || 'verified',
      ownerRestaurantId:
        typeof data.ownerRestaurantId === 'string' ? data.ownerRestaurantId : null,
      isPopular: Boolean(data.isPopular),
      isActive: data.isActive !== false,
      catalogueVersion: Number(data.catalogueVersion ?? BEVERAGE_CATALOGUE_VERSION),
      createdAt: toMillis(data.createdAt),
      updatedAt: toMillis(data.updatedAt),
    });

    const mapProduct = (id: string, data: Record<string, unknown>): BeverageProduct => ({
      id,
      brandId: String(data.brandId ?? ''),
      brandName: String(data.brandName ?? ''),
      name: String(data.name ?? ''),
      normalizedKey: String(data.normalizedKey ?? ''),
      category: (data.category as BeverageCategory) || 'Cold Drinks',
      description: String(data.description ?? ''),
      dietary: data.dietary === 'non_veg' ? 'non_veg' : 'veg',
      logoUrl: String(data.logoUrl ?? ''),
      logoStatus: (data.logoStatus as BeverageLogoStatus) || 'brand_fallback',
      productImageUrl: String(data.productImageUrl ?? ''),
      approvalStatus: (data.approvalStatus as CatalogueApprovalStatus) || 'verified',
      ownerRestaurantId:
        typeof data.ownerRestaurantId === 'string' ? data.ownerRestaurantId : null,
      isActive: data.isActive !== false,
      catalogueVersion: Number(data.catalogueVersion ?? BEVERAGE_CATALOGUE_VERSION),
      createdAt: toMillis(data.createdAt),
      updatedAt: toMillis(data.updatedAt),
    });

    const mapVariant = (id: string, data: Record<string, unknown>): BeverageVariant => ({
      id,
      brandId: String(data.brandId ?? ''),
      productId: String(data.productId ?? ''),
      brandName: String(data.brandName ?? ''),
      productName: String(data.productName ?? ''),
      category: (data.category as BeverageCategory) || 'Cold Drinks',
      packSize: String(data.packSize ?? ''),
      normalizedPackKey: String(data.normalizedPackKey ?? ''),
      containerType: (data.containerType as BeverageContainerType) || 'PET Bottle',
      barcodeGtin: String(data.barcodeGtin ?? ''),
      description: String(data.description ?? ''),
      logoUrl: String(data.logoUrl ?? ''),
      logoStatus: (data.logoStatus as BeverageLogoStatus) || 'brand_fallback',
      productImageUrl: String(data.productImageUrl ?? ''),
      approvalStatus: (data.approvalStatus as CatalogueApprovalStatus) || 'verified',
      ownerRestaurantId:
        typeof data.ownerRestaurantId === 'string' ? data.ownerRestaurantId : null,
      isActive: data.isActive !== false,
      catalogueVersion: Number(data.catalogueVersion ?? BEVERAGE_CATALOGUE_VERSION),
      createdAt: toMillis(data.createdAt),
      updatedAt: toMillis(data.updatedAt),
    });

    const brandsQuery = isAdmin
      ? query(collection(db, 'beverageBrands'), limit(600))
      : query(
          collection(db, 'beverageBrands'),
          where('approvalStatus', 'in', ['verified', 'custom_approved']),
          limit(600)
        );
    const productsQuery = isAdmin
      ? query(collection(db, 'beverageProducts'), limit(600))
      : query(
          collection(db, 'beverageProducts'),
          where('approvalStatus', 'in', ['verified', 'custom_approved']),
          limit(600)
        );
    const variantsQuery = isAdmin
      ? query(collection(db, 'beverageVariants'), limit(800))
      : query(
          collection(db, 'beverageVariants'),
          where('approvalStatus', 'in', ['verified', 'custom_approved']),
          limit(800)
        );

    let adminSeedChecked = false;
    const maybeAdminSyncMaster = async (existingBrandIds: Set<string>, existingVariantIds: Set<string>) => {
      if (!isAdmin || adminSeedChecked) return;
      adminSeedChecked = true;
      const missingBrands = MASTER_INDIA_BEVERAGE_SEED.brands.filter(
        (b) => !existingBrandIds.has(b.id)
      );
      const missingProducts = MASTER_INDIA_BEVERAGE_SEED.products.filter(
        (p) => !existingBrandIds.has(p.brandId)
      );
      const missingVariants = MASTER_INDIA_BEVERAGE_SEED.variants.filter(
        (v) => !existingVariantIds.has(v.id)
      );
      if (
        missingBrands.length === 0 &&
        missingProducts.length === 0 &&
        missingVariants.length === 0
      ) {
        return;
      }

      try {
        type PendingWrite = {
          path: 'beverageBrands' | 'beverageProducts' | 'beverageVariants';
          id: string;
          data: Record<string, unknown>;
        };
        const writes: PendingWrite[] = [];
        for (const b of missingBrands) {
          writes.push({
            path: 'beverageBrands',
            id: b.id,
            data: { ...b, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
          });
        }
        for (const p of missingProducts) {
          writes.push({
            path: 'beverageProducts',
            id: p.id,
            data: { ...p, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
          });
        }
        for (const v of missingVariants) {
          writes.push({
            path: 'beverageVariants',
            id: v.id,
            data: { ...v, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
          });
        }
        for (let i = 0; i < writes.length; i += 350) {
          const chunk = writes.slice(i, i + 350);
          const batch = writeBatch(db);
          for (const w of chunk) {
            batch.set(doc(db, w.path, w.id), w.data);
          }
          await batch.commit();
        }
      } catch (err) {
        console.warn('Master beverage seed sync skipped:', err);
      }
    };

    const unsubB = onSnapshot(
      brandsQuery,
      (snap) => {
        const list = snap.docs.map((d) => mapBrand(d.id, d.data()));
        setFsMasterBrands(list);
      },
      () => {}
    );
    const unsubP = onSnapshot(
      productsQuery,
      (snap) => {
        const list = snap.docs.map((d) => mapProduct(d.id, d.data()));
        setFsMasterProducts(list);
      },
      () => {}
    );
    const unsubV = onSnapshot(
      variantsQuery,
      (snap) => {
        const list = snap.docs.map((d) => mapVariant(d.id, d.data()));
        setFsMasterVariants(list);
        if (isAdmin) {
          const vIds = new Set(list.map((v) => v.id));
          const bIds = new Set(list.map((v) => v.brandId));
          void maybeAdminSyncMaster(bIds, vIds);
        }
      },
      () => {}
    );

    return () => {
      unsubB();
      unsubP();
      unsubV();
    };
  }, [isAdmin]);

  // 13b. Subscribe to restaurant-scoped custom pending beverage entries (Owner & Kitchen Staff)
  useEffect(() => {
    if (!authReady || (!isOwner && !isKitchen) || !selectedRestaurantId || isAdmin) {
      setFsCustomBrands([]);
      setFsCustomProducts([]);
      setFsCustomVariants([]);
      return;
    }

    const mapBrand = (id: string, data: Record<string, unknown>): BeverageBrand => ({
      id,
      name: String(data.name ?? ''),
      normalizedName: String(data.normalizedName ?? ''),
      primaryCategory: (data.primaryCategory as BeverageCategory) || 'Cold Drinks',
      logoUrl: String(data.logoUrl ?? ''),
      logoStatus: (data.logoStatus as BeverageLogoStatus) || 'brand_fallback',
      brandAccentHex: String(data.brandAccentHex ?? '#0E9F8A'),
      approvalStatus: (data.approvalStatus as CatalogueApprovalStatus) || 'custom_pending',
      ownerRestaurantId:
        typeof data.ownerRestaurantId === 'string' ? data.ownerRestaurantId : null,
      isPopular: Boolean(data.isPopular),
      isActive: data.isActive !== false,
      catalogueVersion: Number(data.catalogueVersion ?? BEVERAGE_CATALOGUE_VERSION),
      createdAt: toMillis(data.createdAt),
      updatedAt: toMillis(data.updatedAt),
    });
    const mapProduct = (id: string, data: Record<string, unknown>): BeverageProduct => ({
      id,
      brandId: String(data.brandId ?? ''),
      brandName: String(data.brandName ?? ''),
      name: String(data.name ?? ''),
      normalizedKey: String(data.normalizedKey ?? ''),
      category: (data.category as BeverageCategory) || 'Cold Drinks',
      description: String(data.description ?? ''),
      dietary: data.dietary === 'non_veg' ? 'non_veg' : 'veg',
      logoUrl: String(data.logoUrl ?? ''),
      logoStatus: (data.logoStatus as BeverageLogoStatus) || 'brand_fallback',
      productImageUrl: String(data.productImageUrl ?? ''),
      approvalStatus: (data.approvalStatus as CatalogueApprovalStatus) || 'custom_pending',
      ownerRestaurantId:
        typeof data.ownerRestaurantId === 'string' ? data.ownerRestaurantId : null,
      isActive: data.isActive !== false,
      catalogueVersion: Number(data.catalogueVersion ?? BEVERAGE_CATALOGUE_VERSION),
      createdAt: toMillis(data.createdAt),
      updatedAt: toMillis(data.updatedAt),
    });
    const mapVariant = (id: string, data: Record<string, unknown>): BeverageVariant => ({
      id,
      brandId: String(data.brandId ?? ''),
      productId: String(data.productId ?? ''),
      brandName: String(data.brandName ?? ''),
      productName: String(data.productName ?? ''),
      category: (data.category as BeverageCategory) || 'Cold Drinks',
      packSize: String(data.packSize ?? ''),
      normalizedPackKey: String(data.normalizedPackKey ?? ''),
      containerType: (data.containerType as BeverageContainerType) || 'PET Bottle',
      barcodeGtin: String(data.barcodeGtin ?? ''),
      description: String(data.description ?? ''),
      logoUrl: String(data.logoUrl ?? ''),
      logoStatus: (data.logoStatus as BeverageLogoStatus) || 'brand_fallback',
      productImageUrl: String(data.productImageUrl ?? ''),
      approvalStatus: (data.approvalStatus as CatalogueApprovalStatus) || 'custom_pending',
      ownerRestaurantId:
        typeof data.ownerRestaurantId === 'string' ? data.ownerRestaurantId : null,
      isActive: data.isActive !== false,
      catalogueVersion: Number(data.catalogueVersion ?? BEVERAGE_CATALOGUE_VERSION),
      createdAt: toMillis(data.createdAt),
      updatedAt: toMillis(data.updatedAt),
    });

    const unsubB = onSnapshot(
      query(
        collection(db, 'beverageBrands'),
        where('ownerRestaurantId', '==', selectedRestaurantId),
        limit(120)
      ),
      (snap) => setFsCustomBrands(snap.docs.map((d) => mapBrand(d.id, d.data()))),
      () => {}
    );
    const unsubP = onSnapshot(
      query(
        collection(db, 'beverageProducts'),
        where('ownerRestaurantId', '==', selectedRestaurantId),
        limit(150)
      ),
      (snap) => setFsCustomProducts(snap.docs.map((d) => mapProduct(d.id, d.data()))),
      () => {}
    );
    const unsubV = onSnapshot(
      query(
        collection(db, 'beverageVariants'),
        where('ownerRestaurantId', '==', selectedRestaurantId),
        limit(250)
      ),
      (snap) => setFsCustomVariants(snap.docs.map((d) => mapVariant(d.id, d.data()))),
      () => {}
    );

    return () => {
      unsubB();
      unsubP();
      unsubV();
    };
  }, [authReady, isOwner, isKitchen, selectedRestaurantId, isAdmin]);

  const mergedBeverageCatalogue = useMemo(
    () =>
      mergeMasterAndFirestoreCatalogue({
        firestoreBrands: [...fsMasterBrands, ...fsCustomBrands],
        firestoreProducts: [...fsMasterProducts, ...fsCustomProducts],
        firestoreVariants: [...fsMasterVariants, ...fsCustomVariants],
        activeRestaurantId: selectedRestaurantId,
        isAdmin,
      }),
    [
      fsMasterBrands,
      fsCustomBrands,
      fsMasterProducts,
      fsCustomProducts,
      fsMasterVariants,
      fsCustomVariants,
      selectedRestaurantId,
      isAdmin,
    ]
  );

  // 14. Master Ready-Made Food Catalogue subscriptions (publicly readable active docs + seed fallback)
  useEffect(() => {
    const unsubCat = onSnapshot(
      query(collection(db, 'masterFoodCategories'), where('isActive', '==', true), limit(50)),
      (snap) => {
        setFsMasterFoodCategories(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              code: String(x.code ?? ''),
              name: String(x.name ?? ''),
              group: x.group === 'beverage' ? 'beverage' : 'food',
              iconName: (x.iconName as CategoryIconName) || 'utensils',
              imageUrl: String(x.imageUrl ?? ''),
              description: String(x.description ?? ''),
              sortOrder: Number(x.sortOrder ?? 99),
              isActive: x.isActive !== false,
              catalogueVersion: Number(x.catalogueVersion ?? 1),
              createdAt: toMillis(x.createdAt),
              updatedAt: toMillis(x.updatedAt),
            };
          })
        );
      },
      () => {}
    );
    const unsubProd = onSnapshot(
      query(collection(db, 'masterFoodProducts'), where('isActive', '==', true), limit(250)),
      (snap) => {
        setFsMasterFoodProducts(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              categoryId: String(x.categoryId ?? ''),
              categoryName: String(x.categoryName ?? ''),
              name: String(x.name ?? ''),
              normalizedName: String(x.normalizedName ?? ''),
              description: String(x.description ?? ''),
              dietary: x.dietary === 'non_veg' ? 'non_veg' : 'veg',
              prepTimeMinutes: Number(x.prepTimeMinutes ?? 10),
              imageUrl: String(x.imageUrl ?? ''),
              suggestedPrice: Number(x.suggestedPrice ?? 99),
              isPopular: Boolean(x.isPopular),
              hasSuggestedVariants: Boolean(x.hasSuggestedVariants),
              isActive: x.isActive !== false,
              catalogueVersion: Number(x.catalogueVersion ?? 1),
              officialProductName: typeof x.officialProductName === 'string' ? x.officialProductName : undefined,
              primaryImageUrl: typeof x.primaryImageUrl === 'string' ? x.primaryImageUrl : undefined,
              secondaryImageUrl: typeof x.secondaryImageUrl === 'string' ? x.secondaryImageUrl : undefined,
              officialLogoUrl: typeof x.officialLogoUrl === 'string' ? x.officialLogoUrl : undefined,
              imageSource: typeof x.imageSource === 'string' ? x.imageSource : undefined,
              imageLicenseStatus: typeof x.imageLicenseStatus === 'string' ? (x.imageLicenseStatus as ImageLicenseStatus) : undefined,
              imageVerificationStatus: typeof x.imageVerificationStatus === 'string' ? (x.imageVerificationStatus as ImageVerificationStatus) : undefined,
              imageAltText: typeof x.imageAltText === 'string' ? x.imageAltText : undefined,
              imageUpdatedAt: typeof x.imageUpdatedAt === 'number' ? x.imageUpdatedAt : undefined,
              createdAt: toMillis(x.createdAt),
              updatedAt: toMillis(x.updatedAt),
            };
          })
        );
      },
      () => {}
    );
    const unsubVar = onSnapshot(
      query(collection(db, 'masterFoodVariants'), where('isActive', '==', true), limit(450)),
      (snap) => {
        setFsMasterFoodVariants(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              productId: String(x.productId ?? ''),
              categoryId: String(x.categoryId ?? ''),
              label: String(x.label ?? ''),
              suggestedPrice: Number(x.suggestedPrice ?? 99),
              sortOrder: Number(x.sortOrder ?? 1),
              isDefault: Boolean(x.isDefault),
              isActive: x.isActive !== false,
              catalogueVersion: Number(x.catalogueVersion ?? 1),
              createdAt: toMillis(x.createdAt),
              updatedAt: toMillis(x.updatedAt),
            };
          })
        );
      },
      () => {}
    );
    return () => {
      unsubCat();
      unsubProd();
      unsubVar();
    };
  }, []);

  const mergedFoodCatalogue = useMemo(
    () =>
      mergeMasterFoodWithFirestore({
        firestoreCategories: fsMasterFoodCategories,
        firestoreProducts: fsMasterFoodProducts,
        firestoreVariants: fsMasterFoodVariants,
      }),
    [fsMasterFoodCategories, fsMasterFoodProducts, fsMasterFoodVariants]
  );

  // 15. Restaurant-scoped Ready-Made Food Items, Variants, Stock, Archives & Deletion Audit
  useEffect(() => {
    if (!selectedRestaurantId) {
      setRestaurantFoodItems([]);
      setRestaurantFoodVariants([]);
      setRestaurantFoodStock([]);
      setArchivedMenuItems([]);
      setItemDeletionAuditLogs([]);
      return;
    }

    const activeItemsQ =
      isOwner || isKitchen
        ? query(collection(db, 'restaurantMenuItems'), where('restaurantId', '==', selectedRestaurantId), limit(250))
        : query(
            collection(db, 'restaurantMenuItems'),
            where('restaurantId', '==', selectedRestaurantId),
            where('isActive', '==', true),
            limit(250)
          );

    const unsubItems = onSnapshot(
      activeItemsQ,
      (snap) => {
        setRestaurantFoodItems(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              restaurantId: String(x.restaurantId ?? selectedRestaurantId),
              menuItemId: String(x.menuItemId ?? d.id),
              masterProductId: typeof x.masterProductId === 'string' ? x.masterProductId : null,
              name: String(x.name ?? ''),
              category: String(x.category ?? ''),
              categoryId: String(x.categoryId ?? ''),
              description: String(x.description ?? ''),
              dietary: x.dietary === 'non_veg' ? 'non_veg' : 'veg',
              sellingPrice: Number(x.sellingPrice ?? 0),
              prepTimeMinutes: Number(x.prepTimeMinutes ?? 10),
              imageUrl: String(x.imageUrl ?? ''),
              hasVariants: Boolean(x.hasVariants),
              variants: Array.isArray(x.variants) ? (x.variants as MenuVariant[]) : [],
              stockQty: Number(x.stockQty ?? 0),
              lowStockThreshold: Number(x.lowStockThreshold ?? 4),
              stockStatus: (x.stockStatus as StockStatus) || 'in_stock',
              isAvailable: x.isAvailable !== false,
              isActive: x.isActive !== false,
              officialProductName: typeof x.officialProductName === 'string' ? x.officialProductName : undefined,
              primaryImageUrl: typeof x.primaryImageUrl === 'string' ? x.primaryImageUrl : undefined,
              secondaryImageUrl: typeof x.secondaryImageUrl === 'string' ? x.secondaryImageUrl : undefined,
              officialLogoUrl: typeof x.officialLogoUrl === 'string' ? x.officialLogoUrl : undefined,
              imageSource: typeof x.imageSource === 'string' ? x.imageSource : undefined,
              imageLicenseStatus: typeof x.imageLicenseStatus === 'string' ? (x.imageLicenseStatus as ImageLicenseStatus) : undefined,
              imageVerificationStatus: typeof x.imageVerificationStatus === 'string' ? (x.imageVerificationStatus as ImageVerificationStatus) : undefined,
              imageAltText: typeof x.imageAltText === 'string' ? x.imageAltText : undefined,
              imageUpdatedAt: typeof x.imageUpdatedAt === 'number' ? x.imageUpdatedAt : undefined,
              createdByUid: String(x.createdByUid ?? ''),
              createdAt: toMillis(x.createdAt),
              updatedAt: toMillis(x.updatedAt),
            };
          })
        );
      },
      () => {}
    );

    const activeVarsQ =
      isOwner || isKitchen
        ? query(collection(db, 'restaurantItemVariants'), where('restaurantId', '==', selectedRestaurantId), limit(450))
        : query(
            collection(db, 'restaurantItemVariants'),
            where('restaurantId', '==', selectedRestaurantId),
            where('isActive', '==', true),
            limit(450)
          );

    const unsubVars = onSnapshot(
      activeVarsQ,
      (snap) => {
        setRestaurantFoodVariants(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              restaurantId: String(x.restaurantId ?? selectedRestaurantId),
              menuItemId: String(x.menuItemId ?? ''),
              masterVariantId: typeof x.masterVariantId === 'string' ? x.masterVariantId : null,
              label: String(x.label ?? ''),
              sellingPrice: Number(x.sellingPrice ?? 0),
              stockQty: Number(x.stockQty ?? 0),
              lowStockThreshold: Number(x.lowStockThreshold ?? 4),
              stockStatus: (x.stockStatus as StockStatus) || 'in_stock',
              isAvailable: x.isAvailable !== false,
              isActive: x.isActive !== false,
              sortOrder: Number(x.sortOrder ?? 1),
              createdAt: toMillis(x.createdAt),
              updatedAt: toMillis(x.updatedAt),
            };
          })
        );
      },
      () => {}
    );

    let unsubStock = () => {};
    if (isOwner || isKitchen) {
      unsubStock = onSnapshot(
        query(collection(db, 'restaurantStock'), where('restaurantId', '==', selectedRestaurantId), limit(250)),
        (snap) => {
          setRestaurantFoodStock(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                id: d.id,
                restaurantId: String(x.restaurantId ?? selectedRestaurantId),
                menuItemId: String(x.menuItemId ?? ''),
                itemName: String(x.itemName ?? ''),
                category: String(x.category ?? ''),
                stockQty: Number(x.stockQty ?? 0),
                lowStockThreshold: Number(x.lowStockThreshold ?? 4),
                stockStatus: (x.stockStatus as StockStatus) || 'in_stock',
                isAvailable: x.isAvailable !== false,
                isActive: x.isActive !== false,
                lastUpdatedByUid: String(x.lastUpdatedByUid ?? ''),
                lastUpdatedByName: String(x.lastUpdatedByName ?? ''),
                lastUpdatedByRole: x.lastUpdatedByRole === 'kitchen' ? 'kitchen' : x.lastUpdatedByRole === 'admin' ? 'admin' : 'owner',
                updatedAt: toMillis(x.updatedAt),
              };
            })
          );
        },
        () => {}
      );
    }

    let unsubArch = () => {};
    let unsubDelLog = () => {};
    if (isOwner) {
      unsubArch = onSnapshot(
        query(collection(db, 'archivedMenuItems'), where('restaurantId', '==', selectedRestaurantId), limit(200)),
        (snap) => {
          setArchivedMenuItems(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                id: d.id,
                restaurantId: String(x.restaurantId ?? selectedRestaurantId),
                menuItemId: String(x.menuItemId ?? ''),
                masterProductId: typeof x.masterProductId === 'string' ? x.masterProductId : null,
                name: String(x.name ?? ''),
                category: String(x.category ?? ''),
                categoryId: String(x.categoryId ?? ''),
                description: String(x.description ?? ''),
                dietary: x.dietary === 'non_veg' ? 'non_veg' : 'veg',
                sellingPrice: Number(x.sellingPrice ?? 0),
                prepTimeMinutes: Number(x.prepTimeMinutes ?? 10),
                imageUrl: String(x.imageUrl ?? ''),
                hasVariants: Boolean(x.hasVariants),
                variants: Array.isArray(x.variants) ? (x.variants as MenuVariant[]) : [],
                stockQty: Number(x.stockQty ?? 0),
                lowStockThreshold: Number(x.lowStockThreshold ?? 4),
                archiveReason: String(x.archiveReason ?? ''),
                archivedByUid: String(x.archivedByUid ?? ''),
                archivedByName: String(x.archivedByName ?? ''),
                archivedAt: toMillis(x.archivedAt),
                originalCreatedAt: Number(x.originalCreatedAt ?? Date.now()),
                imageSource: typeof x.imageSource === 'string' ? x.imageSource : undefined,
                imageLicenseStatus: typeof x.imageLicenseStatus === 'string' ? (x.imageLicenseStatus as ImageLicenseStatus) : undefined,
                imageVerificationStatus: typeof x.imageVerificationStatus === 'string' ? (x.imageVerificationStatus as ImageVerificationStatus) : undefined,
                imageAltText: typeof x.imageAltText === 'string' ? x.imageAltText : undefined,
              };
            })
          );
        },
        () => {}
      );

      unsubDelLog = onSnapshot(
        query(collection(db, 'itemDeletionAuditLogs'), where('restaurantId', '==', selectedRestaurantId), limit(200)),
        (snap) => {
          const rows = snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              restaurantId: String(x.restaurantId ?? selectedRestaurantId),
              menuItemId: String(x.menuItemId ?? ''),
              itemName: String(x.itemName ?? ''),
              category: String(x.category ?? ''),
              action: (x.action as ItemDeletionAuditLog['action']) || 'archived',
              actorUid: String(x.actorUid ?? ''),
              actorName: String(x.actorName ?? ''),
              actorRole: x.actorRole === 'admin' ? 'admin' : 'owner',
              reason: String(x.reason ?? ''),
              hasHistoricalOrders: Boolean(x.hasHistoricalOrders),
              historicalOrdersPreserved: Boolean(x.historicalOrdersPreserved),
              createdAt: toMillis(x.createdAt),
            } as ItemDeletionAuditLog;
          });
          rows.sort((a, b) => b.createdAt - a.createdAt);
          setItemDeletionAuditLogs(rows);
        },
        () => {}
      );
    }

    return () => {
      unsubItems();
      unsubVars();
      unsubStock();
      unsubArch();
      unsubDelLog();
    };
  }, [selectedRestaurantId, isOwner, isKitchen]);

  // 16. Delivery Management Subscriptions (settings, zones, partners, staff, role-isolated orders & addresses)
  useEffect(() => {
    if (!selectedRestaurantId) {
      setDeliverySettings(null);
      setDeliveryZones([]);
      setDeliveryPartners([]);
      setDeliveryStaff([]);
      setDeliveryOrders([]);
      setCustomerAddresses([]);
      return;
    }

    const unsubSettings = onSnapshot(
      doc(db, 'deliverySettings', selectedRestaurantId),
      (snap) => {
        if (!snap.exists()) {
          setDeliverySettings({
            id: selectedRestaurantId,
            restaurantId: selectedRestaurantId,
            modesEnabled: {
              own_delivery: true,
              third_party: false,
              self_pickup: true,
              restaurant_managed: true,
            },
            defaultMode: 'own_delivery',
            chargeStrategy: 'zone',
            fixedDeliveryCharge: 35,
            freeDeliveryAbove: 499,
            minDeliveryOrder: 149,
            promoDeliveryDiscount: 0,
            promoLabel: '',
            codEnabled: true,
            codMaxAmount: 2000,
            autoAssignEnabled: true,
            restaurantLat: null,
            restaurantLng: null,
            mapsProviderStatus: 'external_link_only',
            updatedByUid: '',
            updatedAt: Date.now(),
          });
          return;
        }
        const x = snap.data();
        const me = (x.modesEnabled as Record<string, unknown>) || {};
        setDeliverySettings({
          id: snap.id,
          restaurantId: String(x.restaurantId ?? selectedRestaurantId),
          modesEnabled: {
            own_delivery: me.own_delivery !== false,
            third_party: Boolean(me.third_party),
            self_pickup: me.self_pickup !== false,
            restaurant_managed: me.restaurant_managed !== false,
          },
          defaultMode: (x.defaultMode as DeliveryFulfillmentMode) || 'own_delivery',
          chargeStrategy:
            x.chargeStrategy === 'fixed' || x.chargeStrategy === 'distance_slab'
              ? x.chargeStrategy
              : 'zone',
          fixedDeliveryCharge: Number(x.fixedDeliveryCharge ?? 35),
          freeDeliveryAbove: Number(x.freeDeliveryAbove ?? 499),
          minDeliveryOrder: Number(x.minDeliveryOrder ?? 149),
          promoDeliveryDiscount: Number(x.promoDeliveryDiscount ?? 0),
          promoLabel: String(x.promoLabel ?? ''),
          codEnabled: x.codEnabled !== false,
          codMaxAmount: Number(x.codMaxAmount ?? 2000),
          autoAssignEnabled: x.autoAssignEnabled !== false,
          restaurantLat: typeof x.restaurantLat === 'number' ? x.restaurantLat : null,
          restaurantLng: typeof x.restaurantLng === 'number' ? x.restaurantLng : null,
          mapsProviderStatus:
            x.mapsProviderStatus === 'connected' || x.mapsProviderStatus === 'api_key_required'
              ? x.mapsProviderStatus
              : 'external_link_only',
          updatedByUid: String(x.updatedByUid ?? ''),
          updatedAt: toMillis(x.updatedAt),
        });
      },
      () => {}
    );

    const zonesQ =
      isOwner || isKitchen
        ? query(collection(db, 'deliveryZones'), where('restaurantId', '==', selectedRestaurantId), limit(60))
        : query(
            collection(db, 'deliveryZones'),
            where('restaurantId', '==', selectedRestaurantId),
            where('isActive', '==', true),
            limit(60)
          );
    const unsubZones = onSnapshot(
      zonesQ,
      (snap) => {
        setDeliveryZones(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              restaurantId: String(x.restaurantId ?? selectedRestaurantId),
              name: String(x.name ?? ''),
              description: String(x.description ?? ''),
              pinCodes: Array.isArray(x.pinCodes) ? (x.pinCodes as string[]) : [],
              radiusKm: Number(x.radiusKm ?? 5),
              minOrderAmount: Number(x.minOrderAmount ?? 0),
              deliveryCharge: Number(x.deliveryCharge ?? 0),
              freeAboveAmount: Number(x.freeAboveAmount ?? 0),
              surgeCharge: Number(x.surgeCharge ?? 0),
              surgeActive: Boolean(x.surgeActive),
              etaMinutes: Number(x.etaMinutes ?? 35),
              distanceSlabs: Array.isArray(x.distanceSlabs) ? x.distanceSlabs : [],
              isActive: x.isActive !== false,
              createdAt: toMillis(x.createdAt),
              updatedAt: toMillis(x.updatedAt),
            };
          })
        );
      },
      () => {}
    );

    let unsubPartners = () => {};
    let unsubStaff = () => {};
    if (isOwner) {
      unsubPartners = onSnapshot(
        query(collection(db, 'deliveryPartners'), where('restaurantId', '==', selectedRestaurantId), limit(30)),
        (snap) => {
          setDeliveryPartners(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                id: d.id,
                restaurantId: String(x.restaurantId ?? selectedRestaurantId),
                providerKey: (x.providerKey as DeliveryPartnerRecord['providerKey']) || 'custom_api',
                name: String(x.name ?? ''),
                connected: Boolean(x.connected),
                credentialStatus: (x.credentialStatus as DeliveryPartnerRecord['credentialStatus']) || 'credentials_required',
                baseFeeNote: String(x.baseFeeNote ?? ''),
                isEnabled: Boolean(x.isEnabled),
                webhookConfigured: Boolean(x.webhookConfigured),
                notes: String(x.notes ?? ''),
                createdAt: toMillis(x.createdAt),
                updatedAt: toMillis(x.updatedAt),
              };
            })
          );
        },
        () => {}
      );
      unsubStaff = onSnapshot(
        query(collection(db, 'deliveryStaff'), where('restaurantId', '==', selectedRestaurantId), limit(80)),
        (snap) => {
          setDeliveryStaff(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                id: d.id,
                restaurantId: String(x.restaurantId ?? selectedRestaurantId),
                uid: typeof x.uid === 'string' ? x.uid : null,
                name: String(x.name ?? ''),
                email: String(x.email ?? ''),
                phone: String(x.phone ?? ''),
                vehicleType: (x.vehicleType as DeliveryStaffRecord['vehicleType']) || 'bike',
                vehicleNumber: String(x.vehicleNumber ?? ''),
                assignedArea: String(x.assignedArea ?? ''),
                shiftStatus: x.shiftStatus === 'on_shift' ? 'on_shift' : 'off_shift',
                isAvailable: x.isAvailable !== false,
                isActive: x.isActive !== false,
                ratingAvg: Number(x.ratingAvg ?? 0),
                ratingCount: Number(x.ratingCount ?? 0),
                completedCount: Number(x.completedCount ?? 0),
                failedCount: Number(x.failedCount ?? 0),
                incentivePerDelivery: Number(x.incentivePerDelivery ?? 0),
                incentiveBalance: Number(x.incentiveBalance ?? 0),
                locationSharingEnabled: Boolean(x.locationSharingEnabled),
                lastLat: typeof x.lastLat === 'number' ? x.lastLat : null,
                lastLng: typeof x.lastLng === 'number' ? x.lastLng : null,
                lastLocationAt: x.lastLocationAt ? toMillis(x.lastLocationAt) : null,
                createdAt: toMillis(x.createdAt),
                updatedAt: toMillis(x.updatedAt),
              };
            })
          );
        },
        () => {}
      );
    } else if (currentUser?.emailVerified) {
      unsubStaff = onSnapshot(
        query(collection(db, 'deliveryStaff'), where('uid', '==', currentUser.uid), limit(10)),
        (snap) => {
          setDeliveryStaff(
            snap.docs
              .map((d) => {
                const x = d.data();
                return {
                  id: d.id,
                  restaurantId: String(x.restaurantId ?? ''),
                  uid: typeof x.uid === 'string' ? x.uid : null,
                  name: String(x.name ?? ''),
                  email: String(x.email ?? ''),
                  phone: String(x.phone ?? ''),
                  vehicleType: (x.vehicleType as DeliveryStaffRecord['vehicleType']) || 'bike',
                  vehicleNumber: String(x.vehicleNumber ?? ''),
                  assignedArea: String(x.assignedArea ?? ''),
                  shiftStatus: (x.shiftStatus === 'on_shift' ? 'on_shift' : 'off_shift') as DeliveryStaffRecord['shiftStatus'],
                  isAvailable: x.isAvailable !== false,
                  isActive: x.isActive !== false,
                  ratingAvg: Number(x.ratingAvg ?? 0),
                  ratingCount: Number(x.ratingCount ?? 0),
                  completedCount: Number(x.completedCount ?? 0),
                  failedCount: Number(x.failedCount ?? 0),
                  incentivePerDelivery: Number(x.incentivePerDelivery ?? 0),
                  incentiveBalance: Number(x.incentiveBalance ?? 0),
                  locationSharingEnabled: Boolean(x.locationSharingEnabled),
                  lastLat: typeof x.lastLat === 'number' ? x.lastLat : null,
                  lastLng: typeof x.lastLng === 'number' ? x.lastLng : null,
                  lastLocationAt: x.lastLocationAt ? toMillis(x.lastLocationAt) : null,
                  createdAt: toMillis(x.createdAt),
                  updatedAt: toMillis(x.updatedAt),
                };
              })
              .filter((s) => s.restaurantId === selectedRestaurantId)
          );
        },
        () => {}
      );
    }

    let unsubDelOrders = () => {};
    let unsubAddresses = () => {};
    if (currentUser?.emailVerified) {
      const delOrdersQ = isOwner
        ? query(collection(db, 'deliveryOrders'), where('restaurantId', '==', selectedRestaurantId), limit(200))
        : isDeliveryStaff && staffPermissions.canViewAssignedDeliveries && activeRole === 'delivery'
        ? query(
            collection(db, 'deliveryOrders'),
            where('restaurantId', '==', selectedRestaurantId),
            where('assignedStaffUid', '==', currentUser.uid),
            limit(150)
          )
        : query(collection(db, 'deliveryOrders'), where('customerUid', '==', currentUser.uid), limit(80));

      unsubDelOrders = onSnapshot(
        delOrdersQ,
        (snap) => {
          const rows = snap.docs
            .map((d) => {
              const x = d.data();
              return {
                id: d.id,
                restaurantId: String(x.restaurantId ?? ''),
                orderId: String(x.orderId ?? d.id),
                orderNumber: String(x.orderNumber ?? ''),
                billNumber: typeof x.billNumber === 'string' ? x.billNumber : undefined,
                customerUid: String(x.customerUid ?? ''),
                customerName: String(x.customerName ?? 'Guest'),
                customerPhone: String(x.customerPhone ?? ''),
                addressLabel: (x.addressLabel as DeliveryOrderRecord['addressLabel']) || 'Home',
                deliveryAddress: String(x.deliveryAddress ?? ''),
                landmark: String(x.landmark ?? ''),
                instructions: String(x.instructions ?? ''),
                pinCode: String(x.pinCode ?? ''),
                destLat: typeof x.destLat === 'number' ? x.destLat : null,
                destLng: typeof x.destLng === 'number' ? x.destLng : null,
                zoneId: typeof x.zoneId === 'string' ? x.zoneId : null,
                zoneName: typeof x.zoneName === 'string' ? x.zoneName : null,
                fulfillmentMode: (x.fulfillmentMode as DeliveryFulfillmentMode) || 'own_delivery',
                deliveryStatus: (x.deliveryStatus as DeliveryStatus) || 'order_received',
                paymentMethod: (x.paymentMethod as DeliveryPaymentMethod) || 'upi_qr',
                paymentStatus: (x.paymentStatus as PaymentStatus) || 'unpaid',
                foodSubtotal: Number(x.foodSubtotal ?? 0),
                taxAmount: Number(x.taxAmount ?? 0),
                discountAmount: Number(x.discountAmount ?? 0),
                deliveryCharge: Number(x.deliveryCharge ?? 0),
                deliveryDiscount: Number(x.deliveryDiscount ?? 0),
                surgeCharge: Number(x.surgeCharge ?? 0),
                totalAmount: Number(x.totalAmount ?? 0),
                codStatus: (x.codStatus as CodCollectionStatus) || 'not_applicable',
                codCollectedAmount: Number(x.codCollectedAmount ?? 0),
                codShortAmount: Number(x.codShortAmount ?? 0),
                codAuditNote: typeof x.codAuditNote === 'string' ? x.codAuditNote : undefined,
                codVerifiedByUid: typeof x.codVerifiedByUid === 'string' ? x.codVerifiedByUid : null,
                codVerifiedAt: x.codVerifiedAt ? toMillis(x.codVerifiedAt) : null,
                assignedStaffId: typeof x.assignedStaffId === 'string' ? x.assignedStaffId : null,
                assignedStaffUid: typeof x.assignedStaffUid === 'string' ? x.assignedStaffUid : null,
                assignedStaffName: typeof x.assignedStaffName === 'string' ? x.assignedStaffName : null,
                assignedStaffPhone: typeof x.assignedStaffPhone === 'string' ? x.assignedStaffPhone : null,
                partnerId: typeof x.partnerId === 'string' ? x.partnerId : null,
                partnerName: typeof x.partnerName === 'string' ? x.partnerName : null,
                externalTrackingId: typeof x.externalTrackingId === 'string' ? x.externalTrackingId : null,
                externalTrackingUrl: typeof x.externalTrackingUrl === 'string' ? x.externalTrackingUrl : null,
                pickupToken: typeof x.pickupToken === 'string' ? x.pickupToken : null,
                etaMinutes: Number(x.etaMinutes ?? 35),
                estimatedDeliveryAt: x.estimatedDeliveryAt ? toMillis(x.estimatedDeliveryAt) : null,
                acceptedAt: x.acceptedAt ? toMillis(x.acceptedAt) : null,
                pickedUpAt: x.pickedUpAt ? toMillis(x.pickedUpAt) : null,
                deliveredAt: x.deliveredAt ? toMillis(x.deliveredAt) : null,
                statusHistory: Array.isArray(x.statusHistory) ? (x.statusHistory as DeliveryStatusHistoryEntry[]) : [],
                failureReason: typeof x.failureReason === 'string' ? (x.failureReason as DeliveryFailureReason) : null,
                failureNote: typeof x.failureNote === 'string' ? x.failureNote : undefined,
                resolutionAction: typeof x.resolutionAction === 'string' ? (x.resolutionAction as DeliveryResolutionAction) : 'none',
                rating: typeof x.rating === 'number' ? x.rating : null,
                feedback: typeof x.feedback === 'string' ? x.feedback : undefined,
                createdAt: toMillis(x.createdAt),
                updatedAt: toMillis(x.updatedAt),
              } as DeliveryOrderRecord;
            })
            .filter((o) => o.restaurantId === selectedRestaurantId);
          rows.sort((a, b) => b.createdAt - a.createdAt);
          setDeliveryOrders(rows);
        },
        () => {}
      );

      const addrQ = isOwner
        ? query(collection(db, 'customerAddresses'), where('restaurantId', '==', selectedRestaurantId), limit(200))
        : query(collection(db, 'customerAddresses'), where('customerUid', '==', currentUser.uid), limit(25));
      unsubAddresses = onSnapshot(
        addrQ,
        (snap) => {
          setCustomerAddresses(
            snap.docs
              .map((d) => {
                const x = d.data();
                return {
                  id: d.id,
                  restaurantId: String(x.restaurantId ?? ''),
                  customerUid: String(x.customerUid ?? ''),
                  label: (x.label as CustomerAddressRecord['label']) || 'Home',
                  recipientName: String(x.recipientName ?? ''),
                  contactPhone: String(x.contactPhone ?? ''),
                  fullAddress: String(x.fullAddress ?? ''),
                  landmark: String(x.landmark ?? ''),
                  instructions: String(x.instructions ?? ''),
                  pinCode: String(x.pinCode ?? ''),
                  lat: typeof x.lat === 'number' ? x.lat : null,
                  lng: typeof x.lng === 'number' ? x.lng : null,
                  isDefault: Boolean(x.isDefault),
                  createdAt: toMillis(x.createdAt),
                  updatedAt: toMillis(x.updatedAt),
                } as CustomerAddressRecord;
              })
              .filter((a) => a.restaurantId === selectedRestaurantId)
          );
        },
        () => {}
      );
    }

    return () => {
      unsubSettings();
      unsubZones();
      unsubPartners();
      unsubStaff();
      unsubDelOrders();
      unsubAddresses();
    };
  }, [selectedRestaurantId, currentUser, isOwner, isKitchen, activeRole]);

  // 13c. Subscribe to restaurant-isolated active beverage inventory (Owner/Staff see all; Customers see active only)
  useEffect(() => {
    if (!selectedRestaurantId) {
      setBeverageInventory([]);
      return;
    }

    const q =
      isOwner || isKitchen
        ? query(
            collection(db, 'restaurantBeverageInventory'),
            where('restaurantId', '==', selectedRestaurantId),
            limit(300)
          )
        : query(
            collection(db, 'restaurantBeverageInventory'),
            where('restaurantId', '==', selectedRestaurantId),
            where('isActive', '==', true),
            limit(300)
          );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: RestaurantBeverageInventoryItem[] = snap.docs.map((d) => {
          const data = d.data();
          const stockQty = Math.max(0, Number(data.stockQty ?? 0));
          const lowStockThreshold = Math.max(0, Number(data.lowStockThreshold ?? 6));
          const isAvailable = stockQty > 0 && data.isAvailable !== false;
          const stockStatus: StockStatus =
            stockQty <= 0
              ? 'out_of_stock'
              : data.stockStatus === 'low_stock' ||
                data.stockStatus === 'out_of_stock' ||
                data.stockStatus === 'in_stock'
              ? data.stockStatus
              : deriveBeverageStockStatus(stockQty, lowStockThreshold, !isAvailable);

          return {
            id: d.id,
            restaurantId: String(data.restaurantId ?? selectedRestaurantId),
            brandId: String(data.brandId ?? ''),
            productId: String(data.productId ?? ''),
            variantId: String(data.variantId ?? ''),
            brandName: String(data.brandName ?? ''),
            productName: String(data.productName ?? ''),
            category: (data.category as BeverageCategory) || 'Cold Drinks',
            packSize: String(data.packSize ?? ''),
            containerType: (data.containerType as BeverageContainerType) || 'PET Bottle',
            barcodeGtin: String(data.barcodeGtin ?? ''),
            description: String(data.description ?? ''),
            logoUrl: String(data.logoUrl ?? ''),
            logoStatus: (data.logoStatus as BeverageLogoStatus) || 'brand_fallback',
            productImageUrl: String(data.productImageUrl ?? ''),
            sellingPrice: Number(data.sellingPrice ?? 0),
            stockQty,
            lowStockThreshold,
            stockStatus,
            isAvailable,
            isActive: data.isActive !== false,
            approvalStatus: (data.approvalStatus as CatalogueApprovalStatus) || 'verified',
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        });
        list.sort(
          (a, b) =>
            a.category.localeCompare(b.category) ||
            a.brandName.localeCompare(b.brandName) ||
            a.packSize.localeCompare(b.packSize, undefined, { numeric: true })
        );
        setBeverageInventory(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'restaurantBeverageInventory');
      }
    );
    return unsub;
  }, [selectedRestaurantId, isOwner, isKitchen]);

  // 13d. Subscribe to immutable Beverage Stock History (Owner or Kitchen Staff with canViewStock)
  useEffect(() => {
    if (
      !authReady ||
      !selectedRestaurantId ||
      (!isOwner && !(isKitchen && staffPermissions.canViewStock))
    ) {
      setBeverageStockHistory([]);
      return;
    }

    const q = query(
      collection(db, 'beverageStockHistory'),
      where('restaurantId', '==', selectedRestaurantId),
      limit(200)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: BeverageStockHistoryEntry[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            restaurantId: String(data.restaurantId ?? selectedRestaurantId),
            inventoryId: String(data.inventoryId ?? ''),
            variantId: String(data.variantId ?? ''),
            brandName: String(data.brandName ?? ''),
            productName: String(data.productName ?? ''),
            packSize: String(data.packSize ?? ''),
            previousQty: Number(data.previousQty ?? 0),
            newQty: Number(data.newQty ?? 0),
            changeQty: Number(data.changeQty ?? 0),
            changedByUid: String(data.changedByUid ?? ''),
            changedByName: String(data.changedByName ?? 'Staff'),
            changedByRole:
              data.changedByRole === 'kitchen' || data.changedByRole === 'admin'
                ? data.changedByRole
                : 'owner',
            reason: (data.reason as BeverageStockReason) || 'manual_adjustment',
            orderId: typeof data.orderId === 'string' ? data.orderId : undefined,
            orderNumber: typeof data.orderNumber === 'string' ? data.orderNumber : undefined,
            note: String(data.note ?? ''),
            createdAt: toMillis(data.createdAt),
          };
        });
        list.sort((a, b) => b.createdAt - a.createdAt);
        setBeverageStockHistory(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'beverageStockHistory');
      }
    );
    return unsub;
  }, [authReady, isOwner, isKitchen, staffPermissions.canViewStock, selectedRestaurantId]);

  const replenishPunchlines = async (preferAi = false) => {
    if (!selectedRestaurantId || !isOwner) {
      return { added: 0, source: 'curated' };
    }
    return replenishPunchlinesPool(selectedRestaurantId, {
      targetUnused: preferAi ? 9999 : 60,
      preferAi,
      batchSize: 30,
    });
  };

  const addCustomPunchline = async (text: string, category: PunchlineCategory) => {
    if (!selectedRestaurantId || !isOwner) {
      throw new Error('Only restaurant owners can add custom bill punchlines.');
    }
    await addCustomOwnerPunchline(selectedRestaurantId, text, category);
  };

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setAuthError(msg);
    }
  };

  const signOutUser = async () => {
    setAuthError(null);
    await signOut(auth);
  };

  const simulateTableQrScan = (table: RestaurantTable) => {
    setQrTableSession({
      restaurantId: table.restaurantId,
      tableId: table.id,
      qrToken: table.qrToken,
    });
    setSelectedRestaurantId(table.restaurantId);
    setActiveRole('customer');
  };

  const clearQrSimulation = () => {
    setQrTableSession(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('r');
      url.searchParams.delete('t');
      url.searchParams.delete('k');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history errors
    }
  };

  const createRestaurant = async (payload: CreateRestaurantPayload): Promise<string> => {
    if (!currentUser || !currentUser.emailVerified) {
      throw new Error('Verified Google sign-in is required to create a restaurant.');
    }
    const cleanId = slugifyId(payload.id || payload.name);
    const cleanUpi = payload.merchantUpiId.trim();
    if (!isValidUpiId(cleanUpi)) {
      throw new Error('Enter a valid Merchant UPI ID (e.g. merchant@bank).');
    }

    const path = `restaurants/${cleanId}`;
    try {
      await setDoc(doc(db, 'restaurants', cleanId), {
        ownerUid: currentUser.uid,
        name: payload.name.trim().slice(0, 100),
        tagline: payload.tagline.trim().slice(0, 180),
        address: payload.address.trim().slice(0, 200),
        phone: payload.phone.trim().slice(0, 30),
        logoUrl: (payload.logoUrl.trim() || DEFAULT_LOGO_PATH).slice(0, 500),
        gstPercent: Math.min(28, Math.max(0, Number(payload.gstPercent) || 5)),
        merchantUpiId: cleanUpi.slice(0, 100),
        merchantAccountName: payload.merchantAccountName.trim().slice(0, 120),
        qrMode: 'upi_generated',
        qrUpdatedAt: serverTimestamp(),
        isDemoSeed: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedRestaurantId(cleanId);
      return cleanId;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const seedTablesAndWifiIntoRestaurant = async (
    restId: string,
    ownerUid: string
  ) => {
    const batch = writeBatch(db);
    const demoSessionId = `sess-demo-${restId}-t1`;

    // Sample Wi-Fi settings (private)
    batch.set(doc(db, 'restaurants', restId, 'privateSettings', 'wifi'), {
      ssid: SAMPLE_WIFI_TEMPLATE.ssid,
      password: SAMPLE_WIFI_TEMPLATE.password,
      encryption: SAMPLE_WIFI_TEMPLATE.encryption,
      hidden: SAMPLE_WIFI_TEMPLATE.hidden,
      updatedByUid: ownerUid,
      updatedAt: serverTimestamp(),
    });

    for (const tbl of SAMPLE_TABLES_TEMPLATE) {
      const tableRef = doc(db, 'restaurants', restId, 'tables', tbl.id);
      const isT1 = tbl.id === 'table-1';

      batch.set(tableRef, {
        restaurantId: restId,
        tableNumber: tbl.tableNumber,
        section: tbl.section,
        capacity: tbl.capacity,
        manualState: 'active',
        qrToken: tbl.qrToken,
        activeSessionId: isT1 ? demoSessionId : null,
        isDemoSeed: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (let i = 1; i <= tbl.capacity; i++) {
        const seatId = `${tbl.id}-seat-${i}`;
        const seatRef = doc(db, 'restaurants', restId, 'seats', seatId);
        const isOccupiedDemoSeat = isT1 && i <= tbl.occupiedSeats;

        batch.set(seatRef, {
          restaurantId: restId,
          tableId: tbl.id,
          seatNumber: i,
          label: `Seat ${i}`,
          status: isOccupiedDemoSeat ? 'occupied' : 'free',
          currentOrderId: isOccupiedDemoSeat ? 'ord-demo-t1' : null,
          currentSessionId: isOccupiedDemoSeat ? demoSessionId : null,
          occupiedAt: isOccupiedDemoSeat ? serverTimestamp() : null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const demoSummary: SessionOrderSummary = {
      orderId: 'ord-demo-t1',
      orderNumber: 'VE-DEMO-1',
      payerLabel: 'Demo (Seat 1, Seat 2)',
      seatLabels: ['Seat 1', 'Seat 2'],
      isJointOrder: false,
      totalAmount: 735,
      verifiedPaidAmount: 735,
      outstandingAmount: 0,
      paymentStatus: 'verified',
      kitchenStatus: 'preparing',
    };

    batch.set(doc(db, 'restaurants', restId, 'diningSessions', demoSessionId), {
      restaurantId: restId,
      tableId: 'table-1',
      tableNumber: 'T-01',
      status: 'active',
      splitMode: 'consolidated',
      splitCount: 2,
      consolidatedTotal: 735,
      verifiedPaidTotal: 735,
      outstandingTotal: 0,
      billPaymentStatus: 'paid',
      orderCount: 1,
      verifiedOrderCount: 1,
      lastOrderId: 'ord-demo-t1',
      orderSummaries: [demoSummary],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const demoOrderRef = doc(db, 'restaurants', restId, 'orders', 'ord-demo-t1');
    const existingDemoOrder = await getDoc(demoOrderRef);
    const shouldCreateDemoOrder = !existingDemoOrder.exists();

    if (shouldCreateDemoOrder) {
      batch.set(demoOrderRef, {
        restaurantId: restId,
        orderNumber: 'VE-DEMO-1',
        billNumber: 'BILL-DEMO-0001',
        customerUid: ownerUid,
        customerName: 'Demo Table 1 Guests (Sample)',
        customerPhone: '+91 98000 00001',
        orderType: 'dine_in',
        tableId: 'table-1',
        tableNumber: 'T-01',
        seatIds: ['table-1-seat-1', 'table-1-seat-2'],
        seatLabels: ['Seat 1', 'Seat 2'],
        partySize: 2,
        sessionId: demoSessionId,
        isJointOrder: false,
        items: [
          {
            menuItemId: 'sample-item-8',
            name: 'Charred Tikka Makhani Bowl',
            price: 380,
            regularPrice: 410,
            discountSavings: 30,
            quantity: 1,
            prepTimeMinutes: 14,
          },
          {
            menuItemId: 'sample-item-4',
            name: 'Wild Mushroom & Ricotta Tartine',
            price: 320,
            quantity: 1,
            prepTimeMinutes: 11,
          },
        ],
        subtotal: 700,
        discountAmount: 30,
        discountLabel: 'Menu Offer Savings',
        taxAmount: 35,
        totalAmount: 735,
        submittedAmount: 735,
        verifiedPaidAmount: 0,
        outstandingAmount: 735,
        paymentStatus: 'payment_submitted',
        kitchenStatus: 'awaiting_payment',
        kitchenTicketIssued: false,
        status: 'awaiting_payment_verification',
        upiReferenceInput: 'DEMO43519001',
        kitchenNotes: 'Sample demo order occupying Seat 1 & Seat 2 on Table T-01.',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'restaurants', restId, 'wifiPasses', ownerUid), {
      customerUid: ownerUid,
      orderId: 'ord-demo-t1',
      grantedByUid: ownerUid,
      grantedAt: serverTimestamp(),
    });

    await batch.commit();

    if (shouldCreateDemoOrder) {
      await updateDoc(demoOrderRef, {
        verifiedPaidAmount: 735,
        outstandingAmount: 0,
        paymentStatus: 'paid_awaiting_approval',
        kitchenStatus: 'awaiting_owner_approval',
        status: 'awaiting_payment_verification',
        verifiedByUid: ownerUid,
        paymentVerifiedAt: serverTimestamp(),
        sessionId: demoSessionId,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(demoOrderRef, {
        paymentStatus: 'verified',
        kitchenStatus: 'approved_sent_to_kitchen',
        kitchenTicketIssued: true,
        status: 'payment_verified',
        approvedByUid: ownerUid,
        kitchenApprovedAt: serverTimestamp(),
        sessionId: demoSessionId,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(demoOrderRef, {
        kitchenStatus: 'preparing',
        status: 'preparing',
        acceptedAt: serverTimestamp(),
        prepStartedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  };

  const seedDefaultCategories = async () => {
    if (!selectedRestaurantId || !currentUser || !isOwner) return;
    const batch = writeBatch(db);
    DEFAULT_CATEGORIES_SEED.forEach((cat) => {
      batch.set(doc(db, 'restaurants', selectedRestaurantId, 'categories', cat.id), {
        restaurantId: selectedRestaurantId,
        name: cat.name,
        group: cat.group,
        iconName: cat.iconName,
        imageUrl: cat.imageUrl,
        sortOrder: cat.sortOrder,
        isActive: cat.isActive,
        isDefault: cat.isDefault,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    const path = `restaurants/${selectedRestaurantId}/categories`;
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const seedSampleRestaurant = async () => {
    if (!currentUser || !currentUser.emailVerified) {
      throw new Error('Sign in with Google first to initialize the sample restaurant.');
    }
    const restId = SAMPLE_RESTAURANT_TEMPLATE.id;
    const restRef = doc(db, 'restaurants', restId);
    const existingSnap = await getDoc(restRef);

    const batch = writeBatch(db);
    if (!existingSnap.exists()) {
      batch.set(restRef, {
        ownerUid: currentUser.uid,
        name: SAMPLE_RESTAURANT_TEMPLATE.name,
        tagline: SAMPLE_RESTAURANT_TEMPLATE.tagline,
        address: SAMPLE_RESTAURANT_TEMPLATE.address,
        phone: SAMPLE_RESTAURANT_TEMPLATE.phone,
        logoUrl: SAMPLE_RESTAURANT_TEMPLATE.logoUrl,
        gstPercent: SAMPLE_RESTAURANT_TEMPLATE.gstPercent,
        merchantUpiId: SAMPLE_RESTAURANT_TEMPLATE.merchantUpiId,
        merchantAccountName: SAMPLE_RESTAURANT_TEMPLATE.merchantAccountName,
        qrMode: 'upi_generated',
        qrUpdatedAt: serverTimestamp(),
        isDemoSeed: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    DEFAULT_CATEGORIES_SEED.forEach((cat) => {
      batch.set(doc(db, 'restaurants', restId, 'categories', cat.id), {
        restaurantId: restId,
        name: cat.name,
        group: cat.group,
        iconName: cat.iconName,
        imageUrl: cat.imageUrl,
        sortOrder: cat.sortOrder,
        isActive: cat.isActive,
        isDefault: cat.isDefault,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    SAMPLE_MENU_SEED.forEach((item, index) => {
      const itemRef = doc(db, 'restaurants', restId, 'menuItems', `sample-item-${index + 1}`);
      const payload: Record<string, unknown> = {
        name: item.name,
        category: item.category,
        description: item.description,
        price: item.price,
        prepTimeMinutes: item.prepTimeMinutes,
        dietary: item.dietary,
        isAvailable: item.isAvailable ?? true,
        stockQty: item.stockQty,
        lowStockThreshold: item.lowStockThreshold,
        stockStatus: item.stockStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (item.categoryId) payload.categoryId = item.categoryId;
      if (typeof item.regularPrice === 'number') payload.regularPrice = item.regularPrice;
      if (typeof item.discountPrice === 'number') payload.discountPrice = item.discountPrice;
      if (item.imageUrl) payload.imageUrl = item.imageUrl;
      if (item.visualVariant) payload.visualVariant = item.visualVariant;
      if (typeof item.isFeatured === 'boolean') payload.isFeatured = item.isFeatured;
      if (typeof item.isPopular === 'boolean') payload.isPopular = item.isPopular;
      if (typeof item.isBestseller === 'boolean') payload.isBestseller = item.isBestseller;
      if (typeof item.hasVariants === 'boolean') payload.hasVariants = item.hasVariants;
      if (item.variants && item.variants.length > 0) payload.variants = item.variants;
      if (item.toppings && item.toppings.length > 0) payload.toppings = item.toppings;
      if (typeof item.sortOrder === 'number') payload.sortOrder = item.sortOrder;
      batch.set(itemRef, payload);
    });

    try {
      await batch.commit();
      await seedTablesAndWifiIntoRestaurant(restId, currentUser.uid);
      setSelectedRestaurantId(restId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `restaurants/${restId}`);
    }
  };

  const seedSampleTablesAndWifi = async () => {
    if (!selectedRestaurantId || !currentUser || !isOwner) return;
    try {
      await seedTablesAndWifiIntoRestaurant(selectedRestaurantId, currentUser.uid);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `restaurants/${selectedRestaurantId}/tables`
      );
    }
  };

  const updateRestaurantProfile = async (
    patch: Pick<
      RestaurantProfile,
      'name' | 'tagline' | 'address' | 'phone' | 'logoUrl' | 'gstPercent'
    >
  ) => {
    if (!selectedRestaurantId) return;
    const path = `restaurants/${selectedRestaurantId}`;
    try {
      await updateDoc(doc(db, 'restaurants', selectedRestaurantId), {
        name: patch.name.trim().slice(0, 100),
        tagline: patch.tagline.trim().slice(0, 180),
        address: patch.address.trim().slice(0, 200),
        phone: patch.phone.trim().slice(0, 30),
        logoUrl: (patch.logoUrl.trim() || DEFAULT_LOGO_PATH).slice(0, 500),
        gstPercent: Math.min(28, Math.max(0, Number(patch.gstPercent) || 0)),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const updateMerchantUpiSettings = async (
    merchantUpiId: string,
    merchantAccountName: string
  ) => {
    if (!selectedRestaurantId) return;
    const cleanUpi = merchantUpiId.trim().slice(0, 100);
    if (!isValidUpiId(cleanUpi)) {
      throw new Error('Invalid Merchant UPI ID format. Example: mycafe@hdfcbank');
    }
    const path = `restaurants/${selectedRestaurantId}`;
    try {
      await updateDoc(doc(db, 'restaurants', selectedRestaurantId), {
        merchantUpiId: cleanUpi,
        merchantAccountName: merchantAccountName.trim().slice(0, 120),
        qrMode: 'upi_generated',
        qrUpdatedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const saveWifiSettings = async (
    ssid: string,
    password: string,
    encryption: WifiEncryption,
    hidden: boolean
  ) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) return;
    const path = `restaurants/${selectedRestaurantId}/privateSettings/wifi`;
    try {
      await setDoc(doc(db, 'restaurants', selectedRestaurantId, 'privateSettings', 'wifi'), {
        ssid: ssid.trim().slice(0, 64),
        password: encryption === 'nopass' ? '' : password.slice(0, 100),
        encryption,
        hidden,
        updatedByUid: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const createCategory = async (payload: {
    name: string;
    group: CategoryGroup;
    iconName: CategoryIconName;
    imageUrl: string;
    isActive?: boolean;
  }) => {
    if (!selectedRestaurantId || !isOwner) return;
    const cleanName = payload.name.trim().slice(0, 60);
    if (!cleanName) throw new Error('Category name is required.');
    const duplicate = categories.some(
      (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      throw new Error(`Category "${cleanName}" already exists.`);
    }
    const categoryId = `cat-${slugifyId(cleanName)}-${String(Date.now()).slice(-4)}`;
    const maxOrder = categories.reduce((max, c) => Math.max(max, c.sortOrder), 0);
    const path = `restaurants/${selectedRestaurantId}/categories/${categoryId}`;
    try {
      await setDoc(doc(db, 'restaurants', selectedRestaurantId, 'categories', categoryId), {
        restaurantId: selectedRestaurantId,
        name: cleanName,
        group: payload.group,
        iconName: payload.iconName || 'utensils',
        imageUrl: (payload.imageUrl || '').trim().slice(0, 500),
        sortOrder: maxOrder + 1,
        isActive: payload.isActive ?? true,
        isDefault: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const updateCategory = async (
    categoryId: string,
    patch: Partial<
      Pick<MenuCategory, 'name' | 'group' | 'iconName' | 'imageUrl' | 'sortOrder' | 'isActive'>
    >
  ) => {
    if (!selectedRestaurantId || !isOwner) return;
    const existing = categories.find((c) => c.id === categoryId);
    if (!existing) return;
    const cleanName = (patch.name ?? existing.name).trim().slice(0, 60);
    if (!cleanName) throw new Error('Category name cannot be empty.');
    const path = `restaurants/${selectedRestaurantId}/categories/${categoryId}`;
    try {
      await updateDoc(doc(db, 'restaurants', selectedRestaurantId, 'categories', categoryId), {
        name: cleanName,
        group: patch.group ?? existing.group,
        iconName: patch.iconName ?? existing.iconName,
        imageUrl: (patch.imageUrl ?? existing.imageUrl).trim().slice(0, 500),
        sortOrder:
          typeof patch.sortOrder === 'number' ? patch.sortOrder : existing.sortOrder,
        isActive:
          typeof patch.isActive === 'boolean' ? patch.isActive : existing.isActive,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const reorderCategories = async (categoryId: string, direction: 'up' | 'down') => {
    if (!selectedRestaurantId || !isOwner) return;
    const sorted = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = sorted.findIndex((c) => c.id === categoryId);
    if (idx < 0) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;

    const current = sorted[idx];
    const neighbor = sorted[targetIdx];
    const batch = writeBatch(db);
    batch.update(doc(db, 'restaurants', selectedRestaurantId, 'categories', current.id), {
      sortOrder: neighbor.sortOrder,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'restaurants', selectedRestaurantId, 'categories', neighbor.id), {
      sortOrder: current.sortOrder === neighbor.sortOrder ? neighbor.sortOrder + (direction === 'up' ? -1 : 1) : current.sortOrder,
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `restaurants/${selectedRestaurantId}/categories`
      );
    }
  };

  const deleteCategory = async (categoryId: string) => {
    if (!selectedRestaurantId || !isOwner) return;
    const cat = categories.find((c) => c.id === categoryId);
    if (!cat) return;

    const assignedItems = menuItems.filter(
      (item) =>
        item.categoryId === categoryId ||
        item.category.trim().toLowerCase() === cat.name.trim().toLowerCase()
    );
    if (assignedItems.length > 0) {
      throw new Error(
        `Cannot delete "${cat.name}" because ${assignedItems.length} dish${
          assignedItems.length === 1 ? ' is' : 'es are'
        } currently assigned to it. Reassign or remove those dishes first.`
      );
    }

    const path = `restaurants/${selectedRestaurantId}/categories/${categoryId}`;
    try {
      await deleteDoc(doc(db, 'restaurants', selectedRestaurantId, 'categories', categoryId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const createTable = async (tableNumber: string, section: string, capacity: number) => {
    if (!selectedRestaurantId || !isOwner) return;
    const cleanCap = Math.min(20, Math.max(1, Math.round(capacity)));
    const tableId = `tbl-${Date.now()}`;
    const path = `restaurants/${selectedRestaurantId}/tables/${tableId}`;

    const batch = writeBatch(db);
    batch.set(doc(db, 'restaurants', selectedRestaurantId, 'tables', tableId), {
      restaurantId: selectedRestaurantId,
      tableNumber: tableNumber.trim().slice(0, 32),
      section: (section.trim() || 'Indoor').slice(0, 40),
      capacity: cleanCap,
      manualState: 'active',
      qrToken: generateQrToken(),
      activeSessionId: null,
      isDemoSeed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (let i = 1; i <= cleanCap; i++) {
      const seatId = `${tableId}-seat-${i}`;
      batch.set(doc(db, 'restaurants', selectedRestaurantId, 'seats', seatId), {
        restaurantId: selectedRestaurantId,
        tableId,
        seatNumber: i,
        label: `Seat ${i}`,
        status: 'free',
        currentOrderId: null,
        currentSessionId: null,
        occupiedAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const updateTableDetails = async (
    tableId: string,
    tableNumber: string,
    section: string,
    newCapacity: number
  ) => {
    if (!selectedRestaurantId || !isOwner) return;
    const cleanCap = Math.min(20, Math.max(1, Math.round(newCapacity)));
    const existingSeats = seats
      .filter((s) => s.tableId === tableId)
      .sort((a, b) => a.seatNumber - b.seatNumber);

    if (cleanCap < existingSeats.length) {
      const seatsToRemove = existingSeats.slice(cleanCap);
      if (seatsToRemove.some((s) => s.status !== 'free')) {
        throw new Error(
          'Cannot shrink capacity while higher-numbered seats are occupied or reserved.'
        );
      }
    }

    const batch = writeBatch(db);
    batch.update(doc(db, 'restaurants', selectedRestaurantId, 'tables', tableId), {
      tableNumber: tableNumber.trim().slice(0, 32),
      section: (section.trim() || 'Indoor').slice(0, 40),
      capacity: cleanCap,
      updatedAt: serverTimestamp(),
    });

    if (cleanCap > existingSeats.length) {
      for (let i = existingSeats.length + 1; i <= cleanCap; i++) {
        const seatId = `${tableId}-seat-${i}-${Date.now()}`;
        batch.set(doc(db, 'restaurants', selectedRestaurantId, 'seats', seatId), {
          restaurantId: selectedRestaurantId,
          tableId,
          seatNumber: i,
          label: `Seat ${i}`,
          status: 'free',
          currentOrderId: null,
          currentSessionId: null,
          occupiedAt: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } else if (cleanCap < existingSeats.length) {
      for (const s of existingSeats.slice(cleanCap)) {
        batch.delete(doc(db, 'restaurants', selectedRestaurantId, 'seats', s.id));
      }
    }

    const path = `restaurants/${selectedRestaurantId}/tables/${tableId}`;
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const deleteTable = async (tableId: string) => {
    if (!selectedRestaurantId || !isOwner) return;
    const tableSeats = seats.filter((s) => s.tableId === tableId);
    if (tableSeats.some((s) => s.status !== 'free')) {
      throw new Error('Release all occupied or reserved seats before removing this table.');
    }

    const batch = writeBatch(db);
    batch.delete(doc(db, 'restaurants', selectedRestaurantId, 'tables', tableId));
    for (const s of tableSeats) {
      batch.delete(doc(db, 'restaurants', selectedRestaurantId, 'seats', s.id));
    }
    const path = `restaurants/${selectedRestaurantId}/tables/${tableId}`;
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const regenerateTableQr = async (tableId: string) => {
    if (!selectedRestaurantId || !isOwner) return;
    const path = `restaurants/${selectedRestaurantId}/tables/${tableId}`;
    try {
      await updateDoc(doc(db, 'restaurants', selectedRestaurantId, 'tables', tableId), {
        qrToken: generateQrToken(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const updateSeatStatus = async (seatId: string, nextStatus: SeatStatus) => {
    if (!selectedRestaurantId || (!isOwner && !isKitchen)) return;
    const path = `restaurants/${selectedRestaurantId}/seats/${seatId}`;
    const patch: Record<string, unknown> = {
      status: nextStatus,
      occupiedAt: nextStatus === 'occupied' ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    };
    if (nextStatus === 'free' || nextStatus === 'cleaning') {
      patch.currentOrderId = null;
      patch.currentSessionId = null;
    }
    try {
      await updateDoc(doc(db, 'restaurants', selectedRestaurantId, 'seats', seatId), patch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const vacateSeatToCleaning = async (seatId: string) => {
    if (!selectedRestaurantId || !currentUser || (!isOwner && !isKitchen)) return;
    const path = `restaurants/${selectedRestaurantId}/seats/${seatId}`;
    try {
      await runTransaction(db, async (tx) => {
        const seatRef = doc(db, 'restaurants', selectedRestaurantId, 'seats', seatId);
        const seatSnap = await tx.get(seatRef);
        if (!seatSnap.exists()) throw new Error('Seat not found.');
        const sData = seatSnap.data();
        if (sData.status !== 'occupied' && sData.status !== 'reserved') {
          throw new Error('Only an occupied or reserved seat can be marked vacated for cleaning.');
        }

        const seatLabel = String(sData.label ?? `Seat ${sData.seatNumber ?? 1}`);
        const prevOrderId =
          typeof sData.currentOrderId === 'string' && sData.currentOrderId
            ? sData.currentOrderId
            : `seat-${seatId}`;
        const prevSessionId =
          typeof sData.currentSessionId === 'string' && sData.currentSessionId
            ? sData.currentSessionId
            : undefined;

        tx.update(seatRef, {
          status: 'cleaning',
          currentOrderId: null,
          currentSessionId: null,
          occupiedAt: null,
          updatedAt: serverTimestamp(),
        });

        const logRef = doc(
          db,
          'restaurants',
          selectedRestaurantId,
          'auditLogs',
          generateLogId()
        );
        const logPayload: Record<string, unknown> = {
          restaurantId: selectedRestaurantId,
          orderId: prevOrderId.slice(0, 128),
          orderNumber: (seatLabel.length >= 2 ? seatLabel : `Seat ${sData.seatNumber ?? 1}`).slice(0, 32),
          actorUid: currentUser.uid,
          actorRole: isOwner ? (isAdmin ? 'admin' : 'owner') : 'kitchen',
          action: 'seat_vacated_cleaning',
          amount: 0,
          previousPaymentStatus: 'verified',
          newPaymentStatus: 'verified',
          previousKitchenStatus: 'served',
          newKitchenStatus: 'served',
          note: `${seatLabel} marked vacated by staff and transitioned to Cleaning.`,
          createdAt: serverTimestamp(),
        };
        if (prevSessionId) logPayload.sessionId = prevSessionId;
        tx.set(logRef, logPayload);
      });
    } catch (err) {
      if (
        err instanceof Error &&
        !err.message.includes('Missing or insufficient permissions')
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const completeSeatCleaning = async (seatId: string) => {
    if (!selectedRestaurantId || !currentUser || (!isOwner && !isKitchen)) return;
    const path = `restaurants/${selectedRestaurantId}/seats/${seatId}`;
    const targetSeat = seats.find((s) => s.id === seatId);
    const siblingSeatIds = targetSeat
      ? seats.filter((s) => s.tableId === targetSeat.tableId && s.id !== seatId).map((s) => s.id)
      : [];

    try {
      await runTransaction(db, async (tx) => {
        const seatRef = doc(db, 'restaurants', selectedRestaurantId, 'seats', seatId);
        const seatSnap = await tx.get(seatRef);
        if (!seatSnap.exists()) throw new Error('Seat not found.');
        const sData = seatSnap.data();
        if (sData.status !== 'cleaning') {
          throw new Error('Only a seat currently in Cleaning status can be marked Free.');
        }

        const tableId = String(sData.tableId ?? '');
        const seatLabel = String(sData.label ?? `Seat ${sData.seatNumber ?? 1}`);
        const tableRef = tableId
          ? doc(db, 'restaurants', selectedRestaurantId, 'tables', tableId)
          : null;
        const tableSnap = tableRef ? await tx.get(tableRef) : null;
        const tData = tableSnap?.exists() ? tableSnap.data() : null;

        let anySiblingNotFree = false;
        for (const sibId of siblingSeatIds) {
          const sibSnap = await tx.get(
            doc(db, 'restaurants', selectedRestaurantId, 'seats', sibId)
          );
          if (sibSnap.exists() && sibSnap.data().status !== 'free') {
            anySiblingNotFree = true;
            break;
          }
        }

        const activeSessId =
          tData && typeof tData.activeSessionId === 'string' && tData.activeSessionId
            ? tData.activeSessionId
            : null;
        const activeSessRef =
          !anySiblingNotFree && activeSessId
            ? doc(db, 'restaurants', selectedRestaurantId, 'diningSessions', activeSessId)
            : null;
        const activeSessSnap = activeSessRef ? await tx.get(activeSessRef) : null;

        // Writes
        tx.update(seatRef, {
          status: 'free',
          currentOrderId: null,
          currentSessionId: null,
          occupiedAt: null,
          updatedAt: serverTimestamp(),
        });

        if (!anySiblingNotFree && tableRef && tData) {
          tx.update(tableRef, {
            manualState: 'active',
            activeSessionId: null,
            updatedAt: serverTimestamp(),
          });
          if (
            activeSessRef &&
            activeSessSnap?.exists() &&
            activeSessSnap.data().status === 'active'
          ) {
            tx.update(activeSessRef, {
              status: 'closed',
              closedAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        const logRef = doc(
          db,
          'restaurants',
          selectedRestaurantId,
          'auditLogs',
          generateLogId()
        );
        tx.set(logRef, {
          restaurantId: selectedRestaurantId,
          orderId: `seat-${seatId}`.slice(0, 128),
          orderNumber: (seatLabel.length >= 2 ? seatLabel : `Seat ${sData.seatNumber ?? 1}`).slice(0, 32),
          actorUid: currentUser.uid,
          actorRole: isOwner ? (isAdmin ? 'admin' : 'owner') : 'kitchen',
          action: 'seat_cleaned_free',
          amount: 0,
          previousPaymentStatus: 'verified',
          newPaymentStatus: 'verified',
          previousKitchenStatus: 'served',
          newKitchenStatus: 'served',
          note: `${seatLabel} cleaning completed and marked Free.${
            !anySiblingNotFree ? ' Table is now Free for new guests.' : ''
          }`,
          createdAt: serverTimestamp(),
        });
      });
    } catch (err) {
      if (
        err instanceof Error &&
        !err.message.includes('Missing or insufficient permissions')
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const markTableCleaning = async (tableId: string) => {
    if (!selectedRestaurantId || (!isOwner && !isKitchen)) return;
    const table = tables.find((t) => t.id === tableId);
    if (!table) return;
    const tableSeats = seats.filter((s) => s.tableId === tableId);

    const batch = writeBatch(db);
    for (const s of tableSeats) {
      batch.update(doc(db, 'restaurants', selectedRestaurantId, 'seats', s.id), {
        status: 'cleaning',
        currentOrderId: null,
        currentSessionId: null,
        occupiedAt: null,
        updatedAt: serverTimestamp(),
      });
    }

    const sessionIdsToClose = new Set<string>();
    if (table.activeSessionId) sessionIdsToClose.add(table.activeSessionId);
    for (const ds of diningSessions) {
      if (ds.tableId === tableId && ds.status === 'active') {
        sessionIdsToClose.add(ds.id);
      }
    }

    for (const sId of sessionIdsToClose) {
      batch.update(doc(db, 'restaurants', selectedRestaurantId, 'diningSessions', sId), {
        status: 'closed',
        closedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, 'restaurants', selectedRestaurantId, 'tables', tableId), {
      manualState: 'cleaning',
      activeSessionId: null,
      updatedAt: serverTimestamp(),
    });

    const path = `restaurants/${selectedRestaurantId}/tables/${tableId}`;
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const markTableFree = async (tableId: string) => {
    if (!selectedRestaurantId || (!isOwner && !isKitchen)) return;
    const tableSeats = seats.filter((s) => s.tableId === tableId);
    const guard = canMarkTableFree(tableSeats);
    if (!guard.allowed) {
      throw new Error(guard.reason ?? 'Table cannot become Free while any seat is busy or cleaning.');
    }

    const path = `restaurants/${selectedRestaurantId}/tables/${tableId}`;
    try {
      await updateDoc(doc(db, 'restaurants', selectedRestaurantId, 'tables', tableId), {
        manualState: 'active',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const markTableReserved = async (tableId: string) => {
    if (!selectedRestaurantId || (!isOwner && !isKitchen)) return;
    const tableSeats = seats.filter((s) => s.tableId === tableId);
    if (tableSeats.some((s) => s.status === 'occupied')) {
      throw new Error('Cannot mark an occupied table as reserved.');
    }
    const path = `restaurants/${selectedRestaurantId}/tables/${tableId}`;
    try {
      await updateDoc(doc(db, 'restaurants', selectedRestaurantId, 'tables', tableId), {
        manualState: 'reserved',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const updateSessionSplit = async (
    sessionId: string,
    splitMode: SplitMode,
    splitCount: number
  ) => {
    if (!selectedRestaurantId || (!isOwner && !isKitchen)) return;
    const path = `restaurants/${selectedRestaurantId}/diningSessions/${sessionId}`;
    try {
      await updateDoc(doc(db, 'restaurants', selectedRestaurantId, 'diningSessions', sessionId), {
        splitMode,
        splitCount: Math.min(20, Math.max(1, Math.round(splitCount))),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const logStaffActivity = async (
    action: StaffActivityAction,
    detail: string,
    target?: { uid?: string; name?: string }
  ) => {
    if (!selectedRestaurantId || !currentUser?.emailVerified) return;
    try {
      const logId = `act-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
      const actorRole: StaffActivityLog['actorRole'] = isAdmin
        ? 'admin'
        : isOwner
        ? 'owner'
        : currentStaffRole ?? 'customer';
      await setDoc(doc(db, 'restaurants', selectedRestaurantId, 'staffActivityLogs', logId), {
        id: logId,
        restaurantId: selectedRestaurantId,
        actorUid: currentUser.uid,
        actorEmail: (currentUser.email || '').slice(0, 200),
        actorName: (currentUser.displayName || currentUser.email || 'User').slice(0, 120),
        actorRole,
        ...(target?.uid ? { targetUid: target.uid.slice(0, 128) } : {}),
        ...(target?.name ? { targetName: target.name.slice(0, 120) } : {}),
        action,
        detail: detail.slice(0, 400),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Never crash primary flow if audit append is blocked
    }
  };

  const upsertStaffMember = async (
    uid: string,
    email: string,
    displayName: string,
    role: StaffRole,
    options?: { phone?: string; isActive?: boolean; permissions?: StaffPermissions }
  ) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) return;
    const cleanUid = uid.trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
      throw new Error('Firebase Auth UID contains invalid characters.');
    }
    const cleanName = (displayName.trim() || email.trim() || 'Staff Member').slice(0, 120);
    const cleanEmail = email.trim().slice(0, 200);
    const cleanPhone = (options?.phone ?? '').trim().slice(0, 30);
    const nextActive = options?.isActive !== undefined ? options.isActive : true;
    const nextPerms = options?.permissions
      ? normalizeStaffPermissions(options.permissions, role)
      : getSuggestedRolePermissions(role);

    const path = `restaurants/${selectedRestaurantId}/staff/${cleanUid}`;
    const ref = doc(db, 'restaurants', selectedRestaurantId, 'staff', cleanUid);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          uid: cleanUid,
          restaurantId: selectedRestaurantId,
          email: cleanEmail,
          displayName: cleanName,
          ...(cleanPhone ? { phone: cleanPhone } : {}),
          role,
          isActive: nextActive,
          permissions: nextPerms,
          addedByUid: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logStaffActivity('staff_created', `Added ${cleanName} as ${role} (active: ${nextActive ? 'yes' : 'no'}).`, {
          uid: cleanUid,
          name: cleanName,
        });
      } else {
        await updateDoc(ref, {
          restaurantId: selectedRestaurantId,
          email: cleanEmail,
          displayName: cleanName,
          ...(cleanPhone ? { phone: cleanPhone } : {}),
          role,
          isActive: nextActive,
          permissions: nextPerms,
          addedByUid: currentUser.uid,
          updatedAt: serverTimestamp(),
        });
        await logStaffActivity('staff_role_changed', `Updated ${cleanName} role to ${role} (active: ${nextActive ? 'yes' : 'no'}).`, {
          uid: cleanUid,
          name: cleanName,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const toggleStaffActive = async (uid: string, nextActive: boolean) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) return;
    const target = staffMembers.find((s) => s.uid === uid);
    const path = `restaurants/${selectedRestaurantId}/staff/${uid}`;
    try {
      await updateDoc(doc(db, 'restaurants', selectedRestaurantId, 'staff', uid), {
        isActive: nextActive,
        addedByUid: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
      await logStaffActivity(
        nextActive ? 'staff_activated' : 'staff_deactivated',
        `${nextActive ? 'Activated' : 'Deactivated'} staff account ${target?.displayName || uid}.`,
        { uid, name: target?.displayName }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const updateStaffPermissions = async (uid: string, permissions: StaffPermissions) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) return;
    const target = staffMembers.find((s) => s.uid === uid);
    const role = target?.role ?? 'kitchen';
    const normalized = normalizeStaffPermissions(permissions, role);
    const path = `restaurants/${selectedRestaurantId}/staff/${uid}`;
    try {
      await updateDoc(doc(db, 'restaurants', selectedRestaurantId, 'staff', uid), {
        permissions: normalized,
        addedByUid: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
      const grantedKeys = Object.entries(normalized)
        .filter(([, v]) => v)
        .map(([k]) => k)
        .join(', ');
      await logStaffActivity(
        'staff_permissions_updated',
        `Updated permissions for ${target?.displayName || uid}: ${grantedKeys || 'none (default deny)'}.`,
        { uid, name: target?.displayName }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const removeStaffMember = async (uid: string) => {
    if (!selectedRestaurantId || !isOwner) return;
    const target = staffMembers.find((s) => s.uid === uid);
    const path = `restaurants/${selectedRestaurantId}/staff/${uid}`;
    try {
      await deleteDoc(doc(db, 'restaurants', selectedRestaurantId, 'staff', uid));
      await logStaffActivity('staff_deactivated', `Removed staff account ${target?.displayName || uid}.`, {
        uid,
        name: target?.displayName,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const saveOwnerPrivateSettings = async (patch: Partial<OwnerPrivateSettings>) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) {
      throw new Error('Only the restaurant owner can edit private bank and personal settings.');
    }
    const path = `restaurants/${selectedRestaurantId}/ownerPrivate/settings`;
    try {
      await setDoc(
        doc(db, 'restaurants', selectedRestaurantId, 'ownerPrivate', 'settings'),
        {
          restaurantId: selectedRestaurantId,
          ownerLegalName: (patch.ownerLegalName ?? ownerPrivateSettings?.ownerLegalName ?? '').trim().slice(0, 120),
          ownerPersonalPhone: (patch.ownerPersonalPhone ?? ownerPrivateSettings?.ownerPersonalPhone ?? '').trim().slice(0, 30),
          ownerPersonalEmail: (patch.ownerPersonalEmail ?? ownerPrivateSettings?.ownerPersonalEmail ?? '').trim().slice(0, 200),
          bankName: (patch.bankName ?? ownerPrivateSettings?.bankName ?? '').trim().slice(0, 120),
          bankAccountNumber: (patch.bankAccountNumber ?? ownerPrivateSettings?.bankAccountNumber ?? '').trim().slice(0, 60),
          bankIfsc: (patch.bankIfsc ?? ownerPrivateSettings?.bankIfsc ?? '').trim().toUpperCase().slice(0, 30),
          accountHolderName: (patch.accountHolderName ?? ownerPrivateSettings?.accountHolderName ?? '').trim().slice(0, 120),
          payoutNotes: (patch.payoutNotes ?? ownerPrivateSettings?.payoutNotes ?? '').trim().slice(0, 500),
          confidentialNotes: (patch.confidentialNotes ?? ownerPrivateSettings?.confidentialNotes ?? '').trim().slice(0, 1000),
          updatedByUid: currentUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await logStaffActivity('owner_private_updated', 'Updated owner-only bank/personal private settings.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const saveStaffPrivateRecord = async (staffUid: string, patch: Partial<StaffPrivateRecord>) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) {
      throw new Error('Only the restaurant owner can edit confidential employee HR records.');
    }
    const path = `restaurants/${selectedRestaurantId}/staffPrivate/${staffUid}`;
    const existing = staffPrivateRecords.find((r) => r.uid === staffUid);
    try {
      await setDoc(
        doc(db, 'restaurants', selectedRestaurantId, 'staffPrivate', staffUid),
        {
          uid: staffUid,
          restaurantId: selectedRestaurantId,
          employeeCode: (patch.employeeCode ?? existing?.employeeCode ?? '').trim().slice(0, 40),
          monthlySalary:
            patch.monthlySalary !== undefined && Number.isFinite(Number(patch.monthlySalary))
              ? Math.max(0, Number(patch.monthlySalary))
              : existing?.monthlySalary ?? 0,
          payoutAccountMasked: (patch.payoutAccountMasked ?? existing?.payoutAccountMasked ?? '').trim().slice(0, 80),
          emergencyContact: (patch.emergencyContact ?? existing?.emergencyContact ?? '').trim().slice(0, 120),
          hrNotes: (patch.hrNotes ?? existing?.hrNotes ?? '').trim().slice(0, 600),
          updatedByUid: currentUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await logStaffActivity('staff_private_updated', `Updated confidential HR record for employee ${staffUid}.`, {
        uid: staffUid,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const addMenuItem = async (
    item: Omit<MenuItem, 'id' | 'stockStatus' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!selectedRestaurantId || !currentUser) return;
    const itemId = `item-${Date.now()}`;
    const path = `restaurants/${selectedRestaurantId}/menuItems/${itemId}`;

    const cleanVariants =
      item.hasVariants && item.variants && item.variants.length > 0
        ? item.variants.map((v) => ({
            id: v.id || slugifyId(v.label),
            label: v.label.trim().slice(0, 40),
            price: Math.max(1, Number(v.price) || 1),
            stockQty: Math.max(0, Math.round(Number(v.stockQty) || 0)),
          }))
        : undefined;

    const cleanToppings =
      item.toppings && item.toppings.length > 0
        ? item.toppings.map((t) => ({
            id: t.id || slugifyId(t.name),
            name: t.name.trim().slice(0, 60),
            price: Math.max(0, Number(t.price) || 0),
            isVeg: Boolean(t.isVeg),
          }))
        : undefined;

    const effectiveStockQty = cleanVariants
      ? cleanVariants.reduce((sum, v) => sum + v.stockQty, 0)
      : Math.max(0, Number(item.stockQty) || 0);
    const threshold = Math.max(0, Number(item.lowStockThreshold) || 4);
    const stockStatus = deriveStockStatus(effectiveStockQty, threshold);

    const regularPrice = Math.max(1, Number(item.regularPrice ?? item.price) || 100);
    const discountPrice =
      typeof item.discountPrice === 'number' &&
      item.discountPrice > 0 &&
      item.discountPrice < regularPrice
        ? item.discountPrice
        : undefined;
    const effectivePrice = cleanVariants
      ? Math.min(...cleanVariants.map((v) => v.price))
      : discountPrice ?? regularPrice;

    const payload: Record<string, unknown> = {
      name: item.name.trim().slice(0, 120),
      category: (item.category.trim() || 'Specials').slice(0, 60),
      description: item.description.trim().slice(0, 400),
      price: effectivePrice,
      regularPrice,
      prepTimeMinutes: Math.min(180, Math.max(1, Number(item.prepTimeMinutes) || 5)),
      dietary: item.dietary,
      isAvailable: item.isAvailable ?? true,
      stockQty: effectiveStockQty,
      lowStockThreshold: threshold,
      stockStatus,
      visualVariant: item.visualVariant ?? 'plate',
      isPopular: Boolean(item.isPopular),
      isBestseller: Boolean(item.isBestseller),
      hasVariants: Boolean(cleanVariants && cleanVariants.length > 0),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (item.categoryId) payload.categoryId = item.categoryId;
    if (discountPrice) payload.discountPrice = discountPrice;
    if (item.imageUrl && item.imageUrl.trim()) {
      payload.imageUrl = item.imageUrl.trim().slice(0, 500);
    }
    if (cleanVariants) payload.variants = cleanVariants;
    if (cleanToppings) payload.toppings = cleanToppings;
    if (typeof item.sortOrder === 'number') payload.sortOrder = item.sortOrder;

    const batch = writeBatch(db);
    batch.set(doc(db, 'restaurants', selectedRestaurantId, 'menuItems', itemId), payload);
    batch.set(
      doc(
        db,
        'restaurants',
        selectedRestaurantId,
        'stockMovements',
        `stk-${Date.now()}-${Math.floor(Math.random() * 1000)}`
      ),
      {
        restaurantId: selectedRestaurantId,
        menuItemId: itemId,
        menuItemName: item.name.trim().slice(0, 120),
        actorUid: currentUser.uid,
        actorName: (currentUser.displayName || currentUser.email || 'Owner').slice(0, 120),
        actorRole: isAdmin ? 'admin' : 'owner',
        reason: 'initial_stock',
        previousQty: 0,
        changeQty: effectiveStockQty,
        newQty: effectiveStockQty,
        note: `Initial stock set when creating "${item.name.trim()}"`,
        createdAt: serverTimestamp(),
      }
    );

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const updateMenuItem = async (id: string, patch: Partial<MenuItem>) => {
    if (!selectedRestaurantId || !currentUser) return;
    const existing = menuItems.find((m) => m.id === id);
    if (!existing) return;

    const merged = { ...existing, ...patch };
    const cleanVariants =
      merged.hasVariants && merged.variants && merged.variants.length > 0
        ? merged.variants.map((v) => ({
            id: v.id || slugifyId(v.label),
            label: v.label.trim().slice(0, 40),
            price: Math.max(1, Number(v.price) || 1),
            stockQty: Math.max(0, Math.round(Number(v.stockQty) || 0)),
          }))
        : undefined;

    const cleanToppings =
      merged.toppings && merged.toppings.length > 0
        ? merged.toppings.map((t) => ({
            id: t.id || slugifyId(t.name),
            name: t.name.trim().slice(0, 60),
            price: Math.max(0, Number(t.price) || 0),
            isVeg: Boolean(t.isVeg),
          }))
        : [];

    const effectiveStockQty = cleanVariants
      ? cleanVariants.reduce((sum, v) => sum + v.stockQty, 0)
      : Math.max(0, Number(merged.stockQty) || 0);
    const nextStatus =
      patch.stockStatus ?? deriveStockStatus(effectiveStockQty, merged.lowStockThreshold);

    const regularPrice = Math.max(1, Number(merged.regularPrice ?? merged.price) || 1);
    const discountPrice =
      typeof merged.discountPrice === 'number' &&
      merged.discountPrice > 0 &&
      merged.discountPrice < regularPrice
        ? merged.discountPrice
        : undefined;
    const effectivePrice = cleanVariants
      ? Math.min(...cleanVariants.map((v) => v.price))
      : discountPrice ?? regularPrice;

    const path = `restaurants/${selectedRestaurantId}/menuItems/${id}`;
    const payload: Record<string, unknown> = {
      name: merged.name.trim().slice(0, 120),
      category: merged.category.trim().slice(0, 60),
      description: merged.description.trim().slice(0, 400),
      price: effectivePrice,
      regularPrice,
      discountPrice: discountPrice ?? deleteField(),
      prepTimeMinutes: Math.min(180, Math.max(1, Number(merged.prepTimeMinutes) || 1)),
      dietary: merged.dietary,
      isAvailable: merged.isAvailable !== false,
      stockQty: effectiveStockQty,
      lowStockThreshold: Math.max(0, Number(merged.lowStockThreshold) || 0),
      stockStatus: nextStatus,
      isPopular: Boolean(merged.isPopular),
      isBestseller: Boolean(merged.isBestseller),
      hasVariants: Boolean(cleanVariants && cleanVariants.length > 0),
      variants: cleanVariants ?? [],
      toppings: cleanToppings,
      updatedAt: serverTimestamp(),
    };
    if (merged.categoryId) payload.categoryId = merged.categoryId;
    if (merged.imageUrl && merged.imageUrl.trim()) {
      payload.imageUrl = merged.imageUrl.trim().slice(0, 500);
    }

    const batch = writeBatch(db);
    batch.update(doc(db, 'restaurants', selectedRestaurantId, 'menuItems', id), payload);

    if (effectiveStockQty !== existing.stockQty) {
      const diff = effectiveStockQty - existing.stockQty;
      batch.set(
        doc(
          db,
          'restaurants',
          selectedRestaurantId,
          'stockMovements',
          `stk-${Date.now()}-${Math.floor(Math.random() * 1000)}`
        ),
        {
          restaurantId: selectedRestaurantId,
          menuItemId: id,
          menuItemName: merged.name.trim().slice(0, 120),
          actorUid: currentUser.uid,
          actorName: (currentUser.displayName || currentUser.email || 'Owner').slice(0, 120),
          actorRole: isAdmin ? 'admin' : 'owner',
          reason: diff > 0 ? 'restock' : 'manual_adjustment',
          previousQty: existing.stockQty,
          changeQty: diff,
          newQty: effectiveStockQty,
          note: 'Dish settings & stock updated by owner',
          createdAt: serverTimestamp(),
        }
      );
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const deleteMenuItem = async (id: string) => {
    if (!selectedRestaurantId) return;
    const path = `restaurants/${selectedRestaurantId}/menuItems/${id}`;
    try {
      await deleteDoc(doc(db, 'restaurants', selectedRestaurantId, 'menuItems', id));
      setCart((prev) => prev.filter((c) => c.menuItemId !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const updateItemStock = async (
    id: string,
    nextQty: number,
    explicitStatus?: StockStatus,
    note?: string
  ) => {
    if (!selectedRestaurantId || !currentUser) return;
    const item = menuItems.find((m) => m.id === id);
    if (!item) return;

    const computed = computeFoodStockUpdate({
      currentQty: item.stockQty,
      lowStockThreshold: item.lowStockThreshold,
      nextQty,
      explicitStatus,
    });
    const qty = computed.newQty;
    const status = computed.stockStatus;

    const diff = qty - item.stockQty;
    const reason: StockMovementReason =
      qty === 0
        ? 'marked_out_of_stock'
        : diff > 0
        ? 'restock'
        : 'manual_adjustment';

    const path = `restaurants/${selectedRestaurantId}/menuItems/${id}`;
    const docId = buildRestaurantFoodDocId(selectedRestaurantId, id);
    const batch = writeBatch(db);
    batch.update(doc(db, 'restaurants', selectedRestaurantId, 'menuItems', id), {
      stockQty: qty,
      stockStatus: status,
      isAvailable: computed.isAvailable,
      updatedAt: serverTimestamp(),
    });
    if (restaurantFoodItems.some((r) => r.id === docId)) {
      batch.update(doc(db, 'restaurantMenuItems', docId), {
        stockQty: qty,
        stockStatus: status,
        isAvailable: computed.isAvailable,
        updatedAt: serverTimestamp(),
      });
    }
    if (restaurantFoodStock.some((s) => s.id === docId)) {
      batch.update(doc(db, 'restaurantStock', docId), {
        stockQty: qty,
        stockStatus: status,
        isAvailable: computed.isAvailable,
        lastUpdatedByUid: currentUser.uid,
        lastUpdatedByName: (currentUser.displayName || currentUser.email || 'Staff').slice(0, 120),
        lastUpdatedByRole: isAdmin ? 'admin' : isOwner ? 'owner' : 'kitchen',
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(
      doc(
        db,
        'restaurants',
        selectedRestaurantId,
        'stockMovements',
        `stk-${Date.now()}-${Math.floor(Math.random() * 1000)}`
      ),
      {
        restaurantId: selectedRestaurantId,
        menuItemId: id,
        menuItemName: item.name,
        actorUid: currentUser.uid,
        actorName: (currentUser.displayName || currentUser.email || 'Staff').slice(0, 120),
        actorRole: isOwner ? (isAdmin ? 'admin' : 'owner') : 'kitchen',
        reason,
        previousQty: item.stockQty,
        changeQty: diff,
        newQty: qty,
        note: note?.trim() || `Stock updated to ${qty} (${status.replace('_', ' ')})`,
        createdAt: serverTimestamp(),
      }
    );

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const updateItemAvailability = async (id: string, isAvailable: boolean) => {
    if (!selectedRestaurantId || (!isOwner && !isKitchen)) return;
    const path = `restaurants/${selectedRestaurantId}/menuItems/${id}`;
    try {
      await updateDoc(doc(db, 'restaurants', selectedRestaurantId, 'menuItems', id), {
        isAvailable,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const addToCart = (
    menuItemId: string,
    options?: {
      variantId?: string;
      variantLabel?: string;
      toppingIds?: string[];
      toppingNames?: string[];
      unitPrice?: number;
      regularUnitPrice?: number;
      notes?: string;
    }
  ) => {
    setCart((prev) => {
      const target = menuItems.find((m) => m.id === menuItemId);
      if (
        !target ||
        target.isAvailable === false ||
        target.stockStatus === 'out_of_stock' ||
        target.stockQty <= 0
      ) {
        return prev;
      }

      const variant = options?.variantId
        ? target.variants?.find((v) => v.id === options.variantId)
        : undefined;
      if (options?.variantId && variant && variant.stockQty <= 0) {
        return prev;
      }

      const sortedToppingIds = [...(options?.toppingIds ?? [])].sort();
      const cartKey = `${menuItemId}::${options?.variantId ?? 'base'}::${sortedToppingIds.join(
        ','
      )}`;
      const maxStock = variant ? variant.stockQty : target.stockQty;

      const existing = prev.find((c) => c.cartKey === cartKey);
      if (existing) {
        if (existing.quantity >= maxStock) return prev;
        return prev.map((c) =>
          c.cartKey === cartKey ? { ...c, quantity: c.quantity + 1 } : c
        );
      }

      return [
        ...prev,
        {
          cartKey,
          menuItemId,
          variantId: options?.variantId,
          variantLabel: options?.variantLabel ?? variant?.label,
          toppingIds: sortedToppingIds,
          toppingNames: options?.toppingNames,
          unitPrice: options?.unitPrice ?? variant?.price ?? target.price,
          regularUnitPrice:
            options?.regularUnitPrice ??
            variant?.price ??
            target.regularPrice ??
            target.price,
          quantity: 1,
          notes: options?.notes,
        },
      ];
    });
  };

  const updateCartQuantity = (cartKeyOrMenuItemId: string, quantity: number) => {
    setCart((prev) => {
      if (quantity <= 0) {
        return prev.filter(
          (c) =>
            c.cartKey !== cartKeyOrMenuItemId && c.menuItemId !== cartKeyOrMenuItemId
        );
      }
      return prev.map((c) => {
        if (c.cartKey !== cartKeyOrMenuItemId && c.menuItemId !== cartKeyOrMenuItemId) {
          return c;
        }
        if (c.sourceType === 'beverage_inventory' || c.beverageInventoryId) {
          const invId = c.beverageInventoryId || c.menuItemId;
          const bev = beverageInventory.find((b) => b.id === invId);
          const maxAllowed = bev && bev.isActive && bev.isAvailable ? bev.stockQty : 0;
          if (maxAllowed <= 0) return c;
          const clampedQty = Math.min(quantity, maxAllowed);
          return { ...c, quantity: clampedQty };
        }
        const target = menuItems.find((m) => m.id === c.menuItemId);
        const variant = c.variantId
          ? target?.variants?.find((v) => v.id === c.variantId)
          : undefined;
        const maxAllowed = variant ? variant.stockQty : target ? target.stockQty : quantity;
        const clampedQty = Math.min(quantity, Math.max(1, maxAllowed));
        return { ...c, quantity: clampedQty };
      });
    });
  };

  const addBeverageToCart = (inventoryItem: RestaurantBeverageInventoryItem) => {
    if (
      !inventoryItem.isActive ||
      !inventoryItem.isAvailable ||
      inventoryItem.stockStatus === 'out_of_stock' ||
      inventoryItem.stockQty <= 0
    ) {
      return;
    }

    const cartKey = `bev::${inventoryItem.id}`;
    setCart((prev) => {
      const existing = prev.find((c) => c.cartKey === cartKey);
      if (existing) {
        if (existing.quantity >= inventoryItem.stockQty) return prev;
        return prev.map((c) =>
          c.cartKey === cartKey ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [
        ...prev,
        {
          cartKey,
          menuItemId: inventoryItem.id,
          sourceType: 'beverage_inventory',
          beverageInventoryId: inventoryItem.id,
          brandName: inventoryItem.brandName,
          packSize: inventoryItem.packSize,
          logoUrl: inventoryItem.logoUrl,
          variantId: inventoryItem.variantId,
          variantLabel: `${inventoryItem.packSize} · ${inventoryItem.containerType}`,
          unitPrice: inventoryItem.sellingPrice,
          regularUnitPrice: inventoryItem.sellingPrice,
          quantity: 1,
        },
      ];
    });
  };

  const activateBeverageVariants = async (
    entries: Array<{
      variant: BeverageVariant;
      sellingPrice: number;
      stockQty: number;
      lowStockThreshold: number;
      isAvailable: boolean;
    }>
  ): Promise<{ activatedCount: number }> => {
    if (!selectedRestaurantId || !currentUser || !isOwner) {
      throw new Error('Only authorized restaurant owners can add beverages to the restaurant menu.');
    }
    if (entries.length === 0) return { activatedCount: 0 };

    let activatedCount = 0;
    const actorName = (currentUser.displayName || currentUser.email || 'Owner').slice(0, 120);
    const actorRole = isAdmin ? 'admin' : 'owner';

    for (const entry of entries) {
      const sellingPrice = Math.round(Number(entry.sellingPrice) * 100) / 100;
      if (!Number.isFinite(sellingPrice) || sellingPrice <= 0 || sellingPrice > 100000) {
        throw new Error(
          `Enter a valid selling price (₹1 – ₹1,00,000) for ${entry.variant.brandName} ${entry.variant.packSize}.`
        );
      }
      const stockQty = Math.max(0, Math.min(100000, Math.round(Number(entry.stockQty) || 0)));
      const lowStockThreshold = Math.max(
        0,
        Math.min(10000, Math.round(Number(entry.lowStockThreshold) || 0))
      );
      const isAvailable = stockQty > 0 ? Boolean(entry.isAvailable) : false;
      const stockStatus = deriveBeverageStockStatus(stockQty, lowStockThreshold, !isAvailable);

      const inventoryId = buildRestaurantInventoryDocId(selectedRestaurantId, entry.variant.id);
      const invRef = doc(db, 'restaurantBeverageInventory', inventoryId);
      const existingSnap = await getDoc(invRef);

      await runTransaction(db, async (tx) => {
        const snap = await tx.get(invRef);
        const histId = `bhist-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
        const histRef = doc(db, 'beverageStockHistory', histId);

        if (snap.exists()) {
          const prevData = snap.data();
          const previousQty = Number(prevData.stockQty ?? 0);
          tx.update(invRef, {
            sellingPrice,
            stockQty,
            lowStockThreshold,
            stockStatus,
            isAvailable,
            isActive: true,
            updatedAt: serverTimestamp(),
          });
          tx.set(histRef, {
            id: histId,
            restaurantId: selectedRestaurantId,
            inventoryId,
            variantId: entry.variant.id,
            brandName: entry.variant.brandName.slice(0, 100),
            productName: entry.variant.productName.slice(0, 140),
            packSize: entry.variant.packSize.slice(0, 40),
            previousQty,
            newQty: stockQty,
            changeQty: stockQty - previousQty,
            changedByUid: currentUser.uid,
            changedByName: actorName,
            changedByRole: actorRole,
            reason: 'initial_activation',
            note: `Re-activated from Smart Drinks Catalogue at ₹${sellingPrice} (${stockQty} units).`,
            createdAt: serverTimestamp(),
          });
        } else {
          tx.set(invRef, {
            id: inventoryId,
            restaurantId: selectedRestaurantId,
            brandId: entry.variant.brandId,
            productId: entry.variant.productId,
            variantId: entry.variant.id,
            brandName: entry.variant.brandName.slice(0, 100),
            productName: entry.variant.productName.slice(0, 140),
            category: entry.variant.category,
            packSize: entry.variant.packSize.slice(0, 40),
            containerType: entry.variant.containerType,
            barcodeGtin: (entry.variant.barcodeGtin || '').slice(0, 32),
            description: (entry.variant.description || '').slice(0, 400),
            logoUrl: isSafeApprovedLogoUrl(entry.variant.logoUrl)
              ? entry.variant.logoUrl
              : '',
            logoStatus: entry.variant.logoStatus,
            productImageUrl: (
              entry.variant.productImageUrl ||
              CATEGORY_DEFAULT_PHOTO[entry.variant.category] ||
              ''
            ).slice(0, 500),
            sellingPrice,
            stockQty,
            lowStockThreshold,
            stockStatus,
            isAvailable,
            isActive: true,
            approvalStatus: entry.variant.approvalStatus,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          tx.set(histRef, {
            id: histId,
            restaurantId: selectedRestaurantId,
            inventoryId,
            variantId: entry.variant.id,
            brandName: entry.variant.brandName.slice(0, 100),
            productName: entry.variant.productName.slice(0, 140),
            packSize: entry.variant.packSize.slice(0, 40),
            previousQty: 0,
            newQty: stockQty,
            changeQty: stockQty,
            changedByUid: currentUser.uid,
            changedByName: actorName,
            changedByRole: actorRole,
            reason: 'initial_activation',
            note: `Activated in restaurant menu at ₹${sellingPrice} (${stockQty} units).`,
            createdAt: serverTimestamp(),
          });
        }
      });

      if (!existingSnap.exists() || existingSnap.exists()) {
        activatedCount += 1;
      }
    }

    return { activatedCount };
  };

  const updateBeverageInventoryItem = async (
    inventoryId: string,
    patch: Partial<
      Pick<
        RestaurantBeverageInventoryItem,
        | 'sellingPrice'
        | 'lowStockThreshold'
        | 'isActive'
        | 'description'
        | 'logoUrl'
        | 'logoStatus'
      >
    >
  ) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) {
      throw new Error('Only restaurant owners can modify beverage pricing or menu activation.');
    }
    const existing = beverageInventory.find((b) => b.id === inventoryId);
    if (!existing) throw new Error('Beverage SKU not found in this restaurant.');

    const updates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    let priceChanged = false;
    let nextPrice = existing.sellingPrice;

    if (typeof patch.sellingPrice === 'number') {
      nextPrice = Math.round(patch.sellingPrice * 100) / 100;
      if (!Number.isFinite(nextPrice) || nextPrice <= 0 || nextPrice > 100000) {
        throw new Error('Selling price must be between ₹1 and ₹1,00,000.');
      }
      priceChanged = nextPrice !== existing.sellingPrice;
      updates.sellingPrice = nextPrice;
    }

    const nextThreshold =
      typeof patch.lowStockThreshold === 'number'
        ? Math.max(0, Math.min(10000, Math.round(patch.lowStockThreshold)))
        : existing.lowStockThreshold;
    if (typeof patch.lowStockThreshold === 'number') {
      updates.lowStockThreshold = nextThreshold;
      updates.stockStatus = deriveBeverageStockStatus(
        existing.stockQty,
        nextThreshold,
        !existing.isAvailable
      );
    }

    if (typeof patch.isActive === 'boolean') {
      updates.isActive = patch.isActive;
    }
    if (typeof patch.description === 'string') {
      updates.description = patch.description.trim().slice(0, 400);
    }
    if (typeof patch.logoUrl === 'string') {
      if (!isSafeApprovedLogoUrl(patch.logoUrl)) {
        throw new Error('Logo URL must be HTTPS, local asset, or verified image upload.');
      }
      updates.logoUrl = patch.logoUrl.trim();
      updates.logoStatus =
        patch.logoStatus ?? (patch.logoUrl.trim() ? 'custom_uploaded' : 'brand_fallback');
    }

    const batch = writeBatch(db);
    batch.update(doc(db, 'restaurantBeverageInventory', inventoryId), updates);

    if (priceChanged) {
      const histId = `bhist-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
      batch.set(doc(db, 'beverageStockHistory', histId), {
        id: histId,
        restaurantId: selectedRestaurantId,
        inventoryId,
        variantId: existing.variantId,
        brandName: existing.brandName,
        productName: existing.productName,
        packSize: existing.packSize,
        previousQty: existing.stockQty,
        newQty: existing.stockQty,
        changeQty: 0,
        changedByUid: currentUser.uid,
        changedByName: (currentUser.displayName || currentUser.email || 'Owner').slice(0, 120),
        changedByRole: isAdmin ? 'admin' : 'owner',
        reason: 'price_updated',
        note: `Selling price updated from ₹${existing.sellingPrice} to ₹${nextPrice}.`,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `restaurantBeverageInventory/${inventoryId}`);
    }
  };

  const adjustBeverageStock = async (
    inventoryId: string,
    nextQty: number,
    reason: BeverageStockReason,
    note?: string,
    explicitAvailable?: boolean
  ) => {
    if (!selectedRestaurantId || !currentUser || (!isOwner && !isKitchen)) {
      throw new Error('Only authorized restaurant staff can update beverage stock.');
    }

    const invRef = doc(db, 'restaurantBeverageInventory', inventoryId);
    const actorName = (currentUser.displayName || currentUser.email || 'Staff').slice(0, 120);
    const actorRole = isOwner ? (isAdmin ? 'admin' : 'owner') : 'kitchen';

    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(invRef);
        if (!snap.exists()) throw new Error('Beverage inventory item not found.');
        const data = snap.data();
        if (data.restaurantId !== selectedRestaurantId) {
          throw new Error('Cross-restaurant inventory mutation blocked.');
        }

        const currentQty = Math.max(0, Number(data.stockQty ?? 0));
        const threshold = Math.max(0, Number(data.lowStockThreshold ?? 6));
        const currentAvail = data.isAvailable !== false;

        const computed = computeManualBeverageStockUpdate(
          {
            stockQty: currentQty,
            lowStockThreshold: threshold,
            isAvailable: currentAvail,
          },
          nextQty,
          explicitAvailable
        );

        const resolvedReason: BeverageStockReason =
          computed.newQty === 0
            ? 'marked_out_of_stock'
            : explicitAvailable === true && !currentAvail
            ? 'marked_available'
            : reason;

        tx.update(invRef, {
          stockQty: computed.newQty,
          stockStatus: computed.stockStatus,
          isAvailable: computed.isAvailable,
          updatedAt: serverTimestamp(),
        });

        const histId = `bhist-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
        tx.set(doc(db, 'beverageStockHistory', histId), {
          id: histId,
          restaurantId: selectedRestaurantId,
          inventoryId,
          variantId: String(data.variantId ?? ''),
          brandName: String(data.brandName ?? ''),
          productName: String(data.productName ?? ''),
          packSize: String(data.packSize ?? ''),
          previousQty: computed.previousQty,
          newQty: computed.newQty,
          changeQty: computed.newQty - computed.previousQty,
          changedByUid: currentUser.uid,
          changedByName: actorName,
          changedByRole: actorRole,
          reason: resolvedReason,
          note:
            note?.trim().slice(0, 300) ||
            `Stock updated ${computed.previousQty} → ${computed.newQty} (${computed.stockStatus.replace(
              '_',
              ' '
            )})`,
          createdAt: serverTimestamp(),
        });
      });
    } catch (err) {
      if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, `restaurantBeverageInventory/${inventoryId}`);
    }
  };

  const bulkAdjustBeverageStock = async (
    entries: Array<{
      inventoryId: string;
      nextQty: number;
      reason: BeverageStockReason;
      note?: string;
      explicitAvailable?: boolean;
    }>
  ): Promise<number> => {
    let updated = 0;
    for (const e of entries) {
      await adjustBeverageStock(
        e.inventoryId,
        e.nextQty,
        e.reason,
        e.note,
        e.explicitAvailable
      );
      updated += 1;
    }
    return updated;
  };

  const createCustomBeverageEntry = async (payload: {
    brandName: string;
    productName: string;
    category: BeverageCategory;
    packSize: string;
    containerType: BeverageContainerType;
    barcodeGtin?: string;
    description?: string;
    logoUrl?: string;
    sellingPrice?: number;
    initialStock?: number;
    lowStockThreshold?: number;
    alsoActivate?: boolean;
  }): Promise<{ variant: BeverageVariant; activated: boolean }> => {
    if (!selectedRestaurantId || !currentUser || !isOwner) {
      throw new Error('Only restaurant owners can add custom beverages.');
    }

    const brandName = payload.brandName.trim().slice(0, 100);
    const productName = payload.productName.trim().slice(0, 140);
    const packSize = payload.packSize.trim().slice(0, 40);
    const barcodeGtin = (payload.barcodeGtin || '').trim();
    const logoUrl = (payload.logoUrl || '').trim();

    if (!brandName || !productName || !packSize) {
      throw new Error('Brand name, product name, and pack size are required.');
    }
    if (barcodeGtin && !/^\d{8,14}$/.test(barcodeGtin)) {
      throw new Error('Barcode/GTIN must be 8–14 digits or left blank.');
    }
    if (!isSafeApprovedLogoUrl(logoUrl)) {
      throw new Error('Logo must be an HTTPS URL, local path, or image file under 200 KB.');
    }

    const duplicate = detectDuplicateBeverageVariant(
      mergedBeverageCatalogue.variants,
      brandName,
      productName,
      packSize,
      payload.containerType
    );
    if (duplicate) {
      throw new Error(
        `Duplicate variant detected: "${brandName} — ${productName} (${packSize} ${payload.containerType})" already exists in your catalogue.`
      );
    }

    const approvalStatus: CatalogueApprovalStatus = isAdmin ? 'verified' : 'custom_pending';
    const ownerRestId = isAdmin ? null : selectedRestaurantId;
    const normBrand = normalizeCatalogKey(brandName);
    const normProd = `${normBrand}__${normalizeCatalogKey(productName)}`;
    const packSlug = normalizeCatalogKey(`${packSize}-${payload.containerType}`);

    const existingBrand = mergedBeverageCatalogue.brands.find(
      (b) => b.normalizedName === normBrand
    );
    const brandId =
      existingBrand?.id ??
      `cbrand-${selectedRestaurantId.slice(0, 12)}-${normBrand.slice(0, 32)}-${Date.now()}`;

    const existingProd = mergedBeverageCatalogue.products.find(
      (p) => p.normalizedKey === normProd
    );
    const productId =
      existingProd?.id ??
      `cprod-${selectedRestaurantId.slice(0, 12)}-${normalizeCatalogKey(productName).slice(
        0,
        32
      )}-${Date.now()}`;

    const variantId = `cvar-${selectedRestaurantId.slice(0, 12)}-${packSlug.slice(
      0,
      24
    )}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const resolvedLogoUrl = logoUrl || existingBrand?.logoUrl || '';
    const resolvedLogoStatus: BeverageLogoStatus = logoUrl
      ? 'custom_uploaded'
      : existingBrand?.logoStatus || 'brand_fallback';
    const photoUrl =
      existingProd?.productImageUrl || CATEGORY_DEFAULT_PHOTO[payload.category] || '';
    const description = (
      payload.description?.trim() || `${brandName} ${productName} (${packSize})`
    ).slice(0, 400);

    const batch = writeBatch(db);
    if (!existingBrand) {
      batch.set(doc(db, 'beverageBrands', brandId), {
        id: brandId,
        name: brandName,
        normalizedName: normBrand,
        primaryCategory: payload.category,
        logoUrl: resolvedLogoUrl,
        logoStatus: resolvedLogoStatus,
        brandAccentHex: '#0E9F8A',
        approvalStatus,
        ownerRestaurantId: ownerRestId,
        isPopular: false,
        isActive: true,
        catalogueVersion: BEVERAGE_CATALOGUE_VERSION,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (!existingProd) {
      batch.set(doc(db, 'beverageProducts', productId), {
        id: productId,
        brandId,
        brandName,
        name: productName,
        normalizedKey: normProd,
        category: payload.category,
        description,
        dietary: 'veg',
        logoUrl: resolvedLogoUrl,
        logoStatus: resolvedLogoStatus,
        productImageUrl: photoUrl,
        approvalStatus,
        ownerRestaurantId: ownerRestId,
        isActive: true,
        catalogueVersion: BEVERAGE_CATALOGUE_VERSION,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'beverageVariants', variantId), {
      id: variantId,
      brandId,
      productId,
      brandName,
      productName,
      category: payload.category,
      packSize,
      normalizedPackKey: `${normBrand}__${normalizeCatalogKey(productName)}__${packSlug}`,
      containerType: payload.containerType,
      barcodeGtin,
      description,
      logoUrl: resolvedLogoUrl,
      logoStatus: resolvedLogoStatus,
      productImageUrl: photoUrl,
      approvalStatus,
      ownerRestaurantId: ownerRestId,
      isActive: true,
      catalogueVersion: BEVERAGE_CATALOGUE_VERSION,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    const nowMs = Date.now();
    const createdVariant: BeverageVariant = {
      id: variantId,
      brandId,
      productId,
      brandName,
      productName,
      category: payload.category,
      packSize,
      normalizedPackKey: `${normBrand}__${normalizeCatalogKey(productName)}__${packSlug}`,
      containerType: payload.containerType,
      barcodeGtin,
      description,
      logoUrl: resolvedLogoUrl,
      logoStatus: resolvedLogoStatus,
      productImageUrl: photoUrl,
      approvalStatus,
      ownerRestaurantId: ownerRestId,
      isActive: true,
      catalogueVersion: BEVERAGE_CATALOGUE_VERSION,
      createdAt: nowMs,
      updatedAt: nowMs,
    };

    let activated = false;
    if (payload.alsoActivate && payload.sellingPrice && payload.sellingPrice > 0) {
      await activateBeverageVariants([
        {
          variant: createdVariant,
          sellingPrice: payload.sellingPrice,
          stockQty: Math.max(0, Number(payload.initialStock ?? 12)),
          lowStockThreshold: Math.max(0, Number(payload.lowStockThreshold ?? 4)),
          isAvailable: (payload.initialStock ?? 12) > 0,
        },
      ]);
      activated = true;
    }

    return { variant: createdVariant, activated };
  };

  const approveCustomBeverageEntry = async (
    kind: 'brand' | 'product' | 'variant',
    docId: string
  ) => {
    if (!isAdmin) {
      throw new Error('Only platform administrators can promote custom entries to master verified catalogue.');
    }
    const coll =
      kind === 'brand'
        ? 'beverageBrands'
        : kind === 'product'
        ? 'beverageProducts'
        : 'beverageVariants';
    await updateDoc(doc(db, coll, docId), {
      approvalStatus: 'verified',
      updatedAt: serverTimestamp(),
    });
  };

  const importBeverageCatalogCsv = async (
    csvText: string
  ): Promise<{ importedCount: number; skippedDuplicates: number; errors: string[] }> => {
    if (!selectedRestaurantId || !currentUser || !isOwner) {
      throw new Error('Only restaurant owners can import beverage CSV entries.');
    }
    const parsed = parseBeverageCsvImport(csvText);
    const errors = [...parsed.errors];
    let importedCount = 0;
    let skippedDuplicates = 0;

    for (const row of parsed.validRows) {
      const dup = detectDuplicateBeverageVariant(
        mergedBeverageCatalogue.variants,
        row.brandName,
        row.productName,
        row.packSize,
        row.containerType
      );
      if (dup) {
        skippedDuplicates += 1;
        continue;
      }
      try {
        await createCustomBeverageEntry({
          brandName: row.brandName,
          productName: row.productName,
          category: row.category,
          packSize: row.packSize,
          containerType: row.containerType,
          barcodeGtin: row.barcodeGtin,
          description: row.description,
          logoUrl: row.logoUrl,
          alsoActivate: false,
        });
        importedCount += 1;
      } catch (err) {
        errors.push(
          `${row.brandName} ${row.packSize}: ${err instanceof Error ? err.message : 'Failed'}`
        );
      }
    }
    return { importedCount, skippedDuplicates, errors };
  };

  const exportBeverageCatalogCsv = (): string => {
    return exportBeverageVariantsToCsv(mergedBeverageCatalogue.variants);
  };

  const clearCart = () => setCart([]);

  const placeCustomerOrder = async (payload: PlaceOrderPayload): Promise<Order | null> => {
    if (!selectedRestaurantId || !restaurant || !currentUser || !currentUser.emailVerified) {
      return null;
    }

    const orderItems: OrderItem[] = cart
      .map((c) => {
        if (c.sourceType === 'beverage_inventory' || c.beverageInventoryId) {
          const invId = c.beverageInventoryId || c.menuItemId;
          const bev = beverageInventory.find((b) => b.id === invId);
          if (
            !bev ||
            !bev.isActive ||
            !bev.isAvailable ||
            bev.stockStatus === 'out_of_stock' ||
            bev.stockQty < c.quantity
          ) {
            return null;
          }
          const line: OrderItem = {
            menuItemId: bev.id,
            sourceType: 'beverage_inventory',
            beverageInventoryId: bev.id,
            brandName: bev.brandName,
            packSize: bev.packSize,
            logoUrl: bev.logoUrl || undefined,
            name: `${bev.productName} (${bev.packSize})`,
            price: bev.sellingPrice,
            quantity: c.quantity,
            prepTimeMinutes: 1,
            variantId: bev.variantId,
            variantLabel: `${bev.packSize} · ${bev.containerType}`,
          };
          return line;
        }

        const item = menuItems.find((m) => m.id === c.menuItemId);
        if (
          !item ||
          item.isAvailable === false ||
          item.stockStatus === 'out_of_stock' ||
          item.stockQty < c.quantity
        ) {
          return null;
        }
        const variant = c.variantId
          ? item.variants?.find((v) => v.id === c.variantId)
          : undefined;
        if (variant && variant.stockQty < c.quantity) {
          return null;
        }

        const toppingsExtra = (c.toppingIds ?? []).reduce((sum, tId) => {
          const t = item.toppings?.find((tp) => tp.id === tId);
          return sum + (t ? t.price : 0);
        }, 0);

        const baseSalePrice = variant ? variant.price : item.price;
        const baseRegularPrice = variant
          ? variant.price
          : item.regularPrice ?? item.price;
        const finalUnitPrice = c.unitPrice ?? baseSalePrice + toppingsExtra;
        const regularUnitPrice = c.regularUnitPrice ?? baseRegularPrice + toppingsExtra;
        const discountSavings = Math.max(
          0,
          (regularUnitPrice - finalUnitPrice) * c.quantity
        );

        const line: OrderItem = {
          menuItemId: item.id,
          sourceType: 'menu_item',
          name: item.name,
          price: finalUnitPrice,
          quantity: c.quantity,
          prepTimeMinutes: item.prepTimeMinutes,
        };
        if (regularUnitPrice > finalUnitPrice) line.regularPrice = regularUnitPrice;
        if (discountSavings > 0) line.discountSavings = discountSavings;
        if (c.variantId) line.variantId = c.variantId;
        if (c.variantLabel || variant?.label) {
          line.variantLabel = c.variantLabel || variant?.label;
        }
        if (c.toppingNames && c.toppingNames.length > 0) {
          line.toppingNames = c.toppingNames;
        }
        if (c.notes && c.notes.trim()) line.notes = c.notes.trim().slice(0, 120);
        return line;
      })
      .filter((x): x is OrderItem => x !== null);

    if (orderItems.length === 0) return null;

    let discoveredActiveSessionId: string | null = null;
    let resolvedTableNumber = payload.tableNumber?.trim().slice(0, 24) || 'Table';

    if (payload.orderType === 'dine_in' && payload.tableId) {
      const tableSnap = await getDoc(
        doc(db, 'restaurants', selectedRestaurantId, 'tables', payload.tableId)
      );
      if (!tableSnap.exists()) {
        throw new Error('Selected table no longer exists.');
      }
      const tData = tableSnap.data();
      if (tData.manualState === 'cleaning') {
        throw new Error('This table is currently being cleaned and cannot accept orders yet.');
      }
      if (tData.manualState === 'reserved') {
        throw new Error('This table is currently reserved.');
      }
      if (payload.qrToken && tData.qrToken !== payload.qrToken) {
        throw new Error('Invalid or expired Table QR session.');
      }

      resolvedTableNumber = String(tData.tableNumber ?? resolvedTableNumber);

      if (typeof tData.activeSessionId === 'string' && tData.activeSessionId) {
        discoveredActiveSessionId = tData.activeSessionId;
      } else {
        const activeSessQuery = await getDocs(
          query(
            collection(db, 'restaurants', selectedRestaurantId, 'diningSessions'),
            where('tableId', '==', payload.tableId),
            where('status', '==', 'active'),
            limit(1)
          )
        );
        if (!activeSessQuery.empty) {
          discoveredActiveSessionId = activeSessQuery.docs[0].id;
        }
      }

      if (payload.seatIds && payload.seatIds.length > 0) {
        for (const sId of payload.seatIds) {
          const seatSnap = await getDoc(
            doc(db, 'restaurants', selectedRestaurantId, 'seats', sId)
          );
          if (!seatSnap.exists()) {
            throw new Error('One or more selected seats do not exist.');
          }
          const sData = seatSnap.data();
          if (sData.status === 'free') continue;
          if (sData.status === 'cleaning' || sData.status === 'reserved') {
            throw new Error(
              `${String(sData.label ?? sId)} is currently ${String(sData.status)}. Please pick free seats.`
            );
          }
          if (sData.status === 'occupied') {
            const matchesSameSession =
              Boolean(discoveredActiveSessionId) &&
              sData.currentSessionId === discoveredActiveSessionId;
            const heldBySameCustomerInState =
              Boolean(sData.currentOrderId) &&
              orders.some(
                (o) =>
                  o.id === sData.currentOrderId &&
                  o.customerUid === currentUser.uid &&
                  o.paymentStatus !== 'rejected'
              );
            let heldBySameCustomerInDb = heldBySameCustomerInState;
            if (!heldBySameCustomerInDb && typeof sData.currentOrderId === 'string' && sData.currentOrderId) {
              try {
                const holderSnap = await getDoc(
                  doc(db, 'restaurants', selectedRestaurantId, 'orders', sData.currentOrderId)
                );
                if (holderSnap.exists() && holderSnap.data().customerUid === currentUser.uid) {
                  heldBySameCustomerInDb = true;
                }
              } catch {
                heldBySameCustomerInDb = false;
              }
            }
            if (!matchesSameSession || !heldBySameCustomerInDb) {
              throw new Error(
                `${String(sData.label ?? sId)} is already occupied by another guest. Please select free seats.`
              );
            }
          }
        }
      }
    }

    const { subtotal, discountAmount, discountLabel, taxAmount, totalAmount: foodTotalAmount } =
      computeOrderTotalsWithDiscounts(orderItems, restaurant.gstPercent);

    const isDeliveryOrder = payload.orderType === 'delivery' && Boolean(payload.deliveryMeta);
    const deliveryCharge = isDeliveryOrder ? Math.max(0, Number(payload.deliveryMeta?.deliveryCharge ?? 0)) : 0;
    const deliveryDiscount = isDeliveryOrder ? Math.max(0, Number(payload.deliveryMeta?.deliveryDiscount ?? 0)) : 0;
    const totalAmount = Math.round((foodTotalAmount + deliveryCharge) * 100) / 100;
    const isCodOrder = isDeliveryOrder && payload.deliveryMeta?.paymentMethod === 'cod';
    const paymentMethod: DeliveryPaymentMethod = isDeliveryOrder
      ? payload.deliveryMeta!.paymentMethod
      : 'upi_qr';

    const submittedAmount =
      payload.payLater || isCodOrder
        ? 0
        : Math.max(0, Math.round((payload.submittedAmount ?? totalAmount) * 100) / 100);
    const initialPaymentStatus: PaymentStatus =
      !payload.payLater && !isCodOrder && submittedAmount > 0 ? 'payment_submitted' : 'unpaid';
    const initialKitchenStatus: KitchenStatus = 'awaiting_payment';

    const orderSuffix = String(Date.now()).slice(-4);
    const orderNumber = `VE-${orderSuffix}`;
    const billNumber = generateUniqueBillNumber(orderNumber);
    const sessionBillNumber = generateSessionBillNumber(resolvedTableNumber);
    const orderId = `ord-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const path = `restaurants/${selectedRestaurantId}/orders/${orderId}`;

    const cleanParticipants = Array.isArray(payload.jointParticipants)
      ? payload.jointParticipants
          .map((p) => p.trim())
          .filter(Boolean)
          .slice(0, 10)
      : [];
    const isJointOrder = Boolean(payload.isJointOrder || cleanParticipants.length > 1);
    const cleanName = (
      payload.customerName.trim() ||
      currentUser.displayName ||
      'Guest'
    ).slice(0, 100);

    const resolvedSessionId =
      payload.orderType === 'dine_in' && payload.tableId
        ? discoveredActiveSessionId ?? `sess-${payload.tableId}-${Date.now()}`
        : undefined;

    const nowMs = Date.now();
    // Pre-fetch unused punchline candidates when we might create a new bill (takeaway or potential new dining session)
    const checkoutCandidates = await prepareCheckoutPunchlineCandidates(selectedRestaurantId);

    const newSummary: SessionOrderSummary = buildSessionSummaryFromOrder({
      id: orderId,
      restaurantId: selectedRestaurantId,
      orderNumber,
      billNumber,
      customerUid: currentUser.uid,
      customerName: cleanName,
      customerPhone: '',
      orderType: payload.orderType,
      seatIds: payload.seatIds?.slice(0, 20) ?? [],
      seatLabels: payload.seatLabels?.slice(0, 20) ?? [],
      isJointOrder,
      items: orderItems,
      subtotal,
      discountAmount: discountAmount > 0 ? discountAmount : 0,
      taxAmount,
      totalAmount,
      submittedAmount,
      verifiedPaidAmount: 0,
      outstandingAmount: totalAmount,
      paymentStatus: initialPaymentStatus,
      kitchenStatus: initialKitchenStatus,
      kitchenTicketIssued: false,
      status: 'awaiting_payment_verification',
      createdAt: nowMs,
      updatedAt: nowMs,
    });

    let assignedPunchlineMeta: {
      id: string;
      text: string;
      category: PunchlineCategory;
    } | null = null;

    try {
      await runTransaction(db, async (tx) => {
        // 1. ALL READS FIRST: verify live stock & availability + active session
        const dishOrderItems = orderItems.filter(
          (oi) => oi.sourceType !== 'beverage_inventory' && !oi.beverageInventoryId
        );
        const bevOrderItems = orderItems.filter(
          (oi) => oi.sourceType === 'beverage_inventory' || Boolean(oi.beverageInventoryId)
        );

        const uniqueMenuIds = Array.from(new Set(dishOrderItems.map((oi) => oi.menuItemId)));
        const liveMenuMap: Record<string, MenuItem | undefined> = {};
        for (const mId of uniqueMenuIds) {
          const mSnap = await tx.get(
            doc(db, 'restaurants', selectedRestaurantId, 'menuItems', mId)
          );
          if (mSnap.exists()) {
            const md = mSnap.data();
            liveMenuMap[mId] = {
              id: mSnap.id,
              name: String(md.name ?? ''),
              category: String(md.category ?? ''),
              description: String(md.description ?? ''),
              price: Number(md.price ?? 0),
              prepTimeMinutes: Number(md.prepTimeMinutes ?? 5),
              dietary: md.dietary === 'non_veg' ? 'non_veg' : 'veg',
              isAvailable: md.isAvailable !== false,
              stockQty: Number(md.stockQty ?? 0),
              lowStockThreshold: Number(md.lowStockThreshold ?? 4),
              stockStatus:
                md.stockStatus === 'out_of_stock' || md.stockStatus === 'low_stock'
                  ? md.stockStatus
                  : 'in_stock',
              hasVariants: Boolean(md.hasVariants),
              variants: Array.isArray(md.variants)
                ? (md.variants as MenuVariant[])
                : undefined,
              createdAt: 0,
              updatedAt: 0,
            };
          }
        }
        evaluateStockDeductionPlan(liveMenuMap, dishOrderItems, { requireAvailable: true });

        const uniqueBevIds = Array.from(
          new Set(
            bevOrderItems
              .map((oi) => oi.beverageInventoryId || oi.menuItemId)
              .filter(Boolean)
          )
        );
        const liveBevMap: Record<string, RestaurantBeverageInventoryItem | undefined> = {};
        for (const bId of uniqueBevIds) {
          const bSnap = await tx.get(doc(db, 'restaurantBeverageInventory', bId));
          if (bSnap.exists()) {
            const bd = bSnap.data();
            liveBevMap[bId] = {
              id: bSnap.id,
              restaurantId: String(bd.restaurantId ?? ''),
              brandId: String(bd.brandId ?? ''),
              productId: String(bd.productId ?? ''),
              variantId: String(bd.variantId ?? ''),
              brandName: String(bd.brandName ?? ''),
              productName: String(bd.productName ?? ''),
              category: (bd.category as BeverageCategory) || 'Cold Drinks',
              packSize: String(bd.packSize ?? ''),
              containerType: (bd.containerType as BeverageContainerType) || 'PET Bottle',
              barcodeGtin: String(bd.barcodeGtin ?? ''),
              description: String(bd.description ?? ''),
              logoUrl: String(bd.logoUrl ?? ''),
              logoStatus: (bd.logoStatus as BeverageLogoStatus) || 'brand_fallback',
              productImageUrl: String(bd.productImageUrl ?? ''),
              sellingPrice: Number(bd.sellingPrice ?? 0),
              stockQty: Number(bd.stockQty ?? 0),
              lowStockThreshold: Number(bd.lowStockThreshold ?? 6),
              stockStatus:
                bd.stockStatus === 'out_of_stock' || bd.stockStatus === 'low_stock'
                  ? bd.stockStatus
                  : 'in_stock',
              isAvailable: bd.isAvailable !== false,
              isActive: bd.isActive !== false,
              approvalStatus: (bd.approvalStatus as CatalogueApprovalStatus) || 'verified',
              createdAt: 0,
              updatedAt: 0,
            };
          }
        }
        evaluateBeverageInventoryDeductionPlan(liveBevMap, orderItems, {
          requireAvailable: true,
        });

        const orderRef = doc(db, 'restaurants', selectedRestaurantId, 'orders', orderId);
        let sessionRef: ReturnType<typeof doc> | null = null;
        let existingSessionData: Record<string, unknown> | null = null;

        if (resolvedSessionId) {
          sessionRef = doc(
            db,
            'restaurants',
            selectedRestaurantId,
            'diningSessions',
            resolvedSessionId
          );
          const sessSnap = await tx.get(sessionRef);
          if (sessSnap.exists() && sessSnap.data().status === 'active') {
            existingSessionData = sessSnap.data();
          }
        }

        // Punchline Claim Logic:
        // - If adding to an existing active table session that already has a punchline, PRESERVE IT (never change it).
        // - Otherwise (new table session or takeaway order), atomically claim 1 unused/unclaimed Hindi punchline.
        let claimWriteInfo: {
          punchlineDocRef: ReturnType<typeof doc> | null;
          claimDocRef: ReturnType<typeof doc>;
          claimHash: string;
          text: string;
          normalizedText: string;
          category: PunchlineCategory;
          targetBillNumber: string;
        } | null = null;

        if (
          existingSessionData &&
          typeof existingSessionData.punchlineText === 'string' &&
          existingSessionData.punchlineText.trim().length > 0
        ) {
          assignedPunchlineMeta = {
            id:
              typeof existingSessionData.punchlineId === 'string' &&
              existingSessionData.punchlineId
                ? existingSessionData.punchlineId
                : hashNormalizedPunchline(existingSessionData.punchlineText),
            text: existingSessionData.punchlineText,
            category:
              typeof existingSessionData.punchlineCategory === 'string'
                ? (existingSessionData.punchlineCategory as PunchlineCategory)
                : 'table',
          };
        } else {
          const targetBillNo =
            payload.orderType === 'dine_in' && payload.tableId
              ? sessionBillNumber
              : billNumber;
          let chosenCandidate: (typeof checkoutCandidates)[number] | null = null;
          let chosenClaimHash = '';

          for (const cand of checkoutCandidates.slice(0, 8)) {
            const cHash = hashNormalizedPunchline(cand.normalizedText);
            const cRef = doc(
              db,
              'restaurants',
              selectedRestaurantId,
              'punchlineClaims',
              cHash
            );
            const cSnap = await tx.get(cRef);
            if (cSnap.exists()) continue;

            if (cand.fromFirestoreDoc && cand.id) {
              const pRef = doc(
                db,
                'restaurants',
                selectedRestaurantId,
                'punchlines',
                cand.id
              );
              const pSnap = await tx.get(pRef);
              if (!pSnap.exists() || pSnap.data().status !== 'unused') continue;
            }
            chosenCandidate = cand;
            chosenClaimHash = cHash;
            break;
          }

          if (!chosenCandidate) {
            const tried = new Set(checkoutCandidates.map((c) => c.normalizedText));
            const emergencyLines = generateFallbackHindiPunchlines(3, tried);
            for (const em of emergencyLines) {
              const cHash = hashNormalizedPunchline(em.normalizedText);
              const cSnap = await tx.get(
                doc(db, 'restaurants', selectedRestaurantId, 'punchlineClaims', cHash)
              );
              if (!cSnap.exists()) {
                chosenCandidate = {
                  id: cHash,
                  text: em.text,
                  normalizedText: em.normalizedText,
                  category: em.category,
                  source: 'engine',
                  fromFirestoreDoc: false,
                };
                chosenClaimHash = cHash;
                break;
              }
            }
          }

          if (chosenCandidate && chosenClaimHash) {
            const claimDocRef = doc(
              db,
              'restaurants',
              selectedRestaurantId,
              'punchlineClaims',
              chosenClaimHash
            );
            const punchlineDocRef =
              chosenCandidate.fromFirestoreDoc && chosenCandidate.id
                ? doc(
                    db,
                    'restaurants',
                    selectedRestaurantId,
                    'punchlines',
                    chosenCandidate.id
                  )
                : null;

            assignedPunchlineMeta = {
              id: chosenCandidate.id || chosenClaimHash,
              text: chosenCandidate.text,
              category: chosenCandidate.category,
            };
            claimWriteInfo = {
              punchlineDocRef,
              claimDocRef,
              claimHash: chosenClaimHash,
              text: chosenCandidate.text,
              normalizedText: chosenCandidate.normalizedText,
              category: chosenCandidate.category,
              targetBillNumber: targetBillNo,
            };
          }
        }

        // 2. WRITES
        const firestorePayload: Record<string, unknown> = {
          restaurantId: selectedRestaurantId,
          orderNumber,
          billNumber,
          customerUid: currentUser.uid,
          customerName: cleanName,
          customerPhone: (payload.customerPhone.trim() || 'Not provided').slice(0, 30),
          orderType: payload.orderType,
          isJointOrder,
          items: orderItems,
          subtotal,
          taxAmount,
          totalAmount,
          submittedAmount,
          verifiedPaidAmount: 0,
          outstandingAmount: totalAmount,
          paymentStatus: initialPaymentStatus,
          kitchenStatus: initialKitchenStatus,
          kitchenTicketIssued: false,
          status: 'awaiting_payment_verification',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (assignedPunchlineMeta) {
          firestorePayload.punchlineId = assignedPunchlineMeta.id;
          firestorePayload.punchlineText = assignedPunchlineMeta.text;
          firestorePayload.punchlineCategory = assignedPunchlineMeta.category;
        }
        if (discountAmount > 0) {
          firestorePayload.discountAmount = discountAmount;
          if (discountLabel) firestorePayload.discountLabel = discountLabel;
        }

        if (cleanParticipants.length > 0) {
          firestorePayload.jointParticipants = cleanParticipants;
        }
        if (payload.orderType === 'dine_in') {
          if (payload.tableId) firestorePayload.tableId = payload.tableId;
          if (resolvedTableNumber) firestorePayload.tableNumber = resolvedTableNumber;
          if (resolvedSessionId) firestorePayload.sessionId = resolvedSessionId;
          if (payload.seatIds && payload.seatIds.length > 0) {
            firestorePayload.seatIds = payload.seatIds.slice(0, 20);
          }
          if (payload.seatLabels && payload.seatLabels.length > 0) {
            firestorePayload.seatLabels = payload.seatLabels.slice(0, 20);
          }
          if (payload.partySize) {
            firestorePayload.partySize = Math.min(20, Math.max(1, payload.partySize));
          }
          if (payload.qrToken) {
            firestorePayload.qrToken = payload.qrToken.slice(0, 64);
          }
        }
        if (!payload.payLater && payload.upiReferenceInput?.trim()) {
          firestorePayload.upiReferenceInput = payload.upiReferenceInput
            .trim()
            .slice(0, 40);
        }
        if (payload.kitchenNotes?.trim()) {
          firestorePayload.kitchenNotes = payload.kitchenNotes.trim().slice(0, 300);
        }
        const pickupToken =
          payload.orderType === 'takeaway' ||
          payload.deliveryMeta?.fulfillmentMode === 'self_pickup'
            ? generatePickupToken(orderNumber)
            : undefined;
        if (pickupToken) firestorePayload.pickupToken = pickupToken;
        if (isDeliveryOrder && payload.deliveryMeta) {
          firestorePayload.deliveryCharge = deliveryCharge;
          firestorePayload.deliveryDiscount = deliveryDiscount;
          firestorePayload.paymentMethod = paymentMethod;
          firestorePayload.deliveryAddress = payload.deliveryMeta.deliveryAddress.slice(0, 400);
          firestorePayload.deliveryStatus = 'order_received';
        }

        tx.set(orderRef, firestorePayload);

        if (isDeliveryOrder && payload.deliveryMeta) {
          const dm = payload.deliveryMeta;
          const delRef = doc(db, 'deliveryOrders', orderId);
          tx.set(delRef, {
            id: orderId,
            restaurantId: selectedRestaurantId,
            orderId,
            orderNumber,
            billNumber,
            customerUid: currentUser.uid,
            customerName: cleanName,
            customerPhone: (payload.customerPhone.trim() || 'Not provided').slice(0, 30),
            addressLabel: dm.addressLabel || 'Home',
            deliveryAddress: dm.deliveryAddress.slice(0, 400),
            landmark: (dm.landmark || '').slice(0, 160),
            instructions: (dm.instructions || '').slice(0, 240),
            pinCode: (dm.pinCode || '').slice(0, 16),
            destLat: dm.destLat ?? null,
            destLng: dm.destLng ?? null,
            zoneId: dm.zoneId ?? null,
            zoneName: dm.zoneName ?? null,
            fulfillmentMode: dm.fulfillmentMode,
            deliveryStatus: 'order_received',
            paymentMethod,
            paymentStatus: initialPaymentStatus,
            foodSubtotal: subtotal,
            taxAmount,
            discountAmount: discountAmount > 0 ? discountAmount : 0,
            deliveryCharge,
            deliveryDiscount,
            surgeCharge: Math.max(0, Number(dm.surgeCharge ?? 0)),
            totalAmount,
            codStatus: isCodOrder ? 'pending' : 'not_applicable',
            codCollectedAmount: 0,
            codShortAmount: 0,
            pickupToken: pickupToken ?? null,
            etaMinutes: Math.max(10, Number(dm.etaMinutes || 35)),
            estimatedDeliveryAt: nowMs + Math.max(10, Number(dm.etaMinutes || 35)) * 60000,
            statusHistory: [
              {
                status: 'order_received',
                actorUid: currentUser.uid,
                actorRole: 'customer',
                note: isCodOrder ? 'COD delivery order placed' : 'Delivery order placed',
                timestamp: nowMs,
              },
            ],
            resolutionAction: 'none',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (sessionRef && payload.tableId) {
          if (existingSessionData) {
            const existingSummaries = Array.isArray(existingSessionData.orderSummaries)
              ? (existingSessionData.orderSummaries as SessionOrderSummary[])
              : [];
            const prevVerifiedPaidTotal = Number(
              existingSessionData.verifiedPaidTotal ?? 0
            );
            const nextConsolidatedTotal =
              Number(existingSessionData.consolidatedTotal ?? 0) + totalAmount;
            const nextOutstandingTotal = Math.max(
              0,
              nextConsolidatedTotal - prevVerifiedPaidTotal
            );
            const nextBillStatus =
              prevVerifiedPaidTotal === 0 ? 'unpaid' : 'partially_paid';

            const sessionUpdatePayload: Record<string, unknown> = {
              subtotal: Number(existingSessionData.subtotal ?? 0) + subtotal,
              discountAmount:
                Number(existingSessionData.discountAmount ?? 0) +
                (discountAmount > 0 ? discountAmount : 0),
              taxAmount: Number(existingSessionData.taxAmount ?? 0) + taxAmount,
              consolidatedTotal: nextConsolidatedTotal,
              outstandingTotal: nextOutstandingTotal,
              billPaymentStatus: nextBillStatus,
              orderCount:
                Number(existingSessionData.orderCount ?? existingSummaries.length) + 1,
              lastOrderId: orderId,
              orderSummaries: [...existingSummaries, newSummary].slice(-40),
              updatedAt: serverTimestamp(),
            };
            if (!existingSessionData.billNumber) {
              sessionUpdatePayload.billNumber = sessionBillNumber;
            }
            if (!existingSessionData.punchlineText && assignedPunchlineMeta) {
              sessionUpdatePayload.punchlineId = assignedPunchlineMeta.id;
              sessionUpdatePayload.punchlineText = assignedPunchlineMeta.text;
              sessionUpdatePayload.punchlineCategory = assignedPunchlineMeta.category;
            }
            tx.update(sessionRef, sessionUpdatePayload);
          } else {
            const newSessionDoc: Record<string, unknown> = {
              restaurantId: selectedRestaurantId,
              tableId: payload.tableId,
              tableNumber: resolvedTableNumber,
              billNumber: sessionBillNumber,
              status: 'active',
              splitMode: 'consolidated',
              splitCount: Math.max(1, payload.partySize ?? 1),
              subtotal,
              discountAmount: discountAmount > 0 ? discountAmount : 0,
              taxAmount,
              consolidatedTotal: totalAmount,
              verifiedPaidTotal: 0,
              outstandingTotal: totalAmount,
              billPaymentStatus: 'unpaid',
              orderCount: 1,
              verifiedOrderCount: 0,
              lastOrderId: orderId,
              orderSummaries: [newSummary],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (assignedPunchlineMeta) {
              newSessionDoc.punchlineId = assignedPunchlineMeta.id;
              newSessionDoc.punchlineText = assignedPunchlineMeta.text;
              newSessionDoc.punchlineCategory = assignedPunchlineMeta.category;
            }
            tx.set(sessionRef, newSessionDoc);
          }
        }

        if (claimWriteInfo) {
          if (claimWriteInfo.punchlineDocRef) {
            tx.update(claimWriteInfo.punchlineDocRef, {
              status: 'used',
              usedAt: serverTimestamp(),
              noRepeatUntil: nowMs + 365 * 24 * 60 * 60 * 1000,
              assignedBillNumber: claimWriteInfo.targetBillNumber,
              assignedTargetId: orderId,
              assignedByUid: currentUser.uid,
            });
          }
          tx.set(claimWriteInfo.claimDocRef, {
            restaurantId: selectedRestaurantId,
            normalizedText: claimWriteInfo.normalizedText,
            text: claimWriteInfo.text,
            category: claimWriteInfo.category,
            assignedBillNumber: claimWriteInfo.targetBillNumber,
            assignedTargetId: orderId,
            claimedByUid: currentUser.uid,
            createdAt: serverTimestamp(),
          });
        }

        const logRef = doc(
          db,
          'restaurants',
          selectedRestaurantId,
          'auditLogs',
          generateLogId()
        );
        const logPayload: Record<string, unknown> = {
          restaurantId: selectedRestaurantId,
          orderId,
          orderNumber,
          actorUid: currentUser.uid,
          actorRole: 'customer',
          action: 'order_created',
          amount: submittedAmount,
          previousPaymentStatus: 'unpaid',
          newPaymentStatus: initialPaymentStatus,
          previousKitchenStatus: 'awaiting_payment',
          newKitchenStatus: initialKitchenStatus,
          note:
            initialPaymentStatus === 'payment_submitted'
              ? `Order & instant bill (${billNumber}) placed with payment claim of ₹${submittedAmount}${
                  isJointOrder ? ' (joint group order)' : ''
                }.`
              : `Order & instant bill (${billNumber}) placed unpaid (₹${totalAmount} due before kitchen approval).`,
          createdAt: serverTimestamp(),
        };
        if (resolvedSessionId) logPayload.sessionId = resolvedSessionId;
        tx.set(logRef, logPayload);
      });

      setCart([]);
      const resolvedPunch: { id?: string; text?: string; category?: PunchlineCategory } =
        assignedPunchlineMeta ?? {};
      return {
        id: orderId,
        restaurantId: selectedRestaurantId,
        orderNumber,
        billNumber,
        punchlineId: resolvedPunch.id,
        punchlineText: resolvedPunch.text,
        punchlineCategory: resolvedPunch.category,
        customerUid: currentUser.uid,
        customerName: cleanName,
        customerPhone: (payload.customerPhone.trim() || 'Not provided').slice(0, 30),
        orderType: payload.orderType,
        tableId: payload.tableId,
        tableNumber: payload.orderType === 'dine_in' ? resolvedTableNumber : undefined,
        seatIds: payload.seatIds,
        seatLabels: payload.seatLabels,
        partySize: payload.partySize,
        sessionId: resolvedSessionId,
        isJointOrder,
        jointParticipants: cleanParticipants.length > 0 ? cleanParticipants : undefined,
        items: orderItems,
        subtotal,
        discountAmount: discountAmount > 0 ? discountAmount : undefined,
        discountLabel,
        taxAmount,
        totalAmount,
        submittedAmount,
        verifiedPaidAmount: 0,
        outstandingAmount: totalAmount,
        paymentStatus: initialPaymentStatus,
        kitchenStatus: initialKitchenStatus,
        kitchenTicketIssued: false,
        status: 'awaiting_payment_verification',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        upiReferenceInput: !payload.payLater
          ? payload.upiReferenceInput?.trim() || undefined
          : undefined,
        kitchenNotes: payload.kitchenNotes?.trim() || undefined,
        deliveryCharge: isDeliveryOrder ? deliveryCharge : undefined,
        deliveryDiscount: isDeliveryOrder ? deliveryDiscount : undefined,
        paymentMethod: isDeliveryOrder ? paymentMethod : undefined,
        deliveryAddress: isDeliveryOrder ? payload.deliveryMeta?.deliveryAddress : undefined,
        deliveryStatus: isDeliveryOrder ? 'order_received' : undefined,
      };
    } catch (err) {
      if (
        err instanceof Error &&
        !err.message.includes('Missing or insufficient permissions')
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  // Customer submits payment / UTR later (never auto-verifies!)
  const submitCustomerPayment = async (
    orderId: string,
    submittedAmount: number,
    upiReferenceInput?: string
  ) => {
    if (!selectedRestaurantId || !currentUser || !currentUser.emailVerified) return;
    const path = `restaurants/${selectedRestaurantId}/orders/${orderId}`;

    try {
      await runTransaction(db, async (tx) => {
        const orderRef = doc(db, 'restaurants', selectedRestaurantId, 'orders', orderId);
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists()) throw new Error('Order not found.');
        const mapped = mapFirestoreOrder(
          orderSnap.id,
          selectedRestaurantId,
          orderSnap.data()
        );
        if (mapped.customerUid !== currentUser.uid) {
          throw new Error('Only the customer who placed this order can submit payment.');
        }

        const { nextPaymentStatus, cleanSubmittedAmount } =
          validateCustomerPaymentSubmission(mapped, submittedAmount);

        const patch: Record<string, unknown> = {
          paymentStatus: nextPaymentStatus,
          submittedAmount: cleanSubmittedAmount,
          status: 'awaiting_payment_verification',
          updatedAt: serverTimestamp(),
        };
        if (upiReferenceInput?.trim()) {
          patch.upiReferenceInput = upiReferenceInput.trim().slice(0, 40);
        }

        tx.update(orderRef, patch);

        const logRef = doc(
          db,
          'restaurants',
          selectedRestaurantId,
          'auditLogs',
          generateLogId()
        );
        const logPayload: Record<string, unknown> = {
          restaurantId: selectedRestaurantId,
          orderId,
          orderNumber: mapped.orderNumber,
          actorUid: currentUser.uid,
          actorRole: 'customer',
          action: 'customer_payment_submitted',
          amount: cleanSubmittedAmount,
          previousPaymentStatus: mapped.paymentStatus,
          newPaymentStatus: nextPaymentStatus,
          previousKitchenStatus: mapped.kitchenStatus,
          newKitchenStatus: mapped.kitchenStatus,
          note: `Customer submitted ₹${cleanSubmittedAmount} payment${
            upiReferenceInput?.trim() ? ` (UTR ${upiReferenceInput.trim()})` : ''
          }. Awaiting owner bank verification.`,
          createdAt: serverTimestamp(),
        };
        if (mapped.sessionId) logPayload.sessionId = mapped.sessionId;
        tx.set(logRef, logPayload);
      });
    } catch (err) {
      if (
        err instanceof Error &&
        !err.message.includes('Missing or insufficient permissions')
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  // Owner verifies partial or 100% bank payment inside an atomic transaction
  const verifyOrderPaymentAmount = async (
    orderId: string,
    confirmedBankAmount?: number
  ) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) return;
    const path = `restaurants/${selectedRestaurantId}/orders/${orderId}`;

    try {
      await runTransaction(db, async (tx) => {
        const orderRef = doc(db, 'restaurants', selectedRestaurantId, 'orders', orderId);
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists()) throw new Error('Order not found.');
        const mapped = mapFirestoreOrder(
          orderSnap.id,
          selectedRestaurantId,
          orderSnap.data()
        );

        const amountToVerify =
          confirmedBankAmount !== undefined
            ? confirmedBankAmount
            : mapped.outstandingAmount;

        const evalRes = evaluateOwnerPaymentVerification(mapped, amountToVerify);

        let resolvedSessionId: string | undefined = mapped.sessionId;
        const isDineIn = mapped.orderType === 'dine_in' && Boolean(mapped.tableId);
        const seatIds = mapped.seatIds ?? [];
        let tableRef: ReturnType<typeof doc> | null = null;
        let tableData: Record<string, unknown> | null = null;
        const seatSnapshots: {
          ref: ReturnType<typeof doc>;
          data: Record<string, unknown>;
        }[] = [];

        if (isDineIn && mapped.tableId) {
          tableRef = doc(
            db,
            'restaurants',
            selectedRestaurantId,
            'tables',
            mapped.tableId
          );
          const tableSnap = await tx.get(tableRef);
          if (tableSnap.exists()) {
            tableData = tableSnap.data();
            if (evalRes.isFullPayment) {
              if (tableData.manualState === 'cleaning') {
                throw new Error(
                  'Table is currently marked Cleaning. Complete cleaning before occupying seats.'
                );
              }
              if (tableData.manualState === 'reserved') {
                throw new Error('Table is marked Reserved. Release reservation first.');
              }
            }
            if (!resolvedSessionId) {
              resolvedSessionId =
                typeof tableData.activeSessionId === 'string' && tableData.activeSessionId
                  ? tableData.activeSessionId
                  : `sess-${mapped.tableId}-${Date.now()}`;
            }
          }

          if (evalRes.isFullPayment) {
            for (const sId of seatIds) {
              const sRef = doc(db, 'restaurants', selectedRestaurantId, 'seats', sId);
              const sSnap = await tx.get(sRef);
              if (!sSnap.exists()) throw new Error(`Seat ${sId} does not exist.`);
              const sData = sSnap.data();
              if (sData.status === 'cleaning' || sData.status === 'reserved') {
                throw new Error(
                  `${String(sData.label ?? sId)} is currently ${String(sData.status)}. Cannot occupy seat.`
                );
              }
              if (sData.status === 'occupied' && sData.currentOrderId !== orderId) {
                let isSameGuestRepeatOrder = false;
                if (
                  resolvedSessionId &&
                  sData.currentSessionId === resolvedSessionId &&
                  typeof sData.currentOrderId === 'string' &&
                  sData.currentOrderId
                ) {
                  const holderOrderSnap = await tx.get(
                    doc(
                      db,
                      'restaurants',
                      selectedRestaurantId,
                      'orders',
                      sData.currentOrderId
                    )
                  );
                  if (
                    holderOrderSnap.exists() &&
                    holderOrderSnap.data().customerUid === mapped.customerUid
                  ) {
                    isSameGuestRepeatOrder = true;
                  }
                }
                if (!isSameGuestRepeatOrder) {
                  throw new Error(
                    `${String(sData.label ?? sId)} was already occupied by another customer. Cannot verify competing seat booking.`
                  );
                }
              }
              seatSnapshots.push({ ref: sRef, data: sData });
            }
          }
        }

        let sessionRef: ReturnType<typeof doc> | null = null;
        let existingSessionData: Record<string, unknown> | null = null;
        if (resolvedSessionId) {
          sessionRef = doc(
            db,
            'restaurants',
            selectedRestaurantId,
            'diningSessions',
            resolvedSessionId
          );
          const sessSnap = await tx.get(sessionRef);
          if (sessSnap.exists()) {
            existingSessionData = sessSnap.data();
          }
        }

        // Write order update
        const orderPatch: Record<string, unknown> = {
          verifiedPaidAmount: evalRes.nextVerifiedPaidAmount,
          outstandingAmount: evalRes.nextOutstandingAmount,
          paymentStatus: evalRes.nextPaymentStatus,
          kitchenStatus: evalRes.nextKitchenStatus,
          status: 'awaiting_payment_verification',
          verifiedByUid: currentUser.uid,
          updatedAt: serverTimestamp(),
        };
        if (evalRes.isFullPayment) {
          orderPatch.paymentVerifiedAt = serverTimestamp();
          if (resolvedSessionId) orderPatch.sessionId = resolvedSessionId;
        }
        tx.update(orderRef, orderPatch);

        // Automatically occupy assigned seats & bind active table session upon 100% payment verification
        if (evalRes.isFullPayment && isDineIn && tableRef && tableData && resolvedSessionId) {
          tx.update(tableRef, {
            activeSessionId: resolvedSessionId,
            updatedAt: serverTimestamp(),
          });
          for (const { ref } of seatSnapshots) {
            tx.update(ref, {
              status: 'occupied',
              currentOrderId: orderId,
              currentSessionId: resolvedSessionId,
              occupiedAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        // Update DiningSession totals & summary
        if (sessionRef && mapped.tableId) {
          const updatedSummary: SessionOrderSummary = {
            ...buildSessionSummaryFromOrder(mapped),
            verifiedPaidAmount: evalRes.nextVerifiedPaidAmount,
            outstandingAmount: evalRes.nextOutstandingAmount,
            paymentStatus: evalRes.nextPaymentStatus,
            kitchenStatus: evalRes.nextKitchenStatus,
          };

          if (existingSessionData) {
            const existingSummaries = Array.isArray(existingSessionData.orderSummaries)
              ? (existingSessionData.orderSummaries as SessionOrderSummary[])
              : [];
            const recomputed = upsertSessionSummaryAndRecompute(
              existingSummaries,
              updatedSummary
            );
            const sessUpdate: Record<string, unknown> = {
              ...recomputed,
              updatedAt: serverTimestamp(),
            };
            if (!existingSessionData.billNumber) {
              sessUpdate.billNumber = generateSessionBillNumber(
                String(tableData?.tableNumber ?? mapped.tableNumber ?? 'Table')
              );
            }
            tx.update(sessionRef, sessUpdate);
          } else if (tableData) {
            const recomputed = upsertSessionSummaryAndRecompute([], updatedSummary);
            const fallbackSess: Record<string, unknown> = {
              restaurantId: selectedRestaurantId,
              tableId: mapped.tableId,
              tableNumber: String(tableData.tableNumber ?? mapped.tableNumber ?? 'Table'),
              billNumber: generateSessionBillNumber(
                String(tableData.tableNumber ?? mapped.tableNumber ?? 'Table')
              ),
              status: 'active',
              splitMode: 'consolidated',
              splitCount: Math.max(1, mapped.partySize ?? 1),
              lastOrderId: orderId,
              ...recomputed,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (mapped.punchlineId) fallbackSess.punchlineId = mapped.punchlineId;
            if (mapped.punchlineText) fallbackSess.punchlineText = mapped.punchlineText;
            if (mapped.punchlineCategory) {
              fallbackSess.punchlineCategory = mapped.punchlineCategory;
            }
            tx.set(sessionRef, fallbackSess);
          }
        }

        // Grant Wi-Fi Pass only once 100% payment is verified
        if (evalRes.isFullPayment && mapped.customerUid) {
          tx.set(
            doc(
              db,
              'restaurants',
              selectedRestaurantId,
              'wifiPasses',
              mapped.customerUid
            ),
            {
              customerUid: mapped.customerUid,
              orderId,
              grantedByUid: currentUser.uid,
              grantedAt: serverTimestamp(),
            }
          );
        }

        // Immutable Audit Log
        const logRef = doc(
          db,
          'restaurants',
          selectedRestaurantId,
          'auditLogs',
          generateLogId()
        );
        const occupiedSeatNote =
          evalRes.isFullPayment && seatSnapshots.length > 0
            ? ` Seats automatically marked Occupied: ${seatSnapshots
                .map((s) => String(s.data.label ?? s.ref.id))
                .join(', ')}.`
            : '';
        const logPayload: Record<string, unknown> = {
          restaurantId: selectedRestaurantId,
          orderId,
          orderNumber: mapped.orderNumber,
          actorUid: currentUser.uid,
          actorRole: isAdmin ? 'admin' : 'owner',
          action: evalRes.isFullPayment
            ? 'owner_full_payment_verified'
            : 'owner_partial_payment_verified',
          amount: evalRes.confirmedAmount,
          previousPaymentStatus: mapped.paymentStatus,
          newPaymentStatus: evalRes.nextPaymentStatus,
          previousKitchenStatus: mapped.kitchenStatus,
          newKitchenStatus: evalRes.nextKitchenStatus,
          note: evalRes.isFullPayment
            ? `Owner verified full 100% payment (₹${evalRes.nextVerifiedPaidAmount}/${mapped.totalAmount}).${occupiedSeatNote} Ready for Approve Order action.`
            : `Owner verified partial receipt of ₹${evalRes.confirmedAmount} (₹${evalRes.nextVerifiedPaidAmount}/${mapped.totalAmount} paid; ₹${evalRes.nextOutstandingAmount} remaining). Kitchen blocked until 100% paid.`,
          createdAt: serverTimestamp(),
        };
        if (resolvedSessionId) logPayload.sessionId = resolvedSessionId;
        tx.set(logRef, logPayload);
      });
    } catch (err) {
      if (
        err instanceof Error &&
        !err.message.includes('Missing or insufficient permissions')
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const verifyOrderPayment = async (orderId: string) => {
    await verifyOrderPaymentAmount(orderId);
  };

  // Step 2: Explicit Owner Approval to send 100% paid order to Kitchen Dashboard
  const approveOrderForKitchen = async (orderId: string) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) return;
    const path = `restaurants/${selectedRestaurantId}/orders/${orderId}`;

    try {
      await runTransaction(db, async (tx) => {
        const orderRef = doc(db, 'restaurants', selectedRestaurantId, 'orders', orderId);
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists()) throw new Error('Order not found.');
        const mapped = mapFirestoreOrder(
          orderSnap.id,
          selectedRestaurantId,
          orderSnap.data()
        );

        const guard = canApproveOrderForKitchen(mapped);
        if (!guard.allowed) {
          throw new Error(guard.reason ?? 'Order is not eligible for kitchen approval.');
        }

        let resolvedSessionId = mapped.sessionId;
        const isDineIn = mapped.orderType === 'dine_in' && Boolean(mapped.tableId);
        const seatIds = mapped.seatIds ?? [];

        let tableRef: ReturnType<typeof doc> | null = null;
        let tableData: Record<string, unknown> | null = null;
        const seatSnapshots: {
          ref: ReturnType<typeof doc>;
          data: Record<string, unknown>;
        }[] = [];

        if (isDineIn && mapped.tableId) {
          tableRef = doc(
            db,
            'restaurants',
            selectedRestaurantId,
            'tables',
            mapped.tableId
          );
          const tableSnap = await tx.get(tableRef);
          if (!tableSnap.exists()) throw new Error('Linked table no longer exists.');
          tableData = tableSnap.data();

          if (tableData.manualState === 'cleaning') {
            throw new Error(
              'Table is currently marked Cleaning. Mark it Free before approving dine-in seats.'
            );
          }
          if (tableData.manualState === 'reserved') {
            throw new Error('Table is marked Reserved. Release reservation first.');
          }

          if (!resolvedSessionId) {
            resolvedSessionId =
              typeof tableData.activeSessionId === 'string' && tableData.activeSessionId
                ? tableData.activeSessionId
                : `sess-${mapped.tableId}-${Date.now()}`;
          }

          for (const sId of seatIds) {
            const sRef = doc(db, 'restaurants', selectedRestaurantId, 'seats', sId);
            const sSnap = await tx.get(sRef);
            if (!sSnap.exists()) throw new Error(`Seat ${sId} does not exist.`);
            const sData = sSnap.data();
            if (sData.status === 'cleaning' || sData.status === 'reserved') {
              throw new Error(
                `${String(sData.label ?? sId)} is currently ${String(sData.status)}. Cannot approve dine-in order.`
              );
            }
            if (sData.status === 'occupied' && sData.currentOrderId !== orderId) {
              let sameGuest = false;
              if (
                resolvedSessionId &&
                sData.currentSessionId === resolvedSessionId &&
                typeof sData.currentOrderId === 'string' &&
                sData.currentOrderId
              ) {
                const prevOrdSnap = await tx.get(
                  doc(
                    db,
                    'restaurants',
                    selectedRestaurantId,
                    'orders',
                    sData.currentOrderId
                  )
                );
                if (
                  prevOrdSnap.exists() &&
                  prevOrdSnap.data().customerUid === mapped.customerUid
                ) {
                  sameGuest = true;
                }
              }
              if (!sameGuest) {
                throw new Error(
                  `${String(sData.label ?? sId)} is already occupied by another guest. Cannot double-book the same seat.`
                );
              }
            }
            seatSnapshots.push({ ref: sRef, data: sData });
          }
        }

        let sessionRef: ReturnType<typeof doc> | null = null;
        let existingSessionData: Record<string, unknown> | null = null;
        if (resolvedSessionId) {
          sessionRef = doc(
            db,
            'restaurants',
            selectedRestaurantId,
            'diningSessions',
            resolvedSessionId
          );
          const sessSnap = await tx.get(sessionRef);
          if (sessSnap.exists()) {
            existingSessionData = sessSnap.data();
          }
        }

        // Read dish menu items & restaurantBeverageInventory items to enforce atomic stock validation
        const dishOrderItems = mapped.items.filter(
          (oi) => oi.sourceType !== 'beverage_inventory' && !oi.beverageInventoryId
        );
        const bevOrderItems = mapped.items.filter(
          (oi) => oi.sourceType === 'beverage_inventory' || Boolean(oi.beverageInventoryId)
        );

        const uniqueMenuIds = Array.from(new Set(dishOrderItems.map((oi) => oi.menuItemId)));
        const liveMenuMap: Record<string, MenuItem | undefined> = {};
        const menuRefsById: Record<string, ReturnType<typeof doc>> = {};

        for (const mId of uniqueMenuIds) {
          const mRef = doc(db, 'restaurants', selectedRestaurantId, 'menuItems', mId);
          menuRefsById[mId] = mRef;
          const mSnap = await tx.get(mRef);
          if (mSnap.exists()) {
            const md = mSnap.data();
            liveMenuMap[mId] = {
              id: mSnap.id,
              name: String(md.name ?? ''),
              category: String(md.category ?? ''),
              description: String(md.description ?? ''),
              price: Number(md.price ?? 0),
              prepTimeMinutes: Number(md.prepTimeMinutes ?? 5),
              dietary: md.dietary === 'non_veg' ? 'non_veg' : 'veg',
              isAvailable: md.isAvailable !== false,
              stockQty: Number(md.stockQty ?? 0),
              lowStockThreshold: Number(md.lowStockThreshold ?? 5),
              stockStatus:
                md.stockStatus === 'out_of_stock' || md.stockStatus === 'low_stock'
                  ? md.stockStatus
                  : 'in_stock',
              hasVariants: Boolean(md.hasVariants),
              variants: Array.isArray(md.variants)
                ? (md.variants as MenuVariant[])
                : undefined,
              createdAt: 0,
              updatedAt: 0,
            };
          }
        }

        const uniqueBevIds = Array.from(
          new Set(
            bevOrderItems
              .map((oi) => oi.beverageInventoryId || oi.menuItemId)
              .filter(Boolean)
          )
        );
        const liveBevMap: Record<string, RestaurantBeverageInventoryItem | undefined> = {};
        const bevRefsById: Record<string, ReturnType<typeof doc>> = {};
        for (const bId of uniqueBevIds) {
          const bRef = doc(db, 'restaurantBeverageInventory', bId);
          bevRefsById[bId] = bRef;
          const bSnap = await tx.get(bRef);
          if (bSnap.exists()) {
            const bd = bSnap.data();
            liveBevMap[bId] = {
              id: bSnap.id,
              restaurantId: String(bd.restaurantId ?? ''),
              brandId: String(bd.brandId ?? ''),
              productId: String(bd.productId ?? ''),
              variantId: String(bd.variantId ?? ''),
              brandName: String(bd.brandName ?? ''),
              productName: String(bd.productName ?? ''),
              category: (bd.category as BeverageCategory) || 'Cold Drinks',
              packSize: String(bd.packSize ?? ''),
              containerType: (bd.containerType as BeverageContainerType) || 'PET Bottle',
              barcodeGtin: String(bd.barcodeGtin ?? ''),
              description: String(bd.description ?? ''),
              logoUrl: String(bd.logoUrl ?? ''),
              logoStatus: (bd.logoStatus as BeverageLogoStatus) || 'brand_fallback',
              productImageUrl: String(bd.productImageUrl ?? ''),
              sellingPrice: Number(bd.sellingPrice ?? 0),
              stockQty: Number(bd.stockQty ?? 0),
              lowStockThreshold: Number(bd.lowStockThreshold ?? 6),
              stockStatus:
                bd.stockStatus === 'out_of_stock' || bd.stockStatus === 'low_stock'
                  ? bd.stockStatus
                  : 'in_stock',
              isAvailable: bd.isAvailable !== false,
              isActive: bd.isActive !== false,
              approvalStatus: (bd.approvalStatus as CatalogueApprovalStatus) || 'verified',
              createdAt: 0,
              updatedAt: 0,
            };
          }
        }

        const deductionPlans = evaluateStockDeductionPlan(liveMenuMap, dishOrderItems);
        const bevDeductionPlans = evaluateBeverageInventoryDeductionPlan(
          liveBevMap,
          mapped.items
        );

        // Perform writes
        const orderPatch: Record<string, unknown> = {
          paymentStatus: 'verified',
          kitchenStatus: 'approved_sent_to_kitchen',
          kitchenTicketIssued: true,
          status: 'payment_verified',
          approvedByUid: currentUser.uid,
          kitchenApprovedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (resolvedSessionId) orderPatch.sessionId = resolvedSessionId;
        tx.update(orderRef, orderPatch);

        if (tableRef && tableData && resolvedSessionId) {
          tx.update(tableRef, {
            activeSessionId: resolvedSessionId,
            updatedAt: serverTimestamp(),
          });
        }

        for (const { ref } of seatSnapshots) {
          tx.update(ref, {
            status: 'occupied',
            currentOrderId: orderId,
            currentSessionId: resolvedSessionId ?? null,
            occupiedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (sessionRef && mapped.tableId) {
          const updatedSummary: SessionOrderSummary = {
            ...buildSessionSummaryFromOrder(mapped),
            paymentStatus: 'verified',
            kitchenStatus: 'approved_sent_to_kitchen',
          };
          if (existingSessionData) {
            const existingSummaries = Array.isArray(existingSessionData.orderSummaries)
              ? (existingSessionData.orderSummaries as SessionOrderSummary[])
              : [];
            const recomputed = upsertSessionSummaryAndRecompute(
              existingSummaries,
              updatedSummary
            );
            tx.update(sessionRef, {
              ...recomputed,
              updatedAt: serverTimestamp(),
            });
          } else if (tableData) {
            const recomputed = upsertSessionSummaryAndRecompute([], updatedSummary);
            tx.set(sessionRef, {
              restaurantId: selectedRestaurantId,
              tableId: mapped.tableId,
              tableNumber: String(tableData.tableNumber ?? mapped.tableNumber ?? 'Table'),
              billNumber: generateSessionBillNumber(
                String(tableData.tableNumber ?? mapped.tableNumber ?? 'Table')
              ),
              status: 'active',
              splitMode: 'consolidated',
              splitCount: Math.max(1, seatSnapshots.length || 1),
              lastOrderId: orderId,
              ...recomputed,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        for (const plan of deductionPlans) {
          const mRef = menuRefsById[plan.menuItemId];
          if (!mRef) continue;
          const menuPatch: Record<string, unknown> = {
            stockQty: plan.newQty,
            stockStatus: plan.newStatus,
            updatedAt: serverTimestamp(),
          };
          if (plan.nextVariants) {
            menuPatch.variants = plan.nextVariants;
          }
          tx.update(mRef, menuPatch);

          const movementRef = doc(
            db,
            'restaurants',
            selectedRestaurantId,
            'stockMovements',
            `stk-${Date.now()}-${Math.floor(Math.random() * 100000)}`
          );
          tx.set(movementRef, {
            restaurantId: selectedRestaurantId,
            menuItemId: plan.menuItemId,
            menuItemName: plan.menuItemName,
            actorUid: currentUser.uid,
            actorName: (currentUser.displayName || currentUser.email || 'Owner').slice(0, 120),
            actorRole: isAdmin ? 'admin' : 'owner',
            reason: 'order_approved_deduction',
            previousQty: plan.previousQty,
            changeQty: -plan.deductQty,
            newQty: plan.newQty,
            orderId,
            orderNumber: mapped.orderNumber,
            note:
              plan.variantDetails.length > 0
                ? `Approved order ${mapped.orderNumber}: ${plan.variantDetails
                    .map((vd) => `${vd.variantLabel} -${vd.deductQty}`)
                    .join(', ')}`
                : `Approved order ${mapped.orderNumber} deducted ${plan.deductQty}`,
            createdAt: serverTimestamp(),
          });
        }

        for (const bPlan of bevDeductionPlans) {
          const bRef = bevRefsById[bPlan.inventoryId];
          if (!bRef) continue;
          tx.update(bRef, {
            stockQty: bPlan.newQty,
            stockStatus: bPlan.newStatus,
            isAvailable: bPlan.newIsAvailable,
            updatedAt: serverTimestamp(),
          });

          const bHistId = `bhist-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
          tx.set(doc(db, 'beverageStockHistory', bHistId), {
            id: bHistId,
            restaurantId: selectedRestaurantId,
            inventoryId: bPlan.inventoryId,
            variantId: bPlan.variantId,
            brandName: bPlan.brandName,
            productName: bPlan.productName,
            packSize: bPlan.packSize,
            previousQty: bPlan.previousQty,
            newQty: bPlan.newQty,
            changeQty: -bPlan.deductQty,
            changedByUid: currentUser.uid,
            changedByName: (currentUser.displayName || currentUser.email || 'Owner').slice(0, 120),
            changedByRole: isAdmin ? 'admin' : 'owner',
            reason: 'order_approved_deduction',
            orderId,
            orderNumber: mapped.orderNumber,
            note: `Approved order ${mapped.orderNumber} deducted ${bPlan.deductQty} unit(s).`,
            createdAt: serverTimestamp(),
          });
        }

        const logRef = doc(
          db,
          'restaurants',
          selectedRestaurantId,
          'auditLogs',
          generateLogId()
        );
        const logPayload: Record<string, unknown> = {
          restaurantId: selectedRestaurantId,
          orderId,
          orderNumber: mapped.orderNumber,
          actorUid: currentUser.uid,
          actorRole: isAdmin ? 'admin' : 'owner',
          action: 'owner_approved_for_kitchen',
          amount: mapped.totalAmount,
          previousPaymentStatus: mapped.paymentStatus,
          newPaymentStatus: 'verified',
          previousKitchenStatus: mapped.kitchenStatus,
          newKitchenStatus: 'approved_sent_to_kitchen',
          note: `Owner approved 100%-paid order (${mapped.items.length} line items) and issued complete kitchen ticket.`,
          createdAt: serverTimestamp(),
        };
        if (resolvedSessionId) logPayload.sessionId = resolvedSessionId;
        tx.set(logRef, logPayload);

        // Issue stripped Kitchen-Safe Ticket (zero prices, payment data, phone, email, or delivery address)
        const safeItems: KitchenTicketItem[] = mapped.items.map((it) => ({
          name: it.name,
          quantity: Math.max(1, it.quantity),
          ...(it.variantLabel ? { variantLabel: it.variantLabel } : {}),
          ...(it.toppingNames && it.toppingNames.length > 0
            ? { toppings: it.toppingNames }
            : {}),
          ...(it.notes ? { note: it.notes.slice(0, 200) } : {}),
        }));
        const ticketPayload: Record<string, unknown> = {
          orderId,
          restaurantId: selectedRestaurantId,
          customerUid: mapped.customerUid,
          orderNumber: mapped.orderNumber,
          orderType: mapped.orderType,
          items: safeItems,
          kitchenStatus: 'approved_sent_to_kitchen',
          approvedByUid: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (mapped.tableNumber) ticketPayload.tableNumber = mapped.tableNumber;
        if (mapped.seatLabels && mapped.seatLabels.length > 0) {
          ticketPayload.seatLabels = mapped.seatLabels;
        }
        if (mapped.kitchenNotes) ticketPayload.kitchenNotes = mapped.kitchenNotes.slice(0, 300);
        if (mapped.pickupToken) ticketPayload.pickupToken = mapped.pickupToken;
        tx.set(
          doc(db, 'restaurants', selectedRestaurantId, 'kitchenTickets', orderId),
          ticketPayload
        );
      });
    } catch (err) {
      if (
        err instanceof Error &&
        !err.message.includes('Missing or insufficient permissions')
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const rejectOrderPayment = async (orderId: string, reason?: string) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) return;
    const path = `restaurants/${selectedRestaurantId}/orders/${orderId}`;
    const cleanReason = (
      reason?.trim() || 'UPI credit not confirmed in merchant bank statement.'
    ).slice(0, 240);

    try {
      await runTransaction(db, async (tx) => {
        const orderRef = doc(db, 'restaurants', selectedRestaurantId, 'orders', orderId);
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists()) throw new Error('Order not found.');
        const mapped = mapFirestoreOrder(
          orderSnap.id,
          selectedRestaurantId,
          orderSnap.data()
        );

        const evalReject = evaluateOwnerPaymentRejection(mapped);

        let sessionRef: ReturnType<typeof doc> | null = null;
        let existingSessionData: Record<string, unknown> | null = null;
        if (mapped.sessionId) {
          sessionRef = doc(
            db,
            'restaurants',
            selectedRestaurantId,
            'diningSessions',
            mapped.sessionId
          );
          const sessSnap = await tx.get(sessionRef);
          if (sessSnap.exists()) existingSessionData = sessSnap.data();
        }

        tx.update(orderRef, {
          paymentStatus: evalReject.nextPaymentStatus,
          kitchenStatus: evalReject.nextKitchenStatus,
          status: mapToLegacyOrderStatus(
            evalReject.nextPaymentStatus,
            evalReject.nextKitchenStatus
          ),
          verifiedByUid: currentUser.uid,
          rejectionReason: cleanReason,
          updatedAt: serverTimestamp(),
        });

        if (sessionRef && existingSessionData) {
          const existingSummaries = Array.isArray(existingSessionData.orderSummaries)
            ? (existingSessionData.orderSummaries as SessionOrderSummary[])
            : [];
          const updatedSummary: SessionOrderSummary = {
            ...buildSessionSummaryFromOrder(mapped),
            paymentStatus: evalReject.nextPaymentStatus,
            kitchenStatus: evalReject.nextKitchenStatus,
          };
          const recomputed = upsertSessionSummaryAndRecompute(
            existingSummaries,
            updatedSummary
          );
          tx.update(sessionRef, {
            ...recomputed,
            updatedAt: serverTimestamp(),
          });
        }

        const logRef = doc(
          db,
          'restaurants',
          selectedRestaurantId,
          'auditLogs',
          generateLogId()
        );
        const logPayload: Record<string, unknown> = {
          restaurantId: selectedRestaurantId,
          orderId,
          orderNumber: mapped.orderNumber,
          actorUid: currentUser.uid,
          actorRole: isAdmin ? 'admin' : 'owner',
          action: 'owner_payment_rejected',
          amount: mapped.submittedAmount,
          previousPaymentStatus: mapped.paymentStatus,
          newPaymentStatus: evalReject.nextPaymentStatus,
          previousKitchenStatus: mapped.kitchenStatus,
          newKitchenStatus: evalReject.nextKitchenStatus,
          note: `Owner rejected submitted payment: ${cleanReason}`,
          createdAt: serverTimestamp(),
        };
        if (mapped.sessionId) logPayload.sessionId = mapped.sessionId;
        tx.set(logRef, logPayload);
      });
    } catch (err) {
      if (
        err instanceof Error &&
        !err.message.includes('Missing or insufficient permissions')
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  // NOTE: Completing / serving an order NEVER frees seats or the table!
  const advanceKitchenOrder = async (
    orderId: string,
    nextStatus: Extract<KitchenStatus, 'preparing' | 'ready' | 'served'>
  ) => {
    if (!selectedRestaurantId || !currentUser || (!isKitchen && !isOwner)) return;
    if (!isOwner && !hasPermission('canUpdateOrderStatus')) {
      throw new Error('Permission denied: order status updates are disabled by the owner.');
    }

    const actionMap: Record<
      Extract<KitchenStatus, 'preparing' | 'ready' | 'served'>,
      AuditAction
    > = {
      preparing: 'kitchen_preparing',
      ready: 'kitchen_ready',
      served: 'kitchen_served',
    };

    // Kitchen staff operates STRICTLY on /kitchenTickets (zero access to /orders or financials!)
    if (!isOwner) {
      const ticketPath = `restaurants/${selectedRestaurantId}/kitchenTickets/${orderId}`;
      try {
        await runTransaction(db, async (tx) => {
          const ticketRef = doc(db, 'restaurants', selectedRestaurantId, 'kitchenTickets', orderId);
          const ticketSnap = await tx.get(ticketRef);
          if (!ticketSnap.exists()) throw new Error('Kitchen ticket not found.');
          const td = ticketSnap.data();
          const curStatus = String(td.kitchenStatus ?? 'approved_sent_to_kitchen');
          const allowed =
            (curStatus === 'approved_sent_to_kitchen' && nextStatus === 'preparing') ||
            (curStatus === 'preparing' && nextStatus === 'ready') ||
            (curStatus === 'ready' && nextStatus === 'served');
          if (!allowed) {
            throw new Error(`Invalid kitchen transition from ${curStatus} to ${nextStatus}.`);
          }
          const tPatch: Record<string, unknown> = {
            kitchenStatus: nextStatus,
            updatedAt: serverTimestamp(),
          };
          if (nextStatus === 'preparing') tPatch.prepStartedAt = serverTimestamp();
          if (nextStatus === 'ready') tPatch.readyAt = serverTimestamp();
          if (nextStatus === 'served') tPatch.completedAt = serverTimestamp();
          tx.update(ticketRef, tPatch);

          const logRef = doc(
            db,
            'restaurants',
            selectedRestaurantId,
            'auditLogs',
            generateLogId()
          );
          tx.set(logRef, {
            restaurantId: selectedRestaurantId,
            orderId,
            orderNumber: String(td.orderNumber ?? orderId.slice(0, 8)),
            actorUid: currentUser.uid,
            actorRole: 'kitchen',
            action: actionMap[nextStatus],
            amount: 0,
            previousPaymentStatus: 'verified',
            newPaymentStatus: 'verified',
            previousKitchenStatus: curStatus,
            newKitchenStatus: nextStatus,
            note: `Kitchen moved ticket to ${nextStatus}.`,
            createdAt: serverTimestamp(),
          });
        });
      } catch (err) {
        if (
          err instanceof Error &&
          !err.message.includes('Missing or insufficient permissions')
        ) {
          throw err;
        }
        handleFirestoreError(err, OperationType.UPDATE, ticketPath);
      }
      return;
    }

    const path = `restaurants/${selectedRestaurantId}/orders/${orderId}`;
    try {
      await runTransaction(db, async (tx) => {
        const orderRef = doc(db, 'restaurants', selectedRestaurantId, 'orders', orderId);
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists()) throw new Error('Order not found.');
        const mapped = mapFirestoreOrder(
          orderSnap.id,
          selectedRestaurantId,
          orderSnap.data()
        );

        evaluateKitchenTransition(mapped, nextStatus);

        const ticketRef = doc(db, 'restaurants', selectedRestaurantId, 'kitchenTickets', orderId);
        const ticketSnap = await tx.get(ticketRef);

        let sessionRef: ReturnType<typeof doc> | null = null;
        let existingSessionData: Record<string, unknown> | null = null;
        if (mapped.sessionId) {
          sessionRef = doc(
            db,
            'restaurants',
            selectedRestaurantId,
            'diningSessions',
            mapped.sessionId
          );
          const sessSnap = await tx.get(sessionRef);
          if (sessSnap.exists()) existingSessionData = sessSnap.data();
        }

        const patch: Record<string, unknown> = {
          kitchenStatus: nextStatus,
          status: mapToLegacyOrderStatus(mapped.paymentStatus, nextStatus),
          updatedAt: serverTimestamp(),
        };
        if (nextStatus === 'preparing') {
          patch.acceptedAt = serverTimestamp();
          patch.prepStartedAt = serverTimestamp();
        }
        if (nextStatus === 'ready') patch.readyAt = serverTimestamp();
        if (nextStatus === 'served') patch.completedAt = serverTimestamp();

        tx.update(orderRef, patch);

        if (ticketSnap.exists()) {
          const tPatch: Record<string, unknown> = {
            kitchenStatus: nextStatus,
            updatedAt: serverTimestamp(),
          };
          if (nextStatus === 'preparing') tPatch.prepStartedAt = serverTimestamp();
          if (nextStatus === 'ready') tPatch.readyAt = serverTimestamp();
          if (nextStatus === 'served') tPatch.completedAt = serverTimestamp();
          tx.update(ticketRef, tPatch);
        }

        if (sessionRef && existingSessionData) {
          const existingSummaries = Array.isArray(existingSessionData.orderSummaries)
            ? (existingSessionData.orderSummaries as SessionOrderSummary[])
            : [];
          const updatedSummary: SessionOrderSummary = {
            ...buildSessionSummaryFromOrder(mapped),
            kitchenStatus: nextStatus,
          };
          const recomputed = upsertSessionSummaryAndRecompute(
            existingSummaries,
            updatedSummary
          );
          tx.update(sessionRef, {
            ...recomputed,
            updatedAt: serverTimestamp(),
          });
        }

        const logRef = doc(
          db,
          'restaurants',
          selectedRestaurantId,
          'auditLogs',
          generateLogId()
        );
        const logPayload: Record<string, unknown> = {
          restaurantId: selectedRestaurantId,
          orderId,
          orderNumber: mapped.orderNumber,
          actorUid: currentUser.uid,
          actorRole: isAdmin ? 'admin' : 'owner',
          action: actionMap[nextStatus],
          amount: mapped.totalAmount,
          previousPaymentStatus: mapped.paymentStatus,
          newPaymentStatus: mapped.paymentStatus,
          previousKitchenStatus: mapped.kitchenStatus,
          newKitchenStatus: nextStatus,
          note: `Owner moved order to ${nextStatus}.`,
          createdAt: serverTimestamp(),
        };
        if (mapped.sessionId) logPayload.sessionId = mapped.sessionId;
        tx.set(logRef, logPayload);
      });
    } catch (err) {
      if (
        err instanceof Error &&
        !err.message.includes('Missing or insufficient permissions')
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  // Customer Profile & Privacy Controls (strictly restaurant-scoped)
  const upsertMyCustomerProfile = async (input: {
    displayName: string;
    phone: string;
    defaultAddress?: string;
    consentAccepted: boolean;
  }) => {
    if (!currentUser?.emailVerified || !selectedRestaurantId) {
      throw new Error('Please sign in first.');
    }
    if (!input.consentAccepted) {
      throw new Error('Please accept the privacy consent checkbox to save your customer profile.');
    }
    const cleanName = input.displayName.trim().slice(0, 120);
    const cleanPhone = input.phone.trim().slice(0, 30);
    const cleanAddress = (input.defaultAddress || '').trim().slice(0, 400);
    if (!cleanName) throw new Error('Full name is required.');

    const custRef = doc(db, 'restaurants', selectedRestaurantId, 'customers', currentUser.uid);
    const existingSnap = await getDoc(custRef);
    const nowTs = serverTimestamp();

    if (existingSnap.exists()) {
      await updateDoc(custRef, {
        displayName: cleanName,
        email: (currentUser.email || '').slice(0, 200),
        phone: cleanPhone,
        ...(cleanAddress ? { defaultAddress: cleanAddress } : {}),
        consentAccepted: true,
        consentAcceptedAt: nowTs,
        updatedAt: nowTs,
      });
    } else {
      await setDoc(custRef, {
        customerUid: currentUser.uid,
        restaurantId: selectedRestaurantId,
        displayName: cleanName,
        email: (currentUser.email || '').slice(0, 200),
        phone: cleanPhone,
        ...(cleanAddress ? { defaultAddress: cleanAddress } : {}),
        consentAccepted: true,
        consentAcceptedAt: nowTs,
        totalOrders: 0,
        verifiedOrders: 0,
        totalSpend: 0,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
    }
    await setDoc(
      doc(db, 'users', currentUser.uid),
      {
        uid: currentUser.uid,
        email: (currentUser.email || 'user@vendorease.local').slice(0, 200),
        displayName: cleanName,
        updatedAt: nowTs,
      },
      { merge: true }
    );
  };

  const requestMyDataDeletion = async () => {
    if (!currentUser?.emailVerified || !selectedRestaurantId) return;
    const custRef = doc(db, 'restaurants', selectedRestaurantId, 'customers', currentUser.uid);
    await updateDoc(custRef, {
      privacyDeletionRequested: true,
      privacyDeletionRequestedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  };

  const deleteMyCustomerProfile = async () => {
    if (!currentUser?.emailVerified || !selectedRestaurantId) return;
    await deleteDoc(doc(db, 'restaurants', selectedRestaurantId, 'customers', currentUser.uid));
    setMyCustomerProfile(null);
  };

  const updateCustomerOwnerNotes = async (customerUid: string, ownerNotes: string) => {
    if (!isOwner || !selectedRestaurantId) return;
    await updateDoc(doc(db, 'restaurants', selectedRestaurantId, 'customers', customerUid), {
      ownerNotes: ownerNotes.trim().slice(0, 600),
      updatedAt: serverTimestamp(),
    });
  };

  const deleteCustomerRecordAsOwner = async (customerUid: string) => {
    if (!isOwner || !selectedRestaurantId) return;
    await deleteDoc(doc(db, 'restaurants', selectedRestaurantId, 'customers', customerUid));
  };

  const customers = useMemo<CustomerSummary[]>(() => {
    const map = new Map<
      string,
      {
        name: string;
        phone: string;
        totalOrders: number;
        verifiedOrders: number;
        totalSpend: number;
        lastOrderAt: number;
        itemCounts: Record<string, number>;
      }
    >();

    for (const order of orders) {
      const key =
        order.customerUid || `${order.customerName.toLowerCase()}|${order.customerPhone}`;
      const existing = map.get(key) ?? {
        name: order.customerName,
        phone: order.customerPhone,
        totalOrders: 0,
        verifiedOrders: 0,
        totalSpend: 0,
        lastOrderAt: 0,
        itemCounts: {},
      };

      existing.totalOrders += 1;
      const isFullyPaid =
        order.paymentStatus === 'paid_awaiting_approval' ||
        order.paymentStatus === 'verified';
      if (isFullyPaid) {
        existing.verifiedOrders += 1;
      }
      if (order.verifiedPaidAmount > 0) {
        existing.totalSpend += order.verifiedPaidAmount;
      }
      existing.lastOrderAt = Math.max(existing.lastOrderAt, order.createdAt);

      for (const item of order.items) {
        existing.itemCounts[item.name] = (existing.itemCounts[item.name] ?? 0) + item.quantity;
      }

      map.set(key, existing);
    }

    return Array.from(map.entries())
      .map(([key, c]) => {
        let fav = '—';
        let maxCount = 0;
        for (const [itemName, count] of Object.entries(c.itemCounts)) {
          if (count > maxCount) {
            maxCount = count;
            fav = itemName;
          }
        }
        return {
          key,
          name: c.name,
          phone: c.phone,
          totalOrders: c.totalOrders,
          verifiedOrders: c.verifiedOrders,
          totalSpend: c.totalSpend,
          lastOrderAt: c.lastOrderAt,
          favoriteItem: fav,
        };
      })
      .sort((a, b) => b.lastOrderAt - a.lastOrderAt);
  }, [orders]);

  // ==================== READY-MADE FOOD CATALOGUE ACTIONS ====================

  const bulkActivateMasterFoodItems = async (
    inputs: FoodItemActivationInput[]
  ): Promise<{ activatedCount: number }> => {
    if (!selectedRestaurantId || !currentUser || !isOwner) {
      throw new Error('Only the restaurant owner can add items from the Ready-Made Catalogue.');
    }
    if (inputs.length === 0) return { activatedCount: 0 };

    const batch = writeBatch(db);
    let activatedCount = 0;

    // Ensure target categories exist in restaurants/{id}/categories
    const existingCatNames = new Set(categories.map((c) => c.name.toLowerCase()));
    const queuedCatNames = new Set<string>();

    for (const input of inputs) {
      const catName = input.masterProduct.categoryName;
      if (!existingCatNames.has(catName.toLowerCase()) && !queuedCatNames.has(catName.toLowerCase())) {
        queuedCatNames.add(catName.toLowerCase());
        const masterCat = mergedFoodCatalogue.categories.find(
          (c) => c.id === input.masterProduct.categoryId
        );
        const catId = `cat-${normalizeFoodSlug(catName)}`.slice(0, 64);
        batch.set(
          doc(db, 'restaurants', selectedRestaurantId, 'categories', catId),
          {
            restaurantId: selectedRestaurantId,
            name: catName.slice(0, 60),
            group: masterCat?.group === 'beverage' ? 'beverage' : 'food',
            iconName: masterCat?.iconName || 'utensils',
            imageUrl: (masterCat?.imageUrl || input.masterProduct.imageUrl).slice(0, 500),
            sortOrder: masterCat?.sortOrder ?? 20,
            isActive: true,
            isDefault: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }

      const plan = buildRestaurantFoodActivationPlan({
        restaurantId: selectedRestaurantId,
        actorUid: currentUser.uid,
        actorName: currentUser.displayName || currentUser.email || 'Owner',
        actorRole: isAdmin ? 'admin' : 'owner',
        input,
      });

      batch.set(doc(db, 'restaurantMenuItems', plan.restaurantMenuDocId), {
        ...plan.menuItemRecord,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const vr of plan.variantRecords) {
        batch.set(doc(db, 'restaurantItemVariants', vr.id), {
          ...vr,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(doc(db, 'restaurantStock', plan.stockDocId), {
        ...plan.stockRecord,
        updatedAt: serverTimestamp(),
      });

      // Dual-write mirror to existing restaurants/{id}/menuItems so Customer Menu & Kitchen deduction work seamlessly
      batch.set(
        doc(db, 'restaurants', selectedRestaurantId, 'menuItems', plan.menuItemId),
        {
          name: plan.menuItemRecord.name,
          category: plan.menuItemRecord.category,
          categoryId: plan.menuItemRecord.categoryId,
          description: plan.menuItemRecord.description,
          price: plan.effectiveSellingPrice,
          prepTimeMinutes: plan.menuItemRecord.prepTimeMinutes,
          dietary: plan.menuItemRecord.dietary,
          isAvailable: plan.isAvailable,
          stockQty: plan.totalStockQty,
          lowStockThreshold: plan.menuItemRecord.lowStockThreshold,
          stockStatus: plan.stockStatus,
          imageUrl: plan.menuItemRecord.imageUrl,
          hasVariants: plan.mirroredVariants.length > 0,
          variants: plan.mirroredVariants,
          isPopular: Boolean(input.masterProduct.isPopular),
          officialProductName: plan.menuItemRecord.officialProductName,
          primaryImageUrl: plan.menuItemRecord.primaryImageUrl,
          secondaryImageUrl: plan.menuItemRecord.secondaryImageUrl,
          officialLogoUrl: plan.menuItemRecord.officialLogoUrl,
          imageSource: plan.menuItemRecord.imageSource,
          imageLicenseStatus: plan.menuItemRecord.imageLicenseStatus,
          imageVerificationStatus: plan.menuItemRecord.imageVerificationStatus,
          imageAltText: plan.menuItemRecord.imageAltText,
          imageUpdatedAt: plan.menuItemRecord.imageUpdatedAt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
      );

      batch.set(
        doc(db, 'restaurants', selectedRestaurantId, 'stockMovements', generateLogId() + `-${activatedCount}`),
        {
          restaurantId: selectedRestaurantId,
          menuItemId: plan.menuItemId,
          menuItemName: plan.menuItemRecord.name,
          actorUid: currentUser.uid,
          actorName: (currentUser.displayName || currentUser.email || 'Owner').slice(0, 120),
          actorRole: isAdmin ? 'admin' : 'owner',
          reason: 'initial_stock',
          previousQty: 0,
          changeQty: plan.totalStockQty,
          newQty: plan.totalStockQty,
          note: 'Added from Ready-Made Food Catalogue',
          createdAt: serverTimestamp(),
        }
      );

      activatedCount += 1;
    }

    await batch.commit();
    return { activatedCount };
  };

  const replaceMenuItemImage = async (
    menuItemId: string,
    imageUrl: string,
    altText?: string
  ) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) {
      throw new Error('Only the restaurant owner can replace item images.');
    }
    const cleanUrl = imageUrl.trim().slice(0, 500);
    if (!cleanUrl || (!cleanUrl.startsWith('https://') && !cleanUrl.startsWith('/'))) {
      throw new Error('Provide a valid https:// or local asset image path.');
    }
    const now = Date.now();
    const docId = buildRestaurantFoodDocId(selectedRestaurantId, menuItemId);
    const batch = writeBatch(db);
    batch.update(doc(db, 'restaurants', selectedRestaurantId, 'menuItems', menuItemId), {
      imageUrl: cleanUrl,
      primaryImageUrl: cleanUrl,
      imageSource: 'restaurant_owned_upload',
      imageLicenseStatus: 'restaurant_owned',
      imageVerificationStatus: 'verified_unique',
      imageAltText: (altText || 'Restaurant uploaded dish photo').slice(0, 200),
      imageUpdatedAt: now,
      updatedAt: serverTimestamp(),
    });
    if (restaurantFoodItems.some((r) => r.id === docId)) {
      batch.update(doc(db, 'restaurantMenuItems', docId), {
        imageUrl: cleanUrl,
        primaryImageUrl: cleanUrl,
        imageSource: 'restaurant_owned_upload',
        imageLicenseStatus: 'restaurant_owned',
        imageVerificationStatus: 'verified_unique',
        imageAltText: (altText || 'Restaurant uploaded dish photo').slice(0, 200),
        imageUpdatedAt: now,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  };

  const toggleRestaurantFoodItemActive = async (
    menuItemId: string,
    nextActive: boolean
  ) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) {
      throw new Error('Only the restaurant owner can activate or deactivate menu items.');
    }
    const item = menuItems.find((m) => m.id === menuItemId);
    const rItem = restaurantFoodItems.find((r) => r.menuItemId === menuItemId);
    const name = rItem?.name || item?.name || menuItemId;
    const cat = rItem?.category || item?.category || 'Menu';
    const docId = buildRestaurantFoodDocId(selectedRestaurantId, menuItemId);
    const isAvail = nextActive && (item?.stockQty ?? rItem?.stockQty ?? 0) > 0;

    const batch = writeBatch(db);
    batch.update(doc(db, 'restaurants', selectedRestaurantId, 'menuItems', menuItemId), {
      isAvailable: isAvail,
      updatedAt: serverTimestamp(),
    });
    if (rItem) {
      batch.update(doc(db, 'restaurantMenuItems', docId), {
        isActive: nextActive,
        isAvailable: isAvail,
        updatedAt: serverTimestamp(),
      });
    }
    if (restaurantFoodStock.some((s) => s.id === docId)) {
      batch.update(doc(db, 'restaurantStock', docId), {
        isActive: nextActive,
        isAvailable: isAvail,
        lastUpdatedByUid: currentUser.uid,
        lastUpdatedByName: (currentUser.displayName || currentUser.email || 'Owner').slice(0, 120),
        lastUpdatedByRole: isAdmin ? 'admin' : 'owner',
        updatedAt: serverTimestamp(),
      });
    }
    const auditId = `del-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const entry = buildItemDeletionAuditEntry({
      auditId,
      restaurantId: selectedRestaurantId,
      menuItemId,
      itemName: name,
      category: cat,
      action: nextActive ? 'reactivated' : 'deactivated',
      actorUid: currentUser.uid,
      actorName: currentUser.displayName || currentUser.email || 'Owner',
      actorRole: isAdmin ? 'admin' : 'owner',
      reason: nextActive ? 'Reactivated on customer menu' : 'Deactivated from customer menu',
      hasHistoricalOrders: orders.some((o) => o.items.some((l) => l.menuItemId === menuItemId)),
      createdAt: Date.now(),
    });
    batch.set(doc(db, 'itemDeletionAuditLogs', auditId), {
      ...entry,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  };

  const archiveMenuItem = async (menuItemId: string, reason = 'Archived by owner') => {
    if (!selectedRestaurantId || !currentUser || !isOwner) {
      throw new Error('Only the restaurant owner can archive menu items.');
    }
    const item = menuItems.find((m) => m.id === menuItemId);
    const rItem = restaurantFoodItems.find((r) => r.menuItemId === menuItemId);
    if (!item && !rItem) throw new Error('Menu item not found.');

    const safety = checkItemDeletionSafety(menuItemId, orders);
    const snapshot = buildArchiveSnapshotRecord({
      restaurantId: selectedRestaurantId,
      menuItemId,
      masterProductId: rItem?.masterProductId ?? null,
      name: rItem?.name || item!.name,
      category: rItem?.category || item!.category,
      categoryId: rItem?.categoryId || item?.categoryId || 'cat-custom',
      description: rItem?.description || item?.description || '',
      dietary: rItem?.dietary || item?.dietary || 'veg',
      sellingPrice: rItem?.sellingPrice || item?.price || 1,
      prepTimeMinutes: rItem?.prepTimeMinutes || item?.prepTimeMinutes || 10,
      imageUrl: rItem?.imageUrl || item?.imageUrl || '',
      hasVariants: Boolean(rItem?.hasVariants || item?.hasVariants),
      variants: rItem?.variants || item?.variants || [],
      stockQty: rItem?.stockQty ?? item?.stockQty ?? 0,
      lowStockThreshold: rItem?.lowStockThreshold ?? item?.lowStockThreshold ?? 4,
      archiveReason: reason,
      archivedByUid: currentUser.uid,
      archivedByName: currentUser.displayName || currentUser.email || 'Owner',
      archivedAt: Date.now(),
      originalCreatedAt: rItem?.createdAt ?? item?.createdAt ?? Date.now(),
    });

    const docId = buildRestaurantFoodDocId(selectedRestaurantId, menuItemId);
    const batch = writeBatch(db);
    batch.set(doc(db, 'archivedMenuItems', snapshot.id), {
      ...snapshot,
      archivedAt: serverTimestamp(),
    });
    if (item) {
      batch.delete(doc(db, 'restaurants', selectedRestaurantId, 'menuItems', menuItemId));
    }
    if (rItem) {
      batch.delete(doc(db, 'restaurantMenuItems', docId));
    }
    if (restaurantFoodStock.some((s) => s.id === docId)) {
      batch.delete(doc(db, 'restaurantStock', docId));
    }
    for (const vr of restaurantFoodVariants.filter((v) => v.menuItemId === menuItemId)) {
      batch.delete(doc(db, 'restaurantItemVariants', vr.id));
    }
    const auditId = `del-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const entry = buildItemDeletionAuditEntry({
      auditId,
      restaurantId: selectedRestaurantId,
      menuItemId,
      itemName: snapshot.name,
      category: snapshot.category,
      action: 'archived',
      actorUid: currentUser.uid,
      actorName: currentUser.displayName || currentUser.email || 'Owner',
      actorRole: isAdmin ? 'admin' : 'owner',
      reason,
      hasHistoricalOrders: safety.hasHistoricalOrders,
      createdAt: Date.now(),
    });
    batch.set(doc(db, 'itemDeletionAuditLogs', auditId), {
      ...entry,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  };

  const restoreArchivedMenuItem = async (archiveIdOrMenuItemId: string) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) {
      throw new Error('Only the restaurant owner can restore archived items.');
    }
    const archived = archivedMenuItems.find(
      (a) => a.id === archiveIdOrMenuItemId || a.menuItemId === archiveIdOrMenuItemId
    );
    if (!archived) throw new Error('Archived item not found.');

    const plan = buildRestoreFromArchivePlan({
      archived,
      actorUid: currentUser.uid,
      actorName: currentUser.displayName || currentUser.email || 'Owner',
      actorRole: isAdmin ? 'admin' : 'owner',
    });

    const batch = writeBatch(db);
    batch.set(doc(db, 'restaurantMenuItems', plan.restaurantMenuDocId), {
      ...plan.menuItemRecord,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const vr of plan.variantRecords) {
      batch.set(doc(db, 'restaurantItemVariants', vr.id), {
        ...vr,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'restaurantStock', plan.stockDocId), {
      ...plan.stockRecord,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'restaurants', selectedRestaurantId, 'menuItems', plan.menuItemId), {
      name: plan.menuItemRecord.name,
      category: plan.menuItemRecord.category,
      categoryId: plan.menuItemRecord.categoryId,
      description: plan.menuItemRecord.description,
      price: plan.effectiveSellingPrice,
      prepTimeMinutes: plan.menuItemRecord.prepTimeMinutes,
      dietary: plan.menuItemRecord.dietary,
      isAvailable: plan.isAvailable,
      stockQty: plan.totalStockQty,
      lowStockThreshold: plan.menuItemRecord.lowStockThreshold,
      stockStatus: plan.stockStatus,
      imageUrl: plan.menuItemRecord.imageUrl,
      hasVariants: plan.mirroredVariants.length > 0,
      variants: plan.mirroredVariants,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(db, 'archivedMenuItems', archived.id));

    const auditId = `del-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const entry = buildItemDeletionAuditEntry({
      auditId,
      restaurantId: selectedRestaurantId,
      menuItemId: archived.menuItemId,
      itemName: archived.name,
      category: archived.category,
      action: 'restored',
      actorUid: currentUser.uid,
      actorName: currentUser.displayName || currentUser.email || 'Owner',
      actorRole: isAdmin ? 'admin' : 'owner',
      reason: 'Restored from archive to active menu',
      hasHistoricalOrders: orders.some((o) =>
        o.items.some((l) => l.menuItemId === archived.menuItemId)
      ),
      createdAt: Date.now(),
    });
    batch.set(doc(db, 'itemDeletionAuditLogs', auditId), {
      ...entry,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  };

  const permanentlyDeleteMenuItem = async (
    menuItemId: string,
    typedConfirmName: string,
    reason = 'Permanently deleted by owner'
  ) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) {
      throw new Error('Only the restaurant owner can permanently delete menu items.');
    }
    const item = menuItems.find((m) => m.id === menuItemId);
    const rItem = restaurantFoodItems.find((r) => r.menuItemId === menuItemId);
    const archived = archivedMenuItems.find((a) => a.menuItemId === menuItemId);
    const expectedName = rItem?.name || item?.name || archived?.name;
    const categoryName = rItem?.category || item?.category || archived?.category || 'Menu';
    if (!expectedName) throw new Error('Menu item not found.');

    if (!isConfirmedDeletionNameMatch(expectedName, typedConfirmName)) {
      throw new Error(`Type the exact item name "${expectedName}" to confirm permanent deletion.`);
    }

    const safety = checkItemDeletionSafety(menuItemId, orders);
    if (!safety.canPermanentlyDelete) {
      throw new Error(safety.blockingReason || 'Cannot delete item referenced in active orders.');
    }

    const docId = buildRestaurantFoodDocId(selectedRestaurantId, menuItemId);
    const batch = writeBatch(db);
    if (item) {
      batch.delete(doc(db, 'restaurants', selectedRestaurantId, 'menuItems', menuItemId));
    }
    if (rItem) {
      batch.delete(doc(db, 'restaurantMenuItems', docId));
    }
    if (restaurantFoodStock.some((s) => s.id === docId)) {
      batch.delete(doc(db, 'restaurantStock', docId));
    }
    for (const vr of restaurantFoodVariants.filter((v) => v.menuItemId === menuItemId)) {
      batch.delete(doc(db, 'restaurantItemVariants', vr.id));
    }
    if (archived) {
      batch.delete(doc(db, 'archivedMenuItems', archived.id));
    }

    // Historical orders, bills, stock movements, and audit logs remain strictly untouched!
    const auditId = `del-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const entry = buildItemDeletionAuditEntry({
      auditId,
      restaurantId: selectedRestaurantId,
      menuItemId,
      itemName: expectedName,
      category: categoryName,
      action: 'permanent_delete',
      actorUid: currentUser.uid,
      actorName: currentUser.displayName || currentUser.email || 'Owner',
      actorRole: isAdmin ? 'admin' : 'owner',
      reason,
      hasHistoricalOrders: safety.hasHistoricalOrders,
      createdAt: Date.now(),
    });
    batch.set(doc(db, 'itemDeletionAuditLogs', auditId), {
      ...entry,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  };

  // ==================== DELIVERY MANAGEMENT ACTIONS ====================

  const saveDeliverySettings = async (
    patch: Partial<Omit<DeliverySettingsRecord, 'id' | 'restaurantId' | 'updatedByUid' | 'updatedAt'>>
  ) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) {
      throw new Error('Only the restaurant owner can update delivery settings.');
    }
    const base: DeliverySettingsRecord = deliverySettings ?? {
      id: selectedRestaurantId,
      restaurantId: selectedRestaurantId,
      modesEnabled: { own_delivery: true, third_party: false, self_pickup: true, restaurant_managed: true },
      defaultMode: 'own_delivery',
      chargeStrategy: 'zone',
      fixedDeliveryCharge: 35,
      freeDeliveryAbove: 499,
      minDeliveryOrder: 149,
      promoDeliveryDiscount: 0,
      promoLabel: '',
      codEnabled: true,
      codMaxAmount: 2000,
      autoAssignEnabled: true,
      restaurantLat: null,
      restaurantLng: null,
      mapsProviderStatus: 'external_link_only',
      updatedByUid: currentUser.uid,
      updatedAt: Date.now(),
    };
    await setDoc(doc(db, 'deliverySettings', selectedRestaurantId), {
      ...base,
      ...patch,
      id: selectedRestaurantId,
      restaurantId: selectedRestaurantId,
      updatedByUid: currentUser.uid,
      updatedAt: serverTimestamp(),
    });
  };

  const upsertDeliveryZone = async (
    zone: Partial<DeliveryZoneRecord> & Pick<DeliveryZoneRecord, 'name' | 'deliveryCharge'>
  ) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) {
      throw new Error('Only the restaurant owner can manage delivery zones.');
    }
    const zoneId =
      zone.id || `${selectedRestaurantId}__zone-${normalizeFoodSlug(zone.name).slice(0, 32)}-${String(Date.now()).slice(-4)}`;
    await setDoc(
      doc(db, 'deliveryZones', zoneId),
      {
        id: zoneId,
        restaurantId: selectedRestaurantId,
        name: zone.name.trim().slice(0, 80),
        description: (zone.description || '').slice(0, 200),
        pinCodes: zone.pinCodes ?? [],
        radiusKm: Math.max(0.5, Number(zone.radiusKm ?? 5)),
        minOrderAmount: Math.max(0, Number(zone.minOrderAmount ?? 0)),
        deliveryCharge: Math.max(0, Number(zone.deliveryCharge ?? 0)),
        freeAboveAmount: Math.max(0, Number(zone.freeAboveAmount ?? 0)),
        surgeCharge: Math.max(0, Number(zone.surgeCharge ?? 0)),
        surgeActive: Boolean(zone.surgeActive),
        etaMinutes: Math.max(10, Number(zone.etaMinutes ?? 35)),
        distanceSlabs: zone.distanceSlabs ?? [],
        isActive: zone.isActive !== false,
        createdAt: zone.id ? Timestamp.fromMillis(zone.createdAt ?? Date.now()) : serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  };

  const deleteDeliveryZone = async (zoneId: string) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) return;
    await deleteDoc(doc(db, 'deliveryZones', zoneId));
  };

  const upsertDeliveryPartner = async (
    partner: Partial<DeliveryPartnerRecord> & Pick<DeliveryPartnerRecord, 'providerKey' | 'name'>
  ) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) return;
    const partnerId = partner.id || `${selectedRestaurantId}__partner-${partner.providerKey}`;
    const tpl = DEFAULT_DELIVERY_PARTNER_TEMPLATES.find((t) => t.providerKey === partner.providerKey);
    await setDoc(
      doc(db, 'deliveryPartners', partnerId),
      {
        id: partnerId,
        restaurantId: selectedRestaurantId,
        providerKey: partner.providerKey,
        name: partner.name.trim().slice(0, 80),
        connected: false, // Never fake connected without backend API credentials
        credentialStatus: 'credentials_required',
        baseFeeNote: partner.baseFeeNote || tpl?.baseFeeNote || 'API credentials required',
        isEnabled: Boolean(partner.isEnabled),
        webhookConfigured: false,
        notes: (partner.notes || '').slice(0, 300),
        createdAt: partner.id ? Timestamp.fromMillis(partner.createdAt ?? Date.now()) : serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  };

  const upsertDeliveryStaff = async (
    staff: Partial<DeliveryStaffRecord> & Pick<DeliveryStaffRecord, 'name' | 'phone'>
  ) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) {
      throw new Error('Only the restaurant owner can manage delivery staff.');
    }
    const staffId =
      staff.id || `${selectedRestaurantId}__rider-${normalizeFoodSlug(staff.name).slice(0, 24)}-${String(Date.now()).slice(-4)}`;
    await setDoc(
      doc(db, 'deliveryStaff', staffId),
      {
        id: staffId,
        restaurantId: selectedRestaurantId,
        uid: staff.uid?.trim() || null,
        name: staff.name.trim().slice(0, 100),
        email: (staff.email || '').trim().slice(0, 160),
        phone: staff.phone.trim().slice(0, 24),
        vehicleType: staff.vehicleType || 'bike',
        vehicleNumber: (staff.vehicleNumber || '').trim().slice(0, 24),
        assignedArea: (staff.assignedArea || '').trim().slice(0, 80),
        shiftStatus: staff.shiftStatus || 'on_shift',
        isAvailable: staff.isAvailable !== false,
        isActive: staff.isActive !== false,
        ratingAvg: staff.ratingAvg ?? 0,
        ratingCount: staff.ratingCount ?? 0,
        completedCount: staff.completedCount ?? 0,
        failedCount: staff.failedCount ?? 0,
        incentivePerDelivery: Math.max(0, Number(staff.incentivePerDelivery ?? 25)),
        incentiveBalance: Math.max(0, Number(staff.incentiveBalance ?? 0)),
        locationSharingEnabled: Boolean(staff.locationSharingEnabled),
        lastLat: staff.lastLat ?? null,
        lastLng: staff.lastLng ?? null,
        lastLocationAt: staff.lastLocationAt ? Timestamp.fromMillis(staff.lastLocationAt) : null,
        createdAt: staff.id ? Timestamp.fromMillis(staff.createdAt ?? Date.now()) : serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  };

  const toggleDeliveryStaffShift = async (
    staffId: string,
    shiftStatus: 'on_shift' | 'off_shift',
    isAvailable: boolean
  ) => {
    await updateDoc(doc(db, 'deliveryStaff', staffId), {
      shiftStatus,
      isAvailable: shiftStatus === 'on_shift' ? isAvailable : false,
      updatedAt: serverTimestamp(),
    });
  };

  const updateDeliveryStaffLocationConsent = async (
    staffId: string,
    enabled: boolean,
    lat?: number | null,
    lng?: number | null
  ) => {
    await updateDoc(doc(db, 'deliveryStaff', staffId), {
      locationSharingEnabled: enabled,
      lastLat: enabled && lat != null ? lat : null,
      lastLng: enabled && lng != null ? lng : null,
      lastLocationAt: enabled && lat != null && lng != null ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  };

  const saveCustomerAddress = async (
    addr: Partial<CustomerAddressRecord> &
      Pick<CustomerAddressRecord, 'label' | 'fullAddress' | 'pinCode' | 'contactPhone'>
  ): Promise<CustomerAddressRecord> => {
    if (!selectedRestaurantId || !currentUser || !currentUser.emailVerified) {
      throw new Error('Sign in to save delivery addresses.');
    }
    const id = addr.id || `addr-${currentUser.uid.slice(0, 8)}-${Date.now()}`;
    const record: CustomerAddressRecord = {
      id,
      restaurantId: selectedRestaurantId,
      customerUid: currentUser.uid,
      label: addr.label,
      recipientName: (addr.recipientName || currentUser.displayName || 'Customer').slice(0, 100),
      contactPhone: addr.contactPhone.trim().slice(0, 24),
      fullAddress: addr.fullAddress.trim().slice(0, 400),
      landmark: (addr.landmark || '').trim().slice(0, 160),
      instructions: (addr.instructions || '').trim().slice(0, 240),
      pinCode: addr.pinCode.trim().slice(0, 12),
      lat: addr.lat ?? null,
      lng: addr.lng ?? null,
      isDefault: Boolean(addr.isDefault),
      createdAt: addr.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    };
    await setDoc(doc(db, 'customerAddresses', id), {
      ...record,
      createdAt: addr.id ? Timestamp.fromMillis(record.createdAt) : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return record;
  };

  const deleteCustomerAddress = async (addressId: string) => {
    await deleteDoc(doc(db, 'customerAddresses', addressId));
  };

  const assignDeliveryStaff = async (orderId: string, staffId: string) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) {
      throw new Error('Only the restaurant owner can assign delivery staff.');
    }
    const staff = deliveryStaff.find((s) => s.id === staffId);
    if (!staff) throw new Error('Delivery staff member not found.');

    const delRef = doc(db, 'deliveryOrders', orderId);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(delRef);
      if (!snap.exists()) throw new Error('Delivery order not found.');
      const cur = snap.data();
      if (cur.deliveryStatus === 'delivered' || cur.deliveryStatus === 'cancelled') {
        throw new Error('Cannot assign a completed or cancelled order.');
      }
      const hist = Array.isArray(cur.statusHistory) ? (cur.statusHistory as DeliveryStatusHistoryEntry[]) : [];
      tx.update(delRef, {
        assignedStaffId: staff.id,
        assignedStaffUid: staff.uid || null,
        assignedStaffName: staff.name,
        assignedStaffPhone: staff.phone,
        deliveryStatus: 'assigned',
        statusHistory: [
          ...hist,
          {
            status: 'assigned',
            actorUid: currentUser.uid,
            actorRole: isAdmin ? 'admin' : 'owner',
            note: `Assigned to ${staff.name}`,
            timestamp: Date.now(),
          },
        ],
        updatedAt: serverTimestamp(),
      });
    });
  };

  const autoAssignDeliveryOrder = async (orderId: string): Promise<DeliveryStaffRecord | null> => {
    const order = deliveryOrders.find((o) => o.id === orderId);
    if (!order) throw new Error('Delivery order not found.');
    const activeCounts: Record<string, number> = {};
    for (const o of deliveryOrders) {
      if (
        o.assignedStaffId &&
        o.deliveryStatus !== 'delivered' &&
        o.deliveryStatus !== 'failed' &&
        o.deliveryStatus !== 'cancelled'
      ) {
        activeCounts[o.assignedStaffId] = (activeCounts[o.assignedStaffId] ?? 0) + 1;
      }
    }
    const best = selectBestDeliveryStaff({
      staffList: deliveryStaff,
      activeOrderCountsByStaffId: activeCounts,
      zoneName: order.zoneName,
    });
    if (!best) return null;
    await assignDeliveryStaff(orderId, best.id);
    return best;
  };

  const respondToDeliveryAssignment = async (
    orderId: string,
    accept: boolean,
    rejectReason?: string
  ) => {
    if (!currentUser) return;
    const delRef = doc(db, 'deliveryOrders', orderId);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(delRef);
      if (!snap.exists()) throw new Error('Delivery order not found.');
      const cur = snap.data();
      const hist = Array.isArray(cur.statusHistory) ? (cur.statusHistory as DeliveryStatusHistoryEntry[]) : [];
      if (accept) {
        tx.update(delRef, {
          deliveryStatus: 'accepted',
          acceptedAt: serverTimestamp(),
          statusHistory: [
            ...hist,
            {
              status: 'accepted',
              actorUid: currentUser.uid,
              actorRole: 'delivery',
              note: 'Rider accepted assignment',
              timestamp: Date.now(),
            },
          ],
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(delRef, {
          deliveryStatus: 'ready_for_pickup',
          failureNote: rejectReason || 'Rider declined assignment',
          statusHistory: [
            ...hist,
            {
              status: 'ready_for_pickup',
              actorUid: currentUser.uid,
              actorRole: 'delivery',
              note: `Rider declined: ${rejectReason || 'Busy'}`,
              timestamp: Date.now(),
            },
          ],
          updatedAt: serverTimestamp(),
        });
      }
    });
  };

  const updateDeliveryStatus = async (
    orderId: string,
    nextStatus: DeliveryStatus,
    note?: string
  ) => {
    if (!currentUser) return;
    const delRef = doc(db, 'deliveryOrders', orderId);
    const actorRole: DeliveryStatusHistoryEntry['actorRole'] = isAdmin
      ? 'admin'
      : isOwner
      ? 'owner'
      : isKitchen
      ? 'kitchen'
      : 'delivery';

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(delRef);
      if (!snap.exists()) throw new Error('Delivery order not found.');
      const cur = snap.data();
      const check = evaluateDeliveryStatusTransition(cur.deliveryStatus as DeliveryStatus, nextStatus);
      if (!check.allowed) throw new Error(check.reason);
      const hist = Array.isArray(cur.statusHistory) ? (cur.statusHistory as DeliveryStatusHistoryEntry[]) : [];
      const patch: Record<string, unknown> = {
        deliveryStatus: nextStatus,
        statusHistory: [
          ...hist,
          {
            status: nextStatus,
            actorUid: currentUser.uid,
            actorRole,
            note: (note || `Status updated to ${nextStatus}`).slice(0, 200),
            timestamp: Date.now(),
          },
        ],
        updatedAt: serverTimestamp(),
      };
      if (nextStatus === 'picked_up') patch.pickedUpAt = serverTimestamp();
      if (nextStatus === 'delivered') patch.deliveredAt = serverTimestamp();
      tx.update(delRef, patch);
    });
  };

  const submitCodCollection = async (orderId: string, collectedAmount: number) => {
    if (!currentUser) return;
    await updateDoc(doc(db, 'deliveryOrders', orderId), {
      codStatus: 'submitted',
      codCollectedAmount: Math.max(0, Math.round(collectedAmount * 100) / 100),
      updatedAt: serverTimestamp(),
    });
  };

  const verifyCodCollection = async (
    orderId: string,
    verifiedAmount: number,
    note?: string
  ) => {
    if (!selectedRestaurantId || !currentUser || !isOwner) {
      throw new Error('Only the restaurant owner can verify COD cash reconciliation.');
    }
    const delOrder = deliveryOrders.find((o) => o.id === orderId);
    if (!delOrder) throw new Error('Delivery order not found.');
    const result = reconcileCodSettlement(delOrder.totalAmount, verifiedAmount);
    await updateDoc(doc(db, 'deliveryOrders', orderId), {
      codStatus: result.status,
      codCollectedAmount: result.collected,
      codShortAmount: result.shortAmount,
      codAuditNote: (note || (result.status === 'short' ? `Cash short by ₹${result.shortAmount}` : 'Cash reconciled in full')).slice(0, 240),
      codVerifiedByUid: currentUser.uid,
      codVerifiedAt: serverTimestamp(),
      paymentStatus: result.status === 'verified' ? 'verified' : delOrder.paymentStatus,
      updatedAt: serverTimestamp(),
    });
  };

  const reportDeliveryFailureOrCancel = async (
    orderId: string,
    status: 'failed' | 'cancelled',
    reason: DeliveryFailureReason,
    note: string,
    resolutionAction: DeliveryResolutionAction = 'none'
  ) => {
    if (!currentUser) return;
    if (!note.trim()) throw new Error('A reason note is required for failed or cancelled deliveries.');
    const actorRole: DeliveryStatusHistoryEntry['actorRole'] = isAdmin
      ? 'admin'
      : isOwner
      ? 'owner'
      : 'delivery';
    const delRef = doc(db, 'deliveryOrders', orderId);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(delRef);
      if (!snap.exists()) throw new Error('Delivery order not found.');
      const cur = snap.data();
      const hist = Array.isArray(cur.statusHistory) ? (cur.statusHistory as DeliveryStatusHistoryEntry[]) : [];
      tx.update(delRef, {
        deliveryStatus: status,
        failureReason: reason,
        failureNote: note.trim().slice(0, 300),
        resolutionAction,
        statusHistory: [
          ...hist,
          {
            status,
            actorUid: currentUser.uid,
            actorRole,
            note: `${reason}: ${note.trim()}`.slice(0, 220),
            timestamp: Date.now(),
          },
        ],
        updatedAt: serverTimestamp(),
      });
    });
  };

  const submitDeliveryFeedback = async (
    orderId: string,
    rating: number,
    feedback: string
  ) => {
    if (!currentUser) return;
    const clamped = Math.max(1, Math.min(5, Math.round(rating)));
    await updateDoc(doc(db, 'deliveryOrders', orderId), {
      rating: clamped,
      feedback: feedback.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  };

  return (
    <VendorEaseContext.Provider
      value={{
        activeRole,
        setActiveRole,
        authReady,
        currentUser,
        authError,
        signInWithGoogle,
        signOutUser,
        isAdmin,
        isOwner,
        isKitchen,
        isDeliveryStaff,
        isActiveStaff,
        isDeactivatedStaff,
        currentStaffRole,
        staffPermissions,
        hasPermission,
        staffRoleLoaded,
        restaurants,
        restaurantsLoading,
        selectedRestaurantId,
        setSelectedRestaurantId,
        restaurant,
        categories,
        categoriesLoading,
        menuItems,
        menuLoading,
        stockMovements,
        tables,
        seats,
        diningSessions,
        activeCustomerTableSession,
        setCustomerLookupTableId,
        wifiSettings,
        orders,
        ordersLoading,
        kitchenTickets,
        auditLogs,
        staffMembers,
        ownerPrivateSettings,
        staffPrivateRecords,
        staffActivityLogs,
        myCustomerProfile,
        customerProfiles,
        upsertMyCustomerProfile,
        requestMyDataDeletion,
        deleteMyCustomerProfile,
        updateCustomerOwnerNotes,
        deleteCustomerRecordAsOwner,
        punchlines,
        replenishPunchlines,
        addCustomPunchline,
        cart,
        customers,
        qrTableSession,
        isQrLockedTable,
        simulateTableQrScan,
        clearQrSimulation,
        firebaseMeta: FIREBASE_META,
        createRestaurant,
        seedSampleRestaurant,
        seedDefaultCategories,
        seedSampleTablesAndWifi,
        updateRestaurantProfile,
        updateMerchantUpiSettings,
        saveWifiSettings,
        createCategory,
        updateCategory,
        reorderCategories,
        deleteCategory,
        createTable,
        updateTableDetails,
        deleteTable,
        regenerateTableQr,
        updateSeatStatus,
        vacateSeatToCleaning,
        completeSeatCleaning,
        markTableCleaning,
        markTableFree,
        markTableReserved,
        updateSessionSplit,
        upsertStaffMember,
        removeStaffMember,
        addMenuItem,
        updateMenuItem,
        deleteMenuItem,
        updateItemStock,
        updateItemAvailability,
        addToCart,
        updateCartQuantity,
        clearCart,
        placeCustomerOrder,
        submitCustomerPayment,
        verifyOrderPaymentAmount,
        verifyOrderPayment,
        approveOrderForKitchen,
        rejectOrderPayment,
        advanceKitchenOrder,
        beverageBrands: mergedBeverageCatalogue.brands,
        beverageProducts: mergedBeverageCatalogue.products,
        beverageVariants: mergedBeverageCatalogue.variants,
        beverageInventory,
        beverageStockHistory,
        activateBeverageVariants,
        updateBeverageInventoryItem,
        adjustBeverageStock,
        bulkAdjustBeverageStock,
        createCustomBeverageEntry,
        approveCustomBeverageEntry,
        importBeverageCatalogCsv,
        exportBeverageCatalogCsv,
        addBeverageToCart,
        masterFoodCategories: mergedFoodCatalogue.categories,
        masterFoodProducts: mergedFoodCatalogue.products,
        masterFoodVariants: mergedFoodCatalogue.variants,
        restaurantFoodItems,
        restaurantFoodVariants,
        restaurantFoodStock,
        archivedMenuItems,
        itemDeletionAuditLogs,
        bulkActivateMasterFoodItems,
        replaceMenuItemImage,
        toggleRestaurantFoodItemActive,
        archiveMenuItem,
        restoreArchivedMenuItem,
        permanentlyDeleteMenuItem,
        currentDeliveryStaffProfile,
        deliverySettings,
        deliveryZones,
        deliveryPartners,
        deliveryStaff,
        deliveryOrders,
        customerAddresses,
        saveDeliverySettings,
        upsertDeliveryZone,
        deleteDeliveryZone,
        upsertDeliveryPartner,
        upsertDeliveryStaff,
        toggleDeliveryStaffShift,
        updateDeliveryStaffLocationConsent,
        saveCustomerAddress,
        deleteCustomerAddress,
        assignDeliveryStaff,
        autoAssignDeliveryOrder,
        respondToDeliveryAssignment,
        updateDeliveryStatus,
        submitCodCollection,
        verifyCodCollection,
        reportDeliveryFailureOrCancel,
        submitDeliveryFeedback,
        toggleStaffActive,
        updateStaffPermissions,
        saveOwnerPrivateSettings,
        saveStaffPrivateRecord,
        logStaffActivity,
      }}
    >
      {children}
    </VendorEaseContext.Provider>
  );
}

export function useVendorEase() {
  const ctx = useContext(VendorEaseContext);
  if (!ctx) {
    throw new Error('useVendorEase must be used within VendorEaseProvider');
  }
  return ctx;
}
