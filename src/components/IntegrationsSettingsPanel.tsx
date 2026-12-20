import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  ExternalLink,
  Plug,
  RefreshCw,
  ShieldCheck,
  Unplug,
} from 'lucide-react';
import { usePlatformIntegrations } from '../hooks/usePlatformIntegrations';
import {
  INTEGRATION_NOT_CONNECTED_MESSAGE,
  PLATFORM_STATUS_META,
  getPlatformDefinition,
  normalizePlatformStatus,
} from '../lib/platformIntegrationEngine';
import { MenuItem, PlatformIntegrationRecord, PlatformProviderKey } from '../types/vendorease';

interface IntegrationsSettingsPanelProps {
  restaurantId: string;
  actorUid: string | null;
  actorName: string;
  isOwner: boolean;
  menuItems: MenuItem[];
  onOpenHub: () => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function IntegrationsSettingsPanel({
  restaurantId,
  actorUid,
  actorName,
  isOwner,
  menuItems,
  onOpenHub,
  onToast,
}: IntegrationsSettingsPanelProps) {
  const {
    integrations,
    serverCapabilities,
    loading,
    savePlatformConfig,
    disconnectPlatform,
    testPlatformConnection,
  } = usePlatformIntegrations({
    restaurantId,
    actorUid,
    actorName,
    isOwner,
    isKitchen: false,
    menuItems,
  });

  // API configuration stays closed/disabled until the owner explicitly opts in to connect a platform
  const [optedInKeys, setOptedInKeys] = useState<Record<string, boolean>>({});
  const [outletDrafts, setOutletDrafts] = useState<Record<string, string>>({});
  const [storeUrlDrafts, setStoreUrlDrafts] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<PlatformProviderKey | null>(null);

  const connectedCount = useMemo(
    () => integrations.filter((i) => normalizePlatformStatus(i.status) === 'connected').length,
    [integrations]
  );

  const toggleOptIn = (rec: PlatformIntegrationRecord) => {
    setOptedInKeys((prev) => {
      const nextOpen = !prev[rec.providerKey];
      if (nextOpen) {
        setOutletDrafts((d) => (d[rec.providerKey] === undefined ? { ...d, [rec.providerKey]: rec.outletId } : d));
        setStoreUrlDrafts((d) => (d[rec.providerKey] === undefined ? { ...d, [rec.providerKey]: rec.storeUrl } : d));
      }
      return { ...prev, [rec.providerKey]: nextOpen };
    });
  };

  const handleSaveOutlet = async (rec: PlatformIntegrationRecord) => {
    setBusyKey(rec.providerKey);
    try {
      await savePlatformConfig(rec.providerKey, {
        outletId: (outletDrafts[rec.providerKey] ?? rec.outletId).trim(),
        storeUrl: (storeUrlDrafts[rec.providerKey] ?? rec.storeUrl).trim(),
        clientIdHint: '',
        autoAcceptEnabled: rec.autoAcceptEnabled,
        availabilitySyncEnabled: rec.availabilitySyncEnabled,
        orderNotificationsEnabled: rec.orderNotificationsEnabled,
        priceOverwriteAllowed: rec.priceOverwriteAllowed,
      });
      onToast(
        `${rec.displayName} setup saved. ${INTEGRATION_NOT_CONNECTED_MESSAGE}`,
        'info'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save integration settings.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleTest = async (providerKey: PlatformProviderKey) => {
    setBusyKey(providerKey);
    try {
      const res = await testPlatformConnection(providerKey);
      onToast(res.message || INTEGRATION_NOT_CONNECTED_MESSAGE, res.connected ? 'success' : 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to test connection.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDisconnect = async (rec: PlatformIntegrationRecord) => {
    setBusyKey(rec.providerKey);
    try {
      await disconnectPlatform(rec.providerKey);
      setOptedInKeys((prev) => ({ ...prev, [rec.providerKey]: false }));
      onToast(`${rec.displayName} set to Not Connected.`, 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to disconnect platform.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const copyEnvVar = (value: string, label: string) => {
    navigator.clipboard?.writeText(value).then(
      () => onToast(`${label} copied.`, 'success'),
      () => onToast('Copy failed — select text manually.', 'error')
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#0E9F8A]">
            Optional Third-Party Connections
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#182435]">
            Integrations Settings
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#738094]">
            All external food delivery integrations (Zomato, Swiggy, Toing, aggregators) are{' '}
            <span className="font-semibold text-[#182435]">100% optional</span>. VendorEase runs
            normally for Customer, Kitchen, Owner, Menu, Billing, Stock, and Drinks Catalogue
            without any third-party API credentials.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenHub}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#101B2D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17263D] whitespace-nowrap"
        >
          Open Platform Hub
          <ArrowRight className="h-3.5 w-3.5 text-[#0E9F8A]" aria-hidden="true" />
        </button>
      </div>

      {/* Clear Optional Status Summary Banner */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E3E8F0] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DDF5EF] text-[#0E9F8A]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#182435]">
              {connectedCount > 0
                ? `${connectedCount} of ${integrations.length} optional platform(s) verified & connected`
                : 'No third-party delivery integrations connected (Optional)'}
            </p>
            <p className="mt-0.5 text-xs text-[#738094]">
              {connectedCount > 0
                ? 'Core restaurant operations continue working independently even if external platforms go offline.'
                : INTEGRATION_NOT_CONNECTED_MESSAGE}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center self-start rounded-md border border-[#DCE3EC] bg-[#F5F7FA] px-2.5 py-1 text-[11px] font-semibold text-[#5B677B] sm:self-center whitespace-nowrap">
          Core App: Fully Operational
        </span>
      </div>

      {/* Optional Platform Cards */}
      {loading ? (
        <div className="rounded-2xl border border-[#E3E8F0] bg-white p-8 text-center text-sm text-[#738094]">
          Loading optional integration settings...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {integrations.map((rec) => {
            const def = getPlatformDefinition(rec.providerKey);
            const normStatus = normalizePlatformStatus(rec.status);
            const cap = serverCapabilities.find((c) => c.providerKey === rec.providerKey);
            const isConnected = normStatus === 'connected';
            const isUnavailable = normStatus === 'not_available';
            const credsConfigured = Boolean(
              cap?.apiBaseUrlConfigured && cap?.apiKeyConfigured && cap?.webhookSecretConfigured
            );
            const effectiveStatus = isConnected
              ? 'connected'
              : isUnavailable
              ? 'not_available'
              : 'not_connected';
            const statusMeta = PLATFORM_STATUS_META[effectiveStatus];
            const isOpen = Boolean(optedInKeys[rec.providerKey]);
            const isBusy = busyKey === rec.providerKey;

            return (
              <div
                key={rec.id}
                className="flex flex-col rounded-2xl border border-[#E3E8F0] bg-white p-5 transition-colors hover:border-[#C5D0DF]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-xs font-extrabold text-white"
                      style={{ backgroundColor: def.accentHex || '#101B2D' }}
                      aria-hidden="true"
                    >
                      {def.shortCode}
                    </div>
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-sm font-bold text-[#182435]">
                        {rec.displayName}
                      </h2>
                      <p className="truncate text-[11px] text-[#738094]">
                        {def.categoryLabel} · Optional
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${statusMeta.tone}`}
                  >
                    {statusMeta.label}
                  </span>
                </div>

                {/* Clear Honest Status Notice */}
                <div className="mt-3 rounded-xl border border-[#F0F3F7] bg-[#F5F7FA] px-3 py-2 text-xs text-[#5B677B]">
                  {isConnected ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#086E5F]">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Connected and verified with official credentials.
                    </span>
                  ) : isUnavailable ? (
                    <span>
                      Not available for standard restaurant outlets — no open restaurant ordering API is published.
                    </span>
                  ) : (
                    <span>{INTEGRATION_NOT_CONNECTED_MESSAGE}</span>
                  )}
                </div>

                {rec.providerKey === 'toing' && (
                  <p className="mt-2 text-[11px] font-medium text-[#8A6118]">
                    Separate from Swiggy — Manual / Partner App Required unless officially enabled.
                  </p>
                )}

                {rec.providerKey === 'urbanpiper' && (
                  <p className="mt-2 text-[11px] text-[#738094]">
                    Paid middleware subscription (custom-quoted per outlet, not free).
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#F0F3F7] pt-3">
                  <button
                    type="button"
                    disabled={isUnavailable}
                    onClick={() => toggleOptIn(rec)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0E9F8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0A8270] disabled:bg-[#CBD5E1] disabled:text-[#475569]"
                  >
                    <Plug className="h-3.5 w-3.5" aria-hidden="true" />
                    {isUnavailable
                      ? 'Unavailable'
                      : isOpen
                      ? 'Hide Setup'
                      : isConnected
                      ? 'Manage Connection'
                      : 'Connect Platform'}
                    {!isUnavailable &&
                      (isOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      ))}
                  </button>

                  {isConnected && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDisconnect(rec)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#FECACA] bg-white px-3 py-1.5 text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] disabled:opacity-60"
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
                    Partner Portal
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>

                {/* API Configuration — ONLY shown after owner explicitly opts in */}
                {isOpen && !isUnavailable && (
                  <div className="mt-4 space-y-3 rounded-xl border border-[#DCE3EC] bg-[#F8FAFC] p-4 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-[#182435]">
                        Optional API Setup — {rec.displayName}
                      </p>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                          credsConfigured
                            ? 'bg-[#DDF5EF] text-[#086E5F]'
                            : 'bg-[#FBF5E8] text-[#8A6118]'
                        }`}
                      >
                        {credsConfigured ? 'Server Env Ready' : 'Credentials Missing'}
                      </span>
                    </div>

                    <p className="text-[11px] leading-relaxed text-[#5B677B]">
                      Secrets are never entered in the browser. Add these optional server
                      environment variables only if you have official partner authorization from{' '}
                      <strong>{rec.displayName}</strong>:
                    </p>

                    <div className="space-y-1.5 rounded-lg border border-[#E3E8F0] bg-white p-2.5 font-mono text-[11px]">
                      {[
                        [def.envBaseUrlVar, Boolean(cap?.apiBaseUrlConfigured)],
                        [def.envApiKeyVar, Boolean(cap?.apiKeyConfigured)],
                        [def.envWebhookSecretVar, Boolean(cap?.webhookSecretConfigured)],
                      ].map(([envName, set]) => (
                        <div key={envName as string} className="flex items-center justify-between gap-2">
                          <span className="truncate text-[#182435]">{envName as string}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className={set ? 'font-semibold text-[#086E5F]' : 'text-[#738094]'}>
                              {set ? 'Set' : 'Not Set'}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyEnvVar(envName as string, envName as string)}
                              className="rounded p-1 text-[#5B677B] hover:bg-[#F5F7FA] hover:text-[#182435]"
                              aria-label={`Copy ${envName as string}`}
                            >
                              <ClipboardCopy className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <label className="block">
                        <span className="text-[11px] font-semibold text-[#182435]">
                          External Outlet ID (optional)
                        </span>
                        <input
                          value={outletDrafts[rec.providerKey] ?? rec.outletId}
                          onChange={(e) =>
                            setOutletDrafts((prev) => ({
                              ...prev,
                              [rec.providerKey]: e.target.value,
                            }))
                          }
                          placeholder="Enter partner outlet ID"
                          className="mt-1 h-9 w-full rounded-lg border border-[#DCE3EC] bg-white px-2.5 font-mono text-xs focus:border-[#0E9F8A] focus:outline-none"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-semibold text-[#182435]">
                          Store Listing URL (optional)
                        </span>
                        <input
                          value={storeUrlDrafts[rec.providerKey] ?? rec.storeUrl}
                          onChange={(e) =>
                            setStoreUrlDrafts((prev) => ({
                              ...prev,
                              [rec.providerKey]: e.target.value,
                            }))
                          }
                          placeholder="https://..."
                          className="mt-1 h-9 w-full rounded-lg border border-[#DCE3EC] bg-white px-2.5 text-xs focus:border-[#0E9F8A] focus:outline-none"
                        />
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveOutlet(rec)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#101B2D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#17263D] disabled:opacity-60"
                      >
                        Save Outlet Details
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleTest(rec.providerKey)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#DCE3EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#182435] hover:bg-[#F5F7FA] disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        {isBusy ? 'Checking...' : 'Verify Connection'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
