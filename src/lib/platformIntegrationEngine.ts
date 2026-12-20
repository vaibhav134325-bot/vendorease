import {
  ExternalOrderItem,
  ExternalOrderRecord,
  ExternalOrderSource,
  Order,
  PlatformCapabilityCheck,
  PlatformConnectionStatus,
  PlatformIntegrationRecord,
  PlatformPermissionKey,
  PlatformProductMappingRecord,
  PlatformProviderKey,
  PlatformSettlementRecord,
} from '../types/vendorease';

export interface PlatformCatalogDefinition {
  providerKey: PlatformProviderKey;
  displayName: string;
  shortCode: string;
  categoryLabel: string;
  accentHex: string;
  integrationType: PlatformIntegrationRecord['integrationType'];
  defaultStatus: PlatformConnectionStatus;
  signatureHeader: string;
  envBaseUrlVar: string;
  envApiKeyVar: string;
  envWebhookSecretVar: string;
  autoAcceptSupported: boolean;
  requiresPartnerApproval: boolean;
  apiAvailabilityLabel: string;
  approvalNote: string;
  manualFallbackLabel?: string;
  docsSummary: string;
  officialPortalLabel: string;
  officialPortalUrl: string;
  costEstimateNote: string;
  supportedOperations: string[];
  requiredCredentials: string[];
  suppliedViaMiddleware?: boolean;
}

export const INTEGRATION_NOT_CONNECTED_MESSAGE =
  'Integration not connected. Configure credentials to enable this feature.';

export const PLATFORM_ADAPTER_REGISTRY: PlatformCatalogDefinition[] = [
  {
    providerKey: 'zomato',
    displayName: 'Zomato',
    shortCode: 'Z',
    categoryLabel: 'National Food Delivery Aggregator',
    accentHex: '#E23744',
    integrationType: 'official_pos_partner',
    defaultStatus: 'not_connected',
    signatureHeader: 'x-zomato-signature',
    envBaseUrlVar: 'ZOMATO_PARTNER_API_BASE_URL',
    envApiKeyVar: 'ZOMATO_PARTNER_API_KEY',
    envWebhookSecretVar: 'ZOMATO_WEBHOOK_SECRET',
    autoAcceptSupported: false,
    requiresPartnerApproval: true,
    apiAvailabilityLabel: 'Partner-Restricted POS API',
    approvalNote:
      'Requires Zomato Developer Platform POS onboarding, partner NDA, outlet verification, and signed webhook secret.',
    docsSummary:
      'Official POS partner APIs support order webhooks, accept/reject lifecycle, menu stop-lists, and outlet timings once approved.',
    officialPortalLabel: 'Zomato Partner Portal',
    officialPortalUrl: 'https://www.zomato.com/partner-with-us',
    costEstimateNote:
      'No public self-serve API fee listed; commission per order follows your restaurant contract. Middleware hubs charge separate per-outlet SaaS fees.',
    supportedOperations: ['Order Webhooks', 'Accept / Reject', 'Menu Stop-List', 'Outlet Timings'],
    requiredCredentials: ['Outlet ID', 'Partner API Key (env)', 'HMAC Webhook Secret (env)'],
    suppliedViaMiddleware: true,
  },
  {
    providerKey: 'swiggy',
    displayName: 'Swiggy',
    shortCode: 'S',
    categoryLabel: 'National Food Delivery Aggregator',
    accentHex: '#FC8019',
    integrationType: 'official_pos_partner',
    defaultStatus: 'not_connected',
    signatureHeader: 'x-swiggy-signature',
    envBaseUrlVar: 'SWIGGY_POS_API_BASE_URL',
    envApiKeyVar: 'SWIGGY_POS_API_KEY',
    envWebhookSecretVar: 'SWIGGY_WEBHOOK_SECRET',
    autoAcceptSupported: false,
    requiresPartnerApproval: true,
    apiAvailabilityLabel: 'Enterprise / Middleware POS API',
    approvalNote:
      'Swiggy Merchant POS APIs require approved enterprise POS partnership or certified middleware. Note: Swiggy Builders Club (mcp.swiggy.com) is strictly for consumer ordering — NOT restaurant merchant order ingestion.',
    docsSummary:
      'Never use personal consumer credentials or Swiggy Builders Club ordering MCP to fetch restaurant orders.',
    officialPortalLabel: 'Swiggy Partner Portal',
    officialPortalUrl: 'https://partner.swiggy.com/',
    costEstimateNote:
      'Direct POS access is enterprise-gated. Independent outlets commonly use UrbanPiper or similar certified middleware (monthly per-outlet subscription).',
    supportedOperations: ['Order Webhooks', 'Accept / Reject', 'Stock Toggle', 'Status Updates'],
    requiredCredentials: ['Swiggy Store ID', 'POS Partner Key (env)', 'HMAC Webhook Secret (env)'],
    suppliedViaMiddleware: true,
  },
  {
    providerKey: 'toing',
    displayName: 'Toing (by Swiggy)',
    shortCode: 'TG',
    categoryLabel: 'Affordable Food Delivery Marketplace',
    accentHex: '#FF4F17',
    integrationType: 'official_pos_partner',
    defaultStatus: 'not_connected',
    signatureHeader: 'x-toing-signature',
    envBaseUrlVar: 'TOING_MERCHANT_API_BASE_URL',
    envApiKeyVar: 'TOING_MERCHANT_API_KEY',
    envWebhookSecretVar: 'TOING_WEBHOOK_SECRET',
    autoAcceptSupported: false,
    requiresPartnerApproval: true,
    apiAvailabilityLabel: 'Manual / Partner App Required',
    manualFallbackLabel: 'Manual / Partner App Required',
    approvalNote:
      'Separate budget food delivery marketplace operated by Swiggy (value meals, same-as-restaurant pricing). Connecting Swiggy does NOT automatically connect Toing — separate outlet ID & merchant approval required.',
    docsSummary:
      'Requires FSSAI, PAN, GST (if applicable), bank account & value-tier menu setup via Toing / Swiggy onboarding. Direct self-serve API keys are not publicly open.',
    officialPortalLabel: 'Swiggy / Toing Partner Info',
    officialPortalUrl: 'https://partner.swiggy.com/',
    costEstimateNote:
      'Positioned for lower-fee/same-as-menu pricing; exact commission & city onboarding terms confirmed during official merchant onboarding.',
    supportedOperations: ['Separate Outlet Mapping', 'Manual KOT Entry', 'Toing Sales Report', 'Stock Mapping'],
    requiredCredentials: ['Toing Outlet ID', 'Merchant API Key (env)', 'Webhook Secret (env)'],
    suppliedViaMiddleware: false,
  },
  {
    providerKey: 'magicpin',
    displayName: 'Magicpin',
    shortCode: 'MP',
    categoryLabel: 'ONDC Seller Network & Hyperlocal',
    accentHex: '#6D28D9',
    integrationType: 'ondc_network',
    defaultStatus: 'not_connected',
    signatureHeader: 'x-magicpin-signature',
    envBaseUrlVar: 'MAGICPIN_API_BASE_URL',
    envApiKeyVar: 'MAGICPIN_API_KEY',
    envWebhookSecretVar: 'MAGICPIN_WEBHOOK_SECRET',
    autoAcceptSupported: false,
    requiresPartnerApproval: true,
    apiAvailabilityLabel: 'ONDC / Partner Onboarding',
    approvalNote:
      'Major ONDC seller-side marketplace. Requires Magicpin merchant registration and ONDC-compliant POS or approved middleware bridge.',
    docsSummary:
      'Supports lower-commission ONDC food orders via approved merchant APIs or aggregator hubs.',
    officialPortalLabel: 'Magicpin Partner',
    officialPortalUrl: 'https://magicpin.in/',
    costEstimateNote:
      'Historically lower commission tiers on ONDC (~3–5% reported plus logistics fee); confirm live merchant contract.',
    supportedOperations: ['ONDC Order Pull', 'Menu Publish', 'Availability Sync', 'Settlement CSV'],
    requiredCredentials: ['Merchant ID', 'Seller API Key (env)', 'Webhook Secret (env)'],
    suppliedViaMiddleware: true,
  },
  {
    providerKey: 'ownly',
    displayName: 'Ownly by Rapido',
    shortCode: 'OW',
    categoryLabel: 'Zero-Commission Food Delivery',
    accentHex: '#EAB308',
    integrationType: 'official_pos_partner',
    defaultStatus: 'not_connected',
    signatureHeader: 'x-ownly-signature',
    envBaseUrlVar: 'OWNLY_API_BASE_URL',
    envApiKeyVar: 'OWNLY_API_KEY',
    envWebhookSecretVar: 'OWNLY_WEBHOOK_SECRET',
    autoAcceptSupported: false,
    requiresPartnerApproval: true,
    apiAvailabilityLabel: 'Partner POS / Middleware Only',
    manualFallbackLabel: 'Manual / Partner App Required',
    approvalNote:
      'Zero-commission food delivery marketplace by Rapido. Requires Ownly Partner onboarding, city availability check, and approved POS/OAuth credentials.',
    docsSummary:
      'Supports centralized menu push, stock toggle, order inflow, and rider tracking webhooks once enabled via Ownly Partner or certified middleware.',
    officialPortalLabel: 'Ownly Partner Website',
    officialPortalUrl: 'https://ownly.food/',
    costEstimateNote:
      'Marketed as zero-commission for restaurants; separate POS middleware or delivery charges may apply.',
    supportedOperations: ['Menu & Price Sync', 'Order Webhooks', 'Store Open/Close', 'Rider Tracking'],
    requiredCredentials: ['Ownly Store ID', 'M2M / OAuth API Key (env)', 'Webhook Secret (env)'],
    suppliedViaMiddleware: true,
  },
  {
    providerKey: 'swish',
    displayName: 'Swish',
    shortCode: 'SW',
    categoryLabel: '10-Minute Quick Food Delivery',
    accentHex: '#0EA5E9',
    integrationType: 'official_pos_partner',
    defaultStatus: 'not_connected',
    signatureHeader: 'x-swish-signature',
    envBaseUrlVar: 'SWISH_API_BASE_URL',
    envApiKeyVar: 'SWISH_API_KEY',
    envWebhookSecretVar: 'SWISH_WEBHOOK_SECRET',
    autoAcceptSupported: false,
    requiresPartnerApproval: true,
    apiAvailabilityLabel: 'Manual / Partner App Required',
    manualFallbackLabel: 'Manual / Partner App Required',
    approvalNote:
      'Emerging quick-commerce food delivery marketplace. No open public self-serve merchant POS API verified; requires direct partner onboarding.',
    docsSummary:
      'Keep orders tracked via Manual Fallback until official Swish merchant API docs and signed keys are provisioned.',
    officialPortalLabel: 'Swish Info',
    officialPortalUrl: 'https://example.com',
    costEstimateNote: 'Pricing & onboarding fees set privately during partner agreement.',
    supportedOperations: ['Manual KOT Entry', 'Menu Mapping', 'Settlement Tracking'],
    requiredCredentials: ['Swish Outlet ID', 'Partner API Key (env)', 'Webhook Secret (env)'],
    suppliedViaMiddleware: false,
  },
  {
    providerKey: 'dotpe',
    displayName: 'DotPe',
    shortCode: 'DP',
    categoryLabel: 'ONDC & Direct Ordering Channel',
    accentHex: '#0E9F8A',
    integrationType: 'ondc_network',
    defaultStatus: 'not_connected',
    signatureHeader: 'x-vendorease-signature',
    envBaseUrlVar: 'DOTPE_API_BASE_URL',
    envApiKeyVar: 'DOTPE_API_KEY',
    envWebhookSecretVar: 'DOTPE_WEBHOOK_SECRET',
    autoAcceptSupported: false,
    requiresPartnerApproval: true,
    apiAvailabilityLabel: 'Merchant Credentials Required',
    approvalNote:
      'Requires verified DotPe / ONDC Seller NP merchant credentials and registered HTTPS webhook callback URL.',
    docsSummary:
      'Extensible adapter for ONDC and direct restaurant commerce without modifying VendorEase core order workflows.',
    officialPortalLabel: 'DotPe Merchant Portal',
    officialPortalUrl: 'https://dotpe.in/',
    costEstimateNote:
      'Subject to merchant seller network terms, payment gateway fees, and optional logistics charges.',
    supportedOperations: ['ONDC Order Sync', 'Menu Push', 'Stock Toggle', 'Payment Status'],
    requiredCredentials: ['DotPe Merchant ID', 'API Key (env)', 'Webhook Secret (env)'],
    suppliedViaMiddleware: true,
  },
  {
    providerKey: 'uengage',
    displayName: 'Uengage',
    shortCode: 'UE',
    categoryLabel: 'Branded Direct Ordering & Delivery SaaS',
    accentHex: '#1E293B',
    integrationType: 'direct_saas',
    defaultStatus: 'not_connected',
    signatureHeader: 'x-uengage-signature',
    envBaseUrlVar: 'UENGAGE_API_BASE_URL',
    envApiKeyVar: 'UENGAGE_API_KEY',
    envWebhookSecretVar: 'UENGAGE_WEBHOOK_SECRET',
    autoAcceptSupported: false,
    requiresPartnerApproval: true,
    apiAvailabilityLabel: 'SaaS Partner Credentials Required',
    approvalNote:
      'Restaurant-tech SaaS for branded ordering websites, apps, WhatsApp ordering, and delivery dispatch. Connect with official merchant API credentials.',
    docsSummary:
      'Supports direct-to-consumer order sync, menu availability, and live rider dispatch tracking once authorized.',
    officialPortalLabel: 'Uengage Portal',
    officialPortalUrl: 'https://uengage.io/',
    costEstimateNote: 'Requires active Uengage SaaS subscription; per-order delivery fees apply when using 3PL riders.',
    supportedOperations: ['Direct Order Sync', 'Menu Mapping', 'Stock Sync', 'Delivery Tracking'],
    requiredCredentials: ['Uengage Store Code', 'API Key (env)', 'Webhook Secret (env)'],
    suppliedViaMiddleware: false,
  },
  {
    providerKey: 'tipplr',
    displayName: 'Tipplr',
    shortCode: 'TP',
    categoryLabel: 'ONDC-Aligned Food Marketplace',
    accentHex: '#14B8A6',
    integrationType: 'ondc_network',
    defaultStatus: 'not_connected',
    signatureHeader: 'x-tipplr-signature',
    envBaseUrlVar: 'TIPPLR_API_BASE_URL',
    envApiKeyVar: 'TIPPLR_API_KEY',
    envWebhookSecretVar: 'TIPPLR_WEBHOOK_SECRET',
    autoAcceptSupported: false,
    requiresPartnerApproval: true,
    apiAvailabilityLabel: 'ONDC / Partner Approval Required',
    manualFallbackLabel: 'Manual / Partner App Required',
    approvalNote:
      'Bengaluru-based ONDC-aligned food discovery and delivery platform. Requires verified Tipplr merchant onboarding.',
    docsSummary:
      'Use Manual Fallback ordering until Tipplr merchant webhook credentials are provisioned on the server.',
    officialPortalLabel: 'Tipplr Website',
    officialPortalUrl: 'https://tipplr.in/',
    costEstimateNote: 'Follows ONDC / Tipplr merchant onboarding terms.',
    supportedOperations: ['ONDC Order Mapping', 'Manual KOT Entry', 'Sales Analytics'],
    requiredCredentials: ['Tipplr Outlet ID', 'API Key (env)', 'Webhook Secret (env)'],
    suppliedViaMiddleware: false,
  },
  {
    providerKey: 'flipkart',
    displayName: 'Flipkart',
    shortCode: 'FK',
    categoryLabel: 'E-Commerce / Hyperlocal (Limited Restaurant Scope)',
    accentHex: '#2874F0',
    integrationType: 'manual_only',
    defaultStatus: 'not_available',
    signatureHeader: 'x-vendorease-signature',
    envBaseUrlVar: 'FLIPKART_RESTAURANT_API_BASE_URL',
    envApiKeyVar: 'FLIPKART_RESTAURANT_API_KEY',
    envWebhookSecretVar: 'FLIPKART_WEBHOOK_SECRET',
    autoAcceptSupported: false,
    requiresPartnerApproval: true,
    apiAvailabilityLabel: 'Not Available (No Open Restaurant API)',
    manualFallbackLabel: 'Not Available for Standard Restaurants',
    approvalNote:
      'Flipkart does not currently offer a general open restaurant meal-ordering POS API. Enabled strictly if your outlet joins an approved hyperlocal or ONDC-linked food program.',
    docsSummary:
      'Shown honestly as Not Available until an approved restaurant ordering API exists for your seller category.',
    officialPortalLabel: 'Flipkart Seller Hub',
    officialPortalUrl: 'https://seller.flipkart.com/',
    costEstimateNote: 'Standard Flipkart Marketplace seller commissions apply only to approved retail/grocery categories.',
    supportedOperations: ['Directory Listing Only'],
    requiredCredentials: ['Approved Hyperlocal/ONDC Program Credentials'],
    suppliedViaMiddleware: false,
  },
  {
    providerKey: 'urbanpiper',
    displayName: 'UrbanPiper Hub',
    shortCode: 'UP',
    categoryLabel: 'Certified Aggregator Middleware Provider',
    accentHex: '#101B2D',
    integrationType: 'middleware_bridge',
    defaultStatus: 'not_connected',
    signatureHeader: 'x-vendorease-signature',
    envBaseUrlVar: 'AGGREGATOR_GATEWAY_BASE_URL',
    envApiKeyVar: 'AGGREGATOR_GATEWAY_API_KEY',
    envWebhookSecretVar: 'AGGREGATOR_WEBHOOK_SECRET',
    autoAcceptSupported: true,
    requiresPartnerApproval: true,
    apiAvailabilityLabel: 'Paid Middleware Subscription',
    approvalNote:
      'Certified aggregator middleware bridging Zomato, Swiggy, Magicpin, Ownly & ONDC through one unified merchant API contract. Duplicate imports are blocked when both direct and bridge routes exist.',
    docsSummary:
      'Recommended production path for restaurants awaiting direct aggregator POS partnerships.',
    officialPortalLabel: 'UrbanPiper Developer Docs',
    officialPortalUrl: 'https://www.urbanpiper.com/',
    costEstimateNote:
      'NOT free: Custom-quoted per-outlet monthly or annual subscription plus onboarding fee based on outlet count & order volume (request quote via UrbanPiper demo).',
    supportedOperations: ['Multi-Platform Order Sync', 'Menu Push', 'Stock Stop-List', 'Auto-Accept', 'Status Sync'],
    requiredCredentials: ['UrbanPiper Biz ID', 'Gateway API Key (env)', 'Webhook Secret (env)'],
    suppliedViaMiddleware: false,
  },
  {
    providerKey: 'custom_aggregator',
    displayName: 'Future / Custom Platform',
    shortCode: 'API',
    categoryLabel: 'Extensible Adapter Contract',
    accentHex: '#D9AD63',
    integrationType: 'custom_adapter',
    defaultStatus: 'not_connected',
    signatureHeader: 'x-vendorease-signature',
    envBaseUrlVar: 'CUSTOM_PLATFORM_API_BASE_URL',
    envApiKeyVar: 'CUSTOM_PLATFORM_API_KEY',
    envWebhookSecretVar: 'CUSTOM_PLATFORM_WEBHOOK_SECRET',
    autoAcceptSupported: false,
    requiresPartnerApproval: true,
    apiAvailabilityLabel: 'Custom Webhook / REST Adapter',
    approvalNote:
      'Connect any future verified Indian restaurant ordering platform implementing the VendorEase signed webhook & REST adapter contract.',
    docsSummary:
      'Accepts HMAC-SHA256 signed JSON webhooks, idempotent order ingestion, and menu availability push hooks.',
    officialPortalLabel: 'Adapter Contract Spec',
    officialPortalUrl: 'https://example.com',
    costEstimateNote:
      'Determined by the selected external aggregator or enterprise partner agreement.',
    supportedOperations: ['HMAC Webhooks', 'Idempotent Orders', 'Menu Mapping', 'Settlement CSV'],
    requiredCredentials: ['Outlet ID', 'API Base URL (env)', 'API Key (env)', 'Webhook Secret (env)'],
    suppliedViaMiddleware: false,
  },
];

export const PLATFORM_PERMISSION_LABELS: Record<PlatformPermissionKey, string> = {
  auth_verified: 'Authentication',
  outlet_read: 'Outlet Identification',
  menu_read: 'Menu Access',
  menu_write: 'Menu Synchronization',
  order_read: 'Order Access',
  order_status_write: 'Status Update Permission',
  webhook_receive: 'Webhook Connectivity',
};

export const PLATFORM_STATUS_META: Record<
  PlatformConnectionStatus,
  { label: string; tone: string }
> = {
  not_available: {
    label: 'Not Available',
    tone: 'text-[#64748B] bg-[#F1F5F9] border-[#CBD5E1]',
  },
  not_connected: {
    label: 'Not Connected',
    tone: 'text-[#5B677B] bg-[#F5F7FA] border-[#DCE3EC]',
  },
  application_required: {
    label: 'Application Required',
    tone: 'text-[#7C3AED] bg-[#F5F3FF] border-[#DDD6FE]',
  },
  approval_pending: {
    label: 'Approval Pending',
    tone: 'text-[#8A6118] bg-[#FBF5E8] border-[#D9AD63]/50',
  },
  credentials_required: {
    label: 'Credentials Required',
    tone: 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A]',
  },
  connected: {
    label: 'Connected',
    tone: 'text-[#086E5F] bg-[#DDF5EF] border-[#0E9F8A]/40',
  },
  sync_error: {
    label: 'Synchronization Error',
    tone: 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]',
  },
  disconnected: {
    label: 'Disconnected',
    tone: 'text-[#475569] bg-[#F1F5F9] border-[#CBD5E1]',
  },
  // Legacy aliases:
  pending_approval: {
    label: 'Approval Pending',
    tone: 'text-[#8A6118] bg-[#FBF5E8] border-[#D9AD63]/50',
  },
  error: {
    label: 'Synchronization Error',
    tone: 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]',
  },
};

export function normalizePlatformStatus(raw: string | undefined): PlatformConnectionStatus {
  if (raw === 'pending_approval') return 'approval_pending';
  if (raw === 'error') return 'sync_error';
  if (raw && Object.prototype.hasOwnProperty.call(PLATFORM_STATUS_META, raw)) {
    return raw as PlatformConnectionStatus;
  }
  return 'not_connected';
}

export function getPlatformDefinition(key: PlatformProviderKey): PlatformCatalogDefinition {
  return (
    PLATFORM_ADAPTER_REGISTRY.find((p) => p.providerKey === key) ??
    PLATFORM_ADAPTER_REGISTRY[PLATFORM_ADAPTER_REGISTRY.length - 1]
  );
}

export function buildPlatformDocId(restaurantId: string, providerKey: PlatformProviderKey): string {
  return `${restaurantId}__${providerKey}`.slice(0, 128);
}

export function buildExternalOrderIdempotencyKey(params: {
  sourcePlatform: ExternalOrderSource;
  restaurantId: string;
  externalOrderId: string;
  eventType?: string;
}): string {
  const cleanExt = params.externalOrderId.trim().replace(/[^a-zA-Z0-9_\-:]/g, '');
  const cleanEvt = (params.eventType || 'order_created').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  return `${params.sourcePlatform}:${params.restaurantId}:${cleanExt}:${cleanEvt}`.slice(0, 180);
}

export function buildDefaultPlatformRecord(
  restaurantId: string,
  providerKey: PlatformProviderKey,
  originBaseUrl = ''
): PlatformIntegrationRecord {
  const def = getPlatformDefinition(providerKey);
  const cleanBase = originBaseUrl.replace(/\/+$/, '');
  const webhookUrl = `${cleanBase || ''}/api/platforms/webhooks/${providerKey}/${restaurantId}`;
  const now = Date.now();
  return {
    id: buildPlatformDocId(restaurantId, providerKey),
    restaurantId,
    providerKey,
    displayName: def.displayName,
    categoryLabel: def.categoryLabel,
    integrationType: def.integrationType,
    status: def.defaultStatus,
    outletId: '',
    storeUrl: '',
    webhookUrl,
    viaMiddlewareProvider: null,
    autoAcceptSupported: def.autoAcceptSupported,
    autoAcceptEnabled: false,
    availabilitySyncEnabled: true,
    orderNotificationsEnabled: true,
    priceOverwriteAllowed: false,
    grantedPermissions: [],
    menuSyncStatus: def.manualFallbackLabel ? 'manual_required' : 'idle',
    orderSyncStatus: def.manualFallbackLabel ? 'manual_required' : 'idle',
    lastSuccessfulSyncAt: null,
    lastSyncError: null,
    lastTestedAt: null,
    lastTestChecks: buildUnverifiedTestChecks(
      def.defaultStatus === 'not_available'
        ? 'No open restaurant ordering API is available for this platform.'
        : INTEGRATION_NOT_CONNECTED_MESSAGE
    ),
    credentialRefId: null,
    apiBaseUrlHint: def.envBaseUrlVar,
    requiresPartnerApproval: def.requiresPartnerApproval,
    approvalNote: def.approvalNote,
    manualFallbackLabel: def.manualFallbackLabel,
    createdAt: now,
    updatedAt: now,
  };
}

export function buildUnverifiedTestChecks(reason: string): PlatformCapabilityCheck[] {
  return (Object.keys(PLATFORM_PERMISSION_LABELS) as PlatformPermissionKey[]).map((key) => ({
    key,
    label: PLATFORM_PERMISSION_LABELS[key],
    passed: false,
    detail: reason,
  }));
}

export function computeExternalOrderFinancials(params: {
  items: ExternalOrderItem[];
  taxAmount: number;
  packagingCharge: number;
  deliveryCharge: number;
  restaurantDiscount: number;
  platformDiscount: number;
  platformCommission: number;
  platformFees: number;
}): {
  subtotal: number;
  grossTotal: number;
  netEstimatedSettlement: number;
} {
  const round2 = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
  const subtotal = round2(
    params.items.reduce((sum, item) => sum + Math.max(0, item.unitPrice) * Math.max(1, item.quantity), 0)
  );
  const grossTotal = round2(
    Math.max(
      0,
      subtotal +
        Math.max(0, params.taxAmount) +
        Math.max(0, params.packagingCharge) +
        Math.max(0, params.deliveryCharge) -
        Math.max(0, params.restaurantDiscount)
    )
  );
  const netEstimatedSettlement = round2(
    Math.max(
      0,
      grossTotal -
        Math.max(0, params.platformCommission) -
        Math.max(0, params.platformFees)
    )
  );
  return { subtotal, grossTotal, netEstimatedSettlement };
}

export interface MultiPlatformSalesOverview {
  byPlatform: Record<string, { orders: number; grossSales: number; commission: number; netSettlement: number }>;
  zomatoGrossSales: number;
  swiggyGrossSales: number;
  toingGrossSales: number;
  otherPlatformSales: number;
  directSales: number;
  totalGrossSales: number;
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  refunds: number;
  platformCommission: number;
  platformFees: number;
  restaurantFundedDiscounts: number;
  platformFundedDiscounts: number;
  netSettlementExpected: number;
  settlementPending: number;
  settlementReceived: number;
}

export function computeMultiPlatformAnalytics(params: {
  externalOrders: ExternalOrderRecord[];
  directOrders: Order[];
  settlements: PlatformSettlementRecord[];
}): MultiPlatformSalesOverview {
  const round2 = (n: number) => Math.round(n * 100) / 100;

  const byPlatform: MultiPlatformSalesOverview['byPlatform'] = {};
  const addBucket = (key: string, gross: number, commission: number, net: number) => {
    const cur = byPlatform[key] ?? { orders: 0, grossSales: 0, commission: 0, netSettlement: 0 };
    cur.orders += 1;
    cur.grossSales = round2(cur.grossSales + gross);
    cur.commission = round2(cur.commission + commission);
    cur.netSettlement = round2(cur.netSettlement + net);
    byPlatform[key] = cur;
  };

  let zomatoGrossSales = 0;
  let swiggyGrossSales = 0;
  let toingGrossSales = 0;
  let otherPlatformSales = 0;
  let completedOrders = 0;
  let cancelledOrders = 0;
  let refunds = 0;
  let platformCommission = 0;
  let platformFees = 0;
  let restaurantFundedDiscounts = 0;
  let platformFundedDiscounts = 0;
  let netSettlementExpected = 0;

  for (const o of params.externalOrders) {
    if (o.orderStatus === 'cancelled' || o.orderStatus === 'rejected') {
      cancelledOrders += 1;
      if (o.paymentStatus === 'refunded') refunds += o.grossTotal;
      continue;
    }
    if (o.sourcePlatform === 'zomato') zomatoGrossSales += o.grossTotal;
    else if (o.sourcePlatform === 'swiggy') swiggyGrossSales += o.grossTotal;
    else if (o.sourcePlatform === 'toing') toingGrossSales += o.grossTotal;
    else otherPlatformSales += o.grossTotal;

    addBucket(o.sourcePlatform, o.grossTotal, o.platformCommission + o.platformFees, o.netEstimatedSettlement);

    if (o.orderStatus === 'delivered' || o.orderStatus === 'picked_up') completedOrders += 1;
    if (o.paymentStatus === 'refunded') refunds += o.grossTotal;

    platformCommission += o.platformCommission;
    platformFees += o.platformFees;
    restaurantFundedDiscounts += o.restaurantDiscount;
    platformFundedDiscounts += o.platformDiscount;
    netSettlementExpected += o.netEstimatedSettlement;
  }

  let directSales = 0;
  for (const d of params.directOrders) {
    if (d.paymentStatus === 'rejected') {
      cancelledOrders += 1;
      continue;
    }
    directSales += d.totalAmount;
    addBucket('vendorease', d.totalAmount, 0, d.totalAmount);
    restaurantFundedDiscounts += d.discountAmount ?? 0;
    if (d.kitchenStatus === 'served') completedOrders += 1;
  }

  let settlementReceived = 0;
  let settlementPending = 0;
  for (const s of params.settlements) {
    if (s.settlementStatus === 'received') {
      settlementReceived += s.netSettlement;
    } else {
      settlementPending += s.netSettlement;
    }
  }
  if (params.settlements.length === 0) {
    settlementPending = netSettlementExpected;
  }

  return {
    byPlatform,
    zomatoGrossSales: round2(zomatoGrossSales),
    swiggyGrossSales: round2(swiggyGrossSales),
    toingGrossSales: round2(toingGrossSales),
    otherPlatformSales: round2(otherPlatformSales),
    directSales: round2(directSales),
    totalGrossSales: round2(zomatoGrossSales + swiggyGrossSales + toingGrossSales + otherPlatformSales + directSales),
    totalOrders: params.externalOrders.length + params.directOrders.length,
    completedOrders,
    cancelledOrders,
    refunds: round2(refunds),
    platformCommission: round2(platformCommission),
    platformFees: round2(platformFees),
    restaurantFundedDiscounts: round2(restaurantFundedDiscounts),
    platformFundedDiscounts: round2(platformFundedDiscounts),
    netSettlementExpected: round2(netSettlementExpected),
    settlementPending: round2(settlementPending),
    settlementReceived: round2(settlementReceived),
  };
}

export function resolvePlatformMenuStockSyncState(
  mapping: PlatformProductMappingRecord,
  isInStock: boolean,
  integrations: PlatformIntegrationRecord[]
): Pick<
  PlatformProductMappingRecord,
  | 'zomatoAvailable'
  | 'zomatoSyncStatus'
  | 'swiggyAvailable'
  | 'swiggySyncStatus'
  | 'toingAvailable'
  | 'toingSyncStatus'
  | 'otherPlatformAvailable'
  | 'otherPlatformSyncStatus'
  | 'lastSyncNote'
> {
  const isConnected = (key: PlatformProviderKey) =>
    integrations.some((i) => i.providerKey === key && i.status === 'connected');

  const nextStatus = (key: PlatformProviderKey, hasId: boolean) => {
    if (!hasId) return 'not_mapped' as const;
    if (!isConnected(key)) {
      return isInStock ? ('pending_integration' as const) : ('out_of_stock_pending' as const);
    }
    return 'synced' as const;
  };

  return {
    zomatoAvailable: isInStock,
    zomatoSyncStatus: nextStatus('zomato', Boolean(mapping.zomatoProductId.trim())),
    swiggyAvailable: isInStock,
    swiggySyncStatus: nextStatus('swiggy', Boolean(mapping.swiggyProductId.trim())),
    toingAvailable: isInStock,
    toingSyncStatus: nextStatus('toing', Boolean((mapping.toingProductId || '').trim())),
    otherPlatformAvailable: isInStock,
    otherPlatformSyncStatus: nextStatus('urbanpiper', Boolean(mapping.otherPlatformProductId.trim())),
    lastSyncNote: isInStock
      ? 'Availability updated locally; external push runs only on connected API partners.'
      : 'Marked Out of Stock in VendorEase; queued across mapped platforms with retry tracking.',
  };
}

/**
 * Prevents duplicate order imports across BOTH direct API routes and middleware bridges (e.g., UrbanPiper).
 */
export function isDuplicateExternalOrder(
  existing: ExternalOrderRecord[],
  idempotencyKey: string,
  sourcePlatform: ExternalOrderSource,
  externalOrderId: string
): boolean {
  const normExt = externalOrderId.trim().toLowerCase();
  return existing.some(
    (o) =>
      o.idempotencyKey === idempotencyKey ||
      (o.sourcePlatform === sourcePlatform && o.externalOrderId.trim().toLowerCase() === normExt)
  );
}

export function computeDirectoryTruthReport(integrations: PlatformIntegrationRecord[]): {
  totalListed: number;
  officialIntegrationsAvailable: number;
  connectedCount: number;
  notConnectedCount: number;
  awaitingApprovalCount: number;
  credentialsRequiredCount: number;
  notAvailableCount: number;
  manualAppRequiredCount: number;
} {
  let officialIntegrationsAvailable = 0;
  let connectedCount = 0;
  let notConnectedCount = 0;
  let awaitingApprovalCount = 0;
  let credentialsRequiredCount = 0;
  let notAvailableCount = 0;
  let manualAppRequiredCount = 0;

  for (const i of integrations) {
    const def = getPlatformDefinition(i.providerKey);
    const norm = normalizePlatformStatus(i.status);
    if (norm === 'connected') connectedCount += 1;
    else if (norm === 'not_connected' || norm === 'disconnected') notConnectedCount += 1;
    else if (norm === 'approval_pending' || norm === 'application_required') awaitingApprovalCount += 1;
    else if (norm === 'credentials_required') credentialsRequiredCount += 1;
    else if (norm === 'not_available') notAvailableCount += 1;

    if (def.integrationType === 'official_pos_partner' || def.integrationType === 'ondc_network' || def.integrationType === 'middleware_bridge') {
      officialIntegrationsAvailable += 1;
    }
    if (def.manualFallbackLabel) manualAppRequiredCount += 1;
  }

  return {
    totalListed: integrations.length,
    officialIntegrationsAvailable,
    connectedCount,
    notConnectedCount,
    awaitingApprovalCount,
    credentialsRequiredCount,
    notAvailableCount,
    manualAppRequiredCount,
  };
}

export function parseVerifiedSettlementCsv(csvText: string): Array<{
  providerKey: PlatformProviderKey;
  statementRef: string;
  periodStart: string;
  periodEnd: string;
  grossSales: number;
  refundsAmount: number;
  platformCommission: number;
  platformFees: number;
  restaurantFundedDiscounts: number;
  platformFundedDiscounts: number;
  netSettlement: number;
  settlementStatus: 'pending' | 'received' | 'disputed';
}> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const validProviders = new Set<PlatformProviderKey>(
    PLATFORM_ADAPTER_REGISTRY.map((p) => p.providerKey)
  );
  const num = (v: string | undefined) => {
    const parsed = Number.parseFloat((v || '0').replace(/[^0-9.\-]/g, ''));
    return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed * 100) / 100) : 0;
  };

  const rows = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cols.length < 5) continue;
    const rawProvider = cols[0].toLowerCase() as PlatformProviderKey;
    const providerKey: PlatformProviderKey = validProviders.has(rawProvider)
      ? rawProvider
      : 'custom_aggregator';
    const grossSales = num(cols[4]);
    const refundsAmount = num(cols[5]);
    const platformCommission = num(cols[6]);
    const platformFees = num(cols[7]);
    const restaurantFundedDiscounts = num(cols[8]);
    const platformFundedDiscounts = num(cols[9]);
    const providedNet = num(cols[10]);
    const computedNet = Math.max(
      0,
      Math.round((grossSales - refundsAmount - platformCommission - platformFees - restaurantFundedDiscounts) * 100) / 100
    );
    const rawStatus = (cols[11] || 'pending').toLowerCase();
    const settlementStatus: 'pending' | 'received' | 'disputed' =
      rawStatus === 'received' || rawStatus === 'disputed' ? rawStatus : 'pending';

    rows.push({
      providerKey,
      statementRef: (cols[1] || `STMT-${Date.now()}-${i}`).slice(0, 64),
      periodStart: (cols[2] || '').slice(0, 20),
      periodEnd: (cols[3] || '').slice(0, 20),
      grossSales,
      refundsAmount,
      platformCommission,
      platformFees,
      restaurantFundedDiscounts,
      platformFundedDiscounts,
      netSettlement: providedNet > 0 ? providedNet : computedNet,
      settlementStatus,
    });
  }
  return rows;
}
