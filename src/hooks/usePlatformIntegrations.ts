import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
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
import { auth, db } from '../lib/firebase';
import {
  PLATFORM_ADAPTER_REGISTRY,
  buildDefaultPlatformRecord,
  buildExternalOrderIdempotencyKey,
  buildPlatformDocId,
  computeExternalOrderFinancials,
  getPlatformDefinition,
  isDuplicateExternalOrder,
  normalizePlatformStatus,
  parseVerifiedSettlementCsv,
  resolvePlatformMenuStockSyncState,
} from '../lib/platformIntegrationEngine';
import {
  ExternalOrderEventRecord,
  ExternalOrderItem,
  ExternalOrderLifecycleStatus,
  ExternalOrderRecord,
  ExternalOrderSource,
  MenuItem,
  PlatformCapabilityCheck,
  PlatformChannelMapping,
  PlatformCredentialMetaRecord,
  PlatformIntegrationAuditLog,
  PlatformIntegrationRecord,
  PlatformOutletMappingRecord,
  PlatformPermissionKey,
  PlatformProductMappingRecord,
  PlatformProviderKey,
  PlatformRegistryEntry,
  PlatformSettlementRecord,
  PlatformSyncLogRecord,
  PlatformWebhookRecord,
} from '../types/vendorease';

function toMs(val: unknown): number {
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export interface ServerPlatformCapability {
  providerKey: PlatformProviderKey;
  displayName: string;
  apiBaseUrlConfigured: boolean;
  apiKeyConfigured: boolean;
  webhookSecretConfigured: boolean;
  signatureHeader: string;
  envBaseUrlVar: string;
  envApiKeyVar: string;
  envWebhookSecretVar: string;
  requiresPartnerApproval: boolean;
  apiAvailable?: boolean;
  manualAppRequired?: boolean;
  productionReady: boolean;
}

export function usePlatformIntegrations(params: {
  restaurantId: string | null;
  actorUid: string | null;
  actorName: string;
  isOwner: boolean;
  isKitchen: boolean;
  menuItems: MenuItem[];
}) {
  const { restaurantId, actorUid, actorName, isOwner, isKitchen, menuItems } = params;

  const [fsIntegrations, setFsIntegrations] = useState<PlatformIntegrationRecord[]>([]);
  const [credentialMeta, setCredentialMeta] = useState<PlatformCredentialMetaRecord[]>([]);
  const [outletMappings, setOutletMappings] = useState<PlatformOutletMappingRecord[]>([]);
  const [productMappings, setProductMappings] = useState<PlatformProductMappingRecord[]>([]);
  const [externalOrders, setExternalOrders] = useState<ExternalOrderRecord[]>([]);
  const [orderEvents, setOrderEvents] = useState<ExternalOrderEventRecord[]>([]);
  const [webhooks, setWebhooks] = useState<PlatformWebhookRecord[]>([]);
  const [syncLogs, setSyncLogs] = useState<PlatformSyncLogRecord[]>([]);
  const [settlements, setSettlements] = useState<PlatformSettlementRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<PlatformIntegrationAuditLog[]>([]);
  const [registryEntries, setRegistryEntries] = useState<PlatformRegistryEntry[]>([]);
  const [serverCapabilities, setServerCapabilities] = useState<ServerPlatformCapability[]>([]);
  const [loading, setLoading] = useState(false);

  const originBase = typeof window !== 'undefined' ? window.location.origin : '';

  const refreshServerCapabilities = useCallback(async () => {
    try {
      const resp = await fetch('/api/platforms/capabilities');
      if (!resp.ok) return;
      const data = (await resp.json()) as { platforms?: ServerPlatformCapability[] };
      if (Array.isArray(data.platforms)) {
        setServerCapabilities(data.platforms);
      }
    } catch {
      // Leave honest default empty capability list
    }
  }, []);

  useEffect(() => {
    void refreshServerCapabilities();
  }, [refreshServerCapabilities]);

  useEffect(() => {
    if (!restaurantId || (!isOwner && !isKitchen)) {
      setFsIntegrations([]);
      setCredentialMeta([]);
      setOutletMappings([]);
      setProductMappings([]);
      setExternalOrders([]);
      setOrderEvents([]);
      setWebhooks([]);
      setSyncLogs([]);
      setSettlements([]);
      setAuditLogs([]);
      setRegistryEntries([]);
      return;
    }

    setLoading(true);
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'platformIntegrations'), where('restaurantId', '==', restaurantId), limit(20)),
        (snap) => {
          setFsIntegrations(
            snap.docs.map((d) => {
              const x = d.data();
              const pk = x.providerKey as PlatformProviderKey;
              const def = getPlatformDefinition(pk);
              return {
                id: d.id,
                restaurantId: String(x.restaurantId ?? restaurantId),
                providerKey: pk,
                displayName: String(x.displayName || def.displayName),
                categoryLabel: String(x.categoryLabel || def.categoryLabel),
                integrationType: x.integrationType || def.integrationType,
                status: normalizePlatformStatus(typeof x.status === 'string' ? x.status : def.defaultStatus),
                outletId: String(x.outletId ?? ''),
                storeUrl: String(x.storeUrl ?? ''),
                webhookUrl: String(x.webhookUrl ?? ''),
                viaMiddlewareProvider: typeof x.viaMiddlewareProvider === 'string' ? x.viaMiddlewareProvider : null,
                autoAcceptSupported: Boolean(x.autoAcceptSupported),
                autoAcceptEnabled: Boolean(x.autoAcceptEnabled),
                availabilitySyncEnabled: x.availabilitySyncEnabled !== false,
                orderNotificationsEnabled: x.orderNotificationsEnabled !== false,
                priceOverwriteAllowed: Boolean(x.priceOverwriteAllowed),
                grantedPermissions: Array.isArray(x.grantedPermissions) ? (x.grantedPermissions as PlatformPermissionKey[]) : [],
                menuSyncStatus: x.menuSyncStatus || (def.manualFallbackLabel ? 'manual_required' : 'idle'),
                orderSyncStatus: x.orderSyncStatus || (def.manualFallbackLabel ? 'manual_required' : 'idle'),
                lastSuccessfulSyncAt: x.lastSuccessfulSyncAt ? toMs(x.lastSuccessfulSyncAt) : null,
                lastSyncError: typeof x.lastSyncError === 'string' ? x.lastSyncError : null,
                lastTestedAt: x.lastTestedAt ? toMs(x.lastTestedAt) : null,
                lastTestChecks: Array.isArray(x.lastTestChecks) ? (x.lastTestChecks as PlatformCapabilityCheck[]) : [],
                credentialRefId: typeof x.credentialRefId === 'string' ? x.credentialRefId : null,
                apiBaseUrlHint: String(x.apiBaseUrlHint ?? def.envBaseUrlVar),
                requiresPartnerApproval: x.requiresPartnerApproval !== false,
                approvalNote: String(x.approvalNote || def.approvalNote),
                manualFallbackLabel: typeof x.manualFallbackLabel === 'string' ? x.manualFallbackLabel : def.manualFallbackLabel,
                createdAt: toMs(x.createdAt),
                updatedAt: toMs(x.updatedAt),
              };
            })
          );
          setLoading(false);
        },
        () => setLoading(false)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'platformOutletMappings'), where('restaurantId', '==', restaurantId), limit(30)),
        (snap) => {
          setOutletMappings(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                id: d.id,
                restaurantId: String(x.restaurantId ?? restaurantId),
                providerKey: x.providerKey as PlatformProviderKey,
                externalOutletId: String(x.externalOutletId ?? ''),
                externalOutletName: String(x.externalOutletName ?? ''),
                storeUrl: String(x.storeUrl ?? ''),
                isVerified: Boolean(x.isVerified),
                city: String(x.city ?? ''),
                updatedAt: toMs(x.updatedAt),
              };
            })
          );
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'platformProductMappings'), where('restaurantId', '==', restaurantId), limit(250)),
        (snap) => {
          setProductMappings(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                id: d.id,
                restaurantId: String(x.restaurantId ?? restaurantId),
                menuItemId: String(x.menuItemId ?? ''),
                menuItemName: String(x.menuItemName ?? ''),
                variantId: typeof x.variantId === 'string' ? x.variantId : null,
                variantLabel: typeof x.variantLabel === 'string' ? x.variantLabel : null,
                zomatoProductId: String(x.zomatoProductId ?? ''),
                zomatoPrice: typeof x.zomatoPrice === 'number' ? x.zomatoPrice : null,
                zomatoAvailable: x.zomatoAvailable !== false,
                zomatoSyncStatus: x.zomatoSyncStatus || 'not_mapped',
                swiggyProductId: String(x.swiggyProductId ?? ''),
                swiggyPrice: typeof x.swiggyPrice === 'number' ? x.swiggyPrice : null,
                swiggyAvailable: x.swiggyAvailable !== false,
                swiggySyncStatus: x.swiggySyncStatus || 'not_mapped',
                toingProductId: String(x.toingProductId ?? ''),
                toingPrice: typeof x.toingPrice === 'number' ? x.toingPrice : null,
                toingAvailable: x.toingAvailable !== false,
                toingSyncStatus: x.toingSyncStatus || 'not_mapped',
                otherPlatformProductId: String(x.otherPlatformProductId ?? ''),
                otherPlatformPrice: typeof x.otherPlatformPrice === 'number' ? x.otherPlatformPrice : null,
                otherPlatformAvailable: x.otherPlatformAvailable !== false,
                otherPlatformSyncStatus: x.otherPlatformSyncStatus || 'not_mapped',
                channels: (x.channels && typeof x.channels === 'object') ? (x.channels as Record<string, PlatformChannelMapping>) : {},
                lastSyncedAt: x.lastSyncedAt ? toMs(x.lastSyncedAt) : null,
                lastSyncNote: String(x.lastSyncNote ?? ''),
                updatedAt: toMs(x.updatedAt),
              };
            })
          );
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'platformRegistryEntries'), where('restaurantId', '==', restaurantId), limit(50)),
        (snap) => {
          setRegistryEntries(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                id: d.id,
                platformName: String(x.platformName ?? ''),
                providerKey: String(x.providerKey ?? ''),
                category: String(x.category ?? 'Indian Delivery Aggregator'),
                officialWebsite: String(x.officialWebsite ?? ''),
                documentationUrl: String(x.documentationUrl ?? ''),
                apiAvailability: x.apiAvailability || 'partner_restricted',
                integrationMethod: x.integrationMethod || 'custom_webhook',
                requiredCredentials: Array.isArray(x.requiredCredentials) ? (x.requiredCredentials as string[]) : [],
                supportedOperations: Array.isArray(x.supportedOperations) ? (x.supportedOperations as string[]) : [],
                approvalRequirements: String(x.approvalRequirements ?? ''),
                feeDisclosure: String(x.feeDisclosure ?? ''),
                integrationStatus: normalizePlatformStatus(typeof x.integrationStatus === 'string' ? x.integrationStatus : 'application_required'),
                addedByUid: String(x.addedByUid ?? ''),
                createdAt: toMs(x.createdAt),
                updatedAt: toMs(x.updatedAt),
              };
            })
          );
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'externalOrders'), where('restaurantId', '==', restaurantId), limit(200)),
        (snap) => {
          const rows = snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              restaurantId: String(x.restaurantId ?? restaurantId),
              sourcePlatform: x.sourcePlatform as ExternalOrderSource,
              ingestionRoute: x.ingestionRoute || (x.entryMode === 'webhook_api' ? 'direct_api' : 'manual_fallback'),
              externalOrderId: String(x.externalOrderId ?? ''),
              idempotencyKey: String(x.idempotencyKey ?? ''),
              entryMode: x.entryMode === 'webhook_api' ? 'webhook_api' : 'manual_fallback',
              linkedOrderId: typeof x.linkedOrderId === 'string' ? x.linkedOrderId : null,
              linkedOrderNumber: typeof x.linkedOrderNumber === 'string' ? x.linkedOrderNumber : null,
              kotIssued: Boolean(x.kotIssued),
              customerDisplayName: String(x.customerDisplayName ?? 'Platform Guest'),
              customerPhoneMasked: String(x.customerPhoneMasked ?? 'Masked'),
              items: Array.isArray(x.items) ? (x.items as ExternalOrderItem[]) : [],
              prepInstructions: String(x.prepInstructions ?? ''),
              subtotal: Number(x.subtotal ?? 0),
              taxAmount: Number(x.taxAmount ?? 0),
              packagingCharge: Number(x.packagingCharge ?? 0),
              deliveryCharge: Number(x.deliveryCharge ?? 0),
              restaurantDiscount: Number(x.restaurantDiscount ?? 0),
              platformDiscount: Number(x.platformDiscount ?? 0),
              platformCommission: Number(x.platformCommission ?? 0),
              platformFees: Number(x.platformFees ?? 0),
              grossTotal: Number(x.grossTotal ?? 0),
              netEstimatedSettlement: Number(x.netEstimatedSettlement ?? 0),
              paymentStatus: x.paymentStatus || 'paid',
              orderStatus: x.orderStatus || 'received',
              acceptanceDeadlineAt: x.acceptanceDeadlineAt ? toMs(x.acceptanceDeadlineAt) : null,
              deliveryType: x.deliveryType || 'platform_rider',
              riderName: typeof x.riderName === 'string' ? x.riderName : null,
              pickupOtp: typeof x.pickupOtp === 'string' ? x.pickupOtp : null,
              statusSyncState: x.statusSyncState || 'pending_api',
              lastSyncError: typeof x.lastSyncError === 'string' ? x.lastSyncError : null,
              createdAt: toMs(x.createdAt),
              updatedAt: toMs(x.updatedAt),
            } as ExternalOrderRecord;
          });
          rows.sort((a, b) => b.createdAt - a.createdAt);
          setExternalOrders(rows);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'platformSyncLogs'), where('restaurantId', '==', restaurantId), limit(80)),
        (snap) => {
          const rows = snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              restaurantId: String(x.restaurantId ?? restaurantId),
              providerKey: x.providerKey as PlatformProviderKey,
              syncType: x.syncType || 'connection_test',
              status: x.status || 'pending_approval',
              itemCount: Number(x.itemCount ?? 0),
              message: String(x.message ?? ''),
              errorDetail: typeof x.errorDetail === 'string' ? x.errorDetail : undefined,
              createdAt: toMs(x.createdAt),
            } as PlatformSyncLogRecord;
          });
          rows.sort((a, b) => b.createdAt - a.createdAt);
          setSyncLogs(rows);
        },
        () => {}
      )
    );

    if (isOwner) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'platformCredentials'), where('restaurantId', '==', restaurantId), limit(20)),
          (snap) => {
            setCredentialMeta(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  id: d.id,
                  restaurantId: String(x.restaurantId ?? restaurantId),
                  providerKey: x.providerKey as PlatformProviderKey,
                  envSecretRefName: String(x.envSecretRefName ?? ''),
                  webhookSecretConfigured: Boolean(x.webhookSecretConfigured),
                  apiKeyConfigured: Boolean(x.apiKeyConfigured),
                  clientIdHint: String(x.clientIdHint ?? ''),
                  credentialScopeNote: String(x.credentialScopeNote ?? ''),
                  updatedByUid: String(x.updatedByUid ?? ''),
                  updatedAt: toMs(x.updatedAt),
                };
              })
            );
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'externalOrderEvents'), where('restaurantId', '==', restaurantId), limit(100)),
          (snap) => {
            const rows = snap.docs.map((d) => {
              const x = d.data();
              return {
                id: d.id,
                restaurantId: String(x.restaurantId ?? restaurantId),
                externalOrderDocId: String(x.externalOrderDocId ?? ''),
                externalOrderId: String(x.externalOrderId ?? ''),
                sourcePlatform: x.sourcePlatform as ExternalOrderSource,
                eventType: String(x.eventType ?? ''),
                idempotencyKey: String(x.idempotencyKey ?? ''),
                signatureVerified: Boolean(x.signatureVerified),
                processingStatus: x.processingStatus || 'processed',
                summary: String(x.summary ?? ''),
                createdAt: toMs(x.createdAt),
              } as ExternalOrderEventRecord;
            });
            rows.sort((a, b) => b.createdAt - a.createdAt);
            setOrderEvents(rows);
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'platformWebhooks'), where('restaurantId', '==', restaurantId), limit(20)),
          (snap) => {
            setWebhooks(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  id: d.id,
                  restaurantId: String(x.restaurantId ?? restaurantId),
                  providerKey: x.providerKey as PlatformProviderKey,
                  endpointPath: String(x.endpointPath ?? ''),
                  signatureHeader: String(x.signatureHeader ?? ''),
                  secretConfigured: Boolean(x.secretConfigured),
                  isEnabled: Boolean(x.isEnabled),
                  lastEventAt: x.lastEventAt ? toMs(x.lastEventAt) : null,
                  lastDeliveryStatus: x.lastDeliveryStatus || 'never',
                  updatedAt: toMs(x.updatedAt),
                };
              })
            );
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'platformSettlementRecords'), where('restaurantId', '==', restaurantId), limit(100)),
          (snap) => {
            const rows = snap.docs.map((d) => {
              const x = d.data();
              return {
                id: d.id,
                restaurantId: String(x.restaurantId ?? restaurantId),
                providerKey: x.providerKey as PlatformProviderKey,
                statementRef: String(x.statementRef ?? ''),
                periodStart: String(x.periodStart ?? ''),
                periodEnd: String(x.periodEnd ?? ''),
                sourceMode: x.sourceMode || 'verified_statement_csv',
                grossSales: Number(x.grossSales ?? 0),
                refundsAmount: Number(x.refundsAmount ?? 0),
                platformCommission: Number(x.platformCommission ?? 0),
                platformFees: Number(x.platformFees ?? 0),
                restaurantFundedDiscounts: Number(x.restaurantFundedDiscounts ?? 0),
                platformFundedDiscounts: Number(x.platformFundedDiscounts ?? 0),
                netSettlement: Number(x.netSettlement ?? 0),
                settlementStatus: x.settlementStatus || 'pending',
                receivedAt: x.receivedAt ? toMs(x.receivedAt) : null,
                createdAt: toMs(x.createdAt),
                updatedAt: toMs(x.updatedAt),
              } as PlatformSettlementRecord;
            });
            rows.sort((a, b) => b.createdAt - a.createdAt);
            setSettlements(rows);
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'platformIntegrationAuditLogs'), where('restaurantId', '==', restaurantId), limit(120)),
          (snap) => {
            const rows = snap.docs.map((d) => {
              const x = d.data();
              return {
                id: d.id,
                restaurantId: String(x.restaurantId ?? restaurantId),
                providerKey: (x.providerKey || 'all') as PlatformProviderKey | 'all',
                actorUid: String(x.actorUid ?? ''),
                actorName: String(x.actorName ?? 'Owner'),
                action: String(x.action ?? ''),
                detail: String(x.detail ?? ''),
                createdAt: toMs(x.createdAt),
              } as PlatformIntegrationAuditLog;
            });
            rows.sort((a, b) => b.createdAt - a.createdAt);
            setAuditLogs(rows);
          },
          () => {}
        )
      );
    }

    return () => unsubs.forEach((fn) => fn());
  }, [restaurantId, isOwner, isKitchen]);

  // Present all 12 India platform directory cards (defaults honestly to Not Available / Application Required / Credentials Required)
  const integrations: PlatformIntegrationRecord[] = useMemo(() => {
    if (!restaurantId) return [];
    const byKey = new Map(fsIntegrations.map((r) => [r.providerKey, r]));
    return PLATFORM_ADAPTER_REGISTRY.map((def) => {
      const saved = byKey.get(def.providerKey);
      return saved ?? buildDefaultPlatformRecord(restaurantId, def.providerKey, originBase);
    });
  }, [restaurantId, fsIntegrations, originBase]);

  const appendAudit = async (providerKey: PlatformProviderKey | 'all', action: string, detail: string) => {
    if (!restaurantId || !actorUid || !isOwner) return;
    const id = `paud-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    await setDoc(doc(db, 'platformIntegrationAuditLogs', id), {
      id,
      restaurantId,
      providerKey,
      actorUid,
      actorName: actorName.slice(0, 120),
      action: action.slice(0, 80),
      detail: detail.slice(0, 320),
      createdAt: serverTimestamp(),
    });
  };

  const appendSyncLog = async (
    providerKey: PlatformProviderKey,
    syncType: PlatformSyncLogRecord['syncType'],
    status: PlatformSyncLogRecord['status'],
    itemCount: number,
    message: string,
    errorDetail?: string
  ) => {
    if (!restaurantId) return;
    const id = `psync-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    await setDoc(doc(db, 'platformSyncLogs', id), {
      id,
      restaurantId,
      providerKey,
      syncType,
      status,
      itemCount,
      message: message.slice(0, 320),
      ...(errorDetail ? { errorDetail: errorDetail.slice(0, 320) } : {}),
      createdAt: serverTimestamp(),
    });
  };

  const savePlatformConfig = async (
    providerKey: PlatformProviderKey,
    payload: {
      outletId: string;
      storeUrl: string;
      clientIdHint?: string;
      envSecretRefName?: string;
      autoAcceptEnabled: boolean;
      availabilitySyncEnabled: boolean;
      orderNotificationsEnabled: boolean;
      priceOverwriteAllowed: boolean;
    }
  ) => {
    if (!restaurantId || !actorUid || !isOwner) {
      throw new Error('Only the restaurant owner can configure platform integrations.');
    }
    const def = getPlatformDefinition(providerKey);
    const id = buildPlatformDocId(restaurantId, providerKey);
    const base = integrations.find((i) => i.providerKey === providerKey) ?? buildDefaultPlatformRecord(restaurantId, providerKey, originBase);
    const cap = serverCapabilities.find((c) => c.providerKey === providerKey);
    const cleanOutlet = payload.outletId.trim().slice(0, 80);
    const cleanUrl = payload.storeUrl.trim().slice(0, 300);

    // NEVER mark Connected (or even Approval Pending) until valid server credentials are present!
    const hasCreds = Boolean(cap?.apiBaseUrlConfigured && cap?.apiKeyConfigured);
    const nextStatus =
      def.defaultStatus === 'not_available'
        ? 'not_available'
        : hasCreds && cleanOutlet
        ? 'approval_pending'
        : 'not_connected';

    const batch = writeBatch(db);
    batch.set(
      doc(db, 'platformIntegrations', id),
      {
        ...base,
        id,
        restaurantId,
        providerKey,
        outletId: cleanOutlet,
        storeUrl: cleanUrl,
        autoAcceptEnabled: def.autoAcceptSupported ? Boolean(payload.autoAcceptEnabled) : false,
        availabilitySyncEnabled: Boolean(payload.availabilitySyncEnabled),
        orderNotificationsEnabled: Boolean(payload.orderNotificationsEnabled),
        priceOverwriteAllowed: Boolean(payload.priceOverwriteAllowed),
        status: base.status === 'connected' ? 'approval_pending' : nextStatus,
        credentialRefId: id,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    batch.set(
      doc(db, 'platformCredentials', id),
      {
        id,
        restaurantId,
        providerKey,
        envSecretRefName: (payload.envSecretRefName?.trim() || def.envApiKeyVar).slice(0, 80),
        webhookSecretConfigured: Boolean(cap?.webhookSecretConfigured),
        apiKeyConfigured: Boolean(cap?.apiKeyConfigured),
        clientIdHint: (payload.clientIdHint?.trim() || '').slice(0, 60),
        credentialScopeNote: 'Secrets are stored server-side only via environment variables — never in browser or Firestore.',
        updatedByUid: actorUid,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    batch.set(
      doc(db, 'platformOutletMappings', id),
      {
        id,
        restaurantId,
        providerKey,
        externalOutletId: cleanOutlet,
        externalOutletName: cleanOutlet ? `${def.displayName} Outlet ${cleanOutlet}` : '',
        storeUrl: cleanUrl,
        isVerified: false,
        city: '',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    batch.set(
      doc(db, 'platformWebhooks', id),
      {
        id,
        restaurantId,
        providerKey,
        endpointPath: `/api/platforms/webhooks/${providerKey}/${restaurantId}`,
        signatureHeader: def.signatureHeader,
        secretConfigured: Boolean(cap?.webhookSecretConfigured),
        isEnabled: true,
        lastEventAt: null,
        lastDeliveryStatus: 'never',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    await batch.commit();
    await appendAudit(
      providerKey,
      'config_updated',
      `Updated ${def.displayName} outlet mapping (${cleanOutlet || 'empty'}). Status remains Pending Approval until verified API test passes.`
    );
  };

  const disconnectPlatform = async (providerKey: PlatformProviderKey) => {
    if (!restaurantId || !actorUid || !isOwner) {
      throw new Error('Only the restaurant owner can disconnect integrations.');
    }
    const def = getPlatformDefinition(providerKey);
    const id = buildPlatformDocId(restaurantId, providerKey);
    const base = integrations.find((i) => i.providerKey === providerKey) ?? buildDefaultPlatformRecord(restaurantId, providerKey, originBase);
    await setDoc(
      doc(db, 'platformIntegrations', id),
      {
        ...base,
        status: 'disconnected',
        grantedPermissions: [],
        autoAcceptEnabled: false,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await appendAudit(providerKey, 'disconnected', `Disconnected ${def.displayName} integration.`);
  };

  const testPlatformConnection = async (providerKey: PlatformProviderKey) => {
    if (!restaurantId || !actorUid || !isOwner) {
      throw new Error('Only the restaurant owner can test platform connections.');
    }
    const def = getPlatformDefinition(providerKey);
    const current = integrations.find((i) => i.providerKey === providerKey) ?? buildDefaultPlatformRecord(restaurantId, providerKey, originBase);

    const idToken = await auth.currentUser?.getIdToken().catch(() => '');
    const resp = await fetch('/api/platforms/test-connection', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify({
        providerKey,
        restaurantId,
        outletId: current.outletId,
      }),
    });
    const result = (await resp.json()) as {
      connected: boolean;
      status: PlatformIntegrationRecord['status'];
      grantedPermissions: PlatformPermissionKey[];
      checks: PlatformCapabilityCheck[];
      message: string;
      testedAt: number;
    };

    const nextStatus = result.connected ? 'connected' : normalizePlatformStatus(result.status || def.defaultStatus);
    const id = buildPlatformDocId(restaurantId, providerKey);
    await setDoc(
      doc(db, 'platformIntegrations', id),
      {
        ...current,
        id,
        restaurantId,
        providerKey,
        status: nextStatus,
        grantedPermissions: Array.isArray(result.grantedPermissions) ? result.grantedPermissions : [],
        lastTestChecks: Array.isArray(result.checks) ? result.checks : [],
        lastTestedAt: serverTimestamp(),
        lastSuccessfulSyncAt: result.connected ? serverTimestamp() : current.lastSuccessfulSyncAt,
        lastSyncError: result.connected ? null : result.message,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    await appendSyncLog(
      providerKey,
      'connection_test',
      result.connected ? 'success' : nextStatus === 'sync_error' ? 'failed' : 'pending_approval',
      result.grantedPermissions?.length ?? 0,
      result.message
    );
    await appendAudit(providerKey, 'connection_tested', result.message);
    await refreshServerCapabilities();
    return result;
  };

  const upsertProductMapping = async (
    payload: Partial<PlatformProductMappingRecord> & { menuItemId: string; menuItemName: string }
  ) => {
    if (!restaurantId || !isOwner) throw new Error('Only the owner can edit platform menu mappings.');
    const id = `${restaurantId}__map__${payload.menuItemId}`.slice(0, 140);
    const existing = productMappings.find((m) => m.id === id);
    await setDoc(
      doc(db, 'platformProductMappings', id),
      {
        id,
        restaurantId,
        menuItemId: payload.menuItemId,
        menuItemName: payload.menuItemName.slice(0, 120),
        variantId: payload.variantId ?? null,
        variantLabel: payload.variantLabel ?? null,
        zomatoProductId: (payload.zomatoProductId ?? existing?.zomatoProductId ?? '').trim().slice(0, 80),
        zomatoPrice: payload.zomatoPrice !== undefined ? payload.zomatoPrice : existing?.zomatoPrice ?? null,
        zomatoAvailable: payload.zomatoAvailable ?? existing?.zomatoAvailable ?? true,
        zomatoSyncStatus: (payload.zomatoProductId ?? existing?.zomatoProductId) ? 'pending_integration' : 'not_mapped',
        swiggyProductId: (payload.swiggyProductId ?? existing?.swiggyProductId ?? '').trim().slice(0, 80),
        swiggyPrice: payload.swiggyPrice !== undefined ? payload.swiggyPrice : existing?.swiggyPrice ?? null,
        swiggyAvailable: payload.swiggyAvailable ?? existing?.swiggyAvailable ?? true,
        swiggySyncStatus: (payload.swiggyProductId ?? existing?.swiggyProductId) ? 'pending_integration' : 'not_mapped',
        toingProductId: (payload.toingProductId ?? existing?.toingProductId ?? '').trim().slice(0, 80),
        toingPrice: payload.toingPrice !== undefined ? payload.toingPrice : existing?.toingPrice ?? null,
        toingAvailable: payload.toingAvailable ?? existing?.toingAvailable ?? true,
        toingSyncStatus: (payload.toingProductId ?? existing?.toingProductId) ? 'manual_required' : 'not_mapped',
        otherPlatformProductId: (payload.otherPlatformProductId ?? existing?.otherPlatformProductId ?? '').trim().slice(0, 80),
        otherPlatformPrice: payload.otherPlatformPrice !== undefined ? payload.otherPlatformPrice : existing?.otherPlatformPrice ?? null,
        otherPlatformAvailable: payload.otherPlatformAvailable ?? existing?.otherPlatformAvailable ?? true,
        otherPlatformSyncStatus: (payload.otherPlatformProductId ?? existing?.otherPlatformProductId) ? 'pending_integration' : 'not_mapped',
        channels: payload.channels ?? existing?.channels ?? {},
        lastSyncedAt: existing?.lastSyncedAt ?? null,
        lastSyncNote: 'Saved locally. Live push requires verified partner API approval (Toing remains strictly separate from Swiggy).',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  };

  const syncItemStockToPlatforms = async (menuItemId: string, isInStock: boolean) => {
    if (!restaurantId) return;
    const mapping = productMappings.find((m) => m.menuItemId === menuItemId);
    if (!mapping) return;
    const nextState = resolvePlatformMenuStockSyncState(mapping, isInStock, integrations);
    await updateDoc(doc(db, 'platformProductMappings', mapping.id), {
      ...nextState,
      updatedAt: serverTimestamp(),
    });
    await appendSyncLog(
      'zomato',
      'stock_sync',
      integrations.some((i) => i.status === 'connected') ? 'success' : 'pending_approval',
      1,
      `${mapping.menuItemName} marked ${isInStock ? 'In Stock' : 'Out of Stock'}: ${nextState.lastSyncNote}`
    );
  };

  const bulkPublishMenuWithApproval = async (
    providerKey: PlatformProviderKey,
    mappingIds: string[],
    approvedByOwner: boolean
  ) => {
    if (!restaurantId || !isOwner) {
      throw new Error('Only the restaurant owner can publish menus.');
    }
    if (!approvedByOwner) {
      throw new Error('Explicit owner approval checkbox is required before publishing menus.');
    }
    if (mappingIds.length === 0) {
      throw new Error('Select at least one mapped item to publish.');
    }
    const def = getPlatformDefinition(providerKey);
    const integration = integrations.find((i) => i.providerKey === providerKey);
    const isConnected = integration?.status === 'connected';
    const nextSyncStatus = isConnected
      ? 'synced'
      : def.manualFallbackLabel
      ? 'manual_required'
      : 'pending_integration';

    const batch = writeBatch(db);
    for (const mId of mappingIds) {
      const m = productMappings.find((p) => p.id === mId);
      if (!m) continue;
      const updatePatch: Record<string, unknown> = {
        lastSyncNote: isConnected
          ? `Bulk published ${mappingIds.length} item(s) to ${def.displayName}.`
          : `Owner approved preview for ${def.displayName}. Live push queued (${def.manualFallbackLabel || 'Partner API approval required'}).`,
        updatedAt: serverTimestamp(),
      };
      if (providerKey === 'zomato') updatePatch.zomatoSyncStatus = nextSyncStatus;
      else if (providerKey === 'swiggy') updatePatch.swiggySyncStatus = nextSyncStatus;
      else if (providerKey === 'toing') updatePatch.toingSyncStatus = nextSyncStatus;
      else updatePatch.otherPlatformSyncStatus = nextSyncStatus;
      batch.update(doc(db, 'platformProductMappings', m.id), updatePatch);
    }
    await batch.commit();

    await appendSyncLog(
      providerKey,
      'menu_sync',
      isConnected ? 'success' : 'pending_approval',
      mappingIds.length,
      `Owner-approved bulk menu publish preview for ${mappingIds.length} item(s) on ${def.displayName}.`
    );
    await appendAudit(
      providerKey,
      'bulk_menu_publish_approved',
      `Approved bulk menu publish (${mappingIds.length} items) for ${def.displayName}.`
    );
  };

  const retryFailedStockSyncs = async (providerKey?: PlatformProviderKey) => {
    if (!restaurantId || !isOwner) {
      throw new Error('Only the owner can retry failed stock updates.');
    }
    const candidates = productMappings.filter((m) => {
      const zmt = m.zomatoSyncStatus === 'failed' || m.zomatoSyncStatus === 'out_of_stock_pending';
      const swg = m.swiggySyncStatus === 'failed' || m.swiggySyncStatus === 'out_of_stock_pending';
      const tng = m.toingSyncStatus === 'failed' || m.toingSyncStatus === 'out_of_stock_pending';
      const oth = m.otherPlatformSyncStatus === 'failed' || m.otherPlatformSyncStatus === 'out_of_stock_pending';
      if (providerKey === 'zomato') return zmt;
      if (providerKey === 'swiggy') return swg;
      if (providerKey === 'toing') return tng;
      if (providerKey) return oth;
      return zmt || swg || tng || oth;
    });
    if (candidates.length === 0) return 0;

    const batch = writeBatch(db);
    for (const m of candidates) {
      const menuItem = menuItems.find((it) => it.id === m.menuItemId);
      const inStock = menuItem ? menuItem.stockQty > 0 : m.zomatoAvailable;
      const nextState = resolvePlatformMenuStockSyncState(m, inStock, integrations);
      batch.update(doc(db, 'platformProductMappings', m.id), {
        ...nextState,
        lastSyncNote: `Retry executed at ${new Date().toLocaleTimeString('en-IN')}. ${nextState.lastSyncNote}`,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    await appendSyncLog(
      providerKey || 'urbanpiper',
      'stock_retry',
      integrations.some((i) => i.status === 'connected') ? 'success' : 'pending_approval',
      candidates.length,
      `Retried stock synchronization for ${candidates.length} pending/failed item(s).`
    );
    await appendAudit(
      providerKey || 'all',
      'stock_retry_executed',
      `Retried failed/pending stock sync across ${candidates.length} item(s).`
    );
    return candidates.length;
  };

  const addPlatformRegistryEntry = async (entry: {
    platformName: string;
    category: string;
    officialWebsite: string;
    documentationUrl: string;
    apiAvailability: PlatformRegistryEntry['apiAvailability'];
    integrationMethod: PlatformRegistryEntry['integrationMethod'];
    feeDisclosure: string;
    approvalRequirements: string;
  }) => {
    if (!restaurantId || !actorUid || !isOwner) {
      throw new Error('Only the restaurant owner can add platforms to the discovery registry.');
    }
    const slug = entry.platformName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 40);
    if (slug.length < 2) throw new Error('Enter a valid platform name.');
    const id = `${restaurantId}__reg__${slug}`.slice(0, 128);
    await setDoc(doc(db, 'platformRegistryEntries', id), {
      id,
      restaurantId,
      providerKey: slug,
      platformName: entry.platformName.trim().slice(0, 80),
      category: (entry.category.trim() || 'Indian Delivery Aggregator').slice(0, 80),
      officialWebsite: entry.officialWebsite.trim().slice(0, 240),
      documentationUrl: entry.documentationUrl.trim().slice(0, 240),
      apiAvailability: entry.apiAvailability,
      integrationMethod: entry.integrationMethod,
      requiredCredentials: ['Outlet ID', 'API Key (server env)', 'HMAC Webhook Secret (server env)'],
      supportedOperations: ['Discovery Listed', 'Manual Fallback KOT'],
      approvalRequirements: entry.approvalRequirements.trim().slice(0, 280),
      feeDisclosure: entry.feeDisclosure.trim().slice(0, 240),
      integrationStatus: entry.apiAvailability === 'unavailable' ? 'not_available' : 'application_required',
      addedByUid: actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await appendAudit('all', 'registry_entry_added', `Added ${entry.platformName} to dynamic platform discovery registry.`);
  };

  const recordManualExternalOrder = async (payload: {
    sourcePlatform: ExternalOrderSource;
    externalOrderId: string;
    customerDisplayName: string;
    customerPhoneMasked?: string;
    items: ExternalOrderItem[];
    prepInstructions?: string;
    taxAmount: number;
    packagingCharge: number;
    deliveryCharge: number;
    restaurantDiscount: number;
    platformDiscount: number;
    platformCommission: number;
    platformFees: number;
    paymentStatus: ExternalOrderRecord['paymentStatus'];
    deliveryType: ExternalOrderRecord['deliveryType'];
  }) => {
    if (!restaurantId || !actorUid || !isOwner) {
      throw new Error('Only the restaurant owner can record external platform orders.');
    }
    const cleanExtId = payload.externalOrderId.trim();
    if (!cleanExtId) throw new Error('Enter the platform external order ID.');
    if (payload.items.length === 0) throw new Error('Add at least one item to the external order.');

    const idempotencyKey = buildExternalOrderIdempotencyKey({
      sourcePlatform: payload.sourcePlatform,
      restaurantId,
      externalOrderId: cleanExtId,
      eventType: 'manual_entry',
    });

    if (isDuplicateExternalOrder(externalOrders, idempotencyKey, payload.sourcePlatform, cleanExtId)) {
      throw new Error(`Duplicate order blocked: ${payload.sourcePlatform.toUpperCase()} #${cleanExtId} already exists.`);
    }

    const fin = computeExternalOrderFinancials(payload);
    const docId = `ext-${payload.sourcePlatform}-${Date.now()}-${Math.floor(Math.random() * 1000)}`.slice(0, 128);
    const evtId = `eevt-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    const batch = writeBatch(db);
    batch.set(doc(db, 'externalOrders', docId), {
      id: docId,
      restaurantId,
      sourcePlatform: payload.sourcePlatform,
      externalOrderId: cleanExtId.slice(0, 80),
      idempotencyKey,
      entryMode: 'manual_fallback',
      ingestionRoute: 'manual_fallback',
      linkedOrderId: null,
      linkedOrderNumber: null,
      kotIssued: false,
      customerDisplayName: (payload.customerDisplayName.trim() || 'Platform Guest').slice(0, 100),
      customerPhoneMasked: (payload.customerPhoneMasked?.trim() || 'Masked').slice(0, 32),
      items: payload.items,
      prepInstructions: (payload.prepInstructions || '').slice(0, 300),
      subtotal: fin.subtotal,
      taxAmount: payload.taxAmount,
      packagingCharge: payload.packagingCharge,
      deliveryCharge: payload.deliveryCharge,
      restaurantDiscount: payload.restaurantDiscount,
      platformDiscount: payload.platformDiscount,
      platformCommission: payload.platformCommission,
      platformFees: payload.platformFees,
      grossTotal: fin.grossTotal,
      netEstimatedSettlement: fin.netEstimatedSettlement,
      paymentStatus: payload.paymentStatus,
      orderStatus: 'received',
      acceptanceDeadlineAt: Date.now() + 5 * 60_000,
      deliveryType: payload.deliveryType,
      riderName: null,
      pickupOtp: null,
      statusSyncState: 'not_applicable',
      lastSyncError: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'externalOrderEvents', evtId), {
      id: evtId,
      restaurantId,
      externalOrderDocId: docId,
      externalOrderId: cleanExtId.slice(0, 80),
      sourcePlatform: payload.sourcePlatform,
      eventType: 'manual_fallback_recorded',
      idempotencyKey,
      signatureVerified: false,
      processingStatus: 'processed',
      summary: `Manually recorded ${payload.sourcePlatform.toUpperCase()} order #${cleanExtId} (fallback mode — not auto-imported via API).`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    await appendAudit(
      payload.sourcePlatform,
      'manual_order_recorded',
      `Manually entered ${payload.sourcePlatform.toUpperCase()} order #${cleanExtId} (clearly labeled Manual Entry).`
    );
    return docId;
  };

  const acceptAndSendExternalOrderToKitchen = async (extOrder: ExternalOrderRecord) => {
    if (!restaurantId || !actorUid || !isOwner) {
      throw new Error('Only the restaurant owner can accept and dispatch external orders to the kitchen.');
    }
    if (extOrder.kotIssued && extOrder.linkedOrderId) {
      throw new Error('KOT has already been issued for this external order (duplicate prevented).');
    }

    const prefix =
      extOrder.sourcePlatform === 'zomato'
        ? 'ZMT'
        : extOrder.sourcePlatform === 'swiggy'
        ? 'SWG'
        : extOrder.sourcePlatform === 'toing'
        ? 'TNG'
        : extOrder.sourcePlatform === 'magicpin'
        ? 'MGP'
        : extOrder.sourcePlatform === 'ownly'
        ? 'OWN'
        : 'EXT';
    const orderNumber = `${prefix}-${extOrder.externalOrderId.slice(-5).toUpperCase()}`;
    const orderId = `ord-ext-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const extRef = doc(db, 'externalOrders', extOrder.id);
    const ordRef = doc(db, 'restaurants', restaurantId, 'orders', orderId);

    const mappedItems = extOrder.items.map((it) => {
      const matched = menuItems.find((m) => m.id === it.mappedMenuItemId || m.name.toLowerCase() === it.name.toLowerCase());
      return {
        menuItemId: matched?.id ?? it.externalProductId ?? `ext-${it.name.slice(0, 12)}`,
        name: it.name,
        price: it.unitPrice,
        quantity: it.quantity,
        prepTimeMinutes: matched?.prepTimeMinutes ?? 15,
        dietary: matched?.dietary ?? 'veg',
        ...(it.variantLabel ? { variantLabel: it.variantLabel } : {}),
        ...(it.notes || it.customizations.length > 0
          ? { notes: [it.customizations.join(', '), it.notes].filter(Boolean).join(' · ').slice(0, 200) }
          : {}),
      };
    });

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(extRef);
      if (!snap.exists()) throw new Error('External order not found.');
      const cur = snap.data();
      if (cur.kotIssued === true) {
        throw new Error('Order already sent to kitchen.');
      }

      // Safely reserve/deduct stock inside the same transaction for mapped menu items!
      for (const line of mappedItems) {
        const menuRef = doc(db, 'restaurants', restaurantId, 'menuItems', line.menuItemId);
        const menuSnap = await tx.get(menuRef);
        if (menuSnap.exists()) {
          const curQty = Number(menuSnap.data().stockQty ?? 0);
          const threshold = Number(menuSnap.data().lowStockThreshold ?? 4);
          if (curQty < line.quantity) {
            throw new Error(`Insufficient stock for "${line.name}" (${curQty} left, need ${line.quantity}).`);
          }
          const newQty = curQty - line.quantity;
          tx.update(menuRef, {
            stockQty: newQty,
            stockStatus: newQty <= 0 ? 'out_of_stock' : newQty <= threshold ? 'low_stock' : 'in_stock',
            isAvailable: newQty > 0,
            updatedAt: serverTimestamp(),
          });
        }
      }

      const safeTotal = Math.max(1, extOrder.grossTotal);
      tx.set(ordRef, {
        restaurantId,
        orderNumber,
        customerUid: actorUid,
        customerName: `${extOrder.customerDisplayName} (${extOrder.sourcePlatform.toUpperCase()})`.slice(0, 100),
        customerPhone: extOrder.customerPhoneMasked.slice(0, 30),
        orderType: 'delivery',
        isJointOrder: false,
        items: mappedItems,
        subtotal: Math.max(1, extOrder.subtotal),
        discountAmount: extOrder.restaurantDiscount,
        taxAmount: extOrder.taxAmount,
        deliveryCharge: extOrder.deliveryCharge,
        totalAmount: safeTotal,
        submittedAmount: safeTotal,
        verifiedPaidAmount: safeTotal,
        outstandingAmount: 0,
        paymentStatus: 'verified',
        kitchenStatus: 'approved_sent_to_kitchen',
        kitchenTicketIssued: true,
        status: 'payment_verified',
        kitchenNotes: extOrder.prepInstructions.slice(0, 300),
        approvedByUid: actorUid,
        verifiedByUid: actorUid,
        sourcePlatform: extOrder.sourcePlatform,
        externalOrderId: extOrder.externalOrderId,
        entryMode: extOrder.entryMode,
        paymentVerifiedAt: serverTimestamp(),
        kitchenApprovedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(extRef, {
        linkedOrderId: orderId,
        linkedOrderNumber: orderNumber,
        kotIssued: true,
        orderStatus: 'accepted',
        statusSyncState: extOrder.entryMode === 'webhook_api' ? 'pending_api' : 'not_applicable',
        updatedAt: serverTimestamp(),
      });
    });

    await appendAudit(
      extOrder.sourcePlatform,
      'external_order_dispatched_kot',
      `Accepted ${extOrder.sourcePlatform.toUpperCase()} #${extOrder.externalOrderId} and issued KOT ${orderNumber}.`
    );
  };

  const updateExternalOrderStatus = async (
    extOrder: ExternalOrderRecord,
    nextStatus: ExternalOrderLifecycleStatus
  ) => {
    if (!restaurantId) return;
    await updateDoc(doc(db, 'externalOrders', extOrder.id), {
      orderStatus: nextStatus,
      statusSyncState: extOrder.entryMode === 'webhook_api' ? 'pending_api' : 'not_applicable',
      updatedAt: serverTimestamp(),
    });
    if (extOrder.linkedOrderId && (nextStatus === 'preparing' || nextStatus === 'ready' || nextStatus === 'picked_up')) {
      const mappedK = nextStatus === 'picked_up' ? 'served' : nextStatus;
      await updateDoc(doc(db, 'restaurants', restaurantId, 'orders', extOrder.linkedOrderId), {
        kitchenStatus: mappedK,
        status: mappedK === 'served' ? 'completed' : mappedK,
        updatedAt: serverTimestamp(),
      });
    }
    if (extOrder.entryMode === 'webhook_api') {
      try {
        const idToken = await auth.currentUser?.getIdToken().catch(() => '');
        await fetch('/api/platforms/update-order-status', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
          },
          body: JSON.stringify({
            restaurantId,
            providerKey: extOrder.sourcePlatform,
            externalOrderId: extOrder.externalOrderId,
            nextStatus,
          }),
        });
      } catch {
        // Honest fallback: status stays pending_api
      }
    }
  };

  const importSettlementStatementCsv = async (csvText: string) => {
    if (!restaurantId || !isOwner) throw new Error('Only the owner can import settlement statements.');
    const rows = parseVerifiedSettlementCsv(csvText);
    if (rows.length === 0) {
      throw new Error('No valid CSV rows found. Use header: provider,statementRef,periodStart,periodEnd,grossSales,refunds,commission,fees,restaurantDiscount,platformDiscount,netSettlement,status');
    }
    const batch = writeBatch(db);
    for (const r of rows) {
      const id = `settle-${r.providerKey}-${Date.now()}-${Math.floor(Math.random() * 10000)}`.slice(0, 128);
      batch.set(doc(db, 'platformSettlementRecords', id), {
        id,
        restaurantId,
        ...r,
        sourceMode: 'verified_statement_csv',
        receivedAt: r.settlementStatus === 'received' ? serverTimestamp() : null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await appendAudit('all', 'settlement_csv_imported', `Imported ${rows.length} verified settlement statement row(s).`);
    return rows.length;
  };

  return {
    integrations,
    credentialMeta,
    outletMappings,
    productMappings,
    externalOrders,
    orderEvents,
    webhooks,
    syncLogs,
    settlements,
    auditLogs,
    registryEntries,
    serverCapabilities,
    loading,
    refreshServerCapabilities,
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
  };
}
