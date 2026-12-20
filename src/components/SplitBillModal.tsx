import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Printer,
  QrCode,
  Receipt,
  ShieldCheck,
  Split,
  Users,
  X,
} from 'lucide-react';
import {
  ItemAssignmentInput,
  SPLIT_PAYMENT_STATUS_META,
  computeConsolidatedGrandTotal,
  computeCustomAmountSplit,
  computeEqualSplitParticipants,
  computeItemWiseSplit,
  extractBillLinesFromOrders,
} from '../lib/splitBillEngine';
import {
  Order,
  RestaurantProfile,
  SplitBillMethod,
  SplitBillParticipantRecord,
  SplitBillSessionRecord,
} from '../types/vendorease';
import { MerchantQrDisplay } from './MerchantQrDisplay';

function formatINR(value: number): string {
  return `₹${(Math.round(value * 100) / 100).toLocaleString('en-IN', {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

interface SplitBillModalProps {
  open: boolean;
  onClose: () => void;
  orders: Order[];
  sessionId: string;
  tableId: string;
  tableNumber: string;
  billNumber: string;
  restaurant: RestaurantProfile;
  splitSession: SplitBillSessionRecord | null;
  splitParticipants: SplitBillParticipantRecord[];
  onSaveAllocation: (payload: {
    sessionId: string;
    tableId: string;
    tableNumber: string;
    billNumber: string;
    orders: Order[];
    method: SplitBillMethod;
    participantNames: string[];
    seatLabels?: string[];
    itemAssignments?: ItemAssignmentInput[];
    customAmounts?: Array<number | null>;
  }) => Promise<{ splitBillId: string; participants: SplitBillParticipantRecord[] }>;
  onSubmitPaymentClaim: (params: {
    splitBillId: string;
    participantId: string;
    amount: number;
    paymentReference: string;
  }) => Promise<void>;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function SplitBillModal({
  open,
  onClose,
  orders,
  sessionId,
  tableId,
  tableNumber,
  billNumber,
  restaurant,
  splitSession,
  splitParticipants,
  onSaveAllocation,
  onSubmitPaymentClaim,
  onToast,
}: SplitBillModalProps) {
  const initialCount = splitSession?.participantCount ?? Math.max(2, splitParticipants.length || 2);
  const [method, setMethod] = useState<SplitBillMethod>(splitSession?.method ?? 'equal');
  const [peopleCount, setPeopleCount] = useState<number>(initialCount);
  const [names, setNames] = useState<string[]>(() =>
    splitParticipants.length > 0
      ? splitParticipants.map((p) => p.displayName)
      : Array.from({ length: initialCount }, (_, i) => `Person ${i + 1}`)
  );
  const [customRaw, setCustomRaw] = useState<string[]>(() =>
    Array.from({ length: initialCount }, (_, i) =>
      splitParticipants[i] ? String(splitParticipants[i].allocatedAmount) : ''
    )
  );
  const [assignmentsByKey, setAssignmentsByKey] = useState<Record<string, Record<string, number>>>({});
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Payment claim panel state
  const [payingParticipant, setPayingParticipant] = useState<SplitBillParticipantRecord | null>(null);
  const [claimAmount, setClaimAmount] = useState('');
  const [claimUtr, setClaimUtr] = useState('');
  const [submittingClaim, setSubmittingClaim] = useState(false);

  // Printable receipt preview
  const [receiptParticipant, setReceiptParticipant] = useState<SplitBillParticipantRecord | null>(null);

  const lines = useMemo(() => extractBillLinesFromOrders(orders), [orders]);
  const totals = useMemo(
    () => ({
      foodSubtotal: orders.reduce((s, o) => s + o.subtotal, 0),
      taxAmount: orders.reduce((s, o) => s + o.taxAmount, 0),
      discountAmount: orders.reduce((s, o) => s + (o.discountAmount ?? 0), 0),
      otherCharges: orders.reduce((s, o) => s + (o.deliveryCharge ?? 0), 0),
    }),
    [orders]
  );
  const grandTotal = useMemo(() => computeConsolidatedGrandTotal(totals), [totals]);

  const activeNames = useMemo(
    () =>
      method === 'pay_full'
        ? [names[0] || 'Full Bill Payer']
        : Array.from({ length: peopleCount }, (_, i) => names[i] || `Person ${i + 1}`),
    [method, names, peopleCount]
  );

  const handleCountChange = (next: number) => {
    const clamped = Math.max(1, Math.min(20, next));
    setPeopleCount(clamped);
    setNames((prev) =>
      Array.from({ length: clamped }, (_, i) => prev[i] || `Person ${i + 1}`)
    );
    setCustomRaw((prev) => Array.from({ length: clamped }, (_, i) => prev[i] || ''));
  };

  const toggleDishPayer = (itemKey: string, totalQty: number, participantId: string) => {
    setAssignmentsByKey((prev) => {
      const current = { ...(prev[itemKey] || {}) };
      if (current[participantId]) {
        delete current[participantId];
      } else {
        current[participantId] = 1;
      }
      const selectedPids = Object.keys(current);
      if (selectedPids.length > 0) {
        // Equal share across all checked diners (supports shared dish split!)
        const perShare = totalQty / selectedPids.length;
        for (const pid of selectedPids) {
          current[pid] = perShare;
        }
      }
      return { ...prev, [itemKey]: current };
    });
  };

  const itemAssignmentsList: ItemAssignmentInput[] = useMemo(
    () =>
      lines.map((l) => ({
        itemKey: l.itemKey,
        participantShares: assignmentsByKey[l.itemKey] || {},
      })),
    [lines, assignmentsByKey]
  );

  const previewResult = useMemo(() => {
    const splitBillId = splitSession?.id ?? `${restaurant.id}__split__${sessionId}`;
    if (method === 'pay_full') {
      return {
        participants: computeEqualSplitParticipants({
          splitBillId,
          restaurantId: restaurant.id,
          sessionId,
          billNumber,
          participantNames: activeNames,
          totals,
          existingParticipants: splitParticipants,
        }),
        error: null as string | null,
        remainingUnallocated: 0,
      };
    }
    if (method === 'equal') {
      return {
        participants: computeEqualSplitParticipants({
          splitBillId,
          restaurantId: restaurant.id,
          sessionId,
          billNumber,
          participantNames: activeNames,
          totals,
          existingParticipants: splitParticipants,
        }),
        error: null as string | null,
        remainingUnallocated: 0,
      };
    }
    if (method === 'item_wise') {
      const res = computeItemWiseSplit({
        splitBillId,
        restaurantId: restaurant.id,
        sessionId,
        billNumber,
        participantNames: activeNames,
        lines,
        assignments: itemAssignmentsList,
        totals,
        existingParticipants: splitParticipants,
      });
      return {
        participants: res.participants,
        error: res.validationError,
        remainingUnallocated: res.unassignedLineCount,
      };
    }
    const entries = activeNames.map((displayName, idx) => {
      const raw = customRaw[idx]?.trim() ?? '';
      return {
        displayName,
        customAmount: raw === '' ? null : Number.parseFloat(raw),
      };
    });
    const res = computeCustomAmountSplit({
      splitBillId,
      restaurantId: restaurant.id,
      sessionId,
      billNumber,
      entries,
      totals,
      existingParticipants: splitParticipants,
    });
    return {
      participants: res.participants,
      error: res.validationError,
      remainingUnallocated: res.remainingUnallocated,
    };
  }, [
    method,
    activeNames,
    totals,
    lines,
    itemAssignmentsList,
    customRaw,
    restaurant.id,
    sessionId,
    billNumber,
    splitSession?.id,
    splitParticipants,
  ]);

  if (!open) return null;

  const handleConfirmSplit = async () => {
    setErrorMsg(null);
    if (previewResult.error) {
      setErrorMsg(previewResult.error);
      return;
    }
    setSaving(true);
    try {
      await onSaveAllocation({
        sessionId,
        tableId,
        tableNumber,
        billNumber,
        orders,
        method,
        participantNames: activeNames,
        itemAssignments: method === 'item_wise' ? itemAssignmentsList : undefined,
        customAmounts:
          method === 'custom_amount'
            ? activeNames.map((_, idx) => {
                const raw = customRaw[idx]?.trim() ?? '';
                return raw === '' ? null : Number.parseFloat(raw);
              })
            : undefined,
      });
      onToast('Split bill saved! Each person can now pay their exact share via UPI.', 'success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save split bill.');
    } finally {
      setSaving(false);
    }
  };

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingParticipant || !splitSession) return;
    setSubmittingClaim(true);
    setErrorMsg(null);
    try {
      await onSubmitPaymentClaim({
        splitBillId: splitSession.id,
        participantId: payingParticipant.participantId,
        amount: parseFloat(claimAmount),
        paymentReference: claimUtr,
      });
      onToast(
        `${payingParticipant.displayName}'s payment reference submitted! Verification pending by restaurant owner.`,
        'info'
      );
      setPayingParticipant(null);
      setClaimUtr('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit payment claim.');
    } finally {
      setSubmittingClaim(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/65 p-3 sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E3E8F0] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E3E8F0] bg-[#101B2D] px-5 py-4 text-white">
          <div>
            <div className="flex items-center gap-2">
              <Split className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold">Split Bill &amp; Multi-Person Pay</h2>
            </div>
            <p className="mt-0.5 text-xs text-[#CBD5E1]">
              Table {tableNumber} · Bill <span className="font-mono">{billNumber}</span> · Total{' '}
              <span className="font-mono font-bold text-[#D9AD63]">{formatINR(grandTotal)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close split bill"
            className="rounded-lg p-1.5 text-[#CBD5E1] hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* 4 Segmented Split Modes */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#EEF2F7] p-1 sm:grid-cols-4">
            {(
              [
                { id: 'equal', label: 'Equal Split' },
                { id: 'item_wise', label: 'Item-wise Split' },
                { id: 'custom_amount', label: 'Custom Amount' },
                { id: 'pay_full', label: 'Pay Full Bill' },
              ] as Array<{ id: SplitBillMethod; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setMethod(opt.id);
                  setErrorMsg(null);
                }}
                className={`min-h-[38px] rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                  method === opt.id
                    ? 'bg-[#101B2D] text-white shadow-xs'
                    : 'text-[#5B677B] hover:bg-white/70 hover:text-[#182435]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* People count selector (for Equal, Item-wise, Custom) */}
          {method !== 'pay_full' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] p-3.5 text-xs">
              <div className="flex items-center gap-2 font-semibold text-[#182435]">
                <Users className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
                <span>Number of diners:</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => handleCountChange(n)}
                    className={`h-8 w-8 rounded-lg font-mono text-xs font-bold ${
                      peopleCount === n
                        ? 'bg-[#0E9F8A] text-white'
                        : 'border border-[#DCE3EC] bg-white text-[#182435] hover:bg-[#EEF2F7]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={peopleCount}
                  onChange={(e) => handleCountChange(parseInt(e.target.value, 10) || 2)}
                  aria-label="Custom number of people"
                  className="h-8 w-14 rounded-lg border border-[#DCE3EC] bg-white px-2 text-center font-mono font-bold"
                />
              </div>
            </div>
          )}

          {/* Participant Names Editor */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {activeNames.map((nm, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="w-7 text-center font-mono text-[11px] font-bold text-[#738094]">
                  P{idx + 1}
                </span>
                <input
                  value={nm}
                  onChange={(e) =>
                    setNames((prev) => {
                      const next = [...prev];
                      next[idx] = e.target.value;
                      return next;
                    })
                  }
                  placeholder={`Person ${idx + 1}`}
                  className="h-9 flex-1 rounded-lg border border-[#DCE3EC] px-2.5 text-xs focus:border-[#0E9F8A] focus:outline-none"
                />
                {method === 'custom_amount' && (
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={customRaw[idx] ?? ''}
                    onChange={(e) =>
                      setCustomRaw((prev) => {
                        const next = [...prev];
                        next[idx] = e.target.value;
                        return next;
                      })
                    }
                    placeholder="Auto"
                    className="h-9 w-24 rounded-lg border border-[#DCE3EC] px-2.5 font-mono text-xs focus:border-[#0E9F8A] focus:outline-none"
                  />
                )}
              </div>
            ))}
          </div>

          {method === 'custom_amount' && (
            <div className="flex items-center justify-between rounded-lg border border-[#E3E8F0] bg-[#F8FAFC] px-3 py-2 text-xs">
              <span className="text-[#5B677B]">Remaining unallocated balance:</span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  Math.abs(previewResult.remainingUnallocated) <= 0.01 ? 'text-[#086E5F]' : 'text-[#991B1B]'
                }`}
              >
                {formatINR(previewResult.remainingUnallocated)}
              </span>
            </div>
          )}

          {/* Item-wise assignment matrix with shared dish toggle */}
          {method === 'item_wise' && (
            <div className="space-y-2 rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] p-3.5">
              <p className="text-xs font-bold text-[#182435]">
                Assign dishes (select multiple diners for a shared dish — tax splits proportionately with zero double tax)
              </p>
              <div className="divide-y divide-[#E3E8F0]">
                {lines.map((line) => {
                  const chosen = assignmentsByKey[line.itemKey] || {};
                  const selectedCount = Object.keys(chosen).length;
                  return (
                    <div key={line.itemKey} className="py-2.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#182435]">
                          {line.quantity}× {line.itemName}
                          {line.variantLabel ? ` (${line.variantLabel})` : ''}
                        </span>
                        <span className="font-mono font-bold tabular-nums text-[#182435]">
                          {formatINR(line.totalLineAmount)}
                          {selectedCount > 1 && (
                            <span className="ml-1.5 rounded bg-[#FBF5E8] px-1.5 py-0.5 text-[10px] font-semibold text-[#8A6118]">
                              Shared ({selectedCount})
                            </span>
                          )}
                          {selectedCount === 0 && (
                            <span className="ml-1.5 rounded bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-semibold text-[#991B1B]">
                              Unassigned
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {activeNames.map((nm, idx) => {
                          const pid = `p-${idx + 1}`;
                          const active = Boolean(chosen[pid]);
                          return (
                            <button
                              key={pid}
                              type="button"
                              onClick={() => toggleDishPayer(line.itemKey, line.quantity, pid)}
                              className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                                active
                                  ? 'border-[#0E9F8A] bg-[#DDF5EF] text-[#086E5F]'
                                  : 'border-[#DCE3EC] bg-white text-[#5B677B] hover:border-[#94A3B8]'
                              }`}
                            >
                              {nm}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Live Breakdown & Save Allocation Button */}
          <div className="rounded-xl border border-[#E3E8F0] bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E3E8F0] bg-[#F5F7FA] px-4 py-2.5 text-xs">
              <span className="font-bold text-[#182435]">
                Calculated Shares (Food {formatINR(totals.foodSubtotal)} + GST {formatINR(totals.taxAmount)}
                {totals.discountAmount > 0 ? ` − Disc ${formatINR(totals.discountAmount)}` : ''})
              </span>
              <span className="font-mono font-bold text-[#101B2D] tabular-nums">{formatINR(grandTotal)}</span>
            </div>
            <div className="divide-y divide-[#F0F3F7]">
              {(previewResult.participants.length > 0 ? previewResult.participants : splitParticipants).map((p) => {
                const saved = splitParticipants.find((sp) => sp.participantId === p.participantId);
                const statusMeta = SPLIT_PAYMENT_STATUS_META[saved?.paymentStatus ?? p.paymentStatus];
                return (
                  <div key={p.participantId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#182435]">{p.displayName}</span>
                        <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.tone}`}>
                          {statusMeta.label}
                        </span>
                        {saved?.kitchenApproved && (
                          <span className="inline-flex items-center gap-1 rounded bg-[#DDF5EF] px-2 py-0.5 text-[10px] font-bold text-[#086E5F]">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Sent to Kitchen
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-[#738094] tabular-nums">
                        Food {formatINR(p.foodSubtotal)} · GST {formatINR(p.taxShare)}
                        {p.discountShare > 0 ? ` · Disc −${formatINR(p.discountShare)}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="text-right font-mono tabular-nums">
                        <p className="font-bold text-[#182435]">{formatINR(p.allocatedAmount)}</p>
                        {saved && saved.remainingBalance > 0 && saved.paidAmount > 0 && (
                          <p className="text-[10px] text-[#9A3412]">Due: {formatINR(saved.remainingBalance)}</p>
                        )}
                      </div>
                      {saved && saved.remainingBalance > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayingParticipant(saved);
                            setClaimAmount(String(saved.remainingBalance));
                            setClaimUtr('');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0E9F8A] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0A8270]"
                        >
                          <QrCode className="h-3 w-3" aria-hidden="true" />
                          Pay Share
                        </button>
                      )}
                      {saved && saved.paidAmount > 0 && (
                        <button
                          type="button"
                          onClick={() => setReceiptParticipant(saved)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3EC] px-2 py-1.5 text-[11px] font-semibold text-[#182435]"
                        >
                          <Receipt className="h-3 w-3" aria-hidden="true" />
                          Receipt
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Kitchen Protection Note */}
          <div className="flex items-start gap-2 rounded-xl border border-[#0E9F8A]/30 bg-[#DDF5EF]/60 p-3 text-[11px] text-[#086E5F]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              <strong>Independent Kitchen Approval:</strong> Once Person 1 pays 100% of their share and the restaurant owner verifies the bank credit, Person 1&apos;s dishes can move straight to the Kitchen without waiting for Person 2. Shared dishes wait until 100% is verified from every co-payer.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E3E8F0] bg-[#F5F7FA] px-5 py-3.5">
          <p className="text-[11px] text-[#738094]">
            {splitSession
              ? `Active Split Status: ${splitSession.overallStatus.replace('_', ' ').toUpperCase()} · Verified ${formatINR(splitSession.totalVerifiedPayment)}`
              : 'Save split to unlock individual UPI QR & payment tracking.'}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#DCE3EC] bg-white px-4 py-2 text-xs font-semibold text-[#5B677B]"
            >
              Close
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleConfirmSplit()}
              className="rounded-lg bg-[#101B2D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17263D] disabled:opacity-60"
            >
              {saving ? 'Saving...' : splitSession ? 'Update Split Bill' : 'Confirm & Save Split'}
            </button>
          </div>
        </div>
      </div>

      {/* PARTICIPANT UPI PAYMENT CLAIM SUB-MODAL */}
      {payingParticipant && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#101B2D]/70 p-4">
          <form
            onSubmit={handleClaimSubmit}
            className="w-full max-w-md rounded-2xl border border-[#E3E8F0] bg-white p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-[#182435]">
                  Pay Share · {payingParticipant.displayName}
                </h3>
                <p className="text-xs text-[#738094]">
                  Remaining: <strong className="font-mono">{formatINR(payingParticipant.remainingBalance)}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setPayingParticipant(null)}>
                <X className="h-4 w-4 text-[#5B677B]" />
              </button>
            </div>

            {restaurant.merchantUpiId && (
              <div className="flex justify-center">
                <MerchantQrDisplay
                  merchantAccountName={restaurant.merchantAccountName || restaurant.name}
                  merchantUpiId={restaurant.merchantUpiId}
                  amount={parseFloat(claimAmount) || payingParticipant.remainingBalance}
                  note={`${billNumber}-${payingParticipant.participantId}`}
                  size="sm"
                />
              </div>
            )}

            <div className="space-y-2.5 text-xs">
              <label className="block">
                <span className="font-semibold text-[#182435]">Amount Paid (₹)</span>
                <input
                  required
                  type="number"
                  step="0.01"
                  min="1"
                  max={payingParticipant.remainingBalance}
                  value={claimAmount}
                  onChange={(e) => setClaimAmount(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 font-mono font-bold"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-[#182435]">Bank UTR / UPI Reference Number *</span>
                <input
                  required
                  minLength={4}
                  value={claimUtr}
                  onChange={(e) => setClaimUtr(e.target.value)}
                  placeholder="12-digit UTR / Ref ID"
                  className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 font-mono uppercase"
                />
              </label>
              <p className="text-[11px] text-[#8A6118]">
                Submitting marks status as <strong>Verification Pending</strong>. Kitchen approval unlocks strictly after the restaurant owner verifies the bank credit.
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayingParticipant(null)}
                className="rounded-lg border border-[#DCE3EC] px-3 py-2 text-xs font-semibold text-[#5B677B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingClaim}
                className="rounded-lg bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A8270] disabled:opacity-60"
              >
                {submittingClaim ? 'Submitting...' : 'Submit Payment Reference'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* INDIVIDUAL PARTICIPANT RECEIPT PREVIEW */}
      {receiptParticipant && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#101B2D]/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#E3E8F0] bg-white p-5 shadow-2xl space-y-3 text-xs">
            <div className="flex items-start justify-between border-b border-[#E3E8F0] pb-2.5">
              <div>
                <p className="font-display text-base font-bold text-[#101B2D]">{restaurant.name}</p>
                <p className="font-mono text-[11px] text-[#738094]">
                  Receipt {receiptParticipant.receiptNumber}
                </p>
              </div>
              <button type="button" onClick={() => setReceiptParticipant(null)}>
                <X className="h-4 w-4 text-[#5B677B]" />
              </button>
            </div>
            <div className="space-y-1">
              <p><strong>Diner:</strong> {receiptParticipant.displayName} ({receiptParticipant.seatLabel})</p>
              <p><strong>Table / Bill:</strong> Table {tableNumber} · {billNumber}</p>
              <p><strong>Status:</strong> {SPLIT_PAYMENT_STATUS_META[receiptParticipant.paymentStatus].label}</p>
              {receiptParticipant.paymentReference && (
                <p className="font-mono"><strong>UTR:</strong> {receiptParticipant.paymentReference}</p>
              )}
            </div>
            <div className="space-y-1 border-y border-[#E3E8F0] py-2 font-mono tabular-nums">
              <div className="flex justify-between"><span>Food Share</span><span>{formatINR(receiptParticipant.foodSubtotal)}</span></div>
              <div className="flex justify-between"><span>GST Share</span><span>{formatINR(receiptParticipant.taxShare)}</span></div>
              <div className="flex justify-between font-bold text-[#101B2D]"><span>Allocated</span><span>{formatINR(receiptParticipant.allocatedAmount)}</span></div>
              <div className="flex justify-between font-bold text-[#086E5F]"><span>Verified Paid</span><span>{formatINR(receiptParticipant.paidAmount)}</span></div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-lg bg-[#101B2D] px-3 py-1.5 font-semibold text-white"
              >
                <Printer className="h-3.5 w-3.5 text-[#0E9F8A]" />
                Print
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
