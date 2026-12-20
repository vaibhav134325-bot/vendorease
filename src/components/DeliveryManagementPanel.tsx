import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Download,
  ExternalLink,
  MapPin,
  Navigation,
  Plus,
  Settings,
  ShieldAlert,
  Trash2,
  Truck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { formatINR, useVendorEase } from '../context/VendorEaseContext';
import {
  DEFAULT_DELIVERY_PARTNER_TEMPLATES,
  DELIVERY_FAILURE_REASONS,
  DELIVERY_MODE_META,
  DELIVERY_STAGE_FLOW,
  DELIVERY_STATUS_META,
  DeliveryDatePreset,
  buildMapsNavigationUrl,
  computeDeliveryAnalytics,
  exportDeliveryReportCsv,
  filterDeliveryOrdersByDate,
  maskPhoneForPrivacy,
} from '../lib/deliveryEngine';
import {
  DeliveryFailureReason,
  DeliveryFulfillmentMode,
  DeliveryOrderRecord,
  DeliveryResolutionAction,
  DeliveryStaffRecord,
  DeliveryStatus,
  DeliveryZoneRecord,
} from '../types/vendorease';

interface DeliveryManagementPanelProps {
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

type DeliverySubSection =
  | 'overview'
  | 'live'
  | 'all'
  | 'partners'
  | 'staff'
  | 'zones'
  | 'charges'
  | 'tracking'
  | 'payments'
  | 'failed'
  | 'addresses'
  | 'reports'
  | 'settings';

const SUB_SECTIONS: Array<{ id: DeliverySubSection; label: string }> = [
  { id: 'overview', label: '1. Overview' },
  { id: 'live', label: '2. Live Deliveries' },
  { id: 'all', label: '3. All Orders' },
  { id: 'partners', label: '4. Partners' },
  { id: 'staff', label: '5. Staff' },
  { id: 'zones', label: '6. Zones' },
  { id: 'charges', label: '7. Charges' },
  { id: 'tracking', label: '8. Tracking' },
  { id: 'payments', label: '9. Payments & COD' },
  { id: 'failed', label: '10. Failed & Cancelled' },
  { id: 'addresses', label: '11. Addresses' },
  { id: 'reports', label: '12. Reports' },
  { id: 'settings', label: '13. Settings' },
];

export function DeliveryManagementPanel({ onToast }: DeliveryManagementPanelProps) {
  const {
    deliverySettings,
    deliveryZones,
    deliveryPartners,
    deliveryStaff,
    deliveryOrders,
    customerAddresses,
    isOwner,
    saveDeliverySettings,
    upsertDeliveryZone,
    deleteDeliveryZone,
    upsertDeliveryPartner,
    upsertDeliveryStaff,
    assignDeliveryStaff,
    autoAssignDeliveryOrder,
    updateDeliveryStatus,
    verifyCodCollection,
    reportDeliveryFailureOrCancel,
  } = useVendorEase();

  const [section, setSection] = useState<DeliverySubSection>('overview');
  const [datePreset, setDatePreset] = useState<DeliveryDatePreset>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  // Zone form modal state
  const [zoneDraft, setZoneDraft] = useState<Partial<DeliveryZoneRecord> | null>(null);
  const [pinText, setPinText] = useState('');

  // Staff form modal state
  const [staffDraft, setStaffDraft] = useState<Partial<DeliveryStaffRecord> | null>(null);

  // Failure modal state
  const [failTarget, setFailTarget] = useState<DeliveryOrderRecord | null>(null);
  const [failStatus, setFailStatus] = useState<'failed' | 'cancelled'>('failed');
  const [failReason, setFailReason] = useState<DeliveryFailureReason>('customer_unreachable');
  const [failNote, setFailNote] = useState('');
  const [failResolution, setFailResolution] = useState<DeliveryResolutionAction>('reattempt');

  // COD reconcile state
  const [codTarget, setCodTarget] = useState<DeliveryOrderRecord | null>(null);
  const [codAmountInput, setCodAmountInput] = useState('');
  const [codNote, setCodNote] = useState('');

  // Charges / Settings draft
  const [savingSettings, setSavingSettings] = useState(false);

  const analytics = useMemo(
    () => computeDeliveryAnalytics(deliveryOrders, datePreset, customStart, customEnd),
    [deliveryOrders, datePreset, customStart, customEnd]
  );

  const filteredOrders = useMemo(
    () => filterDeliveryOrdersByDate(deliveryOrders, datePreset, customStart, customEnd),
    [deliveryOrders, datePreset, customStart, customEnd]
  );

  const liveOrders = useMemo(
    () =>
      deliveryOrders.filter(
        (o) =>
          o.deliveryStatus !== 'delivered' &&
          o.deliveryStatus !== 'failed' &&
          o.deliveryStatus !== 'cancelled'
      ),
    [deliveryOrders]
  );

  const failedAndCancelled = useMemo(
    () =>
      deliveryOrders.filter(
        (o) => o.deliveryStatus === 'failed' || o.deliveryStatus === 'cancelled'
      ),
    [deliveryOrders]
  );

  const codOrders = useMemo(
    () => deliveryOrders.filter((o) => o.paymentMethod === 'cod'),
    [deliveryOrders]
  );

  const handleExportCsv = () => {
    const csv = exportDeliveryReportCsv(filteredOrders);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vendorease-delivery-report-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Delivery CSV report downloaded.', 'success');
  };

  const handleSaveZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneDraft?.name) return;
    try {
      const pins = pinText
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      await upsertDeliveryZone({
        ...zoneDraft,
        name: zoneDraft.name,
        deliveryCharge: Number(zoneDraft.deliveryCharge ?? 0),
        pinCodes: pins,
      });
      onToast(`Delivery zone "${zoneDraft.name}" saved.`, 'success');
      setZoneDraft(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save zone.', 'error');
    }
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffDraft?.name || !staffDraft?.phone) return;
    try {
      await upsertDeliveryStaff({
        ...staffDraft,
        name: staffDraft.name,
        phone: staffDraft.phone,
      });
      onToast(`Delivery staff "${staffDraft.name}" saved.`, 'success');
      setStaffDraft(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save delivery staff.', 'error');
    }
  };

  const handleConfirmFailure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!failTarget) return;
    try {
      await reportDeliveryFailureOrCancel(
        failTarget.id,
        failStatus,
        failReason,
        failNote,
        failResolution
      );
      onToast(`Order ${failTarget.orderNumber} marked ${failStatus}.`, 'success');
      setFailTarget(null);
      setFailNote('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to record exception.', 'error');
    }
  };

  const handleVerifyCod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codTarget) return;
    try {
      await verifyCodCollection(codTarget.id, Number(codAmountInput || 0), codNote);
      onToast(`COD reconciled for ${codTarget.orderNumber}.`, 'success');
      setCodTarget(null);
      setCodNote('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'COD reconciliation failed.', 'error');
    }
  };

  const maxHourCount = Math.max(1, ...analytics.hourlyBuckets.map((b) => b.count));
  const maxDayRev = Math.max(1, ...analytics.dailyBuckets.map((b) => b.revenue));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E3E8F0] pb-4 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0E9F8A]">
            All-In-One Logistics Command
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#101B2D]">
            Delivery Management
          </h2>
          <p className="mt-1 text-sm text-[#5B677B]">
            Real-time orders, riders, zones, COD reconciliation, and multi-mode dispatch from Firestore.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['today', 'yesterday', '7d', '30d', 'all', 'custom'] as DeliveryDatePreset[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setDatePreset(p)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold capitalize transition ${
                datePreset === p
                  ? 'border-[#101B2D] bg-[#101B2D] text-white'
                  : 'border-[#DCE3EC] bg-white text-[#5B677B]'
              }`}
            >
              {p === 'all' ? 'All Time' : p}
            </button>
          ))}
        </div>
      </div>

      {datePreset === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#DCE3EC] bg-white p-3 text-xs">
          <label className="flex items-center gap-2">
            <span className="font-semibold text-[#5B677B]">From</span>
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded border border-[#DCE3EC] px-2 py-1"
            />
          </label>
          <label className="flex items-center gap-2">
            <span className="font-semibold text-[#5B677B]">To</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded border border-[#DCE3EC] px-2 py-1"
            />
          </label>
        </div>
      )}

      {/* 13 Sub-section nav */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#E3E8F0] pb-3">
        {SUB_SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSection(s.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              section === s.id
                ? 'bg-[#0E9F8A] text-white'
                : 'bg-white border border-[#DCE3EC] text-[#5B677B] hover:border-[#0E9F8A]'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* 1. OVERVIEW (19 Real KPIs + SVG Charts) */}
      {section === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-3 grid-cols-2 md:grid-cols-4 xl:grid-cols-5">
            {[
              { label: 'Total Deliveries', value: analytics.totalDeliveries },
              { label: 'Active Deliveries', value: analytics.activeDeliveries, accent: true },
              { label: 'Pending Acceptance', value: analytics.pendingAcceptance },
              { label: 'Preparing Orders', value: analytics.preparingOrders },
              { label: 'Ready for Pickup', value: analytics.readyForPickup },
              { label: 'Out for Delivery', value: analytics.outForDelivery, accent: true },
              { label: 'Completed', value: analytics.completedDeliveries, accent: true },
              { label: 'Failed', value: analytics.failedDeliveries, danger: analytics.failedDeliveries > 0 },
              { label: 'Cancelled', value: analytics.cancelledDeliveries },
              { label: 'Own Staff Orders', value: analytics.ownDeliveryOrders },
              { label: 'Third-Party Orders', value: analytics.thirdPartyOrders },
              { label: 'Self Pickup Orders', value: analytics.selfPickupOrders },
              { label: 'Restaurant Managed', value: analytics.restaurantManagedOrders },
              { label: 'Delivery Revenue', value: formatINR(analytics.totalRevenue), accent: true },
              { label: 'COD Collected', value: formatINR(analytics.codCollected) },
              { label: 'Online Prepaid', value: formatINR(analytics.onlinePrepaidCollected) },
              { label: 'COD Pending Audit', value: formatINR(analytics.codPendingReconciliation), warn: analytics.codPendingReconciliation > 0 },
              { label: 'Avg Delivery Time', value: `${analytics.avgDeliveryTimeMinutes} min` },
              { label: 'Success Rate', value: `${analytics.successRatePercent}% · ${analytics.delayedDeliveries} delayed` },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-xl border border-[#DCE3EC] bg-white p-3.5">
                <p className="text-[11px] font-medium text-[#738094]">{kpi.label}</p>
                <p
                  className={`mt-1 font-mono text-lg font-bold tabular-nums ${
                    kpi.danger
                      ? 'text-[#B91C1C]'
                      : kpi.warn
                      ? 'text-[#A16207]'
                      : kpi.accent
                      ? 'text-[#0E9F8A]'
                      : 'text-[#101B2D]'
                  }`}
                >
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Hourly Orders SVG Chart */}
            <div className="rounded-xl border border-[#DCE3EC] bg-white p-5">
              <h3 className="font-display text-sm font-bold text-[#101B2D]">
                Hourly Order Volume (Real Firestore Data)
              </h3>
              <div className="mt-4 flex h-40 items-end gap-1.5">
                {analytics.hourlyBuckets.map((b) => (
                  <div key={b.hourLabel} className="flex flex-1 flex-col items-center gap-1">
                    <span className="font-mono text-[10px] text-[#738094]">{b.count}</span>
                    <div
                      className="w-full rounded-t bg-[#0E9F8A] transition-all"
                      style={{ height: `${Math.max(4, Math.round((b.count / maxHourCount) * 110))}px` }}
                    />
                    <span className="font-mono text-[9px] text-[#738094]">{b.hourLabel}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Mode Comparison */}
            <div className="rounded-xl border border-[#DCE3EC] bg-white p-5">
              <h3 className="font-display text-sm font-bold text-[#101B2D]">
                Fulfillment Mode Comparison
              </h3>
              <div className="mt-4 space-y-3">
                {analytics.modeBreakdown.map((m) => {
                  const pct =
                    analytics.totalDeliveries > 0
                      ? Math.round((m.count / analytics.totalDeliveries) * 100)
                      : 0;
                  return (
                    <div key={m.mode}>
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-[#182435]">{m.label}</span>
                        <span className="font-mono text-[#5B677B]">
                          {m.count} ({pct}%) · {formatINR(m.revenue)}
                        </span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#EEF2F6]">
                        <div className="h-full rounded-full bg-[#101B2D]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Daily Revenue & Staff Performance */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[#DCE3EC] bg-white p-5">
              <h3 className="font-display text-sm font-bold text-[#101B2D]">Daily Revenue Trend</h3>
              {analytics.dailyBuckets.length === 0 ? (
                <p className="mt-4 text-xs text-[#738094]">No delivery orders in selected range.</p>
              ) : (
                <div className="mt-4 flex h-36 items-end gap-3">
                  {analytics.dailyBuckets.map((d) => (
                    <div key={d.dateLabel} className="flex flex-1 flex-col items-center gap-1">
                      <span className="font-mono text-[10px] text-[#5B677B]">
                        {formatINR(d.revenue)}
                      </span>
                      <div
                        className="w-full rounded-t bg-[#D9AD63]"
                        style={{ height: `${Math.max(4, Math.round((d.revenue / maxDayRev) * 90))}px` }}
                      />
                      <span className="font-mono text-[10px] text-[#738094]">{d.dateLabel}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#DCE3EC] bg-white p-5">
              <h3 className="font-display text-sm font-bold text-[#101B2D]">
                Delivery Staff Performance
              </h3>
              {analytics.staffPerformance.length === 0 ? (
                <p className="mt-4 text-xs text-[#738094]">No rider assignments recorded yet.</p>
              ) : (
                <div className="mt-3 space-y-2 text-xs">
                  {analytics.staffPerformance.map((sp) => (
                    <div
                      key={sp.staffId}
                      className="flex items-center justify-between rounded-lg bg-[#F5F7FA] px-3 py-2"
                    >
                      <span className="font-semibold text-[#101B2D]">{sp.name}</span>
                      <span className="font-mono text-[#5B677B]">
                        {sp.completed} ok · {sp.failed} fail · {sp.avgMinutes}m avg · COD due {formatINR(sp.codPending)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. LIVE DELIVERIES */}
      {section === 'live' && (
        <div className="space-y-4">
          {liveOrders.length === 0 ? (
            <div className="rounded-xl border border-[#DCE3EC] bg-white p-10 text-center text-sm text-[#738094]">
              No active delivery orders right now. Orders placed with Home Delivery appear here in real time.
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {liveOrders.map((ord) => {
                const stMeta = DELIVERY_STATUS_META[ord.deliveryStatus];
                const curIdx = DELIVERY_STAGE_FLOW.indexOf(ord.deliveryStatus);
                const nextStatus = curIdx >= 0 && curIdx < DELIVERY_STAGE_FLOW.length - 1 ? DELIVERY_STAGE_FLOW[curIdx + 1] : null;
                return (
                  <div key={ord.id} className="rounded-xl border border-[#DCE3EC] bg-white p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-sm font-bold text-[#101B2D]">
                          {ord.orderNumber}{' '}
                          <span className="text-xs font-normal text-[#738094]">
                            · {DELIVERY_MODE_META[ord.fulfillmentMode].label}
                          </span>
                        </p>
                        <p className="text-xs text-[#5B677B]">
                          {ord.customerName} · {ord.deliveryAddress}
                        </p>
                      </div>
                      <span className="rounded-md bg-[#DDF5EF] px-2 py-1 text-[11px] font-semibold text-[#086E5F]">
                        {stMeta.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#5B677B]">
                      <span>Total: {formatINR(ord.totalAmount)}</span>
                      <span>· {ord.paymentMethod.toUpperCase()}</span>
                      {ord.assignedStaffName && <span>· Rider: {ord.assignedStaffName}</span>}
                      {ord.pickupToken && <span className="text-[#0E9F8A] font-bold">· Token {ord.pickupToken}</span>}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {isOwner && (
                        <>
                          <select
                            defaultValue={ord.assignedStaffId || ''}
                            onChange={async (e) => {
                              if (!e.target.value) return;
                              try {
                                await assignDeliveryStaff(ord.id, e.target.value);
                                onToast('Rider assigned.', 'success');
                              } catch (err) {
                                onToast(err instanceof Error ? err.message : 'Assign failed.', 'error');
                              }
                            }}
                            className="rounded-lg border border-[#DCE3EC] px-2.5 py-1.5 text-xs"
                          >
                            <option value="">Assign rider...</option>
                            {deliveryStaff
                              .filter((s) => s.isActive)
                              .map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name} ({s.shiftStatus})
                                </option>
                              ))}
                          </select>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const best = await autoAssignDeliveryOrder(ord.id);
                                onToast(
                                  best
                                    ? `Auto-assigned ${ord.orderNumber} to ${best.name}.`
                                    : 'No available on-shift riders right now.',
                                  best ? 'success' : 'error'
                                );
                              } catch (err) {
                                onToast(err instanceof Error ? err.message : 'Auto-assign failed.', 'error');
                              }
                            }}
                            className="rounded-lg border border-[#101B2D] px-2.5 py-1.5 text-xs font-semibold text-[#101B2D]"
                          >
                            Smart Assign
                          </button>
                        </>
                      )}
                      {nextStatus && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await updateDeliveryStatus(ord.id, nextStatus);
                              onToast(`Moved to ${DELIVERY_STATUS_META[nextStatus].label}.`, 'success');
                            } catch (err) {
                              onToast(err instanceof Error ? err.message : 'Update failed.', 'error');
                            }
                          }}
                          className="rounded-lg bg-[#0E9F8A] px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          → {DELIVERY_STATUS_META[nextStatus].shortLabel}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setFailTarget(ord);
                          setFailStatus('failed');
                          setFailReason('customer_unreachable');
                        }}
                        className="rounded-lg border border-[#FECACA] px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C]"
                      >
                        Report Issue
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. ALL ORDERS */}
      {section === 'all' && (
        <div className="overflow-x-auto rounded-xl border border-[#DCE3EC] bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E3E8F0] bg-[#F5F7FA] uppercase text-[#5B677B]">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Mode</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Rider</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6]">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#738094]">
                    No delivery orders found.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3 font-mono font-semibold text-[#101B2D]">{o.orderNumber}</td>
                    <td className="px-4 py-3">{o.customerName}</td>
                    <td className="px-4 py-3">{DELIVERY_MODE_META[o.fulfillmentMode].label}</td>
                    <td className="px-4 py-3 font-semibold">{DELIVERY_STATUS_META[o.deliveryStatus].label}</td>
                    <td className="px-4 py-3 uppercase font-mono">{o.paymentMethod}</td>
                    <td className="px-4 py-3">{o.assignedStaffName || '—'}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold">{formatINR(o.totalAmount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* 4. DELIVERY PARTNERS (Honest Credentials Status) */}
      {section === 'partners' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#D9AD63]/50 bg-[#FBF5E8] p-4 text-xs text-[#6B4B12]">
            <ShieldAlert className="mr-1.5 inline h-4 w-4" />
            <strong>Honest Integration Notice:</strong> Third-party hyperlocal partners (Shiprocket Quick, Borzo, Porter, Shadowfax) require real merchant API credentials and server-side webhooks. None are falsely marked connected.
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {DEFAULT_DELIVERY_PARTNER_TEMPLATES.map((tpl) => {
              const saved = deliveryPartners.find((p) => p.providerKey === tpl.providerKey);
              return (
                <div key={tpl.providerKey} className="rounded-xl border border-[#DCE3EC] bg-white p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-bold text-[#101B2D]">{tpl.name}</h3>
                    <span className="rounded-md bg-[#FBF5E8] px-2 py-0.5 text-[11px] font-semibold text-[#8A6118]">
                      API Credentials Required
                    </span>
                  </div>
                  <p className="text-xs text-[#5B677B]">{tpl.baseFeeNote}</p>
                  <button
                    type="button"
                    onClick={async () => {
                      await upsertDeliveryPartner({
                        id: saved?.id,
                        providerKey: tpl.providerKey,
                        name: tpl.name,
                        isEnabled: !saved?.isEnabled,
                      });
                      onToast(
                        `${tpl.name} preference saved (remains disconnected until API credentials are configured).`,
                        'success'
                      );
                    }}
                    className="mt-2 rounded-lg border border-[#DCE3EC] px-3 py-1.5 text-xs font-semibold text-[#182435]"
                  >
                    {saved?.isEnabled ? 'Disable Placeholder' : 'Stage Integration'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. DELIVERY STAFF */}
      {section === 'staff' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setStaffDraft({
                  name: '',
                  phone: '',
                  email: '',
                  uid: '',
                  vehicleType: 'bike',
                  assignedArea: 'All Zones',
                  incentivePerDelivery: 25,
                  shiftStatus: 'on_shift',
                  isActive: true,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Add Delivery Rider
            </button>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {deliveryStaff.map((s) => (
              <div key={s.id} className="rounded-xl border border-[#DCE3EC] bg-white p-4 space-y-2">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-display font-bold text-[#101B2D]">{s.name}</p>
                    <p className="text-xs text-[#5B677B]">
                      {s.phone} · {s.vehicleType} {s.vehicleNumber}
                    </p>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      s.shiftStatus === 'on_shift'
                        ? 'bg-[#DDF5EF] text-[#086E5F]'
                        : 'bg-[#EEF2F6] text-[#5B677B]'
                    }`}
                  >
                    {s.shiftStatus.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-xs text-[#738094]">
                  Area: {s.assignedArea || 'All'} · Incentive: {formatINR(s.incentivePerDelivery)}/drop
                </p>
                <div className="flex items-center justify-between pt-2 text-xs">
                  <span className="font-mono text-[#5B677B]">
                    {s.completedCount} done · ★ {s.ratingAvg.toFixed(1)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStaffDraft(s)}
                    className="font-semibold text-[#0E9F8A]"
                  >
                    Edit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. ZONES */}
      {section === 'zones' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setZoneDraft({
                  name: '',
                  description: '',
                  radiusKm: 5,
                  minOrderAmount: 149,
                  deliveryCharge: 35,
                  freeAboveAmount: 499,
                  surgeCharge: 0,
                  surgeActive: false,
                  etaMinutes: 35,
                  isActive: true,
                });
                setPinText('');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Add Delivery Zone
            </button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {deliveryZones.map((z) => (
              <div key={z.id} className="rounded-xl border border-[#DCE3EC] bg-white p-4 space-y-2">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-display font-bold text-[#101B2D]">{z.name}</h3>
                    <p className="text-xs text-[#5B677B]">
                      {z.radiusKm} km · ETA ~{z.etaMinutes} min · Min {formatINR(z.minOrderAmount)}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold text-[#0E9F8A]">
                    {formatINR(z.deliveryCharge)}
                  </span>
                </div>
                <p className="text-xs text-[#738094]">
                  PINs: {z.pinCodes.length > 0 ? z.pinCodes.join(', ') : 'Any PIN within radius'} · Free above {formatINR(z.freeAboveAmount)}
                </p>
                {z.surgeActive && (
                  <p className="text-xs font-semibold text-[#A16207]">
                    Peak Surge Active: +{formatINR(z.surgeCharge)}
                  </p>
                )}
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setZoneDraft(z);
                      setPinText(z.pinCodes.join(', '));
                    }}
                    className="rounded border border-[#DCE3EC] px-2.5 py-1 text-xs font-semibold"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteDeliveryZone(z.id);
                      onToast('Zone removed.', 'success');
                    }}
                    className="rounded border border-[#FECACA] px-2.5 py-1 text-xs font-semibold text-[#B91C1C]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. CHARGES */}
      {section === 'charges' && deliverySettings && (
        <div className="max-w-2xl rounded-xl border border-[#DCE3EC] bg-white p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-[#101B2D]">
            Transparent Delivery Charge Rules (Zero Double Tax)
          </h3>
          <div className="grid gap-4 sm:grid-cols-2 text-xs">
            <label>
              <span className="font-semibold text-[#182435]">Charge Strategy</span>
              <select
                value={deliverySettings.chargeStrategy}
                onChange={(e) =>
                  saveDeliverySettings({
                    chargeStrategy: e.target.value as 'zone' | 'fixed' | 'distance_slab',
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#DCE3EC] px-3 py-2"
              >
                <option value="zone">Zone-based</option>
                <option value="fixed">Fixed Delivery Fee</option>
                <option value="distance_slab">Distance Slabs</option>
              </select>
            </label>
            <label>
              <span className="font-semibold text-[#182435]">Fixed Fee (₹)</span>
              <input
                type="number"
                defaultValue={deliverySettings.fixedDeliveryCharge}
                onBlur={(e) => saveDeliverySettings({ fixedDeliveryCharge: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-[#DCE3EC] px-3 py-2 font-mono"
              />
            </label>
            <label>
              <span className="font-semibold text-[#182435]">Free Delivery Above (₹)</span>
              <input
                type="number"
                defaultValue={deliverySettings.freeDeliveryAbove}
                onBlur={(e) => saveDeliverySettings({ freeDeliveryAbove: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-[#DCE3EC] px-3 py-2 font-mono"
              />
            </label>
            <label>
              <span className="font-semibold text-[#182435]">Min Delivery Order (₹)</span>
              <input
                type="number"
                defaultValue={deliverySettings.minDeliveryOrder}
                onBlur={(e) => saveDeliverySettings({ minDeliveryOrder: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-[#DCE3EC] px-3 py-2 font-mono"
              />
            </label>
            <label>
              <span className="font-semibold text-[#182435]">Promo Delivery Discount (₹)</span>
              <input
                type="number"
                defaultValue={deliverySettings.promoDeliveryDiscount}
                onBlur={(e) => saveDeliverySettings({ promoDeliveryDiscount: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-[#DCE3EC] px-3 py-2 font-mono"
              />
            </label>
          </div>
          <p className="text-xs text-[#738094]">
            Food GST is calculated strictly on the food subtotal. Delivery fees are shown separately on bills without double-taxing.
          </p>
        </div>
      )}

      {/* 8. TRACKING */}
      {section === 'tracking' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#D9AD63]/50 bg-[#FBF5E8] p-4 text-xs text-[#6B4B12]">
            <Navigation className="mr-1.5 inline h-4 w-4" />
            <strong>Live GPS Map Notice:</strong> Embedded turn-by-turn routing maps require a configured Google Maps API key. VendorEase uses safe external Google Maps navigation links and consent-based rider coordinates stored only when a rider toggles location sharing ON.
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {liveOrders.map((o) => {
              const navUrl = buildMapsNavigationUrl({
                address: o.deliveryAddress,
                destLat: o.destLat,
                destLng: o.destLng,
                origLat: deliverySettings?.restaurantLat,
                origLng: deliverySettings?.restaurantLng,
              });
              return (
                <div key={o.id} className="rounded-xl border border-[#DCE3EC] bg-white p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#101B2D]">{o.orderNumber}</span>
                    <span className="text-xs font-semibold text-[#0E9F8A]">
                      {DELIVERY_STATUS_META[o.deliveryStatus].label}
                    </span>
                  </div>
                  <p className="text-xs text-[#5B677B]">{o.deliveryAddress}</p>
                  <p className="text-xs text-[#738094]">
                    Rider: {o.assignedStaffName || 'Unassigned'} · ETA ~{o.etaMinutes} min
                  </p>
                  <a
                    href={navUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#101B2D] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Route in Google Maps
                  </a>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 9. PAYMENTS & COD */}
      {section === 'payments' && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[#DCE3EC] bg-white p-4">
              <p className="text-xs text-[#738094]">Online Prepaid Collected</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#0E9F8A]">
                {formatINR(analytics.onlinePrepaidCollected)}
              </p>
            </div>
            <div className="rounded-xl border border-[#DCE3EC] bg-white p-4">
              <p className="text-xs text-[#738094]">COD Cash Verified</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#101B2D]">
                {formatINR(analytics.codCollected)}
              </p>
            </div>
            <div className="rounded-xl border border-[#DCE3EC] bg-white p-4">
              <p className="text-xs text-[#738094]">COD Pending Reconciliation</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#A16207]">
                {formatINR(analytics.codPendingReconciliation)}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#DCE3EC] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E3E8F0] bg-[#F5F7FA] uppercase text-[#5B677B]">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Rider</th>
                  <th className="px-4 py-3">Expected</th>
                  <th className="px-4 py-3">Collected</th>
                  <th className="px-4 py-3">COD Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {codOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#738094]">
                      No COD delivery orders yet.
                    </td>
                  </tr>
                ) : (
                  codOrders.map((o) => (
                    <tr key={o.id}>
                      <td className="px-4 py-3 font-mono font-semibold">{o.orderNumber}</td>
                      <td className="px-4 py-3">{o.assignedStaffName || '—'}</td>
                      <td className="px-4 py-3 font-mono">{formatINR(o.totalAmount)}</td>
                      <td className="px-4 py-3 font-mono">{formatINR(o.codCollectedAmount)}</td>
                      <td className="px-4 py-3 uppercase font-semibold">{o.codStatus}</td>
                      <td className="px-4 py-3 text-right">
                        {o.codStatus !== 'verified' && isOwner && (
                          <button
                            type="button"
                            onClick={() => {
                              setCodTarget(o);
                              setCodAmountInput(String(o.codCollectedAmount || o.totalAmount));
                              setCodNote('');
                            }}
                            className="rounded-lg bg-[#0E9F8A] px-3 py-1 text-xs font-semibold text-white"
                          >
                            Verify Cash
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 10. FAILED & CANCELLED */}
      {section === 'failed' && (
        <div className="space-y-3">
          {failedAndCancelled.length === 0 ? (
            <div className="rounded-xl border border-[#DCE3EC] bg-white p-10 text-center text-sm text-[#738094]">
              Zero failed or cancelled deliveries recorded.
            </div>
          ) : (
            failedAndCancelled.map((o) => (
              <div key={o.id} className="rounded-xl border border-[#FECACA] bg-white p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#101B2D]">{o.orderNumber}</span>
                  <span className="rounded bg-[#FEE2E2] px-2 py-0.5 text-[11px] font-semibold text-[#991B1B] uppercase">
                    {o.deliveryStatus}
                  </span>
                </div>
                <p className="text-xs text-[#5B677B]">
                  Reason: <strong>{o.failureReason?.replace(/_/g, ' ')}</strong> — {o.failureNote}
                </p>
                <p className="text-xs text-[#738094]">
                  Resolution: {o.resolutionAction?.replace(/_/g, ' ') || 'none'} · Preserved permanently for audit.
                </p>
                {o.deliveryStatus === 'failed' && isOwner && (
                  <button
                    type="button"
                    onClick={async () => {
                      await updateDeliveryStatus(o.id, 'ready_for_pickup', 'Re-queued for delivery reattempt');
                      onToast('Order moved back to Ready for Pickup.', 'success');
                    }}
                    className="rounded-lg bg-[#101B2D] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Reattempt Delivery
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* 11. ADDRESSES */}
      {section === 'addresses' && (
        <div className="grid gap-4 md:grid-cols-2">
          {customerAddresses.length === 0 ? (
            <div className="col-span-2 rounded-xl border border-[#DCE3EC] bg-white p-8 text-center text-sm text-[#738094]">
              No saved customer delivery addresses yet.
            </div>
          ) : (
            customerAddresses.map((addr) => (
              <div key={addr.id} className="rounded-xl border border-[#DCE3EC] bg-white p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-[#101B2D]">
                    {addr.label} · {addr.recipientName}
                  </span>
                  <span className="font-mono text-xs text-[#738094]">
                    {maskPhoneForPrivacy(addr.contactPhone)}
                  </span>
                </div>
                <p className="text-xs text-[#5B677B]">{addr.fullAddress}</p>
                <p className="text-xs text-[#738094]">
                  PIN {addr.pinCode} {addr.landmark ? `· Landmark: ${addr.landmark}` : ''}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {/* 12. REPORTS */}
      {section === 'reports' && (
        <div className="rounded-xl border border-[#DCE3EC] bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-[#101B2D]">
                Export Delivery Report ({filteredOrders.length} rows)
              </h3>
              <p className="text-xs text-[#5B677B]">
                Includes order number, bill number, mode, status, COD status, fee breakdown, and failure reasons.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </button>
          </div>
        </div>
      )}

      {/* 13. SETTINGS */}
      {section === 'settings' && deliverySettings && (
        <div className="max-w-2xl rounded-xl border border-[#DCE3EC] bg-white p-6 space-y-5">
          <div>
            <h3 className="font-display text-base font-bold text-[#101B2D]">
              Fulfillment Modes & Operational Controls
            </h3>
            <p className="text-xs text-[#5B677B]">
              Enable or disable each delivery mode independently without affecting Dine-in QR ordering.
            </p>
          </div>

          <div className="space-y-3">
            {(Object.keys(DELIVERY_MODE_META) as DeliveryFulfillmentMode[]).map((mode) => {
              const enabled = deliverySettings.modesEnabled[mode];
              return (
                <label
                  key={mode}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-[#DCE3EC] p-3.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#101B2D]">
                      {DELIVERY_MODE_META[mode].label}
                    </p>
                    <p className="text-xs text-[#738094]">{DELIVERY_MODE_META[mode].description}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={enabled}
                    disabled={savingSettings}
                    onChange={async (e) => {
                      setSavingSettings(true);
                      try {
                        await saveDeliverySettings({
                          modesEnabled: {
                            ...deliverySettings.modesEnabled,
                            [mode]: e.target.checked,
                          },
                        });
                        onToast(`${DELIVERY_MODE_META[mode].label} updated.`, 'success');
                      } finally {
                        setSavingSettings(false);
                      }
                    }}
                    className="h-4 w-4 accent-[#0E9F8A]"
                  />
                </label>
              );
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 border-t border-[#E3E8F0] pt-4 text-xs">
            <label className="flex items-center justify-between rounded-lg bg-[#F5F7FA] p-3">
              <span className="font-semibold text-[#182435]">Enable Cash on Delivery (COD)</span>
              <input
                type="checkbox"
                checked={deliverySettings.codEnabled}
                onChange={(e) => saveDeliverySettings({ codEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#0E9F8A]"
              />
            </label>
            <label className="flex items-center justify-between rounded-lg bg-[#F5F7FA] p-3">
              <span className="font-semibold text-[#182435]">Smart Rider Auto-Assign</span>
              <input
                type="checkbox"
                checked={deliverySettings.autoAssignEnabled}
                onChange={(e) => saveDeliverySettings({ autoAssignEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#0E9F8A]"
              />
            </label>
          </div>
        </div>
      )}

      {/* Zone Modal */}
      {zoneDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4 backdrop-blur-xs">
          <form onSubmit={handleSaveZone} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#101B2D]">Delivery Zone</h3>
              <button type="button" onClick={() => setZoneDraft(null)}><X className="h-5 w-5" /></button>
            </div>
            <input required placeholder="Zone Name" value={zoneDraft.name || ''} onChange={(e) => setZoneDraft({ ...zoneDraft, name: e.target.value })} className="w-full rounded-lg border border-[#DCE3EC] px-3 py-2" />
            <input placeholder="PIN Codes (comma separated, e.g. 110001, 110002)" value={pinText} onChange={(e) => setPinText(e.target.value)} className="w-full rounded-lg border border-[#DCE3EC] px-3 py-2" />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" placeholder="Fee ₹" value={zoneDraft.deliveryCharge ?? 35} onChange={(e) => setZoneDraft({ ...zoneDraft, deliveryCharge: Number(e.target.value) })} className="rounded-lg border border-[#DCE3EC] px-3 py-2 font-mono" />
              <input type="number" placeholder="Free above ₹" value={zoneDraft.freeAboveAmount ?? 499} onChange={(e) => setZoneDraft({ ...zoneDraft, freeAboveAmount: Number(e.target.value) })} className="rounded-lg border border-[#DCE3EC] px-3 py-2 font-mono" />
              <input type="number" placeholder="Min order ₹" value={zoneDraft.minOrderAmount ?? 149} onChange={(e) => setZoneDraft({ ...zoneDraft, minOrderAmount: Number(e.target.value) })} className="rounded-lg border border-[#DCE3EC] px-3 py-2 font-mono" />
              <input type="number" placeholder="ETA mins" value={zoneDraft.etaMinutes ?? 35} onChange={(e) => setZoneDraft({ ...zoneDraft, etaMinutes: Number(e.target.value) })} className="rounded-lg border border-[#DCE3EC] px-3 py-2 font-mono" />
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={Boolean(zoneDraft.surgeActive)} onChange={(e) => setZoneDraft({ ...zoneDraft, surgeActive: e.target.checked })} />
              <span>Enable peak surge charge</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setZoneDraft(null)} className="rounded-lg border border-[#DCE3EC] px-4 py-2 font-semibold">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#0E9F8A] px-4 py-2 font-semibold text-white">Save Zone</button>
            </div>
          </form>
        </div>
      )}

      {/* Staff Modal */}
      {staffDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4 backdrop-blur-xs">
          <form onSubmit={handleSaveStaff} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#101B2D]">Delivery Rider Profile</h3>
              <button type="button" onClick={() => setStaffDraft(null)}><X className="h-5 w-5" /></button>
            </div>
            <input required placeholder="Full Name" value={staffDraft.name || ''} onChange={(e) => setStaffDraft({ ...staffDraft, name: e.target.value })} className="w-full rounded-lg border border-[#DCE3EC] px-3 py-2" />
            <input required placeholder="Phone Number" value={staffDraft.phone || ''} onChange={(e) => setStaffDraft({ ...staffDraft, phone: e.target.value })} className="w-full rounded-lg border border-[#DCE3EC] px-3 py-2" />
            <input placeholder="Email (for rider sign-in)" value={staffDraft.email || ''} onChange={(e) => setStaffDraft({ ...staffDraft, email: e.target.value })} className="w-full rounded-lg border border-[#DCE3EC] px-3 py-2" />
            <input placeholder="Firebase Auth UID (optional link for mobile portal)" value={staffDraft.uid || ''} onChange={(e) => setStaffDraft({ ...staffDraft, uid: e.target.value })} className="w-full rounded-lg border border-[#DCE3EC] px-3 py-2 font-mono" />
            <input placeholder="Assigned Area / Zone" value={staffDraft.assignedArea || ''} onChange={(e) => setStaffDraft({ ...staffDraft, assignedArea: e.target.value })} className="w-full rounded-lg border border-[#DCE3EC] px-3 py-2" />
            <div className="grid grid-cols-2 gap-2">
              <select value={staffDraft.vehicleType || 'bike'} onChange={(e) => setStaffDraft({ ...staffDraft, vehicleType: e.target.value as DeliveryStaffRecord['vehicleType'] })} className="rounded-lg border border-[#DCE3EC] px-3 py-2">
                <option value="bike">Bike</option>
                <option value="scooter">Scooter</option>
                <option value="ev">EV</option>
                <option value="bicycle">Bicycle</option>
                <option value="van">Van</option>
              </select>
              <input type="number" placeholder="Incentive ₹/drop" value={staffDraft.incentivePerDelivery ?? 25} onChange={(e) => setStaffDraft({ ...staffDraft, incentivePerDelivery: Number(e.target.value) })} className="rounded-lg border border-[#DCE3EC] px-3 py-2 font-mono" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setStaffDraft(null)} className="rounded-lg border border-[#DCE3EC] px-4 py-2 font-semibold">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#0E9F8A] px-4 py-2 font-semibold text-white">Save Rider</button>
            </div>
          </form>
        </div>
      )}

      {/* Failure Modal */}
      {failTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4 backdrop-blur-xs">
          <form onSubmit={handleConfirmFailure} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-3 text-xs">
            <h3 className="font-display text-base font-bold text-[#101B2D]">
              Report Issue · {failTarget.orderNumber}
            </h3>
            <select value={failStatus} onChange={(e) => setFailStatus(e.target.value as 'failed' | 'cancelled')} className="w-full rounded-lg border border-[#DCE3EC] px-3 py-2">
              <option value="failed">Delivery Failed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <select value={failReason} onChange={(e) => setFailReason(e.target.value as DeliveryFailureReason)} className="w-full rounded-lg border border-[#DCE3EC] px-3 py-2">
              {DELIVERY_FAILURE_REASONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
            <select value={failResolution} onChange={(e) => setFailResolution(e.target.value as DeliveryResolutionAction)} className="w-full rounded-lg border border-[#DCE3EC] px-3 py-2">
              <option value="reattempt">Schedule Reattempt</option>
              <option value="reassign">Reassign Rider</option>
              <option value="refund_pending">Refund Pending</option>
              <option value="refunded">Refunded</option>
              <option value="cancelled_closed">Cancelled & Closed</option>
            </select>
            <textarea required placeholder="Required explanation note..." value={failNote} onChange={(e) => setFailNote(e.target.value)} className="w-full rounded-lg border border-[#DCE3EC] px-3 py-2" rows={3} />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setFailTarget(null)} className="rounded-lg border border-[#DCE3EC] px-4 py-2 font-semibold">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#B91C1C] px-4 py-2 font-semibold text-white">Record Exception</button>
            </div>
          </form>
        </div>
      )}

      {/* COD Modal */}
      {codTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4 backdrop-blur-xs">
          <form onSubmit={handleVerifyCod} className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl space-y-3 text-xs">
            <h3 className="font-display text-base font-bold text-[#101B2D]">
              Verify COD · {codTarget.orderNumber}
            </h3>
            <p className="text-[#5B677B]">Expected amount: <strong>{formatINR(codTarget.totalAmount)}</strong></p>
            <input required type="number" step="0.01" value={codAmountInput} onChange={(e) => setCodAmountInput(e.target.value)} className="w-full rounded-lg border border-[#DCE3EC] px-3 py-2 font-mono" />
            <input placeholder="Audit note (optional)" value={codNote} onChange={(e) => setCodNote(e.target.value)} className="w-full rounded-lg border border-[#DCE3EC] px-3 py-2" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCodTarget(null)} className="rounded-lg border border-[#DCE3EC] px-4 py-2 font-semibold">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#0E9F8A] px-4 py-2 font-semibold text-white">Confirm Cash</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
