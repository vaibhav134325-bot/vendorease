import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Send,
  Settings2,
  ShieldCheck,
  Trash2,
  Unplug,
  Upload,
  Webhook,
  X,
  XCircle,
} from 'lucide-react';
import { usePlatformIntegrations } from '../hooks/usePlatformIntegrations';
import {
  INTEGRATION_NOT_CONNECTED_MESSAGE,
  PLATFORM_ADAPTER_REGISTRY,
  PLATFORM_PERMISSION_LABELS,
  PLATFORM_STATUS_META,
  computeDirectoryTruthReport,
  computeMultiPlatformAnalytics,
  getPlatformDefinition,
  normalizePlatformStatus,
} from '../lib/platformIntegrationEngine';
import {
  ExternalOrderItem,
  ExternalOrderLifecycleStatus,
  ExternalOrderRecord,
  ExternalOrderSource,
  MenuItem,
  Order,
  PlatformIntegrationRecord,
  PlatformPermissionKey,
  PlatformProviderKey,
  PlatformRegistryEntry,
} from '../types/vendorease';

type HubTab = 'connections' | 'orders' | 'menu_sync' | 'analytics' | 'registry' | 'webhooks';
type UnifiedOrderFilter = 'all' | 'zomato' | 'swiggy' | 'toing' | 'magicpin' | 'ownly' | 'other' | 'vendorease';

function formatINR(value: number): string {
  return `₹${Math.round(value * 100) / 100}`;
}

function formatTs(ts: number | null): string {
  if (!ts) return 'Never';
  return new Date(ts).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDeliveryModeLabel(mode: ExternalOrderRecord['deliveryType']): string {
  if (mode === 'platform_rider') return 'Platform Rider';
  if (mode === 'restaurant_rider') return 'Restaurant Rider';
  if (mode === 'third_party_partner') return '3PL Partner';
  return 'Self Pickup';
}

function PlatformLogo({ providerKey }: { providerKey: PlatformProviderKey }) {
  const def = getPlatformDefinition(providerKey);
  if (providerKey === 'zomato') {
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E23744] text-white shadow-xs">
        <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
          <path d="M5 7h14l-9.2 10H19v2H5l9.2-10H5V7z" fill="currentColor" />
        </svg>
      </div>
    );
  }
  if (providerKey === 'swiggy') {
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FC8019] text-white shadow-xs">
        <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
          <path
            d="M12 3c3.9 0 7 2.9 7 6.6 0 4.6-4.7 9.1-6.5 11.1a.7.7 0 0 1-1 0C9.7 18.7 5 14.2 5 9.6 5 5.9 8.1 3 12 3zm0 3.2c-2 0-3.4 1.3-3.4 3 0 .8.6 1.4 1.4 1.4h3.5c.3 0 .5.2.5.5 0 .6-.8 1.3-2 1.8-.4.2-.6.6-.4 1 .2.4.7.6 1.1.4 1.9-.9 3.1-2.1 3.1-3.4 0-1.1-.8-1.9-1.9-1.9H11c-.2 0-.4-.2-.4-.4 0-.7.7-1.1 1.6-1.1.6 0 1.2.2 1.7.6l1.1-1.3c-.8-.6-1.9-1-3-1z"
            fill="currentColor"
          />
        </svg>
      </div>
    );
  }
  if (providerKey === 'urbanpiper') {
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#101B2D] text-[#0E9F8A] shadow-xs">
        <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
          <path d="M4 7h6v6H4V7zm10 0h6v6h-6V7zM9 14h6v6H9v-6z" fill="currentColor" />
        </svg>
      </div>
    );
  }
  if (providerKey === 'dotpe') {
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0E9F8A] text-white shadow-xs">
        <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
          <circle cx="9" cy="12" r="4" fill="currentColor" />
          <circle cx="17" cy="9" r="2.2" fill="#D9AD63" />
          <circle cx="17" cy="15" r="2.2" fill="#DDF5EF" />
        </svg>
      </div>
    );
  }
  return (
    <div
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-display text-xs font-extrabold tracking-tight text-white shadow-xs"
      style={{ backgroundColor: def.accentHex || '#17263D' }}
      aria-hidden="true"
    >
      {def.shortCode}
    </div>
  );
}

interface PlatformIntegrationsHubProps {
  restaurantId: string;
  actorUid: string | null;
  actorName: string;
  isOwner: boolean;
  isKitchen: boolean;
  menuItems: MenuItem[];
  directOrders: Order[];
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function PlatformIntegrationsHub({
  restaurantId,
  actorUid,
  actorName,
  isOwner,
  isKitchen,
  menuItems,
  directOrders,
  onToast,
}: PlatformIntegrationsHubProps) {
  const {
    integrations,
    productMappings,
    externalOrders,
    orderEvents,
    syncLogs,
    settlements,
    auditLogs,
    registryEntries,
    serverCapabilities,
    loading,
    savePlatformConfig,
    disconnectPlatform,
    testPlatformConnection,
    upsertProductMapping,
    syncItemStockToPlatforms,
    bulkPublishMenuWithApproval,
    retryFailedStockSyncs,
    addPlatformRegistryEntry,
    recordManualExternalOrder,
    acceptAndSendExternalOrderToKitchen,
    updateExternalOrderStatus,
    importSettlementStatementCsv,
  } = usePlatformIntegrations({
    restaurantId,
    actorUid,
    actorName,
    isOwner,
    isKitchen,
    menuItems,
  });

  const [tab, setTab] = useState<HubTab>('connections');
  const [orderFilter, setOrderFilter] = useState<UnifiedOrderFilter>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [configuring, setConfiguring] = useState<PlatformIntegrationRecord | null>(null);
  const [testingKey, setTestingKey] = useState<PlatformProviderKey | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  // Config drawer state
  const [cfgOutletId, setCfgOutletId] = useState('');
  const [cfgStoreUrl, setCfgStoreUrl] = useState('');
  const [cfgClientHint, setCfgClientHint] = useState('');
  const [cfgAutoAccept, setCfgAutoAccept] = useState(false);
  const [cfgAvailSync, setCfgAvailSync] = useState(true);
  const [cfgOrderNotif, setCfgOrderNotif] = useState(true);
  const [cfgPriceOverwrite, setCfgPriceOverwrite] = useState(false);
  const [savingCfg, setSavingCfg] = useState(false);

  // Manual fallback order modal state
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualPlatform, setManualPlatform] = useState<ExternalOrderSource>('zomato');
  const [manualDeliveryType, setManualDeliveryType] = useState<ExternalOrderRecord['deliveryType']>('platform_rider');
  const [manualExtId, setManualExtId] = useState('');
  const [manualCustomer, setManualCustomer] = useState('');
  const [manualPhone, setManualPhone] = useState('Masked');
  const [manualMenuItemId, setManualMenuItemId] = useState('');
  const [manualQty, setManualQty] = useState('1');
  const [manualPrice, setManualPrice] = useState('');
  const [manualItems, setManualItems] = useState<ExternalOrderItem[]>([]);
  const [manualTax, setManualTax] = useState('0');
  const [manualPackaging, setManualPackaging] = useState('0');
  const [manualDelivery, setManualDelivery] = useState('0');
  const [manualRestDisc, setManualRestDisc] = useState('0');
  const [manualPlatDisc, setManualPlatDisc] = useState('0');
  const [manualCommission, setManualCommission] = useState('0');
  const [manualFees, setManualFees] = useState('0');
  const [manualNotes, setManualNotes] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  // CSV settlement import modal
  const [csvText, setCsvText] = useState('');
  const [showCsvPanel, setShowCsvPanel] = useState(false);
  const [importingCsv, setImportingCsv] = useState(false);

  // Inline mapping editor state (Toing kept strictly separate from Swiggy)
  const [editingMenuId, setEditingMenuId] = useState<string | null>(null);
  const [mapZmtId, setMapZmtId] = useState('');
  const [mapZmtPrice, setMapZmtPrice] = useState('');
  const [mapSwgId, setMapSwgId] = useState('');
  const [mapSwgPrice, setMapSwgPrice] = useState('');
  const [mapTngId, setMapTngId] = useState('');
  const [mapTngPrice, setMapTngPrice] = useState('');
  const [mapOtherId, setMapOtherId] = useState('');
  const [mapOtherPrice, setMapOtherPrice] = useState('');

  // Menu preview & bulk publish modal state
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [publishPlatform, setPublishPlatform] = useState<PlatformProviderKey>('zomato');
  const [publishApproved, setPublishApproved] = useState(false);
  const [publishingMenu, setPublishingMenu] = useState(false);
  const [retryingStock, setRetryingStock] = useState(false);

  // Dynamic Discovery Registry form
  const [regName, setRegName] = useState('');
  const [regCategory, setRegCategory] = useState('Indian Food Delivery Marketplace');
  const [regWebsite, setRegWebsite] = useState('');
  const [regDocsUrl, setRegDocsUrl] = useState('');
  const [regApiAvail, setRegApiAvail] = useState<PlatformRegistryEntry['apiAvailability']>('partner_restricted');
  const [regMethod, setRegMethod] = useState<PlatformRegistryEntry['integrationMethod']>('custom_webhook');
  const [regFees, setRegFees] = useState('');
  const [regApproval, setRegApproval] = useState('');
  const [savingReg, setSavingReg] = useState(false);

  const analytics = useMemo(
    () =>
      computeMultiPlatformAnalytics({
        externalOrders,
        directOrders: directOrders.filter((d) => !d.sourcePlatform || d.sourcePlatform === 'vendorease'),
        settlements,
      }),
    [externalOrders, directOrders, settlements]
  );

  const truthReport = useMemo(() => computeDirectoryTruthReport(integrations), [integrations]);

  const openConfig = (rec: PlatformIntegrationRecord) => {
    setConfiguring(rec);
    setCfgOutletId(rec.outletId);
    setCfgStoreUrl(rec.storeUrl);
    setCfgClientHint('');
    setCfgAutoAccept(rec.autoAcceptEnabled);
    setCfgAvailSync(rec.availabilitySyncEnabled);
    setCfgOrderNotif(rec.orderNotificationsEnabled);
    setCfgPriceOverwrite(rec.priceOverwriteAllowed);
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configuring) return;
    setSavingCfg(true);
    try {
      await savePlatformConfig(configuring.providerKey, {
        outletId: cfgOutletId,
        storeUrl: cfgStoreUrl,
        clientIdHint: cfgClientHint,
        autoAcceptEnabled: cfgAutoAccept,
        availabilitySyncEnabled: cfgAvailSync,
        orderNotificationsEnabled: cfgOrderNotif,
        priceOverwriteAllowed: cfgPriceOverwrite,
      });
      onToast(
        `${configuring.displayName} saved as Pending Approval. Run Test Connection after setting server credentials.`,
        'info'
      );
      setConfiguring(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save configuration.', 'error');
    } finally {
      setSavingCfg(false);
    }
  };

  const handleTest = async (providerKey: PlatformProviderKey) => {
    setTestingKey(providerKey);
    try {
      const res = await testPlatformConnection(providerKey);
      onToast(res.message, res.connected ? 'success' : 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Connection test failed.', 'error');
    } finally {
      setTestingKey(null);
    }
  };

  const handleDisconnect = async (rec: PlatformIntegrationRecord) => {
    try {
      await disconnectPlatform(rec.providerKey);
      onToast(`${rec.displayName} disconnected.`, 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to disconnect.', 'error');
    }
  };

  const copyText = (value: string, label: string) => {
    navigator.clipboard?.writeText(value).then(
      () => onToast(`${label} copied.`, 'success'),
      () => onToast(`Copy failed — select manually.`, 'error')
    );
  };

  const addManualItem = () => {
    const chosen = menuItems.find((m) => m.id === manualMenuItemId);
    const qty = Math.max(1, parseInt(manualQty, 10) || 1);
    const price = parseFloat(manualPrice) || chosen?.price || 0;
    if (!chosen && !manualMenuItemId) {
      onToast('Pick a dish from your menu to map this external item.', 'error');
      return;
    }
    if (price <= 0) {
      onToast('Enter a valid item price.', 'error');
      return;
    }
    setManualItems((prev) => [
      ...prev,
      {
        externalProductId: chosen?.id ?? `manual-${Date.now()}`,
        name: chosen?.name ?? 'External Dish',
        quantity: qty,
        unitPrice: price,
        customizations: [],
        mappedMenuItemId: chosen?.id ?? null,
      },
    ]);
    setManualQty('1');
    setManualPrice('');
  };

  const submitManualOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingManual(true);
    try {
      await recordManualExternalOrder({
        sourcePlatform: manualPlatform,
        externalOrderId: manualExtId,
        customerDisplayName: manualCustomer,
        customerPhoneMasked: manualPhone,
        items: manualItems,
        prepInstructions: manualNotes,
        taxAmount: parseFloat(manualTax) || 0,
        packagingCharge: parseFloat(manualPackaging) || 0,
        deliveryCharge: parseFloat(manualDelivery) || 0,
        restaurantDiscount: parseFloat(manualRestDisc) || 0,
        platformDiscount: parseFloat(manualPlatDisc) || 0,
        platformCommission: parseFloat(manualCommission) || 0,
        platformFees: parseFloat(manualFees) || 0,
        paymentStatus: 'paid',
        deliveryType: manualDeliveryType,
      });
      onToast(`Recorded ${manualPlatform.toUpperCase()} #${manualExtId} (Manual Fallback Entry).`, 'success');
      setShowManualModal(false);
      setManualExtId('');
      setManualCustomer('');
      setManualItems([]);
      setManualNotes('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to record manual order.', 'error');
    } finally {
      setSavingManual(false);
    }
  };

  const handleDispatchKot = async (ext: ExternalOrderRecord) => {
    setBusyOrderId(ext.id);
    try {
      await acceptAndSendExternalOrderToKitchen(ext);
      onToast(`Accepted ${ext.sourcePlatform.toUpperCase()} #${ext.externalOrderId} and sent KOT to Kitchen.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to send KOT.', 'error');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCsvImport = async () => {
    setImportingCsv(true);
    try {
      const count = await importSettlementStatementCsv(csvText);
      onToast(`Imported ${count} settlement statement row(s).`, 'success');
      setCsvText('');
      setShowCsvPanel(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'CSV import failed.', 'error');
    } finally {
      setImportingCsv(false);
    }
  };

  const startMappingEdit = (item: MenuItem) => {
    const existing = productMappings.find((m) => m.menuItemId === item.id);
    setEditingMenuId(item.id);
    setMapZmtId(existing?.zomatoProductId ?? '');
    setMapZmtPrice(existing?.zomatoPrice != null ? String(existing.zomatoPrice) : String(item.price));
    setMapSwgId(existing?.swiggyProductId ?? '');
    setMapSwgPrice(existing?.swiggyPrice != null ? String(existing.swiggyPrice) : String(item.price));
    setMapTngId(existing?.toingProductId ?? '');
    setMapTngPrice(existing?.toingPrice != null ? String(existing.toingPrice) : String(item.price));
    setMapOtherId(existing?.otherPlatformProductId ?? '');
    setMapOtherPrice(existing?.otherPlatformPrice != null ? String(existing.otherPlatformPrice) : String(item.price));
  };

  const saveMappingEdit = async (item: MenuItem) => {
    try {
      await upsertProductMapping({
        menuItemId: item.id,
        menuItemName: item.name,
        zomatoProductId: mapZmtId,
        zomatoPrice: mapZmtPrice.trim() ? Number(mapZmtPrice) : null,
        swiggyProductId: mapSwgId,
        swiggyPrice: mapSwgPrice.trim() ? Number(mapSwgPrice) : null,
        toingProductId: mapTngId,
        toingPrice: mapTngPrice.trim() ? Number(mapTngPrice) : null,
        otherPlatformProductId: mapOtherId,
        otherPlatformPrice: mapOtherPrice.trim() ? Number(mapOtherPrice) : null,
      });
      onToast(`Saved platform mapping for ${item.name}.`, 'success');
      setEditingMenuId(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save mapping.', 'error');
    }
  };

  const handleBulkPublish = async () => {
    setPublishingMenu(true);
    try {
      const ids = productMappings.map((m) => m.id);
      await bulkPublishMenuWithApproval(publishPlatform, ids, publishApproved);
      onToast(`Menu preview approved & queued for ${getPlatformDefinition(publishPlatform).displayName}.`, 'info');
      setShowPublishModal(false);
      setPublishApproved(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Bulk publish failed.', 'error');
    } finally {
      setPublishingMenu(false);
    }
  };

  const handleRetryStock = async () => {
    setRetryingStock(true);
    try {
      const count = await retryFailedStockSyncs();
      onToast(count > 0 ? `Retried stock sync for ${count} pending/failed item(s).` : 'No failed or pending stock updates found.', 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Retry failed.', 'error');
    } finally {
      setRetryingStock(false);
    }
  };

  const handleAddRegistry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingReg(true);
    try {
      await addPlatformRegistryEntry({
        platformName: regName,
        category: regCategory,
        officialWebsite: regWebsite,
        documentationUrl: regDocsUrl,
        apiAvailability: regApiAvail,
        integrationMethod: regMethod,
        feeDisclosure: regFees,
        approvalRequirements: regApproval,
      });
      onToast(`Added ${regName} to the verified discovery registry.`, 'success');
      setRegName('');
      setRegWebsite('');
      setRegDocsUrl('');
      setRegFees('');
      setRegApproval('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not add platform entry.', 'error');
    } finally {
      setSavingReg(false);
    }
  };

  const pendingRetryCount = useMemo(
    () =>
      productMappings.filter(
        (m) =>
          m.zomatoSyncStatus === 'failed' ||
          m.zomatoSyncStatus === 'out_of_stock_pending' ||
          m.swiggySyncStatus === 'failed' ||
          m.swiggySyncStatus === 'out_of_stock_pending' ||
          m.toingSyncStatus === 'failed' ||
          m.toingSyncStatus === 'out_of_stock_pending' ||
          m.otherPlatformSyncStatus === 'failed' ||
          m.otherPlatformSyncStatus === 'out_of_stock_pending'
      ).length,
    [productMappings]
  );

  const filteredExternalOrders = useMemo(() => {
    if (orderFilter === 'vendorease') return [];
    if (orderFilter === 'all') return externalOrders;
    if (orderFilter === 'other') {
      return externalOrders.filter(
        (o) => !['zomato', 'swiggy', 'toing', 'magicpin', 'ownly'].includes(o.sourcePlatform)
      );
    }
    return externalOrders.filter((o) => o.sourcePlatform === orderFilter);
  }, [externalOrders, orderFilter]);

  const directOnlyOrders = useMemo(
    () => directOrders.filter((o) => !o.sourcePlatform || o.sourcePlatform === 'vendorease'),
    [directOrders]
  );

  const filteredIntegrations = useMemo(() => {
    if (statusFilter === 'all') return integrations;
    return integrations.filter((i) => normalizePlatformStatus(i.status) === statusFilter);
  }, [integrations, statusFilter]);

  const connectedCount = integrations.filter((i) => normalizePlatformStatus(i.status) === 'connected').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#0E9F8A]">
            Multi-Platform Restaurant Integration Hub
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#182435]">
            Platform Integrations
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#738094]">
            All third-party delivery integrations are <span className="font-semibold text-[#182435]">optional</span>.
            VendorEase runs normally without any delivery API credentials.{' '}
            {connectedCount === 0 ? (
              <span className="font-semibold text-[#8A6118]">{INTEGRATION_NOT_CONNECTED_MESSAGE}</span>
            ) : (
              'Only verified partner accounts are shown as Connected.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowManualModal(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#101B2D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#17263D]"
          >
            <Plus className="h-3.5 w-3.5 text-[#0E9F8A]" aria-hidden="true" />
            Manual Fallback Order
          </button>
        </div>
      </div>

      {/* Swiggy Consumer vs Merchant Honest Distinction Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-[#D9AD63]/50 bg-[#FBF5E8] p-4 text-xs text-[#6B4A10]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B47D22]" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-bold text-[#182435]">
            Official Partner API Policy &amp; Swiggy Builders Club Distinction
          </p>
          <p className="leading-relaxed">
            <strong>Swiggy Builders Club (mcp.swiggy.com)</strong> is strictly for consumer-facing food ordering — NOT restaurant merchant order ingestion. Never enter personal consumer logins. Both Zomato &amp; Swiggy merchant POS APIs require official partner onboarding, NDA approval, and server-side environment secrets (or a certified middleware bridge such as UrbanPiper / DotPe).
          </p>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E3E8F0] bg-[#EEF2F7] p-1">
        {(
          [
            { id: 'connections', label: `India Directory (${connectedCount}/${integrations.length})`, icon: Link2 },
            { id: 'orders', label: `Unified Orders (${externalOrders.length + directOnlyOrders.length})`, icon: Send },
            { id: 'menu_sync', label: 'Menu & Stock Sync', icon: Settings2 },
            { id: 'analytics', label: 'Sales & Settlement', icon: BarChart3 },
            { id: 'registry', label: `Discovery & Report (${truthReport.totalListed + registryEntries.length})`, icon: ShieldCheck },
            { id: 'webhooks', label: `Webhooks & Logs (${syncLogs.length})`, icon: Webhook },
          ] as Array<{ id: HubTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#101B2D] text-white shadow-xs'
                  : 'text-[#5B677B] hover:bg-white/60 hover:text-[#182435]'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#0E9F8A]' : ''}`} aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: CONNECTION CENTER (12 INDIAN PLATFORMS) */}
      {tab === 'connections' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', `All (${integrations.length})`],
                ['not_connected', `Not Connected (${truthReport.notConnectedCount})`],
                ['connected', `Connected (${truthReport.connectedCount})`],
                ['application_required', 'Application Required'],
                ['approval_pending', 'Approval Pending'],
                ['credentials_required', `Credentials Required (${truthReport.credentialsRequiredCount})`],
                ['not_available', `Not Available (${truthReport.notAvailableCount})`],
              ] as Array<[string, string]>
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStatusFilter(k)}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                  statusFilter === k
                    ? 'border-[#101B2D] bg-[#101B2D] text-white'
                    : 'border-[#E3E8F0] bg-white text-[#5B677B] hover:text-[#182435]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="rounded-xl border border-[#E3E8F0] bg-white p-8 text-center text-sm text-[#738094]">
              Loading platform integration states...
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredIntegrations.map((rec) => {
                const def = getPlatformDefinition(rec.providerKey);
                const normStatus = normalizePlatformStatus(rec.status);
                const statusMeta = PLATFORM_STATUS_META[normStatus];
                const cap = serverCapabilities.find((c) => c.providerKey === rec.providerKey);
                const isTesting = testingKey === rec.providerKey;
                const isUnavailable = normStatus === 'not_available';

                return (
                  <div
                    key={rec.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#E3E8F0] bg-white p-5 transition-colors hover:border-[#C5D0DF]"
                  >
                    <div className="space-y-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <PlatformLogo providerKey={rec.providerKey} />
                          <div className="min-w-0">
                            <h2 className="truncate font-display text-base font-bold text-[#182435]">
                              {rec.displayName}
                            </h2>
                            <p className="text-[11px] font-medium text-[#738094]">
                              {def.categoryLabel}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${statusMeta.tone}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>

                      {normStatus === 'not_connected' && (
                        <div className="rounded-lg border border-[#DCE3EC] bg-[#F5F7FA] px-3 py-1.5 text-[11px] font-medium text-[#5B677B]">
                          {INTEGRATION_NOT_CONNECTED_MESSAGE}
                        </div>
                      )}

                      {def.manualFallbackLabel && (
                        <div className="rounded-lg border border-[#D9AD63]/50 bg-[#FBF5E8] px-3 py-1.5 text-[11px] font-semibold text-[#8A6118]">
                          {def.manualFallbackLabel}
                          {rec.providerKey === 'toing' ? ' · Separate Outlet from Swiggy' : ''}
                        </div>
                      )}

                      <p className="text-xs leading-relaxed text-[#5B677B]">{def.approvalNote}</p>

                      {/* API Fee & Access Disclosure */}
                      <div className="rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] p-2.5 text-[11px] text-[#5B677B]">
                        <p>
                          <strong className="text-[#182435]">API Access:</strong> {def.apiAvailabilityLabel}
                        </p>
                        <p className="mt-1">
                          <strong className="text-[#182435]">Fees:</strong> {def.costEstimateNote}
                        </p>
                      </div>

                      {/* Server Environment Secret Status */}
                      <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] p-3 text-[11px]">
                        <div>
                          <p className="text-[#738094]">API Base URL</p>
                          <p className={`mt-0.5 font-semibold ${cap?.apiBaseUrlConfigured ? 'text-[#086E5F]' : 'text-[#9A3412]'}`}>
                            {cap?.apiBaseUrlConfigured ? 'Configured' : 'Not Set'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#738094]">API Key (env)</p>
                          <p className={`mt-0.5 font-semibold ${cap?.apiKeyConfigured ? 'text-[#086E5F]' : 'text-[#9A3412]'}`}>
                            {cap?.apiKeyConfigured ? 'Configured' : 'Not Set'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#738094]">Webhook Secret</p>
                          <p className={`mt-0.5 font-semibold ${cap?.webhookSecretConfigured ? 'text-[#086E5F]' : 'text-[#9A3412]'}`}>
                            {cap?.webhookSecretConfigured ? 'Configured' : 'Not Set'}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                        <div>
                          <p className="text-[10px] text-[#738094]">Outlet ID</p>
                          <p className="font-mono font-semibold text-[#182435] truncate">
                            {rec.outletId || 'Not mapped'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[#738094]">Menu Sync</p>
                          <p className="capitalize font-semibold text-[#5B677B]">
                            {(rec.menuSyncStatus || 'idle').replace(/_/g, ' ')}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[#738094]">Order Sync</p>
                          <p className="capitalize font-semibold text-[#5B677B]">
                            {(rec.orderSyncStatus || 'idle').replace(/_/g, ' ')}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[#738094]">Last Sync</p>
                          <p className="font-mono text-[#182435]">{formatTs(rec.lastSuccessfulSyncAt)}</p>
                        </div>
                      </div>

                      {rec.lastSyncError && (
                        <div className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[11px] text-[#991B1B]">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{rec.lastSyncError}</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#F0F3F7] pt-4">
                      <button
                        type="button"
                        disabled={isUnavailable}
                        onClick={() => openConfig(rec)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0E9F8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0A8270] disabled:bg-[#CBD5E1] disabled:text-[#475569]"
                      >
                        <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {isUnavailable ? 'Unavailable' : rec.outletId ? 'Configure' : 'Connect Platform'}
                      </button>
                      <button
                        type="button"
                        disabled={isTesting}
                        onClick={() => void handleTest(rec.providerKey)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#DCE3EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#182435] hover:bg-[#F5F7FA] disabled:opacity-60"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${isTesting ? 'animate-spin' : ''}`} aria-hidden="true" />
                        {isTesting ? 'Testing...' : 'Test Connection'}
                      </button>
                      {normStatus !== 'not_connected' && normStatus !== 'disconnected' && !isUnavailable && (
                        <button
                          type="button"
                          onClick={() => void handleDisconnect(rec)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#FECACA] bg-white px-3 py-1.5 text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2]"
                        >
                          <Unplug className="h-3.5 w-3.5" aria-hidden="true" />
                          Disconnect
                        </button>
                      )}
                      <a
                        href={def.officialPortalUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-[#17263D] hover:text-[#0E9F8A]"
                      >
                        Docs
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: UNIFIED ORDERS */}
      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E3E8F0] bg-[#EEF2F7] p-1">
              {(
                [
                  { id: 'all', label: 'All Platforms' },
                  { id: 'zomato', label: 'Zomato' },
                  { id: 'swiggy', label: 'Swiggy' },
                  { id: 'toing', label: 'Toing' },
                  { id: 'magicpin', label: 'Magicpin' },
                  { id: 'ownly', label: 'Ownly' },
                  { id: 'other', label: 'Other' },
                  { id: 'vendorease', label: 'Direct' },
                ] as Array<{ id: UnifiedOrderFilter; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOrderFilter(f.id)}
                  className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                    orderFilter === f.id ? 'bg-white text-[#182435] shadow-xs' : 'text-[#5B677B] hover:text-[#182435]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowManualModal(true)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#101B2D] bg-white px-3 py-1.5 text-xs font-semibold text-[#101B2D] hover:bg-[#F5F7FA]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Record Manual Platform Order
            </button>
          </div>

          {filteredExternalOrders.length === 0 && (orderFilter !== 'all' && orderFilter !== 'vendorease') ? (
            <div className="rounded-xl border border-[#E3E8F0] bg-white p-8 text-center">
              <p className="text-sm font-semibold text-[#182435]">No {orderFilter} orders recorded yet</p>
              <p className="mt-1 text-xs text-[#738094]">
                Live auto-import starts after official partner webhook approval. Until then, use{' '}
                <strong>Manual Fallback Order</strong> to keep Kitchen &amp; Accounting unified.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredExternalOrders.map((ext) => (
                <div key={ext.id} className="rounded-xl border border-[#E3E8F0] bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F0F3F7] pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-[#101B2D] px-2 py-0.5 font-mono text-xs font-bold uppercase text-white">
                          {ext.sourcePlatform}
                        </span>
                        <span className="font-mono text-sm font-bold text-[#182435]">
                          #{ext.externalOrderId}
                        </span>
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                            ext.entryMode === 'manual_fallback'
                              ? 'border-[#D9AD63]/50 bg-[#FBF5E8] text-[#8A6118]'
                              : 'border-[#0E9F8A]/40 bg-[#DDF5EF] text-[#086E5F]'
                          }`}
                        >
                          {ext.entryMode === 'manual_fallback' ? 'Manual Entry' : 'Webhook API'}
                        </span>
                        {ext.kotIssued && ext.linkedOrderNumber && (
                          <span className="rounded border border-[#0E9F8A]/40 bg-[#DDF5EF] px-2 py-0.5 font-mono text-[10px] font-bold text-[#086E5F]">
                            KOT {ext.linkedOrderNumber}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#738094]">
                        {ext.customerDisplayName} ({ext.customerPhoneMasked}) · {formatTs(ext.createdAt)} ·{' '}
                        <span className="font-medium text-[#182435]">{formatDeliveryModeLabel(ext.deliveryType)}</span> ·{' '}
                        <span className="capitalize">{ext.orderStatus.replace('_', ' ')}</span>
                        {ext.acceptanceDeadlineAt && !ext.kotIssued && (
                          <span className="ml-1.5 font-mono text-[#B45309]">
                            · Accept by {new Date(ext.acceptanceDeadlineAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="text-base font-bold text-[#182435]">{formatINR(ext.grossTotal)}</p>
                      <p className="text-[11px] text-[#086E5F]">
                        Est. Net Settlement: {formatINR(ext.netEstimatedSettlement)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 text-xs text-[#182435]">
                      {ext.items.map((it, idx) => (
                        <p key={`${ext.id}-${idx}`}>
                          <span className="font-mono font-bold">{it.quantity}×</span> {it.name}
                          {it.variantLabel ? ` (${it.variantLabel})` : ''} ·{' '}
                          <span className="font-mono text-[#738094]">{formatINR(it.unitPrice * it.quantity)}</span>
                        </p>
                      ))}
                      {ext.prepInstructions && (
                        <p className="italic text-[#738094]">Prep: {ext.prepInstructions}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!ext.kotIssued ? (
                        <button
                          type="button"
                          disabled={busyOrderId === ext.id}
                          onClick={() => void handleDispatchKot(ext)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0E9F8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0A8270] disabled:opacity-60"
                        >
                          <Send className="h-3.5 w-3.5" aria-hidden="true" />
                          {busyOrderId === ext.id ? 'Sending...' : 'Accept & Send to Kitchen KOT'}
                        </button>
                      ) : (
                        <select
                          aria-label={`Update status for external order ${ext.externalOrderId}`}
                          value={ext.orderStatus}
                          onChange={(e) =>
                            void updateExternalOrderStatus(ext, e.target.value as ExternalOrderLifecycleStatus)
                          }
                          className="h-9 rounded-lg border border-[#DCE3EC] bg-white px-2.5 text-xs font-semibold text-[#182435]"
                        >
                          <option value="accepted">Accepted</option>
                          <option value="preparing">Preparing</option>
                          <option value="ready">Ready for Pickup</option>
                          <option value="picked_up">Picked Up</option>
                          <option value="delivered">Delivered</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {(orderFilter === 'all' || orderFilter === 'vendorease') && directOnlyOrders.length > 0 && (
                <div className="rounded-xl border border-[#E3E8F0] bg-white overflow-hidden">
                  <div className="border-b border-[#E3E8F0] bg-[#F5F7FA] px-4 py-2.5 text-xs font-bold text-[#101B2D]">
                    VendorEase Direct Orders ({directOnlyOrders.length})
                  </div>
                  <div className="divide-y divide-[#F0F3F7]">
                    {directOnlyOrders.slice(0, 25).map((ord) => (
                      <div key={ord.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                        <div>
                          <span className="font-mono font-bold text-[#182435]">{ord.orderNumber}</span>
                          <span className="ml-2 text-[#738094]">
                            {ord.customerName} · {ord.orderType === 'dine_in' ? `Table ${ord.tableNumber}` : ord.orderType}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 font-mono tabular-nums">
                          <span className="capitalize text-[#5B677B]">{ord.kitchenStatus.replace(/_/g, ' ')}</span>
                          <span className="font-bold text-[#182435]">{formatINR(ord.totalAmount)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MENU & STOCK MAPPING (WITH TOING COLUMN, PREVIEW/BULK PUBLISH, & RETRY) */}
      {tab === 'menu_sync' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E3E8F0] bg-white p-4">
            <div>
              <h2 className="text-sm font-bold text-[#182435]">
                Central Menu &amp; Smart Stock Sync (Owner Approval Gate)
              </h2>
              <p className="text-[11px] text-[#738094]">
                Toing uses a separate column from Swiggy. Bulk publishing previews every item first and never overwrites external menus without your approval.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={retryingStock}
                onClick={() => void handleRetryStock()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D9AD63]/60 bg-[#FBF5E8] px-3 py-1.5 text-xs font-semibold text-[#8A6118] hover:bg-[#F5E8C8] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${retryingStock ? 'animate-spin' : ''}`} aria-hidden="true" />
                Retry Failed / Pending Stock ({pendingRetryCount})
              </button>
              <button
                type="button"
                disabled={productMappings.length === 0}
                onClick={() => setShowPublishModal(true)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0E9F8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0A8270] disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Preview &amp; Bulk Publish
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E3E8F0] bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E3E8F0] bg-[#F5F7FA]/60 text-[11px] font-semibold uppercase tracking-wide text-[#738094]">
                    <th className="px-4 py-3">VendorEase Item</th>
                    <th className="px-4 py-3">Base Price / Stock</th>
                    <th className="px-4 py-3">Zomato ID &amp; ₹</th>
                    <th className="px-4 py-3">Swiggy ID &amp; ₹</th>
                    <th className="px-4 py-3">Toing ID &amp; ₹</th>
                    <th className="px-4 py-3">Other Bridge ID</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F3F7]">
                  {menuItems.map((item) => {
                    const m = productMappings.find((p) => p.menuItemId === item.id);
                    const isEditing = editingMenuId === item.id;
                    return (
                      <tr key={item.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-4 py-3 font-semibold text-[#182435]">{item.name}</td>
                        <td className="px-4 py-3 font-mono tabular-nums">
                          {formatINR(item.price)} ·{' '}
                          <span className={item.stockQty > 0 ? 'text-[#086E5F]' : 'text-[#991B1B]'}>
                            {item.stockQty > 0 ? `${item.stockQty} in stock` : 'OOS'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {isEditing ? (
                            <div className="flex gap-1">
                              <input value={mapZmtId} onChange={(e) => setMapZmtId(e.target.value)} placeholder="ZMT ID" className="w-20 rounded border border-[#DCE3EC] px-1.5 py-1 font-mono text-[11px]" />
                              <input value={mapZmtPrice} onChange={(e) => setMapZmtPrice(e.target.value)} placeholder="₹" className="w-14 rounded border border-[#DCE3EC] px-1.5 py-1 font-mono text-[11px]" />
                            </div>
                          ) : (
                            <div>
                              <p className="font-mono text-[#182435]">{m?.zomatoProductId || '—'} {m?.zomatoPrice != null ? `(${formatINR(m.zomatoPrice)})` : ''}</p>
                              <p className="text-[10px] capitalize text-[#738094]">{(m?.zomatoSyncStatus || 'not_mapped').replace(/_/g, ' ')}</p>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {isEditing ? (
                            <div className="flex gap-1">
                              <input value={mapSwgId} onChange={(e) => setMapSwgId(e.target.value)} placeholder="SWG ID" className="w-20 rounded border border-[#DCE3EC] px-1.5 py-1 font-mono text-[11px]" />
                              <input value={mapSwgPrice} onChange={(e) => setMapSwgPrice(e.target.value)} placeholder="₹" className="w-14 rounded border border-[#DCE3EC] px-1.5 py-1 font-mono text-[11px]" />
                            </div>
                          ) : (
                            <div>
                              <p className="font-mono text-[#182435]">{m?.swiggyProductId || '—'} {m?.swiggyPrice != null ? `(${formatINR(m.swiggyPrice)})` : ''}</p>
                              <p className="text-[10px] capitalize text-[#738094]">{(m?.swiggySyncStatus || 'not_mapped').replace(/_/g, ' ')}</p>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {isEditing ? (
                            <div className="flex gap-1">
                              <input value={mapTngId} onChange={(e) => setMapTngId(e.target.value)} placeholder="Toing ID" className="w-20 rounded border border-[#DCE3EC] px-1.5 py-1 font-mono text-[11px]" />
                              <input value={mapTngPrice} onChange={(e) => setMapTngPrice(e.target.value)} placeholder="₹" className="w-14 rounded border border-[#DCE3EC] px-1.5 py-1 font-mono text-[11px]" />
                            </div>
                          ) : (
                            <div>
                              <p className="font-mono text-[#182435]">{m?.toingProductId || '—'} {m?.toingPrice != null ? `(${formatINR(m.toingPrice)})` : ''}</p>
                              <p className="text-[10px] capitalize text-[#8A6118]">{(m?.toingSyncStatus || 'not_mapped').replace(/_/g, ' ')}</p>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {isEditing ? (
                            <div className="flex gap-1">
                              <input value={mapOtherId} onChange={(e) => setMapOtherId(e.target.value)} placeholder="Bridge" className="w-20 rounded border border-[#DCE3EC] px-1.5 py-1 font-mono text-[11px]" />
                              <input value={mapOtherPrice} onChange={(e) => setMapOtherPrice(e.target.value)} placeholder="₹" className="w-14 rounded border border-[#DCE3EC] px-1.5 py-1 font-mono text-[11px]" />
                            </div>
                          ) : (
                            <div>
                              <p className="font-mono text-[#182435]">{m?.otherPlatformProductId || '—'}</p>
                              <p className="text-[10px] capitalize text-[#738094]">{(m?.otherPlatformSyncStatus || 'not_mapped').replace(/_/g, ' ')}</p>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex gap-1.5">
                              <button type="button" onClick={() => void saveMappingEdit(item)} className="rounded bg-[#0E9F8A] px-2.5 py-1 text-[11px] font-semibold text-white">Save</button>
                              <button type="button" onClick={() => setEditingMenuId(null)} className="rounded border border-[#DCE3EC] px-2.5 py-1 text-[11px] font-semibold text-[#5B677B]">Cancel</button>
                            </div>
                          ) : (
                            <div className="inline-flex gap-1.5">
                              <button type="button" onClick={() => startMappingEdit(item)} className="rounded border border-[#DCE3EC] px-2.5 py-1 text-[11px] font-semibold text-[#182435] hover:bg-[#F5F7FA]">Map</button>
                              {m && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void syncItemStockToPlatforms(item.id, item.stockQty > 0)
                                      .then(() => onToast(`Queued stock update for ${item.name}.`, 'info'))
                                      .catch((e) => onToast(e instanceof Error ? e.message : 'Sync failed', 'error'))
                                  }
                                  className="rounded border border-[#0E9F8A]/40 px-2.5 py-1 text-[11px] font-semibold text-[#086E5F] hover:bg-[#DDF5EF]"
                                >
                                  Queue Stock
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SALES & COMMISSION OVERVIEW */}
      {tab === 'analytics' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#182435]">
                Gross Order Value vs Net Settlement Reconciliation
              </h2>
              <p className="text-xs text-[#738094]">
                Commission, platform fees, and restaurant vs platform-funded discounts are kept strictly distinct from bank settlement received.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCsvPanel((v) => !v)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#101B2D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#17263D]"
            >
              <Upload className="h-3.5 w-3.5 text-[#0E9F8A]" aria-hidden="true" />
              Import Verified CSV Statement
            </button>
          </div>

          {showCsvPanel && (
            <div className="rounded-xl border border-[#E3E8F0] bg-white p-4 space-y-3">
              <p className="text-xs font-semibold text-[#182435]">
                Paste verified settlement CSV rows (Header: provider,statementRef,periodStart,periodEnd,grossSales,refunds,commission,fees,restaurantDiscount,platformDiscount,netSettlement,status)
              </p>
              <textarea
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={'provider,statementRef,periodStart,periodEnd,grossSales,refunds,commission,fees,restaurantDiscount,platformDiscount,netSettlement,status\nzomato,ZMT-WK42,2026-10-12,2026-10-18,12500,0,2250,450,500,300,9300,received'}
                className="w-full rounded-lg border border-[#DCE3EC] p-3 font-mono text-[11px] focus:border-[#0E9F8A] focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCsvPanel(false)}
                  className="rounded-lg border border-[#DCE3EC] px-3 py-1.5 text-xs font-semibold text-[#5B677B]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={importingCsv || !csvText.trim()}
                  onClick={() => void handleCsvImport()}
                  className="rounded-lg bg-[#0E9F8A] px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {importingCsv ? 'Importing...' : 'Import Statement'}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: 'Zomato Gross', value: formatINR(analytics.zomatoGrossSales), tone: 'text-[#E23744]' },
              { label: 'Swiggy Gross', value: formatINR(analytics.swiggyGrossSales), tone: 'text-[#FC8019]' },
              { label: 'Toing Gross', value: formatINR(analytics.toingGrossSales), tone: 'text-[#FF4F17]' },
              { label: 'Other Platforms', value: formatINR(analytics.otherPlatformSales), tone: 'text-[#17263D]' },
              { label: 'VendorEase Direct', value: formatINR(analytics.directSales), tone: 'text-[#0E9F8A]' },
              { label: 'Total Gross Sales', value: formatINR(analytics.totalGrossSales), tone: 'text-[#101B2D]' },
              { label: 'Total Orders', value: String(analytics.totalOrders), tone: 'text-[#182435]' },
              { label: 'Completed Orders', value: String(analytics.completedOrders), tone: 'text-[#086E5F]' },
              { label: 'Cancelled Orders', value: String(analytics.cancelledOrders), tone: 'text-[#991B1B]' },
              { label: 'Refunds', value: formatINR(analytics.refunds), tone: 'text-[#991B1B]' },
              { label: 'Platform Commission', value: formatINR(analytics.platformCommission), tone: 'text-[#9A3412]' },
              { label: 'Platform Fees', value: formatINR(analytics.platformFees), tone: 'text-[#9A3412]' },
              { label: 'Restaurant Discounts', value: formatINR(analytics.restaurantFundedDiscounts), tone: 'text-[#8A6118]' },
              { label: 'Platform Discounts', value: formatINR(analytics.platformFundedDiscounts), tone: 'text-[#5B677B]' },
              { label: 'Settlement Pending', value: formatINR(analytics.settlementPending), tone: 'text-[#8A6118]' },
              { label: 'Settlement Received', value: formatINR(analytics.settlementReceived), tone: 'text-[#086E5F]' },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-xl border border-[#E3E8F0] bg-white p-3.5">
                <p className="text-[11px] font-medium text-[#738094]">{kpi.label}</p>
                <p className={`mt-1 font-mono text-lg font-bold tabular-nums ${kpi.tone}`}>{kpi.value}</p>
              </div>
            ))}
          </div>

          {settlements.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-[#E3E8F0] bg-white">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E3E8F0] bg-[#F5F7FA] text-[11px] font-semibold text-[#738094]">
                    <th className="px-4 py-2.5">Platform</th>
                    <th className="px-4 py-2.5">Statement Ref</th>
                    <th className="px-4 py-2.5">Period</th>
                    <th className="px-4 py-2.5 text-right">Gross</th>
                    <th className="px-4 py-2.5 text-right">Commission + Fees</th>
                    <th className="px-4 py-2.5 text-right">Net Settlement</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F3F7]">
                  {settlements.map((s) => (
                    <tr key={s.id}>
                      <td className="px-4 py-2.5 font-semibold uppercase">{s.providerKey}</td>
                      <td className="px-4 py-2.5 font-mono">{s.statementRef}</td>
                      <td className="px-4 py-2.5 text-[#738094]">{s.periodStart} → {s.periodEnd}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatINR(s.grossSales)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#9A3412]">
                        {formatINR(s.platformCommission + s.platformFees)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-[#086E5F]">
                        {formatINR(s.netSettlement)}
                      </td>
                      <td className="px-4 py-2.5 capitalize">{s.settlementStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4B: DISCOVERY REGISTRY & TRUTHFUL 13-POINT REPORT */}
      {tab === 'registry' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#E3E8F0] bg-white p-5 space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#182435]">
                Truthful 13-Point India Platform Integration Report
              </h2>
              <p className="text-xs text-[#738094]">
                Live audit generated strictly from configured directory state and server environment checks — zero fabricated connections.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              {[
                ['1. Total Platforms Listed', String(truthReport.totalListed + registryEntries.length)],
                ['2. Official / ONDC / Bridge Routes', String(truthReport.officialIntegrationsAvailable)],
                ['3. Live Connected Accounts', String(truthReport.connectedCount)],
                ['4. Awaiting Approval / Application', String(truthReport.awaitingApprovalCount)],
                ['5. Requiring Credentials', String(truthReport.credentialsRequiredCount)],
                ['6. Not Available (e.g. Flipkart)', String(truthReport.notAvailableCount)],
                ['7. Manual / Partner App Required', `${truthReport.manualAppRequiredCount} (incl. Toing, Ownly, Swish, Tipplr)`],
                ['8. Toing vs Swiggy Separation', 'Strictly Independent Outlet & KOT'],
                ['9. Supported Sync Features', 'Menu Preview, Stock Queue/Retry, KOT, CSV'],
                ['10. UrbanPiper Middleware Fees', 'NOT Free (Custom per-outlet SaaS fee)'],
                ['11. Server-Only Secrets Policy', 'Enforced (Zero browser/Firestore keys)'],
                ['12. Duplicate Route Protection', 'Idempotency key across direct & bridge'],
                ['13. External Pending Requirements', 'Partner NDA, Outlet IDs, Webhook secrets'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] p-3">
                  <p className="text-[11px] font-semibold text-[#738094]">{k}</p>
                  <p className="mt-1 font-semibold text-[#182435]">{v}</p>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleAddRegistry}
            className="rounded-2xl border border-[#E3E8F0] bg-white p-5 space-y-4"
          >
            <div>
              <h3 className="text-sm font-bold text-[#182435]">Add Verified Platform to Discovery Registry</h3>
              <p className="text-xs text-[#738094]">
                Expand your restaurant&apos;s platform directory without rebuilding code. Saved securely in Firestore.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
              <input required value={regName} onChange={(e) => setRegName(e.target.value)} placeholder="Platform Name (e.g. Thrive)" className="h-10 rounded-lg border border-[#DCE3EC] px-3" />
              <input value={regCategory} onChange={(e) => setRegCategory(e.target.value)} placeholder="Category" className="h-10 rounded-lg border border-[#DCE3EC] px-3" />
              <input value={regWebsite} onChange={(e) => setRegWebsite(e.target.value)} placeholder="Official Website URL" className="h-10 rounded-lg border border-[#DCE3EC] px-3" />
              <input value={regDocsUrl} onChange={(e) => setRegDocsUrl(e.target.value)} placeholder="API Docs URL" className="h-10 rounded-lg border border-[#DCE3EC] px-3" />
              <select value={regApiAvail} onChange={(e) => setRegApiAvail(e.target.value as PlatformRegistryEntry['apiAvailability'])} className="h-10 rounded-lg border border-[#DCE3EC] bg-white px-3">
                <option value="partner_restricted">Partner-Restricted API</option>
                <option value="ondc_protocol">ONDC Protocol</option>
                <option value="middleware_supported">Middleware Supported</option>
                <option value="unavailable">Unavailable</option>
              </select>
              <select value={regMethod} onChange={(e) => setRegMethod(e.target.value as PlatformRegistryEntry['integrationMethod'])} className="h-10 rounded-lg border border-[#DCE3EC] bg-white px-3">
                <option value="custom_webhook">Custom Signed Webhook</option>
                <option value="official_pos_partner">Official POS Partner</option>
                <option value="ondc_network">ONDC Network</option>
                <option value="middleware_bridge">Middleware Bridge</option>
                <option value="direct_saas">Direct SaaS</option>
              </select>
              <input value={regFees} onChange={(e) => setRegFees(e.target.value)} placeholder="Fee Disclosure" className="h-10 rounded-lg border border-[#DCE3EC] px-3 sm:col-span-2" />
              <input value={regApproval} onChange={(e) => setRegApproval(e.target.value)} placeholder="Approval Requirements" className="h-10 rounded-lg border border-[#DCE3EC] px-3" />
            </div>
            <button type="submit" disabled={savingReg || !regName.trim()} className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#101B2D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17263D] disabled:opacity-60">
              <Plus className="h-3.5 w-3.5 text-[#0E9F8A]" aria-hidden="true" />
              {savingReg ? 'Saving...' : 'Register Platform'}
            </button>

            {registryEntries.length > 0 && (
              <div className="divide-y divide-[#F0F3F7] border-t border-[#E3E8F0] pt-3 text-xs">
                {registryEntries.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <p className="font-bold text-[#182435]">{r.platformName} <span className="font-normal text-[#738094]">· {r.category}</span></p>
                      <p className="text-[11px] text-[#5B677B]">{r.feeDisclosure || 'Confirm live contract pricing'} · {r.approvalRequirements || 'Partner approval required'}</p>
                    </div>
                    <span className="rounded border border-[#D9AD63]/50 bg-[#FBF5E8] px-2 py-0.5 text-[10px] font-semibold text-[#8A6118]">
                      {PLATFORM_STATUS_META[normalizePlatformStatus(r.integrationStatus)].label}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      )}

      {/* TAB 5: WEBHOOKS, LOGS & READINESS */}
      {tab === 'webhooks' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#E3E8F0] bg-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[#182435]">
                Signed Webhook Endpoints (HMAC-SHA256 + 5-min Replay Protection)
              </h2>
            </div>
            <div className="divide-y divide-[#F0F3F7]">
              {integrations.map((rec) => {
                const def = getPlatformDefinition(rec.providerKey);
                const cap = serverCapabilities.find((c) => c.providerKey === rec.providerKey);
                return (
                  <div key={rec.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#182435]">
                        {rec.displayName} · Header: <code className="rounded bg-[#F5F7FA] px-1.5 py-0.5">{def.signatureHeader}</code>
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-[#738094]">{rec.webhookUrl}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                          cap?.webhookSecretConfigured
                            ? 'border-[#0E9F8A]/40 bg-[#DDF5EF] text-[#086E5F]'
                            : 'border-[#D9AD63]/50 bg-[#FBF5E8] text-[#8A6118]'
                        }`}
                      >
                        {cap?.webhookSecretConfigured ? 'Secret Set' : 'Returns 503 (Unconfigured)'}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(rec.webhookUrl, `${rec.displayName} webhook URL`)}
                        className="inline-flex items-center gap-1 rounded border border-[#DCE3EC] px-2.5 py-1 text-[11px] font-semibold text-[#182435] hover:bg-[#F5F7FA]"
                      >
                        <ClipboardCopy className="h-3 w-3" aria-hidden="true" />
                        Copy
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[#E3E8F0] bg-white p-4">
              <div className="mb-3 flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[#182435]">Sync &amp; Connection Test Logs</h3>
              </div>
              {syncLogs.length === 0 ? (
                <p className="text-xs text-[#738094]">No sync attempts recorded yet.</p>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
                  {syncLogs.map((l) => (
                    <div key={l.id} className="rounded-lg border border-[#F0F3F7] bg-[#F8FAFC] p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold uppercase text-[#182435]">
                          {l.providerKey} · {l.syncType.replace('_', ' ')}
                        </span>
                        <span className="font-mono text-[10px] text-[#738094]">{formatTs(l.createdAt)}</span>
                      </div>
                      <p className="mt-1 text-[#5B677B]">{l.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#E3E8F0] bg-white p-4">
              <h3 className="mb-3 text-sm font-bold text-[#182435]">
                Event &amp; Integration Audit Trail ({orderEvents.length + auditLogs.length})
              </h3>
              {auditLogs.length === 0 && orderEvents.length === 0 ? (
                <p className="text-xs text-[#738094]">No audit entries yet.</p>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
                  {auditLogs.map((a) => (
                    <div key={a.id} className="rounded-lg border border-[#F0F3F7] bg-[#F8FAFC] p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#182435]">{a.action.replace(/_/g, ' ')}</span>
                        <span className="font-mono text-[10px] text-[#738094]">{formatTs(a.createdAt)}</span>
                      </div>
                      <p className="mt-0.5 text-[#5B677B]">{a.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E3E8F0] bg-white p-5">
            <h3 className="text-sm font-bold text-[#182435]">10-Point Integration Readiness Matrix</h3>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
              {(Object.keys(PLATFORM_PERMISSION_LABELS) as PlatformPermissionKey[]).map((key) => {
                const anyGranted = integrations.some((i) => i.grantedPermissions.includes(key));
                return (
                  <div key={key} className="flex items-center justify-between rounded-lg border border-[#F0F3F7] px-3 py-2">
                    <span className="text-[#182435]">{PLATFORM_PERMISSION_LABELS[key]}</span>
                    <span className={`font-semibold ${anyGranted ? 'text-[#086E5F]' : 'text-[#8A6118]'}`}>
                      {anyGranted ? 'Granted' : 'Pending Partner API'}
                    </span>
                  </div>
                );
              })}
              <div className="flex items-center justify-between rounded-lg border border-[#F0F3F7] px-3 py-2">
                <span className="text-[#182435]">Server-Only Secrets (Zero Browser Leak)</span>
                <span className="font-semibold text-[#086E5F]">Enforced</span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-[#F0F3F7] px-3 py-2">
                <span className="text-[#182435]">HMAC-SHA256 Webhook Verification</span>
                <span className="font-semibold text-[#086E5F]">Enforced</span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-[#F0F3F7] px-3 py-2">
                <span className="text-[#182435]">Manual Fallback Order Entry</span>
                <span className="font-semibold text-[#086E5F]">Ready</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONFIGURE MODAL */}
      {configuring && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4">
          <form
            onSubmit={handleSaveConfig}
            className="w-full max-w-lg rounded-2xl border border-[#E3E8F0] bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#182435]">
                  Configure {configuring.displayName}
                </h2>
                <p className="text-xs text-[#738094]">
                  API keys &amp; webhook secrets are configured ONLY in server environment variables — never pasted here.
                </p>
              </div>
              <button type="button" onClick={() => setConfiguring(null)} className="rounded-lg p-1.5 hover:bg-[#F5F7FA]">
                <X className="h-4 w-4 text-[#5B677B]" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block">
                <span className="font-semibold text-[#182435]">External Outlet / Restaurant ID</span>
                <input
                  value={cfgOutletId}
                  onChange={(e) => setCfgOutletId(e.target.value)}
                  placeholder="e.g. 20948112"
                  className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 font-mono focus:border-[#0E9F8A] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-[#182435]">Official Store Listing URL</span>
                <input
                  value={cfgStoreUrl}
                  onChange={(e) => setCfgStoreUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 focus:border-[#0E9F8A] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-[#182435]">Partner Client ID Hint (non-secret identifier)</span>
                <input
                  value={cfgClientHint}
                  onChange={(e) => setCfgClientHint(e.target.value)}
                  placeholder="Optional reference label"
                  className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 font-mono focus:border-[#0E9F8A] focus:outline-none"
                />
              </label>

              <div className="rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] p-3 text-[11px] text-[#5B677B]">
                Optional server env vars (not required for VendorEase to run):{' '}
                <code className="font-mono font-semibold text-[#101B2D]">
                  {getPlatformDefinition(configuring.providerKey).envBaseUrlVar}
                </code>
                ,{' '}
                <code className="font-mono font-semibold text-[#101B2D]">
                  {getPlatformDefinition(configuring.providerKey).envApiKeyVar}
                </code>
                ,{' '}
                <code className="font-mono font-semibold text-[#101B2D]">
                  {getPlatformDefinition(configuring.providerKey).envWebhookSecretVar}
                </code>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={cfgAvailSync} onChange={(e) => setCfgAvailSync(e.target.checked)} />
                  <span>Queue stock / availability sync updates</span>
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={cfgOrderNotif} onChange={(e) => setCfgOrderNotif(e.target.checked)} />
                  <span>Enable incoming order alerts</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={cfgPriceOverwrite}
                    onChange={(e) => setCfgPriceOverwrite(e.target.checked)}
                  />
                  <span>Allow approved price overwrites during menu sync</span>
                </label>
                {getPlatformDefinition(configuring.providerKey).autoAcceptSupported && (
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={cfgAutoAccept} onChange={(e) => setCfgAutoAccept(e.target.checked)} />
                    <span>Enable auto-accept (only when partner API permits)</span>
                  </label>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfiguring(null)}
                className="rounded-lg border border-[#DCE3EC] px-4 py-2 text-xs font-semibold text-[#5B677B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCfg}
                className="rounded-lg bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A8270] disabled:opacity-60"
              >
                {savingCfg ? 'Saving...' : 'Save as Pending Approval'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MANUAL FALLBACK ORDER MODAL */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4">
          <form
            onSubmit={submitManualOrder}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E3E8F0] bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#182435]">
                  Manual Platform Order (Fallback Mode)
                </h2>
                <p className="text-xs text-[#8A6118]">
                  Clearly tagged as <strong>Manual Entry</strong> — used while official API webhook approval is pending.
                </p>
              </div>
              <button type="button" onClick={() => setShowManualModal(false)} className="rounded-lg p-1.5 hover:bg-[#F5F7FA]">
                <X className="h-4 w-4 text-[#5B677B]" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label>
                <span className="font-semibold text-[#182435]">Platform</span>
                <select
                  value={manualPlatform}
                  onChange={(e) => setManualPlatform(e.target.value as ExternalOrderSource)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] bg-white px-3"
                >
                  {PLATFORM_ADAPTER_REGISTRY.map((p) => (
                    <option key={p.providerKey} value={p.providerKey}>
                      {p.displayName}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="font-semibold text-[#182435]">External Order ID *</span>
                <input
                  required
                  value={manualExtId}
                  onChange={(e) => setManualExtId(e.target.value)}
                  placeholder="e.g. ZMT-60812"
                  className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 font-mono"
                />
              </label>
              <label>
                <span className="font-semibold text-[#182435]">Customer Name</span>
                <input
                  value={manualCustomer}
                  onChange={(e) => setManualCustomer(e.target.value)}
                  placeholder="Platform Guest"
                  className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3"
                />
              </label>
              <label>
                <span className="font-semibold text-[#182435]">Masked Phone</span>
                <input
                  value={manualPhone}
                  onChange={(e) => setManualPhone(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 font-mono"
                />
              </label>
              <label className="col-span-2">
                <span className="font-semibold text-[#182435]">Delivery Mode</span>
                <select
                  value={manualDeliveryType}
                  onChange={(e) => setManualDeliveryType(e.target.value as ExternalOrderRecord['deliveryType'])}
                  className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] bg-white px-3"
                >
                  <option value="platform_rider">Platform Rider (Aggregated Fleet)</option>
                  <option value="restaurant_rider">Restaurant Own Rider</option>
                  <option value="third_party_partner">Third-Party Logistics Partner (3PL)</option>
                  <option value="self_pickup">Customer Self Pickup</option>
                </select>
              </label>
            </div>

            <div className="rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] p-3 space-y-2 text-xs">
              <p className="font-semibold text-[#182435]">Add Order Items</p>
              <div className="flex flex-wrap gap-2">
                <select
                  value={manualMenuItemId}
                  onChange={(e) => {
                    setManualMenuItemId(e.target.value);
                    const found = menuItems.find((m) => m.id === e.target.value);
                    if (found) setManualPrice(String(found.price));
                  }}
                  className="h-9 flex-1 min-w-[160px] rounded-lg border border-[#DCE3EC] bg-white px-2.5"
                >
                  <option value="">Select dish...</option>
                  {menuItems.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({formatINR(m.price)})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={manualQty}
                  onChange={(e) => setManualQty(e.target.value)}
                  className="h-9 w-16 rounded-lg border border-[#DCE3EC] bg-white px-2 font-mono"
                  placeholder="Qty"
                />
                <input
                  type="number"
                  step="0.01"
                  value={manualPrice}
                  onChange={(e) => setManualPrice(e.target.value)}
                  className="h-9 w-24 rounded-lg border border-[#DCE3EC] bg-white px-2 font-mono"
                  placeholder="₹ Price"
                />
                <button
                  type="button"
                  onClick={addManualItem}
                  className="h-9 rounded-lg bg-[#101B2D] px-3 font-semibold text-white"
                >
                  Add
                </button>
              </div>
              {manualItems.length > 0 && (
                <div className="space-y-1 pt-2">
                  {manualItems.map((it, idx) => (
                    <div key={idx} className="flex items-center justify-between rounded bg-white px-2.5 py-1.5">
                      <span>
                        <strong className="font-mono">{it.quantity}×</strong> {it.name} ({formatINR(it.unitPrice)})
                      </span>
                      <button
                        type="button"
                        onClick={() => setManualItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-[#991B1B]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs sm:grid-cols-4">
              {[
                ['GST (₹)', manualTax, setManualTax],
                ['Packaging', manualPackaging, setManualPackaging],
                ['Delivery', manualDelivery, setManualDelivery],
                ['Rest. Disc.', manualRestDisc, setManualRestDisc],
                ['Plat. Disc.', manualPlatDisc, setManualPlatDisc],
                ['Commission', manualCommission, setManualCommission],
                ['Plat. Fees', manualFees, setManualFees],
              ].map(([lbl, val, setter]) => (
                <label key={lbl as string}>
                  <span className="text-[11px] text-[#738094]">{lbl as string}</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={val as string}
                    onChange={(e) => (setter as React.Dispatch<React.SetStateAction<string>>)(e.target.value)}
                    className="mt-0.5 h-9 w-full rounded-lg border border-[#DCE3EC] px-2 font-mono"
                  />
                </label>
              ))}
            </div>

            <label className="block text-xs">
              <span className="font-semibold text-[#182435]">Kitchen Prep Instructions</span>
              <input
                value={manualNotes}
                onChange={(e) => setManualNotes(e.target.value)}
                placeholder="No onion, extra spicy..."
                className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="rounded-lg border border-[#DCE3EC] px-4 py-2 text-xs font-semibold text-[#5B677B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingManual || manualItems.length === 0}
                className="rounded-lg bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A8270] disabled:opacity-60"
              >
                {savingManual ? 'Saving...' : 'Save Manual Order'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* BULK MENU PUBLISH PREVIEW MODAL (EXPLICIT APPROVAL REQUIRED) */}
      {showPublishModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E3E8F0] bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#182435]">
                  Menu Preview Before Publishing
                </h2>
                <p className="text-xs text-[#738094]">
                  Review platform-specific prices and availability before approving a bulk publish request.
                </p>
              </div>
              <button type="button" onClick={() => setShowPublishModal(false)} className="rounded-lg p-1.5 hover:bg-[#F5F7FA]">
                <X className="h-4 w-4 text-[#5B677B]" />
              </button>
            </div>

            <label className="block text-xs">
              <span className="font-semibold text-[#182435]">Target Platform</span>
              <select
                value={publishPlatform}
                onChange={(e) => setPublishPlatform(e.target.value as PlatformProviderKey)}
                className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] bg-white px-3"
              >
                {PLATFORM_ADAPTER_REGISTRY.filter((p) => p.defaultStatus !== 'not_available').map((p) => (
                  <option key={p.providerKey} value={p.providerKey}>
                    {p.displayName} {p.manualFallbackLabel ? `(${p.manualFallbackLabel})` : ''}
                  </option>
                ))}
              </select>
            </label>

            <div className="max-h-60 overflow-y-auto rounded-xl border border-[#E3E8F0] divide-y divide-[#F0F3F7] text-xs">
              {productMappings.map((m) => {
                const targetPrice =
                  publishPlatform === 'zomato'
                    ? m.zomatoPrice
                    : publishPlatform === 'swiggy'
                    ? m.swiggyPrice
                    : publishPlatform === 'toing'
                    ? m.toingPrice
                    : m.otherPlatformPrice;
                const avail =
                  publishPlatform === 'zomato'
                    ? m.zomatoAvailable
                    : publishPlatform === 'swiggy'
                    ? m.swiggyAvailable
                    : publishPlatform === 'toing'
                    ? m.toingAvailable ?? true
                    : m.otherPlatformAvailable;
                return (
                  <div key={m.id} className="flex items-center justify-between px-3.5 py-2.5">
                    <span className="font-semibold text-[#182435]">{m.menuItemName}</span>
                    <span className="font-mono text-[#5B677B]">
                      {targetPrice != null ? formatINR(targetPrice) : 'Base Price'} · {avail ? 'Available' : 'OOS'}
                    </span>
                  </div>
                );
              })}
            </div>

            <label className="flex items-start gap-2 rounded-xl border border-[#D9AD63]/50 bg-[#FBF5E8] p-3 text-xs text-[#6B4A10]">
              <input
                type="checkbox"
                checked={publishApproved}
                onChange={(e) => setPublishApproved(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I confirm the previewed prices and availability above for{' '}
                <strong>{getPlatformDefinition(publishPlatform).displayName}</strong> and authorize queuing this bulk publish update.
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowPublishModal(false)} className="rounded-lg border border-[#DCE3EC] px-4 py-2 text-xs font-semibold text-[#5B677B]">
                Cancel
              </button>
              <button
                type="button"
                disabled={!publishApproved || publishingMenu}
                onClick={() => void handleBulkPublish()}
                className="rounded-lg bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A8270] disabled:opacity-50"
              >
                {publishingMenu ? 'Publishing...' : 'Approve & Queue Publish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
