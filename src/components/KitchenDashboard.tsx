import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Package,
  PauseCircle,
  PlayCircle,
  Search,
  ShieldAlert,
  ShoppingBag,
  Truck,
  Utensils,
} from 'lucide-react';
import { useVendorEase } from '../context/VendorEaseContext';
import { KITCHEN_STATUS_META } from '../lib/orderPaymentEngine';
import {
  KitchenTicketRecord,
  RestaurantBeverageInventoryItem,
  StockStatus,
} from '../types/vendorease';
import { BeverageBrandLogo } from './BeverageBrandLogo';
import { ToastBanner, ToastNotice } from './FeedbackPrimitives';
import { RoleAuthGate } from './RoleAuthGate';

type KitchenTab = 'live_queue' | 'ready' | 'completed' | 'stock';

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getTimerStatus(elapsedMs: number, targetMinutes: number) {
  const targetMs = targetMinutes * 60 * 1000;
  const ratio = targetMs > 0 ? elapsedMs / targetMs : 0;

  if (ratio >= 1) {
    return {
      label: 'Overdue',
      badgeClass: 'border-red-200 bg-red-50 text-red-800',
      timerClass: 'text-red-600',
      accentBar: 'bg-red-500',
    };
  }
  if (ratio >= 0.75) {
    return {
      label: 'Approaching Target',
      badgeClass: 'border-[#D9AD63]/50 bg-[#FDF6E9] text-[#8A611C]',
      timerClass: 'text-[#A16D14]',
      accentBar: 'bg-[#D9AD63]',
    };
  }
  return {
    label: 'On Track',
    badgeClass: 'border-[#0E9F8A]/35 bg-[#DDF5EF] text-[#0A6E60]',
    timerClass: 'text-[#0E9F8A]',
    accentBar: 'bg-[#0E9F8A]',
  };
}

export function KitchenDashboard() {
  const {
    isKitchen,
    isOwner,
    hasPermission,
    staffRoleLoaded,
    restaurant,
    kitchenTickets,
    menuItems,
    beverageInventory,
    advanceKitchenOrder,
    updateItemStock,
    updateItemAvailability,
    adjustBeverageStock,
  } = useVendorEase();

  const canUpdateStock = isOwner || hasPermission('canUpdateStock');
  const canViewStock = isOwner || hasPermission('canViewStock');
  const canUpdateOrderStatus = isOwner || hasPermission('canUpdateOrderStatus');

  const [activeTab, setActiveTab] = useState<KitchenTab>('live_queue');
  const [stockSearch, setStockSearch] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [toastNotice, setToastNotice] = useState<ToastNotice | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const pushToast = (tone: ToastNotice['tone'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToastNotice({ id, tone, message });
    window.setTimeout(() => {
      setToastNotice((cur) => (cur?.id === id ? null : cur));
    }, 3500);
  };

  const counts = useMemo(() => {
    const queuedOrPreparing = kitchenTickets.filter(
      (t) =>
        t.kitchenStatus === 'approved_sent_to_kitchen' ||
        t.kitchenStatus === 'preparing'
    );
    const readyOrders = kitchenTickets.filter((t) => t.kitchenStatus === 'ready');
    const completedOrders = kitchenTickets.filter((t) => t.kitchenStatus === 'served');
    const lowOrOutItems = menuItems.filter((m) => m.stockStatus !== 'in_stock');
    const lowOrOutBeverages = beverageInventory.filter(
      (b) => b.isActive && b.stockStatus !== 'in_stock'
    );

    return {
      queuedOrPreparing,
      readyOrders,
      completedOrders,
      lowOrOutCount: lowOrOutItems.length + lowOrOutBeverages.length,
      lowOrOutItems,
    };
  }, [kitchenTickets, menuItems, beverageInventory]);

  const filteredStock = useMemo(() => {
    if (!stockSearch.trim()) return menuItems;
    const q = stockSearch.toLowerCase();
    return menuItems.filter(
      (m) => m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)
    );
  }, [menuItems, stockSearch]);

  const filteredBeverageStock = useMemo(() => {
    const activeDrinks = beverageInventory.filter((b) => b.isActive);
    if (!stockSearch.trim()) return activeDrinks;
    const q = stockSearch.toLowerCase();
    return activeDrinks.filter((b) =>
      `${b.brandName} ${b.productName} ${b.packSize} ${b.category}`.toLowerCase().includes(q)
    );
  }, [beverageInventory, stockSearch]);

  if (!staffRoleLoaded || (!isKitchen && !isOwner) || !restaurant) {
    return <RoleAuthGate requiredRole="kitchen" />;
  }

  const handleAdvanceSafe = async (
    ticket: KitchenTicketRecord,
    nextStatus: 'preparing' | 'ready' | 'served'
  ) => {
    if (!canUpdateOrderStatus) {
      setActionError('You do not have permission to update order status.');
      return;
    }
    setActionError(null);
    try {
      await advanceKitchenOrder(ticket.orderId, nextStatus);
      const label =
        nextStatus === 'preparing'
          ? 'started preparation'
          : nextStatus === 'ready'
          ? 'marked Ready for Pickup'
          : 'marked Served';
      pushToast('success', `${ticket.orderNumber} ${label}.`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to update kitchen ticket status.';
      setActionError(msg);
      pushToast('error', msg);
    }
  };

  const handleStockUpdateSafe = async (
    itemId: string,
    qty: number,
    explicitStatus?: StockStatus
  ) => {
    setActionError(null);
    try {
      await updateItemStock(itemId, qty, explicitStatus);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update stock.');
    }
  };

  const handleBeverageStockSafe = async (
    item: RestaurantBeverageInventoryItem,
    nextQty: number,
    explicitAvailable?: boolean
  ) => {
    setActionError(null);
    try {
      const safeQty = Math.max(0, nextQty);
      const reason =
        safeQty === 0
          ? 'marked_out_of_stock'
          : explicitAvailable === true
          ? 'marked_available'
          : safeQty > item.stockQty
          ? 'add_stock'
          : 'remove_stock';
      await adjustBeverageStock(item.id, safeQty, reason, undefined, explicitAvailable);
      pushToast(
        safeQty === 0 || explicitAvailable === false ? 'warning' : 'success',
        `${item.brandName} ${item.packSize} stock synced (${safeQty}).`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to update beverage stock.';
      setActionError(msg);
      pushToast('error', msg);
    }
  };

  const renderTicketCard = (ticket: KitchenTicketRecord) => {
    const targetMinutes = Math.max(12, ticket.items.length * 4);
    const referenceStart = ticket.prepStartedAt ?? ticket.createdAt;
    const elapsedMs =
      ticket.kitchenStatus === 'ready' && ticket.readyAt
        ? ticket.readyAt - referenceStart
        : ticket.kitchenStatus === 'served' && ticket.completedAt
        ? ticket.completedAt - referenceStart
        : now - referenceStart;

    const timerState = getTimerStatus(elapsedMs, targetMinutes);
    const isActivePrep =
      ticket.kitchenStatus === 'approved_sent_to_kitchen' ||
      ticket.kitchenStatus === 'preparing';
    const kitchenMeta = KITCHEN_STATUS_META[ticket.kitchenStatus];

    return (
      <article
        key={ticket.orderId}
        className="ve-card overflow-hidden flex flex-col justify-between rounded-2xl transition-colors hover:border-[#C7D2E2]"
      >
        <div
          className={`h-1.5 w-full ${
            isActivePrep
              ? timerState.accentBar
              : ticket.kitchenStatus === 'ready'
              ? 'bg-[#0E9F8A]'
              : 'bg-[#17263D]'
          }`}
        />

        <div className="p-5 flex-1 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3 border-b border-[#F0F3F7] pb-3.5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-[#101B2D] px-2.5 py-1 font-mono text-base font-bold text-white tabular-nums">
                    {ticket.orderNumber}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-[#182435]">
                    {ticket.orderType === 'dine_in' ? (
                      `Table ${ticket.tableNumber ?? '—'}${
                        ticket.seatLabels && ticket.seatLabels.length > 0
                          ? ` (${ticket.seatLabels.join(', ')})`
                          : ''
                      }`
                    ) : ticket.orderType === 'delivery' ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#D9AD63]/50 bg-[#FDF6E9] px-2 py-0.5 text-xs font-bold text-[#8A611C]">
                        <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                        Delivery Order
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#0E9F8A]/35 bg-[#DDF5EF] px-2 py-0.5 text-xs font-bold text-[#0A6E60]">
                        <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                        Pickup{ticket.pickupToken ? ` · ${ticket.pickupToken}` : ''}
                      </span>
                    )}
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-medium text-[#738094]">
                  Sent to kitchen{' '}
                  {new Date(ticket.createdAt).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              </div>

              <div className="text-right shrink-0">
                <div
                  className={`inline-flex items-center gap-1.5 font-mono text-xl font-bold tabular-nums ${
                    isActivePrep ? timerState.timerClass : 'text-[#182435]'
                  }`}
                >
                  <Clock className="h-4 w-4" aria-hidden="true" />
                  {formatElapsed(elapsedMs)}
                </div>
                <p className="text-[11px] font-medium text-[#738094] tabular-nums">
                  Target {targetMinutes}m
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${kitchenMeta.tone}`}
                >
                  {kitchenMeta.label}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md border border-[#0E9F8A]/30 bg-[#DDF5EF] px-2 py-1 text-[11px] font-semibold text-[#0A6E60]">
                  Approved Ticket
                </span>
              </div>

              {isActivePrep && (
                <span
                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${timerState.badgeClass}`}
                >
                  {timerState.label}
                </span>
              )}
            </div>

            <ul className="mt-4 space-y-2.5 border-t border-[#F0F3F7] pt-3.5">
              {ticket.items.map((item, idx) => (
                <li
                  key={`${ticket.orderId}-${item.name}-${idx}`}
                  className="flex items-start justify-between gap-3 text-sm"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="mt-0.5 flex h-7 min-w-[30px] shrink-0 items-center justify-center rounded-md bg-[#101B2D] px-1.5 font-mono text-xs font-bold text-white tabular-nums">
                      {item.quantity}x
                    </span>
                    <div className="min-w-0">
                      <span className="font-semibold text-[#182435] leading-snug">
                        {item.name}
                      </span>
                      {item.variantLabel && (
                        <span className="ml-1.5 inline-block rounded bg-[#EEF2F7] px-1.5 py-0.5 text-[11px] font-semibold text-[#17263D]">
                          {item.variantLabel}
                        </span>
                      )}
                      {item.toppings && item.toppings.length > 0 && (
                        <p className="mt-0.5 text-xs font-medium text-[#0E9F8A]">
                          + {item.toppings.join(', ')}
                        </p>
                      )}
                      {item.note && (
                        <p className="mt-0.5 text-xs italic text-[#8A611C]">
                          Note: {item.note}
                        </p>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {ticket.kitchenNotes && (
              <div className="mt-3.5 flex items-start gap-2 rounded-xl border border-[#D9AD63]/50 bg-[#FDF6E9] px-3.5 py-2.5 text-xs text-[#6B4A10]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B37D24]" aria-hidden="true" />
                <div>
                  <span className="font-bold">Special Note:</span> {ticket.kitchenNotes}
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 border-t border-[#F0F3F7] pt-3.5">
            {ticket.kitchenStatus === 'approved_sent_to_kitchen' && (
              <button
                type="button"
                disabled={!canUpdateOrderStatus}
                onClick={() => void handleAdvanceSafe(ticket, 'preparing')}
                className="ve-focus-ring flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#101B2D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#17263D] transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Flame className="h-4 w-4 text-[#D9AD63]" aria-hidden="true" />
                Start Preparing
              </button>
            )}
            {ticket.kitchenStatus === 'preparing' && (
              <button
                type="button"
                disabled={!canUpdateOrderStatus}
                onClick={() => void handleAdvanceSafe(ticket, 'ready')}
                className="ve-focus-ring flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0E9F8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0A8270] transition-colors shadow-xs disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Mark Ready for Pickup
              </button>
            )}
            {ticket.kitchenStatus === 'ready' && (
              <button
                type="button"
                disabled={!canUpdateOrderStatus}
                onClick={() => void handleAdvanceSafe(ticket, 'served')}
                className="ve-focus-ring flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#101B2D]/20 bg-[#F5F7FA] px-4 py-2.5 text-sm font-semibold text-[#182435] hover:bg-[#E7EDF5] transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Utensils className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
                Mark Served (Seats Stay Occupied)
              </button>
            )}
            {ticket.kitchenStatus === 'served' && ticket.orderType === 'dine_in' && (
              <p className="text-center text-xs font-medium text-[#738094]">
                Order served · Seats remain occupied until staff mark table Cleaning
              </p>
            )}
            {ticket.kitchenStatus === 'served' && ticket.orderType === 'delivery' && (
              <p className="text-center text-xs font-medium text-[#8A611C]">
                Packed &amp; ready for delivery handoff
              </p>
            )}
            {ticket.kitchenStatus === 'served' && ticket.orderType === 'takeaway' && (
              <p className="text-center text-xs font-medium text-[#0A6E60]">
                Handed over{ticket.pickupToken ? ` · Token ${ticket.pickupToken}` : ''}
              </p>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 sm:py-7 space-y-5">
      {/* Executive Midnight Navy KDS Header */}
      <div className="rounded-2xl bg-[#101B2D] p-5 sm:p-6 text-white shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0E9F8A]">
              <ChefHat className="h-4 w-4" aria-hidden="true" />
              <span>{restaurant.name}</span>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span className="text-[#D9AD63]">Kitchen Display System (Live)</span>
            </div>
            <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Live Kitchen Queue &amp; Prep Timers
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-300">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#D9AD63]" aria-hidden="true" />
              Kitchen-safe ticket view — prices, payment details, phone numbers, and delivery addresses are excluded.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#17263D] p-1.5 border border-white/10">
            {(
              [
                {
                  id: 'live_queue',
                  label: `Active Queue (${counts.queuedOrPreparing.length})`,
                },
                { id: 'ready', label: `Ready (${counts.readyOrders.length})` },
                {
                  id: 'completed',
                  label: `Served (${counts.completedOrders.length})`,
                },
                {
                  id: 'stock',
                  label: `Stock (${counts.lowOrOutCount} alerts)`,
                },
              ] as { id: KitchenTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`ve-focus-ring min-h-[42px] rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-[#0E9F8A] text-white shadow-xs'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Persistent Low/Out-of-Stock Alert Strip */}
      {counts.lowOrOutCount > 0 && activeTab !== 'stock' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <p className="truncate font-medium">
              <strong>{counts.lowOrOutCount} stock alert{counts.lowOrOutCount === 1 ? '' : 's'}:</strong>{' '}
              {counts.lowOrOutItems
                .slice(0, 3)
                .map((m) => `${m.name} (${m.stockStatus === 'out_of_stock' ? 'Out' : `${m.stockQty} left`})`)
                .join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('stock')}
            className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            Update Stock
          </button>
        </div>
      )}

      <ToastBanner notice={toastNotice} onDismiss={() => setToastNotice(null)} />

      {actionError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          {actionError}
        </div>
      )}

      {activeTab !== 'stock' && (
        <div>
          {(() => {
            const list =
              activeTab === 'live_queue'
                ? counts.queuedOrPreparing
                : activeTab === 'ready'
                ? counts.readyOrders
                : counts.completedOrders;

            if (list.length === 0) {
              return (
                <div className="ve-card rounded-2xl p-12 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F7FA] text-[#738094]">
                    <ChefHat className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <p className="mt-3 font-display text-base font-bold text-[#182435]">
                    {activeTab === 'live_queue'
                      ? 'No approved kitchen tickets right now'
                      : activeTab === 'ready'
                      ? 'No orders waiting at pickup pass'
                      : 'No served tickets yet'}
                  </p>
                  <p className="mt-1 text-xs text-[#738094]">
                    Orders appear here only after 100% bank payment verification and Owner Approve Order action.
                  </p>
                </div>
              );
            }

            return (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {list.map(renderTicketCard)}
              </div>
            );
          })()}
        </div>
      )}

      {activeTab === 'stock' && (
        <div className="space-y-4">
          {!canViewStock ? (
            <div className="ve-card rounded-2xl p-8 text-center text-sm text-[#738094]">
              Stock visibility is currently disabled for your account. Contact the restaurant owner to enable <strong>View Inventory Stock Levels</strong>.
            </div>
          ) : (
          <>
          {!canUpdateStock && (
            <div className="rounded-xl border border-[#D9AD63]/40 bg-[#FDF6E9] px-4 py-3 text-xs font-medium text-[#6E4D16]">
              <strong>Read-Only Stock Mode:</strong> You can view live stock levels, but stock editing requires explicit Owner permission (<code>canUpdateStock</code>). Controls are disabled here and rejected by Firestore Security Rules.
            </div>
          )}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
              <p className="text-sm font-medium text-[#182435]">
                {canUpdateStock
                  ? 'Stock updates save directly to Firestore and sync to the Customer storefront.'
                  : 'Viewing live stock levels synced from Firestore.'}
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#738094]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={stockSearch}
                onChange={(e) => setStockSearch(e.target.value)}
                placeholder="Search ingredient or dish..."
                className="ve-focus-ring h-10 w-full rounded-lg border border-[#E3E8F0] bg-white pl-9 pr-3 text-sm text-[#182435] placeholder:text-[#738094]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {filteredStock.map((item) => (
              <div
                key={item.id}
                className="ve-card flex flex-col justify-between gap-4 rounded-2xl p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate font-display text-sm font-bold text-[#182435]">
                      {item.name}
                    </h3>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                        item.stockStatus === 'in_stock'
                          ? 'border-[#0E9F8A]/35 bg-[#DDF5EF] text-[#0A6E60]'
                          : item.stockStatus === 'low_stock'
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-red-200 bg-red-50 text-red-800'
                      }`}
                    >
                      {item.stockStatus === 'in_stock'
                        ? 'Available'
                        : item.stockStatus === 'low_stock'
                        ? 'Low Stock'
                        : 'Out of Stock'}
                    </span>
                    {item.isAvailable === false && (
                      <span className="rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        Paused
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#738094]">
                    {item.category} ·{' '}
                    <span className="font-mono font-semibold text-[#182435] tabular-nums">
                      {item.stockQty}
                    </span>{' '}
                    portions left
                  </p>
                  {item.hasVariants && item.variants && item.variants.length > 0 && (
                    <p className="mt-1 text-[11px] text-[#738094]">
                      Sizes: {item.variants.map((v) => `${v.label} (${v.stockQty})`).join(' · ')}
                    </p>
                  )}
                </div>

                <div className={`flex flex-wrap items-center gap-2 ${!canUpdateStock ? 'opacity-45 pointer-events-none select-none' : ''}`} aria-disabled={!canUpdateStock}>
                  <button
                    type="button"
                    disabled={!canUpdateStock}
                    onClick={() =>
                      void updateItemAvailability(item.id, item.isAvailable === false)
                    }
                    className={`inline-flex min-h-[40px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      item.isAvailable === false
                        ? 'border-[#0E9F8A]/40 bg-[#DDF5EF] text-[#0A6E60]'
                        : 'border-slate-200 bg-white text-[#182435] hover:bg-slate-50'
                    }`}
                  >
                    {item.isAvailable === false ? (
                      <>
                        <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Resume
                      </>
                    ) : (
                      <>
                        <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Pause
                      </>
                    )}
                  </button>

                  <div className="flex items-center rounded-lg border border-[#E3E8F0] bg-[#F5F7FA]">
                    <button
                      type="button"
                      disabled={!canUpdateStock}
                      aria-label={`Decrease portions for ${item.name}`}
                      onClick={() => void handleStockUpdateSafe(item.id, item.stockQty - 1)}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center text-base font-bold text-[#182435] hover:bg-slate-200/70"
                    >
                      -
                    </button>
                    <span className="w-10 text-center font-mono text-sm font-bold text-[#182435] tabular-nums">
                      {item.stockQty}
                    </span>
                    <button
                      type="button"
                      disabled={!canUpdateStock}
                      aria-label={`Increase portions for ${item.name}`}
                      onClick={() => void handleStockUpdateSafe(item.id, item.stockQty + 1)}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center text-base font-bold text-[#182435] hover:bg-slate-200/70"
                    >
                      +
                    </button>
                  </div>

                  <div className="flex rounded-lg border border-[#E3E8F0] bg-[#F5F7FA] p-0.5">
                    {(
                      [
                        { status: 'in_stock', label: 'Avail' },
                        { status: 'low_stock', label: 'Low' },
                        { status: 'out_of_stock', label: 'Out' },
                      ] as { status: StockStatus; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.status}
                        type="button"
                        disabled={!canUpdateStock}
                        onClick={() =>
                          void handleStockUpdateSafe(item.id, item.stockQty, opt.status)
                        }
                        className={`min-h-[40px] rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                          item.stockStatus === opt.status
                            ? 'bg-white text-[#101B2D] shadow-xs'
                            : 'text-[#738094] hover:text-[#182435]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Packaged Cold Drinks & Beverages Stock (Chef Stock & Availability Only) */}
          <div className="pt-4 border-t border-[#E3E8F0] space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-[#182435]">
                  Packaged Cold Drinks Stock ({filteredBeverageStock.length})
                </h2>
                <p className="text-xs text-[#738094]">
                  Kitchen staff can update chilled beverage counts or mark items Out of Stock. Selling price and new brand activation remain Owner-only.
                </p>
              </div>
            </div>

            {filteredBeverageStock.length === 0 ? (
              <div className="ve-card rounded-2xl p-6 text-center text-xs text-[#738094]">
                No owner-activated packaged cold drinks match this search yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {filteredBeverageStock.map((drink) => (
                  <div
                    key={drink.id}
                    className="ve-card flex flex-col justify-between gap-4 rounded-2xl p-4 sm:flex-row sm:items-center"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <BeverageBrandLogo
                        brandName={drink.brandName}
                        logoUrl={drink.logoUrl}
                        logoStatus={drink.logoStatus}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate font-display text-sm font-bold text-[#182435]">
                            {drink.productName}
                          </h3>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                              drink.stockStatus === 'in_stock'
                                ? 'border-[#0E9F8A]/35 bg-[#DDF5EF] text-[#0A6E60]'
                                : drink.stockStatus === 'low_stock'
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : 'border-red-200 bg-red-50 text-red-800'
                            }`}
                          >
                            {drink.stockStatus === 'in_stock'
                              ? 'Available'
                              : drink.stockStatus === 'low_stock'
                              ? 'Low Stock'
                              : 'Out of Stock'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#738094]">
                          {drink.brandName} ·{' '}
                          <strong className="text-[#182435]">{drink.packSize}</strong> ·{' '}
                          <span className="font-mono font-semibold text-[#182435] tabular-nums">
                            {drink.stockQty}
                          </span>{' '}
                          left
                        </p>
                      </div>
                    </div>

                    <div className={`flex flex-wrap items-center gap-2 ${!canUpdateStock ? 'opacity-45 pointer-events-none select-none' : ''}`} aria-disabled={!canUpdateStock}>
                      <button
                        type="button"
                        disabled={!canUpdateStock || drink.stockQty === 0}
                        onClick={() =>
                          void handleBeverageStockSafe(
                            drink,
                            drink.stockQty,
                            !drink.isAvailable
                          )
                        }
                        className={`inline-flex min-h-[40px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-40 ${
                          !drink.isAvailable
                            ? 'border-[#0E9F8A]/40 bg-[#DDF5EF] text-[#0A6E60]'
                            : 'border-slate-200 bg-white text-[#182435] hover:bg-slate-50'
                        }`}
                      >
                        {!drink.isAvailable ? (
                          <>
                            <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Mark Available
                          </>
                        ) : (
                          <>
                            <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Mark Out
                          </>
                        )}
                      </button>

                      <div className="flex items-center rounded-lg border border-[#E3E8F0] bg-[#F5F7FA]">
                        <button
                          type="button"
                          disabled={!canUpdateStock || drink.stockQty <= 0}
                          aria-label={`Decrease stock for ${drink.brandName} ${drink.packSize}`}
                          onClick={() =>
                            void handleBeverageStockSafe(drink, drink.stockQty - 1)
                          }
                          className="flex min-h-[42px] min-w-[40px] items-center justify-center text-base font-bold text-[#182435] hover:bg-slate-200/70 disabled:opacity-40"
                        >
                          -
                        </button>
                        <span className="w-10 text-center font-mono text-sm font-bold text-[#182435] tabular-nums">
                          {drink.stockQty}
                        </span>
                        <button
                          type="button"
                          disabled={!canUpdateStock}
                          aria-label={`Increase stock for ${drink.brandName} ${drink.packSize}`}
                          onClick={() =>
                            void handleBeverageStockSafe(drink, drink.stockQty + 1)
                          }
                          className="flex min-h-[42px] min-w-[40px] items-center justify-center text-base font-bold text-[#182435] hover:bg-slate-200/70"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          </>
          )}
        </div>
      )}
    </div>
  );
}

