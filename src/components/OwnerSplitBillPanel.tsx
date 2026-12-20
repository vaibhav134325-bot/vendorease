import React, { useState } from 'react';
import {
  CheckCircle2,
  ChefHat,
  History,
  Lock,
  Printer,
  RotateCcw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useSplitBill } from '../hooks/useSplitBill';
import { SPLIT_PAYMENT_STATUS_META } from '../lib/splitBillEngine';
import {
  RestaurantProfile,
  SplitBillParticipantRecord,
  SplitBillSessionRecord,
} from '../types/vendorease';

function formatINR(value: number): string {
  return `₹${(Math.round(value * 100) / 100).toLocaleString('en-IN', {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatTs(ts: number | null): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface OwnerSplitBillPanelProps {
  restaurant: RestaurantProfile;
  actorUid: string | null;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function OwnerSplitBillPanel({
  restaurant,
  actorUid,
  onToast,
}: OwnerSplitBillPanelProps) {
  const {
    sessions,
    participants,
    auditLogs,
    verifyParticipantPayment,
    approveParticipantForKitchen,
    rejectOrRefundParticipantPayment,
  } = useSplitBill({
    restaurantId: restaurant.id,
    actorUid,
    actorRole: 'owner',
    isOwner: true,
    isKitchen: false,
  });

  const [creditInputs, setCreditInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionModal, setActionModal] = useState<{
    session: SplitBillSessionRecord;
    participant: SplitBillParticipantRecord;
    mode: 'reject' | 'refund';
  } | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [receiptSession, setReceiptSession] = useState<SplitBillSessionRecord | null>(null);

  const handleVerify = async (sess: SplitBillSessionRecord, p: SplitBillParticipantRecord) => {
    const raw = creditInputs[p.id];
    const amt = raw ? parseFloat(raw) : p.submittedAmount || p.remainingBalance;
    setBusyId(p.id);
    try {
      await verifyParticipantPayment({
        splitBillId: sess.id,
        participantId: p.participantId,
        verifiedAmount: amt,
      });
      onToast(`Verified ${formatINR(amt)} for ${p.displayName}.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Verification failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveKitchen = async (sess: SplitBillSessionRecord, p: SplitBillParticipantRecord) => {
    setBusyId(p.id);
    try {
      await approveParticipantForKitchen(sess.id, p.participantId);
      onToast(`Approved ${p.displayName}'s order immediately for Kitchen KOT.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Approval blocked.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectOrRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal || !reasonText.trim()) return;
    setBusyId(actionModal.participant.id);
    try {
      await rejectOrRefundParticipantPayment({
        splitBillId: actionModal.session.id,
        participantId: actionModal.participant.participantId,
        mode: actionModal.mode,
        reason: reasonText.trim(),
      });
      onToast(
        `${actionModal.mode === 'reject' ? 'Rejected payment' : 'Refund recorded'} for ${actionModal.participant.displayName}.`,
        'info'
      );
      setActionModal(null);
      setReasonText('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {sessions.length === 0 ? (
        <div className="rounded-xl border border-[#E3E8F0] bg-white p-8 text-center">
          <p className="text-sm font-semibold text-[#182435]">No active split bills yet</p>
          <p className="mt-1 text-xs text-[#738094]">
            When diners click <strong>Split Bill</strong> from their Table Bill screen, every participant share, UTR check, and kitchen release appears here live.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {sessions.map((sess) => {
            const parts = participants.filter((p) => p.splitBillId === sess.id);
            const blockedShared = sess.sharedItemsSummary.filter(
              (sh) => sh.assignments.length > 1 && !sh.isFullyPaidAndVerified
            );

            return (
              <div key={sess.id} className="rounded-2xl border border-[#E3E8F0] bg-white overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E3E8F0] bg-[#F5F7FA] px-5 py-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-[#101B2D] px-2 py-0.5 font-mono text-xs font-bold text-white">
                        Table {sess.tableNumber}
                      </span>
                      <span className="font-mono text-sm font-bold text-[#182435]">
                        {sess.billNumber}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                          sess.overallStatus === 'paid'
                            ? 'border-[#0E9F8A]/40 bg-[#DDF5EF] text-[#086E5F]'
                            : sess.overallStatus === 'partially_paid'
                            ? 'border-[#D9AD63]/50 bg-[#FBF5E8] text-[#8A6118]'
                            : 'border-[#DCE3EC] bg-white text-[#5B677B]'
                        }`}
                      >
                        {sess.overallStatus.replace('_', ' ')}
                      </span>
                      <span className="text-[11px] capitalize text-[#738094]">
                        {sess.method.replace('_', ' ')} · Session {sess.sessionId.slice(-8)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right font-mono tabular-nums text-xs">
                      <p className="font-bold text-[#182435]">{formatINR(sess.grandTotal)}</p>
                      <p className="text-[11px] text-[#086E5F]">
                        Verified {formatINR(sess.totalVerifiedPayment)} · Pending {formatINR(sess.pendingPayment)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReceiptSession(sess)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3EC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#182435] hover:bg-[#EEF2F7]"
                    >
                      <Printer className="h-3.5 w-3.5 text-[#0E9F8A]" aria-hidden="true" />
                      {sess.finalReceiptIssued ? 'Final Receipt' : 'Consolidated Bill'}
                    </button>
                  </div>
                </div>

                {blockedShared.length > 0 && (
                  <div className="flex items-center gap-2 border-b border-[#F5E4BE] bg-[#FBF5E8] px-5 py-2 text-[11px] text-[#8A6118]">
                    <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      <strong>Shared dish hold:</strong>{' '}
                      {blockedShared.map((s) => s.itemName).join(', ')} locked until 100% paid &amp; verified from all co-payers.
                    </span>
                  </div>
                )}

                <div className="divide-y divide-[#F0F3F7]">
                  {parts.map((p) => {
                    const meta = SPLIT_PAYMENT_STATUS_META[p.paymentStatus];
                    const canApprove =
                      p.paymentStatus === 'verified' && p.kitchenEligible && !p.kitchenApproved;
                    return (
                      <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#182435]">{p.displayName}</span>
                            <span className="text-[11px] text-[#738094]">{p.seatLabel}</span>
                            <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${meta.tone}`}>
                              {meta.label}
                            </span>
                            {p.kitchenApproved ? (
                              <span className="inline-flex items-center gap-1 rounded bg-[#DDF5EF] px-2 py-0.5 text-[10px] font-bold text-[#086E5F]">
                                <CheckCircle2 className="h-3 w-3" /> Kitchen Approved
                              </span>
                            ) : p.paymentStatus === 'verified' && !p.kitchenEligible ? (
                              <span className="inline-flex items-center gap-1 rounded bg-[#FBF5E8] px-2 py-0.5 text-[10px] font-semibold text-[#8A6118]">
                                <Lock className="h-3 w-3" /> Shared Dish Pending
                              </span>
                            ) : null}
                          </div>
                          <p className="font-mono text-[11px] text-[#738094] tabular-nums">
                            Allocated {formatINR(p.allocatedAmount)} · Paid {formatINR(p.paidAmount)} · Due{' '}
                            {formatINR(p.remainingBalance)}
                            {p.paymentReference ? ` · UTR: ${p.paymentReference}` : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {p.remainingBalance > 0 && (
                            <>
                              <input
                                type="number"
                                step="0.01"
                                min="1"
                                max={p.remainingBalance}
                                value={creditInputs[p.id] ?? String(p.submittedAmount || p.remainingBalance)}
                                onChange={(e) =>
                                  setCreditInputs((prev) => ({ ...prev, [p.id]: e.target.value }))
                                }
                                aria-label={`Verified bank amount for ${p.displayName}`}
                                className="h-8 w-24 rounded-lg border border-[#DCE3EC] px-2 font-mono text-xs"
                              />
                              <button
                                type="button"
                                disabled={busyId === p.id}
                                onClick={() => void handleVerify(sess, p)}
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#0E9F8A] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#0A8270] disabled:opacity-60"
                              >
                                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                Verify Credit
                              </button>
                            </>
                          )}

                          {canApprove && (
                            <button
                              type="button"
                              disabled={busyId === p.id}
                              onClick={() => void handleApproveKitchen(sess, p)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#101B2D] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#17263D] disabled:opacity-60"
                            >
                              <ChefHat className="h-3.5 w-3.5 text-[#0E9F8A]" aria-hidden="true" />
                              Approve to Kitchen
                            </button>
                          )}

                          {p.remainingBalance > 0 && p.paymentReference && (
                            <button
                              type="button"
                              onClick={() => {
                                setActionModal({ session: sess, participant: p, mode: 'reject' });
                                setReasonText('');
                              }}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#FECACA] px-2.5 py-1 text-[11px] font-semibold text-[#991B1B]"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          )}

                          {p.paidAmount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setActionModal({ session: sess, participant: p, mode: 'refund' });
                                setReasonText('');
                              }}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#CBD5E1] px-2.5 py-1 text-[11px] font-semibold text-[#475569]"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Refund
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Immutable Split Bill Audit Log */}
      <div className="rounded-xl border border-[#E3E8F0] bg-white overflow-hidden">
        <div className="flex items-center gap-2 border-b border-[#E3E8F0] bg-[#F5F7FA] px-4 py-2.5">
          <History className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
          <h3 className="text-xs font-bold text-[#182435]">Split Bill Audit Log ({auditLogs.length})</h3>
        </div>
        {auditLogs.length === 0 ? (
          <p className="p-4 text-xs text-[#738094]">No split bill audit entries yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E3E8F0] bg-[#F8FAFC] text-[11px] text-[#738094]">
                  <th className="px-4 py-2">Time</th>
                  <th className="px-4 py-2">Action</th>
                  <th className="px-4 py-2">Actor</th>
                  <th className="px-4 py-2 text-right">Amount</th>
                  <th className="px-4 py-2">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F3F7]">
                {auditLogs.slice(0, 40).map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2 font-mono text-[#738094] whitespace-nowrap">{formatTs(log.createdAt)}</td>
                    <td className="px-4 py-2 font-semibold capitalize">{log.action.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-2 capitalize text-[#5B677B]">{log.actorRole}</td>
                    <td className="px-4 py-2 text-right font-mono font-bold tabular-nums">{formatINR(log.amount)}</td>
                    <td className="px-4 py-2 text-[#5B677B]">{log.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Reject / Refund Reason Modal */}
      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4">
          <form
            onSubmit={handleRejectOrRefund}
            className="w-full max-w-md rounded-2xl border border-[#E3E8F0] bg-white p-5 shadow-xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#182435]">
                {actionModal.mode === 'reject' ? 'Reject Payment Claim' : 'Record Refund'} ·{' '}
                {actionModal.participant.displayName}
              </h3>
              <button type="button" onClick={() => setActionModal(null)}>
                <X className="h-4 w-4 text-[#5B677B]" />
              </button>
            </div>
            <label className="block text-xs">
              <span className="font-semibold text-[#182435]">Mandatory Audit Reason *</span>
              <textarea
                required
                rows={3}
                value={reasonText}
                onChange={(e) => setReasonText(e.target.value)}
                placeholder="e.g. UTR not found in merchant bank statement"
                className="mt-1 w-full rounded-lg border border-[#DCE3EC] p-2.5 focus:border-[#0E9F8A] focus:outline-none"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="rounded-lg border border-[#DCE3EC] px-3 py-1.5 text-xs font-semibold text-[#5B677B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#991B1B] px-4 py-1.5 text-xs font-semibold text-white"
              >
                Confirm {actionModal.mode === 'reject' ? 'Rejection' : 'Refund'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Consolidated / Final Receipt Modal */}
      {receiptSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E3E8F0] bg-white p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-start justify-between border-b border-[#E3E8F0] pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#101B2D]">{restaurant.name}</h3>
                <p className="font-mono text-[11px] text-[#738094]">
                  {receiptSession.finalReceiptIssued ? 'FINAL CONSOLIDATED RECEIPT' : 'CONSOLIDATED TABLE BILL'} ·{' '}
                  {receiptSession.billNumber}
                </p>
              </div>
              <button type="button" onClick={() => setReceiptSession(null)}>
                <X className="h-4 w-4 text-[#5B677B]" />
              </button>
            </div>

            <div className="divide-y divide-[#F0F3F7]">
              {participants
                .filter((p) => p.splitBillId === receiptSession.id)
                .map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-2">
                    <div>
                      <p className="font-semibold text-[#182435]">{p.displayName}</p>
                      <p className="text-[10px] text-[#738094]">
                        {SPLIT_PAYMENT_STATUS_META[p.paymentStatus].label}
                        {p.paymentReference ? ` · ${p.paymentReference}` : ''}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="font-bold text-[#182435]">{formatINR(p.allocatedAmount)}</p>
                      <p className="text-[10px] text-[#086E5F]">Paid {formatINR(p.paidAmount)}</p>
                    </div>
                  </div>
                ))}
            </div>

            <div className="space-y-1 border-t border-[#E3E8F0] pt-3 font-mono tabular-nums">
              <div className="flex justify-between"><span>Food Subtotal</span><span>{formatINR(receiptSession.foodSubtotal)}</span></div>
              <div className="flex justify-between"><span>GST</span><span>{formatINR(receiptSession.taxAmount)}</span></div>
              <div className="flex justify-between text-sm font-bold text-[#101B2D]"><span>Grand Total</span><span>{formatINR(receiptSession.grandTotal)}</span></div>
              <div className="flex justify-between font-bold text-[#086E5F]"><span>Verified Paid</span><span>{formatINR(receiptSession.totalVerifiedPayment)}</span></div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#101B2D] px-4 py-2 font-semibold text-white"
              >
                <Printer className="h-3.5 w-3.5 text-[#0E9F8A]" />
                Print Receipt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
