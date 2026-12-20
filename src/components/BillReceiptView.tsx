import {
  CheckCircle2,
  Download,
  Printer,
  Quote,
  Receipt,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import {
  DiningSession,
  Order,
  RestaurantProfile,
} from '../types/vendorease';
import {
  KITCHEN_STATUS_META,
  PAYMENT_STATUS_META,
  SESSION_BILL_STATUS_META,
  getDefaultSessionTotals,
} from '../lib/orderPaymentEngine';
import {
  BILL_BRAND_FOOTER,
  downloadOrderBillPdf,
  downloadSessionBillPdf,
  formatBillTimestamp,
  getReceiptStageInfo,
  resolveBillPunchline,
  resolveOrderBillNumber,
  resolveSessionBillNumber,
} from '../lib/billEngine';

interface PunchlineStripProps {
  text: string;
}

function PermanentBillPunchlineStrip({ text }: PunchlineStripProps) {
  return (
    <div className="ve-print-block relative overflow-hidden border-b border-[#E8D5B0] bg-[#FBF8F1] px-5 py-3.5">
      <div
        className="flex items-start gap-3 rounded-xl border border-[#D9AD63]/45 bg-white/85 px-4 py-3 shadow-[0_1px_2px_rgba(16,27,45,0.03)]"
        style={{ borderLeftWidth: '4px', borderLeftColor: '#D9AD63' }}
      >
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FBF5E8] text-[#9A6E1C]">
          <Quote className="h-3.5 w-3.5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A6E1C]">
            VendorEase Table Note
          </p>
          <p
            lang="hi"
            className="mt-0.5 font-display text-sm font-bold leading-relaxed text-[#101B2D] sm:text-[15px]"
          >
            “{text}”
          </p>
        </div>
        <Sparkles className="mt-1 h-4 w-4 shrink-0 text-[#0E9F8A]" aria-hidden="true" />
      </div>
    </div>
  );
}

function PermanentBillFooter({ merchantUpiId }: { merchantUpiId: string }) {
  return (
    <div className="ve-print-block border-t border-[#E3E8F0] bg-[#F7F8FA] px-5 py-3 text-center">
      <p
        lang="hi"
        className="font-display text-sm font-bold tracking-wide text-[#101B2D]"
      >
        {BILL_BRAND_FOOTER}
      </p>
      <p className="mt-0.5 text-[11px] text-[#738094]">
        Thank you for dining with us · Merchant UPI:{' '}
        <span className="font-mono font-medium text-[#182435]">{merchantUpiId}</span>
      </p>
    </div>
  );
}

interface OrderBillCardProps {
  order: Order;
  restaurant: RestaurantProfile;
  onClose?: () => void;
  isModal?: boolean;
}

export function OrderBillReceiptCard({
  order,
  restaurant,
  onClose,
  isModal = false,
}: OrderBillCardProps) {
  const [pdfBusy, setPdfBusy] = useState(false);
  const billNo = resolveOrderBillNumber(order);
  const stage = getReceiptStageInfo(order);
  const payMeta = PAYMENT_STATUS_META[order.paymentStatus];
  const kitMeta = KITCHEN_STATUS_META[order.kitchenStatus];
  const punchlineText = resolveBillPunchline(order, billNo);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (pdfBusy) return;
    setPdfBusy(true);
    try {
      await downloadOrderBillPdf(order, restaurant);
    } finally {
      setPdfBusy(false);
    }
  };

  const cardContent = (
    <div
      className={`ve-printable-bill rounded-2xl border border-[#CBD5E1] bg-white shadow-sm ${
        isModal ? 'w-full max-w-2xl overflow-hidden' : 'overflow-hidden'
      }`}
    >
      {/* Signature Midnight Navy Header */}
      <div className="ve-print-block bg-[#101B2D] px-5 py-4 text-white">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {restaurant.logoUrl && (
              <img
                src={restaurant.logoUrl}
                alt={restaurant.name}
                className="h-11 w-11 rounded-xl border border-white/15 bg-white object-cover"
              />
            )}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#D9AD63]">
                VendorEase Signature Bill
              </p>
              <h3 className="font-display text-base font-bold tracking-tight text-white sm:text-lg">
                {restaurant.name}
              </h3>
              <p className="text-xs text-[#A9B7CC]">
                {[restaurant.address, restaurant.phone].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="text-right">
              <p className="font-mono text-xs font-bold text-[#D9AD63]">
                {billNo}
              </p>
              <p className="text-[11px] text-[#A9B7CC]">
                Stage {stage.stageNumber} of 3
              </p>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close bill view"
                className="ve-no-print ml-1 flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Receipt Stage Banner */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2">
          <div className="flex items-center gap-2">
            {stage.stageNumber >= 2 ? (
              <CheckCircle2 className="h-4 w-4 text-[#0E9F8A]" />
            ) : (
              <Receipt className="h-4 w-4 text-[#D9AD63]" />
            )}
            <div>
              <p className="text-xs font-semibold text-white">{stage.title}</p>
              <p className="text-[11px] text-[#CBD5E1]">{stage.subtitle}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${payMeta.tone}`}
            >
              {payMeta.label}
            </span>
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${kitMeta.tone}`}
            >
              {kitMeta.label}
            </span>
          </div>
        </div>
      </div>

      {/* Prominent Unique Hindi Punchline Strip */}
      <PermanentBillPunchlineStrip text={punchlineText} />

      {/* Bill Metadata Grid */}
      <div className="ve-print-block grid gap-3 border-b border-[#E3E8F0] bg-[#F7F8FA] px-5 py-3.5 text-xs sm:grid-cols-2">
        <div className="space-y-1">
          <p className="text-[#738094]">
            Order Number:{' '}
            <span className="font-mono font-semibold text-[#182435]">
              {order.orderNumber}
            </span>
          </p>
          <p className="text-[#738094]">
            Customer:{' '}
            <span className="font-semibold text-[#182435]">
              {order.customerName}
            </span>{' '}
            {order.customerPhone ? `(${order.customerPhone})` : ''}
          </p>
          <p className="text-[#738094]">
            Customer ID:{' '}
            <span className="font-mono text-[11px] text-[#182435]">
              {order.customerUid.slice(0, 12)}
            </span>
          </p>
        </div>

        <div className="space-y-1 sm:text-right">
          <p className="text-[#738094]">
            Service:{' '}
            <span className="font-semibold text-[#182435]">
              {order.orderType === 'dine_in'
                ? `Table ${order.tableNumber || '—'}${
                    order.seatLabels && order.seatLabels.length > 0
                      ? ` (${order.seatLabels.join(', ')})`
                      : ''
                  }`
                : 'Takeaway'}
            </span>
          </p>
          <p className="text-[#738094]">
            Date &amp; Time:{' '}
            <span className="font-medium text-[#182435]">
              {formatBillTimestamp(order.createdAt)}
            </span>
          </p>
          {order.upiReferenceInput && (
            <p className="text-[#738094]">
              UPI Ref:{' '}
              <span className="font-mono font-semibold text-[#182435]">
                {order.upiReferenceInput}
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Itemized Table */}
      <div className="px-5 py-4">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E3E8F0] text-[11px] font-semibold uppercase tracking-wide text-[#738094]">
                <th className="pb-2">Item</th>
                <th className="pb-2 text-right">Qty</th>
                <th className="pb-2 text-right">Price</th>
                <th className="pb-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {order.items.map((item, idx) => (
                <tr key={`${item.menuItemId}-${item.variantId ?? idx}`}>
                  <td className="py-2.5 pr-3">
                    <p className="font-semibold text-[#182435]">
                      {item.name}
                      {item.variantLabel ? (
                        <span className="ml-1.5 rounded bg-[#EEF2F7] px-1.5 py-0.5 text-[10px] font-semibold text-[#17263D]">
                          {item.variantLabel}
                        </span>
                      ) : null}
                    </p>
                    {item.toppingNames && item.toppingNames.length > 0 && (
                      <p className="mt-0.5 text-[11px] text-[#0E9F8A]">
                        + Toppings: {item.toppingNames.join(', ')}
                      </p>
                    )}
                    {item.notes && (
                      <p className="mt-0.5 text-[11px] italic text-[#738094]">
                        Note: {item.notes}
                      </p>
                    )}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-[#182435]">
                    {item.quantity}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-[#738094]">
                    ₹{item.price}
                  </td>
                  <td className="py-2.5 text-right font-mono font-semibold tabular-nums text-[#182435]">
                    ₹{item.price * item.quantity}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals Breakdown */}
        <div className="ve-print-block mt-4 space-y-2 rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] p-4 text-xs">
          {order.discountAmount && order.discountAmount > 0 ? (
            <div className="flex items-center justify-between font-medium text-[#0E9F8A]">
              <span className="flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5" />
                {order.discountLabel || 'Discount Applied'}
              </span>
              <span className="font-mono tabular-nums">
                -₹{order.discountAmount} saved
              </span>
            </div>
          ) : null}
          <div className="flex justify-between text-[#738094]">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums text-[#182435]">
              ₹{order.subtotal}
            </span>
          </div>
          <div className="flex justify-between text-[#738094]">
            <span>Taxes (GST {restaurant.gstPercent}%)</span>
            <span className="font-mono tabular-nums text-[#182435]">
              ₹{order.taxAmount}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-[#101B2D] px-3.5 py-2.5 text-sm font-bold text-white">
            <span>TOTAL AMOUNT</span>
            <span className="font-mono text-base tabular-nums text-[#D9AD63]">
              ₹{order.totalAmount}
            </span>
          </div>
          <div className="flex justify-between pt-1 text-[11px] text-[#738094]">
            <span>Verified Paid</span>
            <span className="font-mono font-semibold tabular-nums text-[#0E9F8A]">
              ₹{order.verifiedPaidAmount}
            </span>
          </div>
          <div className="flex justify-between text-[11px] text-[#738094]">
            <span>Outstanding Balance</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                order.outstandingAmount > 0 ? 'text-orange-700' : 'text-[#0E9F8A]'
              }`}
            >
              ₹{order.outstandingAmount}
            </span>
          </div>
        </div>

        {/* Print & Download Actions */}
        <div className="ve-no-print mt-4 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#182435] hover:bg-[#F5F7FA]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Bill
          </button>
          <button
            type="button"
            disabled={pdfBusy}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E9F8A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0A8270] disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {pdfBusy ? 'Generating PDF…' : 'Download PDF'}
          </button>
        </div>
      </div>

      {/* Permanent Hindi Brand Footer */}
      <PermanentBillFooter merchantUpiId={restaurant.merchantUpiId} />
    </div>
  );

  if (!isModal) {
    return cardContent;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl">
        {cardContent}
      </div>
    </div>
  );
}

interface SessionBillInvoiceCardProps {
  session: DiningSession;
  orders: Order[];
  restaurant: RestaurantProfile;
  title?: string;
  onClose?: () => void;
}

export function SessionBillInvoiceCard({
  session,
  orders,
  restaurant,
  title = 'Consolidated Table Bill',
  onClose,
}: SessionBillInvoiceCardProps) {
  const [pdfBusy, setPdfBusy] = useState(false);
  const sessionBillNo = resolveSessionBillNumber(session);
  const totals = getDefaultSessionTotals(session);
  const billMeta = SESSION_BILL_STATUS_META[totals.billPaymentStatus];
  const orderMap = new Map(orders.map((o) => [o.id, o]));
  const punchlineText = resolveBillPunchline(session, sessionBillNo);

  const activeSummaries = session.orderSummaries.filter(
    (s) => s.paymentStatus !== 'rejected'
  );

  const uniqueSeatLabels = Array.from(
    new Set(activeSummaries.flatMap((s) => s.seatLabels ?? []))
  );

  let derivedSubtotal = 0;
  let derivedDiscount = 0;
  let derivedTax = 0;
  for (const sumEntry of activeSummaries) {
    const matched = orderMap.get(sumEntry.orderId);
    derivedSubtotal += matched?.subtotal ?? sumEntry.subtotal ?? 0;
    derivedDiscount += matched?.discountAmount ?? sumEntry.discountAmount ?? 0;
    derivedTax += matched?.taxAmount ?? sumEntry.taxAmount ?? 0;
  }

  const displaySubtotal =
    typeof session.subtotal === 'number' && session.subtotal > 0
      ? session.subtotal
      : derivedSubtotal;
  const displayDiscount =
    typeof session.discountAmount === 'number' && session.discountAmount > 0
      ? session.discountAmount
      : derivedDiscount;
  const displayTax =
    typeof session.taxAmount === 'number' && session.taxAmount >= 0
      ? session.taxAmount
      : derivedTax;

  const handleDownloadPdf = async () => {
    if (pdfBusy) return;
    setPdfBusy(true);
    try {
      await downloadSessionBillPdf(session, orders, restaurant);
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="ve-printable-bill overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-sm">
      {/* Restaurant Invoice Header */}
      <div className="ve-print-block bg-[#101B2D] px-5 py-4 text-white">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {restaurant.logoUrl && (
              <img
                src={restaurant.logoUrl}
                alt={restaurant.name}
                className="h-11 w-11 rounded-xl border border-white/15 bg-white object-cover"
              />
            )}
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D9AD63]">
                {title} · VendorEase Signature Bill
              </p>
              <h3 className="font-display text-lg font-bold tracking-tight text-white">
                {restaurant.name}
              </h3>
              <p className="text-xs text-[#A9B7CC]">
                {[restaurant.address, restaurant.phone].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="text-right">
              <p className="font-mono text-xs font-bold text-[#D9AD63]">
                {sessionBillNo}
              </p>
              <span
                className={`mt-1 inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${billMeta.tone}`}
              >
                Bill: {billMeta.label}
              </span>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close consolidated bill"
                className="ve-no-print flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Prominent Unique Hindi Punchline Strip */}
      <PermanentBillPunchlineStrip text={punchlineText} />

      {/* Invoice Metadata Grid */}
      <div className="ve-print-block grid gap-3 border-b border-[#E3E8F0] bg-[#F7F8FA] px-5 py-3.5 text-xs sm:grid-cols-2">
        <div className="space-y-1">
          <p className="text-[#738094]">
            Bill No:{' '}
            <span className="font-mono font-semibold text-[#182435]">
              {sessionBillNo}
            </span>
          </p>
          <p className="text-[#738094]">
            Table &amp; Seats:{' '}
            <span className="font-semibold text-[#182435]">
              Table {session.tableNumber}
              {uniqueSeatLabels.length > 0 ? ` (${uniqueSeatLabels.join(', ')})` : ''}
            </span>
          </p>
          <p className="text-[#738094]">
            Orders:{' '}
            <span className="font-mono font-medium text-[#182435]">
              {activeSummaries.map((s) => s.orderNumber).join(', ') || '—'}
            </span>
          </p>
        </div>

        <div className="space-y-1 sm:text-right">
          <p className="text-[#738094]">
            Session Opened:{' '}
            <span className="font-medium text-[#182435]">
              {formatBillTimestamp(session.createdAt)}
            </span>
          </p>
          <p className="text-[#738094]">
            Session Status:{' '}
            <span className="font-semibold text-[#182435]">
              {session.status === 'active' ? 'Active Table Session' : 'Closed'} ·{' '}
              {totals.verifiedOrderCount}/{totals.orderCount} paid
            </span>
          </p>
          <p className="text-[#738094]">
            Last Updated:{' '}
            <span className="font-medium text-[#182435]">
              {formatBillTimestamp(session.updatedAt)}
            </span>
          </p>
        </div>
      </div>

      {/* Itemized Chronological History Ledger */}
      <div className="space-y-4 p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E3E8F0] text-[11px] font-semibold uppercase tracking-wide text-[#738094]">
                <th className="pb-2">Item &amp; Added By</th>
                <th className="pb-2 text-right">Qty</th>
                <th className="pb-2 text-right">Price</th>
                <th className="pb-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {activeSummaries.flatMap((summary) => {
                const matchedOrder = orderMap.get(summary.orderId);
                const items = matchedOrder?.items ?? summary.items ?? [];
                const addedAt = matchedOrder?.createdAt ?? summary.createdAt;
                const pMeta = PAYMENT_STATUS_META[matchedOrder?.paymentStatus ?? summary.paymentStatus];
                const kMeta = KITCHEN_STATUS_META[matchedOrder?.kitchenStatus ?? summary.kitchenStatus];

                if (items.length === 0) {
                  return [
                    <tr key={`${summary.orderId}-summary`}>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-[#182435]">
                          Order {summary.orderNumber} · {summary.payerLabel}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#738094]">
                          {pMeta.label} · {kMeta.label}
                        </p>
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums">1</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#738094]">
                        ₹{summary.totalAmount}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold tabular-nums text-[#182435]">
                        ₹{summary.totalAmount}
                      </td>
                    </tr>,
                  ];
                }

                return items.map((item, idx) => (
                  <tr key={`${summary.orderId}-${item.menuItemId}-${idx}`}>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-[#182435]">
                        {item.name}
                        {item.variantLabel ? (
                          <span className="ml-1.5 rounded bg-[#EEF2F7] px-1.5 py-0.5 text-[10px] font-semibold text-[#17263D]">
                            {item.variantLabel}
                          </span>
                        ) : null}
                      </p>
                      {item.toppingNames && item.toppingNames.length > 0 && (
                        <p className="mt-0.5 text-[11px] text-[#0E9F8A]">
                          + {item.toppingNames.join(', ')}
                        </p>
                      )}
                      {item.notes && (
                        <p className="mt-0.5 text-[11px] italic text-[#738094]">
                          Note: {item.notes}
                        </p>
                      )}
                      <p className="mt-0.5 text-[11px] text-[#738094]">
                        <span className="font-mono font-semibold text-[#17263D]">
                          {summary.orderNumber}
                        </span>{' '}
                        · {summary.payerLabel} · {formatBillTimestamp(addedAt)}
                      </p>
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-[#182435]">
                      {item.quantity}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-[#738094]">
                      ₹{item.price}
                    </td>
                    <td className="py-2.5 text-right font-mono font-semibold tabular-nums text-[#182435]">
                      ₹{item.price * item.quantity}
                    </td>
                  </tr>
                ));
              })}
            </tbody>
          </table>
        </div>

        {/* Order-wise Payment & Kitchen Status Ledger */}
        {activeSummaries.length > 0 && (
          <div className="ve-print-block space-y-2 rounded-xl border border-[#E3E8F0] bg-[#F7F8FA] p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#738094]">
              <Users className="h-3.5 w-3.5 text-[#0E9F8A]" aria-hidden="true" />
              Order &amp; Guest Payment Breakdown ({activeSummaries.length})
            </div>
            <div className="divide-y divide-[#E3E8F0] rounded-lg border border-[#E3E8F0] bg-white">
              {activeSummaries.map((sumEntry) => {
                const liveOrd = orderMap.get(sumEntry.orderId);
                const effPay = liveOrd?.paymentStatus ?? sumEntry.paymentStatus;
                const effKit = liveOrd?.kitchenStatus ?? sumEntry.kitchenStatus;
                const effPaid = liveOrd?.verifiedPaidAmount ?? sumEntry.verifiedPaidAmount;
                const pMeta = PAYMENT_STATUS_META[effPay];
                const kMeta = KITCHEN_STATUS_META[effKit];
                return (
                  <div
                    key={sumEntry.orderId}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#182435]">
                        <span className="font-mono font-bold">{sumEntry.orderNumber}</span> ·{' '}
                        {sumEntry.payerLabel}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${pMeta.tone}`}>
                          {pMeta.label}
                        </span>
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${kMeta.tone}`}>
                          {kMeta.label}
                        </span>
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="font-bold text-[#101B2D]">₹{sumEntry.totalAmount}</p>
                      <p className="text-[11px] text-[#0E9F8A]">Paid: ₹{effPaid}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Consolidated Financial Totals */}
        <div className="ve-print-block space-y-2 rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] p-4 text-xs">
          {displayDiscount > 0 && (
            <div className="flex items-center justify-between font-medium text-[#0E9F8A]">
              <span className="inline-flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Total Menu Offer Savings
              </span>
              <span className="font-mono tabular-nums">-₹{displayDiscount} saved</span>
            </div>
          )}
          {displaySubtotal > 0 && (
            <>
              <div className="flex justify-between text-[#738094]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums text-[#182435]">
                  ₹{displaySubtotal}
                </span>
              </div>
              <div className="flex justify-between text-[#738094]">
                <span>Taxes (GST {restaurant.gstPercent}%)</span>
                <span className="font-mono tabular-nums text-[#182435]">
                  ₹{displayTax}
                </span>
              </div>
            </>
          )}
          <div className="flex items-center justify-between rounded-lg bg-[#101B2D] px-3.5 py-2.5 text-sm font-bold text-white">
            <span>TOTAL AMOUNT</span>
            <span className="font-mono text-base tabular-nums text-[#D9AD63]">
              ₹{totals.consolidatedTotal}
            </span>
          </div>
          <div className="flex justify-between pt-1 text-[#0E9F8A]">
            <span>Total Verified Paid</span>
            <span className="font-mono font-semibold tabular-nums">
              ₹{totals.verifiedPaidTotal}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#738094]">Remaining Balance Due</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                totals.outstandingTotal > 0 ? 'text-orange-700' : 'text-[#0E9F8A]'
              }`}
            >
              ₹{totals.outstandingTotal}
            </span>
          </div>
        </div>

        {/* Print & PDF Controls */}
        <div className="ve-no-print flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#182435] hover:bg-[#F5F7FA]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Bill
          </button>
          <button
            type="button"
            disabled={pdfBusy}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A8270] disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {pdfBusy ? 'Generating PDF…' : 'Download PDF'}
          </button>
        </div>
      </div>

      {/* Permanent Hindi Brand Footer */}
      <PermanentBillFooter merchantUpiId={restaurant.merchantUpiId} />
    </div>
  );
}

interface SessionBillModalProps {
  session: DiningSession;
  orders: Order[];
  restaurant: RestaurantProfile;
  onClose: () => void;
}

export function SessionBillReceiptModal({
  session,
  orders,
  restaurant,
  onClose,
}: SessionBillModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl shadow-xl">
        <SessionBillInvoiceCard
          session={session}
          orders={orders}
          restaurant={restaurant}
          onClose={onClose}
        />
      </div>
    </div>
  );
}
