export type RoleView = 'owner' | 'kitchen' | 'delivery' | 'customer';

export type StaffRole = 'owner' | 'kitchen' | 'delivery';

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export type CategoryGroup = 'food' | 'beverage';

export type CategoryIconName =
  | 'pizza'
  | 'burger'
  | 'sandwich'
  | 'pasta'
  | 'momos'
  | 'chinese'
  | 'south_indian'
  | 'north_indian'
  | 'snacks'
  | 'starters'
  | 'main_course'
  | 'desserts'
  | 'cold_drinks'
  | 'juices'
  | 'mocktails'
  | 'shakes'
  | 'tea_coffee'
  | 'water'
  | 'utensils';

export interface MenuCategory {
  id: string;
  restaurantId: string;
  name: string;
  group: CategoryGroup;
  iconName: CategoryIconName;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
  isDefault: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface MenuVariant {
  id: string;
  label: string;
  price: number;
  stockQty: number;
}

export interface MenuTopping {
  id: string;
  name: string;
  price: number;
  isVeg: boolean;
}

export type OrderStatus =
  | 'awaiting_payment_verification'
  | 'payment_verified'
  | 'preparing'
  | 'ready'
  | 'completed'
  | 'payment_rejected';

export type PaymentStatus =
  | 'unpaid'
  | 'payment_submitted'
  | 'partially_paid'
  | 'paid_awaiting_approval'
  | 'verified'
  | 'rejected';

export type KitchenStatus =
  | 'awaiting_payment'
  | 'awaiting_owner_approval'
  | 'approved_sent_to_kitchen'
  | 'preparing'
  | 'ready'
  | 'served';

export type SessionBillPaymentStatus = 'unpaid' | 'partially_paid' | 'paid';

export type AuditAction =
  | 'order_created'
  | 'customer_payment_submitted'
  | 'owner_partial_payment_verified'
  | 'owner_full_payment_verified'
  | 'owner_payment_rejected'
  | 'owner_approved_for_kitchen'
  | 'kitchen_preparing'
  | 'kitchen_ready'
  | 'kitchen_served'
  | 'seat_occupied'
  | 'seat_vacated_cleaning'
  | 'seat_cleaned_free';

export type StockMovementReason =
  | 'initial_stock'
  | 'manual_adjustment'
  | 'restock'
  | 'marked_out_of_stock'
  | 'order_approved_deduction';

export interface StockMovement {
  id: string;
  restaurantId: string;
  menuItemId: string;
  menuItemName: string;
  variantId?: string;
  variantLabel?: string;
  actorUid: string;
  actorName: string;
  actorRole: 'owner' | 'kitchen' | 'admin';
  reason: StockMovementReason;
  previousQty: number;
  changeQty: number;
  newQty: number;
  orderId?: string;
  orderNumber?: string;
  note: string;
  createdAt: number;
}

export type DietaryType = 'veg' | 'non_veg';

export type OrderType = 'dine_in' | 'takeaway' | 'delivery';

export type ImageLicenseStatus = 'generated_local' | 'restaurant_owned' | 'category_reference' | 'requires_licensed_asset';

export type ImageVerificationStatus = 'verified_unique' | 'category_preview' | 'requires_approved_asset';

export interface ImageAssetMetadata {
  officialProductName?: string;
  primaryImageUrl?: string;
  secondaryImageUrl?: string;
  officialLogoUrl?: string;
  imageSource?: string;
  imageLicenseStatus?: ImageLicenseStatus;
  imageVerificationStatus?: ImageVerificationStatus;
  imageAltText?: string;
  imageUpdatedAt?: number;
}

export type TableManualState = 'active' | 'reserved' | 'cleaning';

export type DerivedTableStatus =
  | 'free'
  | 'partially_occupied'
  | 'fully_occupied'
  | 'reserved'
  | 'cleaning';

export type SeatStatus = 'free' | 'occupied' | 'reserved' | 'cleaning';

export type SplitMode = 'consolidated' | 'equal' | 'by_seat';

export type WifiEncryption = 'WPA' | 'WEP' | 'nopass';

export interface RestaurantProfile {
  id: string;
  ownerUid: string;
  name: string;
  tagline: string;
  address: string;
  phone: string;
  logoUrl: string;
  gstPercent: number;
  merchantUpiId: string;
  merchantAccountName: string;
  qrMode: 'upi_generated';
  qrUpdatedAt: number;
  isDemoSeed: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface RestaurantTable {
  id: string;
  restaurantId: string;
  tableNumber: string;
  section: string;
  capacity: number;
  manualState: TableManualState;
  qrToken: string;
  activeSessionId?: string | null;
  isDemoSeed?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface TableSeat {
  id: string;
  restaurantId: string;
  tableId: string;
  seatNumber: number;
  label: string;
  status: SeatStatus;
  currentOrderId?: string | null;
  currentSessionId?: string | null;
  occupiedAt?: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface SessionBillItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  variantLabel?: string;
  toppingNames?: string[];
  notes?: string;
}

export interface SessionOrderSummary {
  orderId: string;
  orderNumber: string;
  payerLabel: string;
  seatIds?: string[];
  seatLabels?: string[];
  isJointOrder: boolean;
  items?: SessionBillItem[];
  subtotal?: number;
  discountAmount?: number;
  taxAmount?: number;
  totalAmount: number;
  verifiedPaidAmount: number;
  outstandingAmount: number;
  paymentStatus: PaymentStatus;
  kitchenStatus: KitchenStatus;
  createdAt?: number;
}

export type PunchlineCategory =
  | 'food_humor'
  | 'hunger'
  | 'pizza'
  | 'cold_drinks'
  | 'dessert'
  | 'group_dining'
  | 'table'
  | 'chef'
  | 'checkout'
  | 'weekend'
  | 'late_night';

export type PunchlineStatus = 'unused' | 'used';

export interface PunchlineDocument {
  id: string;
  restaurantId: string;
  text: string;
  normalizedText: string;
  category: PunchlineCategory;
  status: PunchlineStatus;
  source: 'curated' | 'ai_generated' | 'owner_custom' | 'engine';
  createdAt: number;
  usedAt?: number;
  noRepeatUntil?: number;
  assignedBillNumber?: string;
  assignedTargetId?: string;
  assignedByUid?: string;
}

export type HindiNotificationEvent =
  | 'order_placed'
  | 'bill_generated'
  | 'payment_submitted'
  | 'payment_verified'
  | 'order_approved'
  | 'food_preparing'
  | 'food_ready'
  | 'food_served'
  | 'additional_order_added'
  | 'final_bill_updated';

export interface HindiNotificationItem {
  id: string;
  event: HindiNotificationEvent;
  text: string;
}

export interface DiningSession {
  id: string;
  restaurantId: string;
  tableId: string;
  tableNumber: string;
  billNumber?: string;
  punchlineId?: string;
  punchlineText?: string;
  punchlineCategory?: PunchlineCategory;
  status: 'active' | 'closed';
  splitMode: SplitMode;
  splitCount: number;
  subtotal?: number;
  discountAmount?: number;
  taxAmount?: number;
  consolidatedTotal: number;
  verifiedPaidTotal: number;
  outstandingTotal: number;
  billPaymentStatus: SessionBillPaymentStatus;
  orderCount: number;
  verifiedOrderCount: number;
  lastOrderId?: string;
  orderSummaries: SessionOrderSummary[];
  createdAt: number;
  updatedAt: number;
  closedAt?: number;
}

export interface WifiSettings {
  ssid: string;
  password: string;
  encryption: WifiEncryption;
  hidden: boolean;
  updatedByUid: string;
  updatedAt: number;
}

export interface QrTableSession {
  restaurantId: string;
  tableId: string;
  qrToken: string;
}

export interface StaffPermissions {
  canViewOrders: boolean;
  canUpdateOrderStatus: boolean;
  canViewStock: boolean;
  canUpdateStock: boolean;
  canManageTables: boolean;
  canViewAssignedDeliveries: boolean;
  canUpdateDeliveryStatus: boolean;
  canCollectCod: boolean;
  canViewPlatformOrders: boolean;
}

export type StaffPermissionKey = keyof StaffPermissions;

export interface StaffMember {
  uid: string;
  restaurantId?: string;
  email: string;
  displayName: string;
  phone?: string;
  role: StaffRole;
  isActive: boolean;
  permissions: StaffPermissions;
  lastLoginAt?: number;
  addedByUid: string;
  createdAt: number;
  updatedAt: number;
}

export interface StaffPrivateRecord {
  uid: string;
  restaurantId: string;
  employeeCode?: string;
  monthlySalary?: number;
  payoutAccountMasked?: string;
  emergencyContact?: string;
  hrNotes?: string;
  updatedByUid: string;
  updatedAt: number;
}

export interface OwnerPrivateSettings {
  restaurantId: string;
  ownerLegalName?: string;
  ownerPersonalPhone?: string;
  ownerPersonalEmail?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  accountHolderName?: string;
  payoutNotes?: string;
  confidentialNotes?: string;
  updatedByUid: string;
  updatedAt: number;
}

export type StaffActivityAction =
  | 'staff_login'
  | 'staff_logout'
  | 'staff_created'
  | 'staff_role_changed'
  | 'staff_permissions_updated'
  | 'staff_activated'
  | 'staff_deactivated'
  | 'stock_updated'
  | 'order_status_updated'
  | 'delivery_status_updated'
  | 'owner_private_updated'
  | 'staff_private_updated'
  | 'unauthorized_access_blocked';

export interface StaffActivityLog {
  id: string;
  restaurantId: string;
  actorUid: string;
  actorEmail?: string;
  actorName?: string;
  actorRole: StaffRole | 'customer' | 'admin' | 'anonymous';
  targetUid?: string;
  targetName?: string;
  action: StaffActivityAction;
  detail: string;
  createdAt: number;
}

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  categoryId?: string;
  description: string;
  price: number;
  regularPrice?: number;
  discountPrice?: number;
  prepTimeMinutes: number;
  dietary: DietaryType;
  isAvailable?: boolean;
  stockQty: number;
  lowStockThreshold: number;
  stockStatus: StockStatus;
  imageUrl?: string;
  visualVariant?: 'coffee' | 'fries' | 'dessert' | 'coldbrew' | 'plate';
  isFeatured?: boolean;
  isPopular?: boolean;
  isBestseller?: boolean;
  hasVariants?: boolean;
  variants?: MenuVariant[];
  toppings?: MenuTopping[];
  sortOrder?: number;
  officialProductName?: string;
  primaryImageUrl?: string;
  secondaryImageUrl?: string;
  officialLogoUrl?: string;
  imageSource?: string;
  imageLicenseStatus?: ImageLicenseStatus;
  imageVerificationStatus?: ImageVerificationStatus;
  imageAltText?: string;
  imageUpdatedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface CartItem {
  cartKey: string;
  menuItemId: string;
  sourceType?: 'menu_item' | 'beverage_inventory';
  beverageInventoryId?: string;
  brandName?: string;
  packSize?: string;
  logoUrl?: string;
  variantId?: string;
  variantLabel?: string;
  toppingIds?: string[];
  toppingNames?: string[];
  unitPrice?: number;
  regularUnitPrice?: number;
  quantity: number;
  notes?: string;
}

export interface OrderItem {
  menuItemId: string;
  sourceType?: 'menu_item' | 'beverage_inventory';
  beverageInventoryId?: string;
  brandName?: string;
  packSize?: string;
  logoUrl?: string;
  name: string;
  price: number;
  regularPrice?: number;
  discountSavings?: number;
  quantity: number;
  prepTimeMinutes: number;
  variantId?: string;
  variantLabel?: string;
  toppingNames?: string[];
  notes?: string;
}

export interface Order {
  id: string;
  restaurantId: string;
  orderNumber: string;
  billNumber?: string;
  punchlineId?: string;
  punchlineText?: string;
  punchlineCategory?: PunchlineCategory;
  customerUid: string;
  customerName: string;
  customerPhone: string;
  orderType: OrderType;
  tableId?: string;
  tableNumber?: string;
  seatIds?: string[];
  seatLabels?: string[];
  partySize?: number;
  sessionId?: string;
  qrToken?: string;
  isJointOrder: boolean;
  jointParticipants?: string[];
  items: OrderItem[];
  subtotal: number;
  discountAmount?: number;
  discountLabel?: string;
  taxAmount: number;
  totalAmount: number;
  submittedAmount: number;
  verifiedPaidAmount: number;
  outstandingAmount: number;
  paymentStatus: PaymentStatus;
  kitchenStatus: KitchenStatus;
  kitchenTicketIssued: boolean;
  status: OrderStatus;
  createdAt: number;
  updatedAt: number;
  verifiedByUid?: string;
  approvedByUid?: string;
  paymentVerifiedAt?: number;
  kitchenApprovedAt?: number;
  acceptedAt?: number;
  prepStartedAt?: number;
  readyAt?: number;
  completedAt?: number;
  upiReferenceInput?: string;
  rejectionReason?: string;
  kitchenNotes?: string;
  deliveryCharge?: number;
  deliveryDiscount?: number;
  paymentMethod?: DeliveryPaymentMethod;
  deliveryAddress?: string;
  pickupToken?: string;
  deliveryStatus?: DeliveryStatus;
  sourcePlatform?: 'vendorease' | ExternalOrderSource;
  externalOrderId?: string;
  entryMode?: 'direct' | 'webhook_api' | 'manual_fallback';
  splitBillId?: string;
}

export interface OrderAuditLog {
  id: string;
  restaurantId: string;
  orderId: string;
  orderNumber: string;
  sessionId?: string;
  actorUid: string;
  actorRole: 'customer' | 'owner' | 'kitchen' | 'admin';
  action: AuditAction;
  amount: number;
  previousPaymentStatus: PaymentStatus;
  newPaymentStatus: PaymentStatus;
  previousKitchenStatus: KitchenStatus;
  newKitchenStatus: KitchenStatus;
  note: string;
  createdAt: number;
}

export interface CustomerSummary {
  key: string;
  name: string;
  phone: string;
  totalOrders: number;
  verifiedOrders: number;
  totalSpend: number;
  lastOrderAt: number;
  favoriteItem: string;
}

export type BeverageCategory =
  | 'Cold Drinks'
  | 'Energy Drinks'
  | 'Fruit Juices'
  | 'Water & Soda'
  | 'Sports & Electrolytes'
  | 'Iced Tea & Mixers';

export type BeverageLogoStatus = 'verified_asset' | 'custom_uploaded' | 'brand_fallback';

export type CatalogueApprovalStatus = 'verified' | 'custom_pending' | 'custom_approved';

export type BeverageContainerType =
  | 'Can'
  | 'PET Bottle'
  | 'Glass Bottle'
  | 'Tetra Pak'
  | 'Pouch';

export interface BeverageBrand {
  id: string;
  name: string;
  normalizedName: string;
  primaryCategory: BeverageCategory;
  logoUrl: string;
  logoStatus: BeverageLogoStatus;
  brandAccentHex: string;
  approvalStatus: CatalogueApprovalStatus;
  ownerRestaurantId?: string | null;
  isPopular?: boolean;
  isActive: boolean;
  catalogueVersion: number;
  officialProductName?: string;
  primaryImageUrl?: string;
  secondaryImageUrl?: string;
  officialLogoUrl?: string;
  imageSource?: string;
  imageLicenseStatus?: ImageLicenseStatus;
  imageVerificationStatus?: ImageVerificationStatus;
  imageAltText?: string;
  imageUpdatedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface BeverageProduct {
  id: string;
  brandId: string;
  brandName: string;
  name: string;
  normalizedKey: string;
  category: BeverageCategory;
  description: string;
  dietary: DietaryType;
  logoUrl: string;
  logoStatus: BeverageLogoStatus;
  productImageUrl: string;
  approvalStatus: CatalogueApprovalStatus;
  ownerRestaurantId?: string | null;
  isActive: boolean;
  catalogueVersion: number;
  createdAt: number;
  updatedAt: number;
}

export interface BeverageVariant {
  id: string;
  brandId: string;
  productId: string;
  brandName: string;
  productName: string;
  category: BeverageCategory;
  packSize: string;
  normalizedPackKey: string;
  containerType: BeverageContainerType;
  barcodeGtin: string;
  description: string;
  logoUrl: string;
  logoStatus: BeverageLogoStatus;
  productImageUrl: string;
  approvalStatus: CatalogueApprovalStatus;
  ownerRestaurantId?: string | null;
  isActive: boolean;
  catalogueVersion: number;
  createdAt: number;
  updatedAt: number;
}

export interface RestaurantBeverageInventoryItem {
  id: string;
  restaurantId: string;
  brandId: string;
  productId: string;
  variantId: string;
  brandName: string;
  productName: string;
  category: BeverageCategory;
  packSize: string;
  containerType: BeverageContainerType;
  barcodeGtin: string;
  description: string;
  logoUrl: string;
  logoStatus: BeverageLogoStatus;
  productImageUrl: string;
  sellingPrice: number;
  stockQty: number;
  lowStockThreshold: number;
  stockStatus: StockStatus;
  isAvailable: boolean;
  isActive: boolean;
  approvalStatus: CatalogueApprovalStatus;
  createdAt: number;
  updatedAt: number;
}

export type BeverageStockReason =
  | 'initial_activation'
  | 'add_stock'
  | 'remove_stock'
  | 'manual_adjustment'
  | 'marked_out_of_stock'
  | 'marked_available'
  | 'price_updated'
  | 'order_approved_deduction';

export interface BeverageStockHistoryEntry {
  id: string;
  restaurantId: string;
  inventoryId: string;
  variantId: string;
  brandName: string;
  productName: string;
  packSize: string;
  previousQty: number;
  newQty: number;
  changeQty: number;
  changedByUid: string;
  changedByName: string;
  changedByRole: 'owner' | 'kitchen' | 'admin';
  reason: BeverageStockReason;
  orderId?: string;
  orderNumber?: string;
  note: string;
  createdAt: number;
}

// ==================== READY-MADE FOOD CATALOGUE & ITEM LIFECYCLE ====================

export interface MasterFoodCategory {
  id: string;
  code: string;
  name: string;
  group: 'food' | 'beverage';
  iconName: CategoryIconName;
  imageUrl: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
  catalogueVersion: number;
  createdAt: number;
  updatedAt: number;
}

export interface MasterFoodProduct extends ImageAssetMetadata {
  id: string;
  categoryId: string;
  categoryName: string;
  name: string;
  normalizedName: string;
  description: string;
  dietary: DietaryType;
  prepTimeMinutes: number;
  imageUrl: string;
  suggestedPrice: number;
  isPopular?: boolean;
  hasSuggestedVariants: boolean;
  isActive: boolean;
  catalogueVersion: number;
  createdAt: number;
  updatedAt: number;
}

export interface MasterFoodVariant {
  id: string;
  productId: string;
  categoryId: string;
  label: string;
  suggestedPrice: number;
  sortOrder: number;
  isDefault: boolean;
  isActive: boolean;
  catalogueVersion: number;
  createdAt: number;
  updatedAt: number;
}

export interface RestaurantMenuItemRecord extends ImageAssetMetadata {
  id: string;
  restaurantId: string;
  menuItemId: string;
  masterProductId: string | null;
  name: string;
  category: string;
  categoryId: string;
  description: string;
  dietary: DietaryType;
  sellingPrice: number;
  prepTimeMinutes: number;
  imageUrl: string;
  hasVariants: boolean;
  variants: MenuVariant[];
  stockQty: number;
  lowStockThreshold: number;
  stockStatus: StockStatus;
  isAvailable: boolean;
  isActive: boolean;
  createdByUid: string;
  createdAt: number;
  updatedAt: number;
}

export interface RestaurantItemVariantRecord {
  id: string;
  restaurantId: string;
  menuItemId: string;
  masterVariantId: string | null;
  label: string;
  sellingPrice: number;
  stockQty: number;
  lowStockThreshold: number;
  stockStatus: StockStatus;
  isAvailable: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export interface RestaurantStockRecord {
  id: string;
  restaurantId: string;
  menuItemId: string;
  itemName: string;
  category: string;
  stockQty: number;
  lowStockThreshold: number;
  stockStatus: StockStatus;
  isAvailable: boolean;
  isActive: boolean;
  lastUpdatedByUid: string;
  lastUpdatedByName: string;
  lastUpdatedByRole: 'owner' | 'kitchen' | 'admin';
  updatedAt: number;
}

export interface ArchivedMenuItemRecord {
  id: string;
  restaurantId: string;
  menuItemId: string;
  masterProductId: string | null;
  name: string;
  category: string;
  categoryId: string;
  description: string;
  dietary: DietaryType;
  sellingPrice: number;
  prepTimeMinutes: number;
  imageUrl: string;
  hasVariants: boolean;
  variants: MenuVariant[];
  stockQty: number;
  lowStockThreshold: number;
  archiveReason: string;
  archivedByUid: string;
  archivedByName: string;
  archivedAt: number;
  originalCreatedAt: number;
  imageSource?: string;
  imageLicenseStatus?: ImageLicenseStatus;
  imageVerificationStatus?: ImageVerificationStatus;
  imageAltText?: string;
}

export type ItemLifecycleAuditAction =
  | 'archived'
  | 'restored'
  | 'permanent_delete'
  | 'deactivated'
  | 'reactivated';

export interface ItemDeletionAuditLog {
  id: string;
  restaurantId: string;
  menuItemId: string;
  itemName: string;
  category: string;
  action: ItemLifecycleAuditAction;
  actorUid: string;
  actorName: string;
  actorRole: 'owner' | 'admin';
  reason: string;
  hasHistoricalOrders: boolean;
  historicalOrdersPreserved: boolean;
  createdAt: number;
}

// ==================== DELIVERY MANAGEMENT SYSTEM ====================

export type DeliveryFulfillmentMode =
  | 'own_delivery'
  | 'third_party'
  | 'self_pickup'
  | 'restaurant_managed';

export type DeliveryStatus =
  | 'order_received'
  | 'payment_verified'
  | 'accepted'
  | 'preparing'
  | 'ready_for_pickup'
  | 'assigned'
  | 'picked_up'
  | 'out_for_delivery'
  | 'arriving_soon'
  | 'delivered'
  | 'failed'
  | 'cancelled';

export type DeliveryPaymentMethod = 'upi_qr' | 'cod' | 'online_prepaid';

export type CodCollectionStatus =
  | 'not_applicable'
  | 'pending'
  | 'submitted'
  | 'verified'
  | 'short';

export type DeliveryFailureReason =
  | 'customer_unreachable'
  | 'wrong_address'
  | 'customer_rejected_order'
  | 'delivery_delay'
  | 'item_unavailable'
  | 'payment_failed'
  | 'staff_unavailable'
  | 'restaurant_cancelled'
  | 'other';

export type DeliveryResolutionAction =
  | 'none'
  | 'reattempt'
  | 'reassign'
  | 'refund_pending'
  | 'refunded'
  | 'cancelled_closed';

export interface DeliveryStatusHistoryEntry {
  status: DeliveryStatus;
  actorUid: string;
  actorRole: 'owner' | 'kitchen' | 'admin' | 'delivery' | 'customer' | 'system';
  note: string;
  timestamp: number;
}

export interface DeliverySettingsRecord {
  id: string;
  restaurantId: string;
  modesEnabled: Record<DeliveryFulfillmentMode, boolean>;
  defaultMode: DeliveryFulfillmentMode;
  chargeStrategy: 'zone' | 'fixed' | 'distance_slab';
  fixedDeliveryCharge: number;
  freeDeliveryAbove: number;
  minDeliveryOrder: number;
  promoDeliveryDiscount: number;
  promoLabel: string;
  codEnabled: boolean;
  codMaxAmount: number;
  autoAssignEnabled: boolean;
  restaurantLat: number | null;
  restaurantLng: number | null;
  mapsProviderStatus: 'external_link_only' | 'connected' | 'api_key_required';
  updatedByUid: string;
  updatedAt: number;
}

export interface DeliveryZoneRecord {
  id: string;
  restaurantId: string;
  name: string;
  description: string;
  pinCodes: string[];
  radiusKm: number;
  minOrderAmount: number;
  deliveryCharge: number;
  freeAboveAmount: number;
  surgeCharge: number;
  surgeActive: boolean;
  etaMinutes: number;
  distanceSlabs: Array<{ maxKm: number; charge: number }>;
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface DeliveryPartnerRecord {
  id: string;
  restaurantId: string;
  providerKey: 'shiprocket_quick' | 'borzo' | 'porter' | 'shadowfax' | 'custom_api';
  name: string;
  connected: boolean;
  credentialStatus: 'credentials_required' | 'connected' | 'disabled' | 'error';
  baseFeeNote: string;
  isEnabled: boolean;
  webhookConfigured: boolean;
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export interface DeliveryStaffRecord {
  id: string;
  restaurantId: string;
  uid: string | null;
  name: string;
  email: string;
  phone: string;
  vehicleType: 'bike' | 'scooter' | 'ev' | 'bicycle' | 'van';
  vehicleNumber: string;
  assignedArea: string;
  shiftStatus: 'on_shift' | 'off_shift';
  isAvailable: boolean;
  isActive: boolean;
  ratingAvg: number;
  ratingCount: number;
  completedCount: number;
  failedCount: number;
  incentivePerDelivery: number;
  incentiveBalance: number;
  locationSharingEnabled: boolean;
  lastLat: number | null;
  lastLng: number | null;
  lastLocationAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface DeliveryOrderRecord {
  id: string;
  restaurantId: string;
  orderId: string;
  orderNumber: string;
  billNumber?: string;
  customerUid: string;
  customerName: string;
  customerPhone: string;
  addressLabel: 'Home' | 'Work' | 'Other';
  deliveryAddress: string;
  landmark: string;
  instructions: string;
  pinCode: string;
  destLat: number | null;
  destLng: number | null;
  zoneId: string | null;
  zoneName: string | null;
  fulfillmentMode: DeliveryFulfillmentMode;
  deliveryStatus: DeliveryStatus;
  paymentMethod: DeliveryPaymentMethod;
  paymentStatus: PaymentStatus;
  foodSubtotal: number;
  taxAmount: number;
  discountAmount: number;
  deliveryCharge: number;
  deliveryDiscount: number;
  surgeCharge: number;
  totalAmount: number;
  codStatus: CodCollectionStatus;
  codCollectedAmount: number;
  codShortAmount: number;
  codAuditNote?: string;
  codVerifiedByUid: string | null;
  codVerifiedAt: number | null;
  assignedStaffId: string | null;
  assignedStaffUid: string | null;
  assignedStaffName: string | null;
  assignedStaffPhone: string | null;
  partnerId: string | null;
  partnerName: string | null;
  externalTrackingId: string | null;
  externalTrackingUrl: string | null;
  pickupToken: string | null;
  etaMinutes: number;
  estimatedDeliveryAt: number | null;
  acceptedAt: number | null;
  pickedUpAt: number | null;
  deliveredAt: number | null;
  statusHistory: DeliveryStatusHistoryEntry[];
  failureReason: DeliveryFailureReason | null;
  failureNote?: string;
  resolutionAction: DeliveryResolutionAction;
  rating: number | null;
  feedback?: string;
  createdAt: number;
  updatedAt: number;
}

export interface CustomerAddressRecord {
  id: string;
  restaurantId: string;
  customerUid: string;
  label: 'Home' | 'Work' | 'Other';
  recipientName: string;
  contactPhone: string;
  fullAddress: string;
  landmark: string;
  instructions: string;
  pinCode: string;
  lat: number | null;
  lng: number | null;
  isDefault: boolean;
  createdAt: number;
  updatedAt: number;
}

// ==================== MULTI-PLATFORM RESTAURANT INTEGRATION HUB ====================

export type PlatformProviderKey =
  | 'zomato'
  | 'swiggy'
  | 'toing'
  | 'magicpin'
  | 'ownly'
  | 'swish'
  | 'dotpe'
  | 'uengage'
  | 'tipplr'
  | 'flipkart'
  | 'urbanpiper'
  | 'custom_aggregator';

export type PlatformConnectionStatus =
  | 'not_available'
  | 'not_connected'
  | 'application_required'
  | 'approval_pending'
  | 'credentials_required'
  | 'connected'
  | 'sync_error'
  | 'disconnected'
  // Legacy aliases retained for safe deserialization of earlier records:
  | 'pending_approval'
  | 'error';

export type PlatformPermissionKey =
  | 'auth_verified'
  | 'outlet_read'
  | 'menu_read'
  | 'menu_write'
  | 'order_read'
  | 'order_status_write'
  | 'webhook_receive';

export interface PlatformCapabilityCheck {
  key: PlatformPermissionKey;
  label: string;
  passed: boolean;
  detail: string;
}

export interface PlatformIntegrationRecord {
  id: string;
  restaurantId: string;
  providerKey: PlatformProviderKey;
  displayName: string;
  categoryLabel?: string;
  integrationType: 'official_pos_partner' | 'ondc_network' | 'middleware_bridge' | 'direct_saas' | 'manual_only' | 'custom_adapter';
  status: PlatformConnectionStatus;
  outletId: string;
  storeUrl: string;
  webhookUrl: string;
  viaMiddlewareProvider?: string | null;
  autoAcceptSupported: boolean;
  autoAcceptEnabled: boolean;
  availabilitySyncEnabled: boolean;
  orderNotificationsEnabled: boolean;
  priceOverwriteAllowed: boolean;
  grantedPermissions: PlatformPermissionKey[];
  menuSyncStatus?: 'idle' | 'synced' | 'pending_approval' | 'manual_required' | 'failed';
  orderSyncStatus?: 'idle' | 'synced' | 'pending_approval' | 'manual_required' | 'failed';
  lastSuccessfulSyncAt: number | null;
  lastSyncError: string | null;
  lastTestedAt: number | null;
  lastTestChecks: PlatformCapabilityCheck[];
  credentialRefId: string | null;
  apiBaseUrlHint: string;
  requiresPartnerApproval: boolean;
  approvalNote: string;
  manualFallbackLabel?: string;
  createdAt: number;
  updatedAt: number;
}

export interface PlatformRegistryEntry {
  id: string;
  platformName: string;
  providerKey: string;
  category: string;
  officialWebsite: string;
  documentationUrl: string;
  apiAvailability: 'partner_restricted' | 'ondc_protocol' | 'middleware_supported' | 'unavailable';
  integrationMethod: 'official_pos_partner' | 'ondc_network' | 'middleware_bridge' | 'direct_saas' | 'custom_webhook';
  requiredCredentials: string[];
  supportedOperations: string[];
  approvalRequirements: string;
  feeDisclosure: string;
  integrationStatus: PlatformConnectionStatus;
  addedByUid: string;
  createdAt: number;
  updatedAt: number;
}

export interface PlatformCredentialMetaRecord {
  id: string;
  restaurantId: string;
  providerKey: PlatformProviderKey;
  envSecretRefName: string;
  webhookSecretConfigured: boolean;
  apiKeyConfigured: boolean;
  clientIdHint: string;
  credentialScopeNote: string;
  updatedByUid: string;
  updatedAt: number;
}

export interface PlatformOutletMappingRecord {
  id: string;
  restaurantId: string;
  providerKey: PlatformProviderKey;
  externalOutletId: string;
  externalOutletName: string;
  storeUrl: string;
  isVerified: boolean;
  city: string;
  updatedAt: number;
}

export type PlatformItemSyncStatus =
  | 'not_mapped'
  | 'synced'
  | 'pending_integration'
  | 'out_of_stock_pending'
  | 'manual_required'
  | 'failed';

export interface PlatformChannelMapping {
  externalProductId: string;
  price: number | null;
  customDescription?: string;
  customVariantsLabel?: string;
  customAddonsLabel?: string;
  available: boolean;
  syncStatus: PlatformItemSyncStatus;
  lastError?: string | null;
  lastAttemptAt?: number | null;
}

export interface PlatformProductMappingRecord {
  id: string;
  restaurantId: string;
  menuItemId: string;
  menuItemName: string;
  variantId?: string | null;
  variantLabel?: string | null;
  zomatoProductId: string;
  zomatoPrice: number | null;
  zomatoAvailable: boolean;
  zomatoSyncStatus: PlatformItemSyncStatus;
  swiggyProductId: string;
  swiggyPrice: number | null;
  swiggyAvailable: boolean;
  swiggySyncStatus: PlatformItemSyncStatus;
  toingProductId?: string;
  toingPrice?: number | null;
  toingAvailable?: boolean;
  toingSyncStatus?: PlatformItemSyncStatus;
  otherPlatformProductId: string;
  otherPlatformPrice: number | null;
  otherPlatformAvailable: boolean;
  otherPlatformSyncStatus: PlatformItemSyncStatus;
  channels?: Record<string, PlatformChannelMapping>;
  lastSyncedAt: number | null;
  lastSyncNote: string;
  updatedAt: number;
}

export type ExternalOrderSource =
  | 'zomato'
  | 'swiggy'
  | 'toing'
  | 'magicpin'
  | 'ownly'
  | 'swish'
  | 'dotpe'
  | 'uengage'
  | 'tipplr'
  | 'flipkart'
  | 'urbanpiper'
  | 'custom_aggregator';

export type ExternalOrderLifecycleStatus =
  | 'received'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'picked_up'
  | 'delivered'
  | 'rejected'
  | 'cancelled';

export interface ExternalOrderItem {
  externalProductId: string;
  mappedMenuItemId: string | null;
  name: string;
  variantLabel?: string;
  quantity: number;
  unitPrice: number;
  customizations: string[];
  notes?: string;
}

export interface ExternalOrderRecord {
  id: string;
  restaurantId: string;
  sourcePlatform: ExternalOrderSource;
  ingestionRoute?: 'direct_api' | 'middleware_urbanpiper' | 'manual_fallback';
  externalOrderId: string;
  idempotencyKey: string;
  entryMode: 'webhook_api' | 'manual_fallback';
  linkedOrderId: string | null;
  linkedOrderNumber: string | null;
  kotIssued: boolean;
  customerDisplayName: string;
  customerPhoneMasked: string;
  items: ExternalOrderItem[];
  prepInstructions: string;
  subtotal: number;
  taxAmount: number;
  packagingCharge: number;
  deliveryCharge: number;
  restaurantDiscount: number;
  platformDiscount: number;
  platformCommission: number;
  platformFees: number;
  grossTotal: number;
  netEstimatedSettlement: number;
  paymentStatus: 'paid' | 'cod' | 'pending' | 'refunded';
  orderStatus: ExternalOrderLifecycleStatus;
  acceptanceDeadlineAt: number | null;
  deliveryType: 'platform_rider' | 'restaurant_rider' | 'third_party_partner' | 'self_pickup';
  riderName: string | null;
  pickupOtp: string | null;
  statusSyncState: 'not_applicable' | 'synced' | 'pending_api' | 'failed';
  lastSyncError: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface ExternalOrderEventRecord {
  id: string;
  restaurantId: string;
  externalOrderDocId: string;
  externalOrderId: string;
  sourcePlatform: ExternalOrderSource;
  eventType: string;
  idempotencyKey: string;
  signatureVerified: boolean;
  processingStatus: 'processed' | 'duplicate_ignored' | 'rejected' | 'failed';
  summary: string;
  createdAt: number;
}

export interface PlatformWebhookRecord {
  id: string;
  restaurantId: string;
  providerKey: PlatformProviderKey;
  endpointPath: string;
  signatureHeader: string;
  secretConfigured: boolean;
  isEnabled: boolean;
  lastEventAt: number | null;
  lastDeliveryStatus: 'never' | 'ok' | 'signature_failed' | 'error';
  updatedAt: number;
}

export interface PlatformSyncLogRecord {
  id: string;
  restaurantId: string;
  providerKey: PlatformProviderKey;
  syncType: 'connection_test' | 'menu_sync' | 'stock_sync' | 'order_pull' | 'status_push' | 'settlement_import' | 'stock_retry';
  status: 'success' | 'pending_approval' | 'failed' | 'skipped';
  itemCount: number;
  message: string;
  errorDetail?: string;
  retryable?: boolean;
  createdAt: number;
}

export interface PlatformSettlementRecord {
  id: string;
  restaurantId: string;
  providerKey: PlatformProviderKey;
  statementRef: string;
  periodStart: string;
  periodEnd: string;
  sourceMode: 'api_verified' | 'verified_statement_csv' | 'manual_entry';
  grossSales: number;
  refundsAmount: number;
  platformCommission: number;
  platformFees: number;
  restaurantFundedDiscounts: number;
  platformFundedDiscounts: number;
  netSettlement: number;
  settlementStatus: 'pending' | 'received' | 'disputed';
  receivedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface PlatformIntegrationAuditLog {
  id: string;
  restaurantId: string;
  providerKey: PlatformProviderKey | 'all';
  actorUid: string;
  actorName: string;
  action: string;
  detail: string;
  createdAt: number;
}

// ==================== ADVANCED SPLIT BILL & MULTI-PERSON PAYMENTS ====================

export type SplitBillMethod = 'equal' | 'item_wise' | 'custom_amount' | 'pay_full';

export type SplitParticipantPaymentStatus =
  | 'unpaid'
  | 'partially_paid'
  | 'payment_submitted'
  | 'verification_pending'
  | 'verified'
  | 'failed'
  | 'refunded';

export type SplitBillOverallStatus = 'unpaid' | 'partially_paid' | 'paid';

export interface SharedDishAssignment {
  itemKey: string;
  menuItemId: string;
  itemName: string;
  unitPrice: number;
  totalQuantity: number;
  totalLineAmount: number;
  assignments: Array<{
    participantId: string;
    shareUnits: number;
    shareAmount: number;
  }>;
  unassignedUnits: number;
  isFullyPaidAndVerified: boolean;
}

export interface SplitBillAllocatedLine {
  itemKey: string;
  menuItemId: string;
  itemName: string;
  variantLabel?: string;
  quantityPortion: number;
  unitPrice: number;
  foodAmount: number;
  isShared: boolean;
}

export interface SplitBillParticipantRecord {
  id: string;
  splitBillId: string;
  restaurantId: string;
  sessionId: string;
  participantId: string;
  displayName: string;
  seatLabel: string;
  customerUid: string | null;
  allocatedItems: SplitBillAllocatedLine[];
  foodSubtotal: number;
  taxShare: number;
  discountShare: number;
  otherChargeShare: number;
  allocatedAmount: number;
  submittedAmount: number;
  paidAmount: number;
  remainingBalance: number;
  paymentStatus: SplitParticipantPaymentStatus;
  paymentReference: string;
  verificationStatus: 'not_submitted' | 'pending_owner_check' | 'verified' | 'rejected' | 'refunded';
  verifiedByUid: string | null;
  verifiedAt: number | null;
  kitchenEligible: boolean;
  kitchenApproved: boolean;
  kitchenApprovedAt: number | null;
  receiptNumber: string;
  rejectionReason?: string;
  refundAmount?: number;
  refundReason?: string;
  updatedAt: number;
}

export interface SplitBillSessionRecord {
  id: string;
  restaurantId: string;
  sessionId: string;
  tableId: string;
  tableNumber: string;
  primaryOrderIds: string[];
  billNumber: string;
  method: SplitBillMethod;
  participantCount: number;
  foodSubtotal: number;
  taxAmount: number;
  discountAmount: number;
  otherCharges: number;
  grandTotal: number;
  totalVerifiedPayment: number;
  pendingPayment: number;
  overallStatus: SplitBillOverallStatus;
  sharedItemsSummary: SharedDishAssignment[];
  finalReceiptIssued: boolean;
  usedPaymentReferences: string[];
  createdByUid: string;
  createdAt: number;
  updatedAt: number;
}

export interface SplitBillAuditLog {
  id: string;
  restaurantId: string;
  splitBillId: string;
  sessionId: string;
  participantId: string | null;
  actorUid: string;
  actorRole: 'customer' | 'owner' | 'kitchen' | 'admin';
  action:
    | 'split_created'
    | 'allocation_updated'
    | 'items_appended'
    | 'payment_submitted'
    | 'payment_verified'
    | 'partial_payment_verified'
    | 'payment_rejected'
    | 'refund_recorded'
    | 'participant_kitchen_approved';
  amount: number;
  paymentReference?: string;
  note: string;
  createdAt: number;
}

export interface CustomerProfileRecord {
  customerUid: string;
  restaurantId: string;
  displayName: string;
  email: string;
  phone: string;
  defaultAddress?: string;
  consentAccepted: boolean;
  consentAcceptedAt?: number;
  privacyDeletionRequested?: boolean;
  privacyDeletionRequestedAt?: number;
  totalOrders: number;
  verifiedOrders: number;
  totalSpend: number;
  lastOrderAt?: number;
  ownerNotes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface KitchenTicketItem {
  name: string;
  quantity: number;
  variantLabel?: string;
  toppings?: string[];
  note?: string;
}

export interface KitchenTicketRecord {
  orderId: string;
  restaurantId: string;
  customerUid: string;
  orderNumber: string;
  orderType: OrderType;
  tableNumber?: string;
  seatLabels?: string[];
  items: KitchenTicketItem[];
  kitchenNotes?: string;
  pickupToken?: string;
  kitchenStatus: Extract<
    KitchenStatus,
    'approved_sent_to_kitchen' | 'preparing' | 'ready' | 'served'
  >;
  prepStartedAt?: number;
  readyAt?: number;
  completedAt?: number;
  approvedByUid?: string;
  createdAt: number;
  updatedAt: number;
}



