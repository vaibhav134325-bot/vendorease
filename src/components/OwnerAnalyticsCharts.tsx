import { useMemo, useState } from 'react';
import { BarChart3, PieChart, TrendingUp } from 'lucide-react';
import { formatINR } from '../context/VendorEaseContext';
import { Order } from '../types/vendorease';

interface OwnerAnalyticsChartsProps {
  orders: Order[];
}

export function OwnerAnalyticsCharts({ orders }: OwnerAnalyticsChartsProps) {
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);

  const dailySeries = useMemo(() => {
    const days: {
      key: string;
      label: string;
      shortDate: string;
      verifiedRevenue: number;
      pendingRevenue: number;
      orderCount: number;
    }[] = [];

    const now = new Date();
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - offset);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      days.push({
        key,
        label:
          offset === 0
            ? 'Today'
            : d.toLocaleDateString('en-IN', { weekday: 'short' }),
        shortDate: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        verifiedRevenue: 0,
        pendingRevenue: 0,
        orderCount: 0,
      });
    }

    const byKey = new Map(days.map((d) => [d.key, d]));
    for (const order of orders) {
      if (order.paymentStatus === 'rejected') continue;
      const od = new Date(order.createdAt);
      const key = `${od.getFullYear()}-${String(od.getMonth() + 1).padStart(2, '0')}-${String(
        od.getDate()
      ).padStart(2, '0')}`;
      const bucket = byKey.get(key);
      if (!bucket) continue;
      bucket.orderCount += 1;
      bucket.verifiedRevenue += Math.max(0, order.verifiedPaidAmount);
      bucket.pendingRevenue += Math.max(0, order.outstandingAmount);
    }

    const maxValue = Math.max(
      1,
      ...days.map((d) => d.verifiedRevenue + d.pendingRevenue)
    );

    const total7DayVerified = days.reduce((s, d) => s + d.verifiedRevenue, 0);
    const total7DayOrders = days.reduce((s, d) => s + d.orderCount, 0);

    return { days, maxValue, total7DayVerified, total7DayOrders };
  }, [orders]);

  const pipelineBreakdown = useMemo(() => {
    let verifiedCount = 0;
    let awaitingApprovalCount = 0;
    let pendingPayCount = 0;
    let rejectedCount = 0;

    let verifiedAmt = 0;
    let awaitingAmt = 0;
    let outstandingAmt = 0;

    for (const o of orders) {
      if (o.paymentStatus === 'rejected') {
        rejectedCount += 1;
      } else if (o.paymentStatus === 'verified') {
        verifiedCount += 1;
        verifiedAmt += o.verifiedPaidAmount;
      } else if (o.paymentStatus === 'paid_awaiting_approval') {
        awaitingApprovalCount += 1;
        awaitingAmt += o.verifiedPaidAmount;
      } else {
        pendingPayCount += 1;
        verifiedAmt += o.verifiedPaidAmount;
        outstandingAmt += o.outstandingAmount;
      }
    }

    const nonRejectedTotal = Math.max(1, orders.length - rejectedCount);
    const topDishesMap = new Map<string, { name: string; qty: number; rev: number }>();
    for (const o of orders) {
      if (o.paymentStatus === 'rejected') continue;
      for (const item of o.items) {
        const cur = topDishesMap.get(item.name) ?? {
          name: item.name,
          qty: 0,
          rev: 0,
        };
        cur.qty += item.quantity;
        cur.rev += item.price * item.quantity;
        topDishesMap.set(item.name, cur);
      }
    }
    const topDishes = Array.from(topDishesMap.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 4);

    return {
      verifiedCount,
      awaitingApprovalCount,
      pendingPayCount,
      rejectedCount,
      verifiedAmt,
      awaitingAmt,
      outstandingAmt,
      nonRejectedTotal,
      topDishes,
    };
  }, [orders]);

  const activeDay =
    hoveredDayIndex !== null ? dailySeries.days[hoveredDayIndex] : null;

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* 7-Day Real Firestore Revenue & Orders Trend */}
      <section className="ve-card rounded-2xl p-5 sm:p-6 xl:col-span-7">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F0F3F7] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-[#182435]">
                7-Day Verified Revenue &amp; Order Flow
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#738094]">
              Computed live from Firestore orders placed over the last 7 days
            </p>
          </div>
          <div className="text-right font-mono tabular-nums">
            <p className="text-base font-bold text-[#182435]">
              {formatINR(dailySeries.total7DayVerified)}
            </p>
            <p className="text-[11px] text-[#738094]">
              {dailySeries.total7DayOrders} order
              {dailySeries.total7DayOrders === 1 ? '' : 's'} in window
            </p>
          </div>
        </div>

        {dailySeries.total7DayOrders === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5F7FA] text-[#738094]">
              <BarChart3 className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#182435]">
              No order activity in the last 7 days
            </p>
            <p className="mt-1 max-w-sm text-xs text-[#738094]">
              Verified bank receipts and pending customer bills will plot here automatically as orders arrive.
            </p>
          </div>
        ) : (
          <div className="mt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-4 text-[#738094]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#0E9F8A]" />
                  Verified Paid
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#D9AD63]" />
                  Pending / Unverified
                </span>
              </div>
              {activeDay && (
                <span className="font-mono text-xs font-medium text-[#182435] tabular-nums">
                  {activeDay.shortDate}: {formatINR(activeDay.verifiedRevenue)} verified ·{' '}
                  {activeDay.orderCount} order{activeDay.orderCount === 1 ? '' : 's'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-7 gap-2 sm:gap-3 pt-2">
              {dailySeries.days.map((day, idx) => {
                const total = day.verifiedRevenue + day.pendingRevenue;
                const totalPct = Math.round((total / dailySeries.maxValue) * 100);
                const verifiedPct =
                  total > 0 ? Math.round((day.verifiedRevenue / total) * 100) : 0;
                const pendingPct = total > 0 ? 100 - verifiedPct : 0;

                return (
                  <button
                    key={day.key}
                    type="button"
                    onMouseEnter={() => setHoveredDayIndex(idx)}
                    onMouseLeave={() => setHoveredDayIndex(null)}
                    onFocus={() => setHoveredDayIndex(idx)}
                    onBlur={() => setHoveredDayIndex(null)}
                    className="group flex flex-col items-center gap-2 rounded-lg p-1.5 text-center hover:bg-[#F5F7FA] focus-visible:outline-2 focus-visible:outline-[#0E9F8A] transition-colors"
                  >
                    <span className="font-mono text-[10px] font-medium text-[#738094] tabular-nums">
                      {day.orderCount > 0 ? `${day.orderCount}` : '0'}
                    </span>
                    <div className="flex h-32 w-full max-w-[36px] flex-col justify-end rounded-md bg-[#F5F7FA] overflow-hidden border border-[#EEF2F6]">
                      {total > 0 && (
                        <div
                          className="flex w-full flex-col justify-end transition-all duration-200"
                          style={{ height: `${Math.max(8, totalPct)}%` }}
                        >
                          {pendingPct > 0 && (
                            <div
                              className="w-full bg-[#D9AD63]"
                              style={{ height: `${pendingPct}%` }}
                            />
                          )}
                          {verifiedPct > 0 && (
                            <div
                              className="w-full bg-[#0E9F8A] group-hover:bg-[#0A8270]"
                              style={{ height: `${verifiedPct}%` }}
                            />
                          )}
                        </div>
                      )}
                    </div>
                    <div className="leading-tight">
                      <p className="text-[11px] font-semibold text-[#182435]">
                        {day.label}
                      </p>
                      <p className="text-[10px] text-[#738094]">{day.shortDate}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Payment Verification Mix & Top Ordered Dishes */}
      <section className="ve-card rounded-2xl p-5 sm:p-6 xl:col-span-5 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2 border-b border-[#F0F3F7] pb-4">
            <PieChart className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-[#182435]">
                Payment Breakdown &amp; Popular Items
              </h2>
              <p className="text-xs text-[#738094]">
                Live order pipeline distribution from Firestore
              </p>
            </div>
          </div>

          {orders.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#738094]">
              Order pipeline and top-ordered items will appear once customers place orders.
            </p>
          ) : (
            <div className="mt-4 space-y-5">
              {/* Proportional Stacked Progress Bar */}
              <div>
                <div className="flex h-3 w-full overflow-hidden rounded-md bg-[#F5F7FA]">
                  {pipelineBreakdown.verifiedCount > 0 && (
                    <div
                      className="bg-[#0E9F8A] transition-all"
                      style={{
                        width: `${
                          (pipelineBreakdown.verifiedCount /
                            Math.max(1, orders.length)) *
                          100
                        }%`,
                      }}
                    />
                  )}
                  {pipelineBreakdown.awaitingApprovalCount > 0 && (
                    <div
                      className="bg-[#17263D] transition-all"
                      style={{
                        width: `${
                          (pipelineBreakdown.awaitingApprovalCount /
                            Math.max(1, orders.length)) *
                          100
                        }%`,
                      }}
                    />
                  )}
                  {pipelineBreakdown.pendingPayCount > 0 && (
                    <div
                      className="bg-[#D9AD63] transition-all"
                      style={{
                        width: `${
                          (pipelineBreakdown.pendingPayCount /
                            Math.max(1, orders.length)) *
                          100
                        }%`,
                      }}
                    />
                  )}
                  {pipelineBreakdown.rejectedCount > 0 && (
                    <div
                      className="bg-red-500 transition-all"
                      style={{
                        width: `${
                          (pipelineBreakdown.rejectedCount /
                            Math.max(1, orders.length)) *
                          100
                        }%`,
                      }}
                    />
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                  <div className="flex items-center justify-between rounded-lg border border-[#F0F3F7] bg-[#F5F7FA]/70 px-3 py-2">
                    <span className="flex items-center gap-1.5 text-[#182435]">
                      <span className="h-2 w-2 rounded-xs bg-[#0E9F8A]" />
                      Verified &amp; Kitchen
                    </span>
                    <span className="font-mono font-bold text-[#182435] tabular-nums">
                      {pipelineBreakdown.verifiedCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-[#F0F3F7] bg-[#F5F7FA]/70 px-3 py-2">
                    <span className="flex items-center gap-1.5 text-[#182435]">
                      <span className="h-2 w-2 rounded-xs bg-[#17263D]" />
                      Ready to Approve
                    </span>
                    <span className="font-mono font-bold text-[#182435] tabular-nums">
                      {pipelineBreakdown.awaitingApprovalCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-[#F0F3F7] bg-[#F5F7FA]/70 px-3 py-2">
                    <span className="flex items-center gap-1.5 text-[#182435]">
                      <span className="h-2 w-2 rounded-xs bg-[#D9AD63]" />
                      Unpaid / Partial
                    </span>
                    <span className="font-mono font-bold text-[#182435] tabular-nums">
                      {pipelineBreakdown.pendingPayCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-[#F0F3F7] bg-[#F5F7FA]/70 px-3 py-2">
                    <span className="flex items-center gap-1.5 text-[#182435]">
                      <span className="h-2 w-2 rounded-xs bg-red-500" />
                      Rejected
                    </span>
                    <span className="font-mono font-bold text-[#182435] tabular-nums">
                      {pipelineBreakdown.rejectedCount}
                    </span>
                  </div>
                </div>
              </div>

              {pipelineBreakdown.topDishes.length > 0 && (
                <div className="border-t border-[#F0F3F7] pt-3.5">
                  <p className="text-xs font-semibold text-[#738094]">
                    Most Ordered Dishes (All-Time)
                  </p>
                  <div className="mt-2.5 space-y-2">
                    {pipelineBreakdown.topDishes.map((d) => (
                      <div
                        key={d.name}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="truncate font-medium text-[#182435]">
                          {d.name}
                        </span>
                        <span className="shrink-0 font-mono text-[#738094] tabular-nums">
                          <strong className="text-[#182435]">{d.qty}</strong> sold ·{' '}
                          {formatINR(d.rev)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
