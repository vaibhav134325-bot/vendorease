import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Phone,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { formatINR, useVendorEase } from '../context/VendorEaseContext';
import {
  DELIVERY_FAILURE_REASONS,
  DELIVERY_STATUS_META,
  buildMapsNavigationUrl,
  maskPhoneForPrivacy,
} from '../lib/deliveryEngine';
import { DeliveryFailureReason, DeliveryOrderRecord } from '../types/vendorease';

export function DeliveryStaffPortal() {
  const {
    currentUser,
    signInWithGoogle,
    restaurant,
    currentDeliveryStaffProfile,
    deliveryOrders,
    deliverySettings,
    isOwner,
    isDeliveryStaff,
    isDeactivatedStaff,
    staffRoleLoaded,
    hasPermission,
    toggleDeliveryStaffShift,
    updateDeliveryStaffLocationConsent,
    respondToDeliveryAssignment,
    updateDeliveryStatus,
    submitCodCollection,
    reportDeliveryFailureOrCancel,
  } = useVendorEase();

  const canUpdateDelivery = isOwner || hasPermission('canUpdateDeliveryStatus');
  const canCollectCod = isOwner || hasPermission('canCollectCod');

  const [tab, setTab] = useState<'active' | 'history'>('active');
  const [toast, setToast] = useState<string | null>(null);
  const [issueOrder, setIssueOrder] = useState<DeliveryOrderRecord | null>(null);
  const [issueReason, setIssueReason] = useState<DeliveryFailureReason>('customer_unreachable');
  const [issueNote, setIssueNote] = useState('');

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const myOrders = useMemo(() => {
    if (!currentUser) return [];
    if (isOwner) return deliveryOrders;
    return deliveryOrders.filter(
      (o) =>
        o.assignedStaffUid === currentUser.uid ||
        (currentDeliveryStaffProfile && o.assignedStaffId === currentDeliveryStaffProfile.id)
    );
  }, [deliveryOrders, currentUser, currentDeliveryStaffProfile, isOwner]);

  const activeOrders = myOrders.filter(
    (o) =>
      o.deliveryStatus !== 'delivered' &&
      o.deliveryStatus !== 'failed' &&
      o.deliveryStatus !== 'cancelled'
  );
  const historyOrders = myOrders.filter(
    (o) =>
      o.deliveryStatus === 'delivered' ||
      o.deliveryStatus === 'failed' ||
      o.deliveryStatus === 'cancelled'
  );

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const completedToday = historyOrders.filter(
    (o) => o.deliveryStatus === 'delivered' && (o.deliveredAt ?? o.updatedAt) >= todayStart.getTime()
  ).length;
  const perDrop = currentDeliveryStaffProfile?.incentivePerDelivery ?? 25;
  const dailyEarnings = completedToday * perDrop;

  if (!currentUser) {
    return (
      <main className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="rounded-2xl border border-[#DCE3EC] bg-white p-8 shadow-sm">
          <Truck className="mx-auto h-10 w-10 text-[#0E9F8A]" />
          <h1 className="mt-4 font-display text-xl font-bold text-[#101B2D]">
            Delivery Staff Portal
          </h1>
          <p className="mt-2 text-sm text-[#5B677B]">
            Sign in with your assigned Google account to view your assigned deliveries and update order status.
          </p>
          <button
            type="button"
            onClick={signInWithGoogle}
            className="mt-5 w-full rounded-xl bg-[#0E9F8A] py-3 text-sm font-semibold text-white"
          >
            Sign in to Delivery Portal
          </button>
        </div>
      </main>
    );
  }

  if (staffRoleLoaded && !isOwner && (!isDeliveryStaff || isDeactivatedStaff)) {
    return (
      <main className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="rounded-2xl border border-red-200 bg-white p-8 shadow-sm space-y-3">
          <AlertTriangle className="mx-auto h-10 w-10 text-red-600" />
          <h1 className="font-display text-xl font-bold text-[#101B2D]">
            {isDeactivatedStaff ? 'Rider Account Deactivated' : 'Delivery Access Restricted'}
          </h1>
          <p className="text-sm text-[#5B677B]">
            {isDeactivatedStaff
              ? 'Your delivery account has been deactivated by the restaurant owner.'
              : 'This account does not have active Delivery Staff access for this restaurant.'}
          </p>
          <p className="text-[11px] font-mono text-[#738094] bg-[#F5F7FA] rounded-lg px-3 py-2">
            UID: {currentUser.uid}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-6 space-y-5">
      {toast && (
        <div className="rounded-xl bg-[#101B2D] px-4 py-3 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Mobile Header */}
      <div className="rounded-2xl bg-[#101B2D] p-5 text-white space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0E9F8A]">
              {restaurant?.name || 'VendorEase'} · Rider App
            </p>
            <h1 className="mt-1 font-display text-xl font-bold">
              {currentDeliveryStaffProfile?.name || currentUser.displayName || 'Delivery Rider'}
            </h1>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase text-slate-400">Today Earnings</p>
            <p className="font-mono text-lg font-bold text-[#D9AD63]">
              {formatINR(dailyEarnings)}
            </p>
          </div>
        </div>

        {currentDeliveryStaffProfile && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={async () => {
                const next =
                  currentDeliveryStaffProfile.shiftStatus === 'on_shift' ? 'off_shift' : 'on_shift';
                await toggleDeliveryStaffShift(
                  currentDeliveryStaffProfile.id,
                  next,
                  next === 'on_shift'
                );
                showNotice(`Shift marked ${next.replace('_', ' ')}.`);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                currentDeliveryStaffProfile.shiftStatus === 'on_shift'
                  ? 'bg-[#0E9F8A] text-white'
                  : 'bg-[#1E314E] text-slate-200'
              }`}
            >
              Shift: {currentDeliveryStaffProfile.shiftStatus === 'on_shift' ? 'ON SHIFT' : 'OFF SHIFT'}
            </button>

            <button
              type="button"
              onClick={async () => {
                const next = !currentDeliveryStaffProfile.locationSharingEnabled;
                await updateDeliveryStaffLocationConsent(
                  currentDeliveryStaffProfile.id,
                  next,
                  null,
                  null
                );
                showNotice(
                  next
                    ? 'Location sharing consent enabled.'
                    : 'Location sharing consent disabled.'
                );
              }}
              className="rounded-lg border border-white/25 px-3 py-1.5 text-xs font-semibold text-white/90"
            >
              Location Share: {currentDeliveryStaffProfile.locationSharingEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setTab('active')}
          className={`rounded-xl py-2.5 text-xs font-semibold ${
            tab === 'active'
              ? 'bg-[#0E9F8A] text-white'
              : 'border border-[#DCE3EC] bg-white text-[#5B677B]'
          }`}
        >
          Assigned Active ({activeOrders.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`rounded-xl py-2.5 text-xs font-semibold ${
            tab === 'history'
              ? 'bg-[#101B2D] text-white'
              : 'border border-[#DCE3EC] bg-white text-[#5B677B]'
          }`}
        >
          History ({historyOrders.length})
        </button>
      </div>

      {/* Active Orders */}
      {tab === 'active' && (
        <div className="space-y-4">
          {activeOrders.length === 0 ? (
            <div className="rounded-2xl border border-[#DCE3EC] bg-white p-10 text-center text-sm text-[#738094]">
              No active deliveries assigned to you right now.
            </div>
          ) : (
            activeOrders.map((o) => {
              const navUrl = buildMapsNavigationUrl({
                address: o.deliveryAddress,
                destLat: o.destLat,
                destLng: o.destLng,
                origLat: deliverySettings?.restaurantLat,
                origLng: deliverySettings?.restaurantLng,
              });
              return (
                <div key={o.id} className="rounded-2xl border border-[#DCE3EC] bg-white p-5 space-y-3 shadow-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-base font-bold text-[#101B2D]">{o.orderNumber}</p>
                      <p className="text-xs font-medium text-[#0E9F8A]">
                        {DELIVERY_STATUS_META[o.deliveryStatus].label}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-sm font-bold text-[#101B2D]">
                        {formatINR(o.totalAmount)}
                      </p>
                      <p className="text-[11px] font-semibold uppercase text-[#5B677B]">
                        {o.paymentMethod === 'cod' ? 'Collect COD' : 'Prepaid'}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#F5F7FA] p-3 text-xs space-y-1">
                    <p className="font-semibold text-[#101B2D]">{o.customerName}</p>
                    <p className="text-[#5B677B]">
                      <MapPin className="mr-1 inline h-3.5 w-3.5" />
                      {o.deliveryAddress}
                    </p>
                    {o.landmark && <p className="text-[#738094]">Landmark: {o.landmark}</p>}
                    {o.instructions && <p className="text-[#738094]">Note: {o.instructions}</p>}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`tel:${o.customerPhone}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3EC] px-3 py-2 text-xs font-semibold text-[#182435]"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      Call ({maskPhoneForPrivacy(o.customerPhone)})
                    </a>
                    <a
                      href={navUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#101B2D] px-3 py-2 text-xs font-semibold text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Navigate
                    </a>
                  </div>

                  {(!canUpdateDelivery || (o.paymentMethod === 'cod' && o.codStatus === 'pending' && !canCollectCod)) && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                      {!canUpdateDelivery && 'Status updates are disabled by the restaurant owner (read-only view). '}
                      {o.paymentMethod === 'cod' && o.codStatus === 'pending' && !canCollectCod && 'COD collection recording is disabled by the restaurant owner.'}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 border-t border-[#EEF2F6] pt-3">
                    {o.deliveryStatus === 'assigned' && (
                      <>
                        <button
                          type="button"
                          disabled={!canUpdateDelivery}
                          title={!canUpdateDelivery ? 'Permission disabled by owner' : undefined}
                          onClick={async () => {
                            if (!canUpdateDelivery) return;
                            await respondToDeliveryAssignment(o.id, true);
                            showNotice(`Accepted ${o.orderNumber}.`);
                          }}
                          className="rounded-lg bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          Accept Order
                        </button>
                        <button
                          type="button"
                          disabled={!canUpdateDelivery}
                          title={!canUpdateDelivery ? 'Permission disabled by owner' : undefined}
                          onClick={async () => {
                            if (!canUpdateDelivery) return;
                            await respondToDeliveryAssignment(o.id, false, 'Unable to pick up');
                            showNotice(`Declined ${o.orderNumber}.`);
                          }}
                          className="rounded-lg border border-[#FECACA] px-4 py-2 text-xs font-semibold text-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {(o.deliveryStatus === 'accepted' || o.deliveryStatus === 'ready_for_pickup') && (
                      <button
                        type="button"
                        disabled={!canUpdateDelivery}
                        title={!canUpdateDelivery ? 'Permission disabled by owner' : undefined}
                        onClick={async () => {
                          if (!canUpdateDelivery) return;
                          await updateDeliveryStatus(o.id, 'picked_up', 'Picked up from kitchen');
                          showNotice('Marked Picked Up.');
                        }}
                        className="rounded-lg bg-[#101B2D] px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        Mark Picked Up
                      </button>
                    )}
                    {o.deliveryStatus === 'picked_up' && (
                      <button
                        type="button"
                        disabled={!canUpdateDelivery}
                        title={!canUpdateDelivery ? 'Permission disabled by owner' : undefined}
                        onClick={async () => {
                          if (!canUpdateDelivery) return;
                          await updateDeliveryStatus(o.id, 'out_for_delivery', 'Rider en route');
                          showNotice('Marked Out for Delivery.');
                        }}
                        className="rounded-lg bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        Start Delivery
                      </button>
                    )}
                    {(o.deliveryStatus === 'out_for_delivery' || o.deliveryStatus === 'arriving_soon') && (
                      <>
                        <button
                          type="button"
                          disabled={!canUpdateDelivery}
                          title={!canUpdateDelivery ? 'Permission disabled by owner' : undefined}
                          onClick={async () => {
                            if (!canUpdateDelivery) return;
                            await updateDeliveryStatus(o.id, 'delivered', 'Handed to customer');
                            showNotice('Order Delivered!');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Mark Delivered
                        </button>
                      </>
                    )}
                    {o.paymentMethod === 'cod' && o.codStatus === 'pending' && (
                      <button
                        type="button"
                        disabled={!canCollectCod}
                        title={!canCollectCod ? 'COD collection permission disabled by owner' : undefined}
                        onClick={async () => {
                          if (!canCollectCod) return;
                          await submitCodCollection(o.id, o.totalAmount);
                          showNotice(`COD ${formatINR(o.totalAmount)} submitted for owner verification.`);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#D9AD63] bg-[#FBF5E8] px-3 py-2 text-xs font-semibold text-[#8A6118] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Banknote className="h-3.5 w-3.5" />
                        Submit COD
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!canUpdateDelivery}
                      title={!canUpdateDelivery ? 'Permission disabled by owner' : undefined}
                      onClick={() => {
                        if (!canUpdateDelivery) return;
                        setIssueOrder(o);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#FECACA] px-3 py-2 text-xs font-semibold text-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Problem
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* History */}
      {tab === 'history' && (
        <div className="space-y-3">
          {historyOrders.length === 0 ? (
            <div className="rounded-2xl border border-[#DCE3EC] bg-white p-10 text-center text-sm text-[#738094]">
              No completed deliveries yet.
            </div>
          ) : (
            historyOrders.map((o) => (
              <div key={o.id} className="flex items-center justify-between rounded-xl border border-[#DCE3EC] bg-white p-4 text-xs">
                <div>
                  <p className="font-mono font-bold text-[#101B2D]">{o.orderNumber}</p>
                  <p className="text-[#5B677B]">{o.customerName}</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-[#0E9F8A]">
                    {DELIVERY_STATUS_META[o.deliveryStatus].shortLabel}
                  </p>
                  <p className="font-mono text-[#738094]">{formatINR(o.totalAmount)}</p>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Report Problem Modal */}
      {issueOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await reportDeliveryFailureOrCancel(
                issueOrder.id,
                'failed',
                issueReason,
                issueNote,
                'reattempt'
              );
              showNotice(`Issue reported for ${issueOrder.orderNumber}.`);
              setIssueOrder(null);
              setIssueNote('');
            }}
            className="w-full max-w-sm rounded-2xl bg-white p-6 space-y-3 text-xs"
          >
            <h3 className="font-display text-base font-bold text-[#101B2D]">
              Report Problem · {issueOrder.orderNumber}
            </h3>
            <select
              value={issueReason}
              onChange={(e) => setIssueReason(e.target.value as DeliveryFailureReason)}
              className="w-full rounded-lg border border-[#DCE3EC] px-3 py-2"
            >
              {DELIVERY_FAILURE_REASONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
            <textarea
              required
              rows={3}
              placeholder="Briefly describe the issue..."
              value={issueNote}
              onChange={(e) => setIssueNote(e.target.value)}
              className="w-full rounded-lg border border-[#DCE3EC] px-3 py-2"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setIssueOrder(null)} className="rounded-lg border border-[#DCE3EC] px-3 py-2 font-semibold">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#B91C1C] px-3 py-2 font-semibold text-white">Submit</button>
            </div>
          </form>
        </div>
      )}

      <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#738094]">
        <ShieldCheck className="h-3.5 w-3.5 text-[#0E9F8A]" />
        <span>Strictly isolated to your assigned deliveries only.</span>
      </div>
    </main>
  );
}
