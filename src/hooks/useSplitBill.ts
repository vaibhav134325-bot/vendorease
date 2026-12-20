import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  ItemAssignmentInput,
  appendNewItemsToSplitBill,
  buildParticipantDocId,
  buildSplitBillDocId,
  buildSplitBillSummaryTotals,
  computeConsolidatedGrandTotal,
  computeCustomAmountSplit,
  computeEqualSplitParticipants,
  computeItemWiseSplit,
  deriveOverallSplitBillStatus,
  evaluateOwnerParticipantVerification,
  evaluateParticipantPaymentSubmission,
  extractBillLinesFromOrders,
} from '../lib/splitBillEngine';
import {
  Order,
  SplitBillAuditLog,
  SplitBillMethod,
  SplitBillParticipantRecord,
  SplitBillSessionRecord,
} from '../types/vendorease';

function toMs(val: unknown): number {
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function useSplitBill(params: {
  restaurantId: string | null;
  actorUid: string | null;
  actorRole: 'customer' | 'owner' | 'kitchen' | 'admin';
  isOwner: boolean;
  isKitchen: boolean;
}) {
  const { restaurantId, actorUid, actorRole, isOwner, isKitchen } = params;
  const [sessions, setSessions] = useState<SplitBillSessionRecord[]>([]);
  const [participants, setParticipants] = useState<SplitBillParticipantRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<SplitBillAuditLog[]>([]);

  useEffect(() => {
    if (!restaurantId || !actorUid) {
      setSessions([]);
      setParticipants([]);
      setAuditLogs([]);
      return;
    }

    const unsubs: Array<() => void> = [];
    const sessQuery =
      isOwner || isKitchen
        ? query(collection(db, 'splitBillSessions'), where('restaurantId', '==', restaurantId), limit(100))
        : query(collection(db, 'splitBillSessions'), where('createdByUid', '==', actorUid), limit(30));

    unsubs.push(
      onSnapshot(
        sessQuery,
        (snap) => {
          const rows = snap.docs
            .map((d) => {
              const x = d.data();
              return {
                id: d.id,
                restaurantId: String(x.restaurantId ?? ''),
                sessionId: String(x.sessionId ?? ''),
                tableId: String(x.tableId ?? ''),
                tableNumber: String(x.tableNumber ?? ''),
                primaryOrderIds: Array.isArray(x.primaryOrderIds) ? (x.primaryOrderIds as string[]) : [],
                billNumber: String(x.billNumber ?? ''),
                method: (x.method || 'equal') as SplitBillMethod,
                participantCount: Number(x.participantCount ?? 1),
                foodSubtotal: Number(x.foodSubtotal ?? 0),
                taxAmount: Number(x.taxAmount ?? 0),
                discountAmount: Number(x.discountAmount ?? 0),
                otherCharges: Number(x.otherCharges ?? 0),
                grandTotal: Number(x.grandTotal ?? 0),
                totalVerifiedPayment: Number(x.totalVerifiedPayment ?? 0),
                pendingPayment: Number(x.pendingPayment ?? 0),
                overallStatus: x.overallStatus || 'unpaid',
                sharedItemsSummary: Array.isArray(x.sharedItemsSummary) ? x.sharedItemsSummary : [],
                finalReceiptIssued: Boolean(x.finalReceiptIssued),
                usedPaymentReferences: Array.isArray(x.usedPaymentReferences) ? (x.usedPaymentReferences as string[]) : [],
                createdByUid: String(x.createdByUid ?? ''),
                createdAt: toMs(x.createdAt),
                updatedAt: toMs(x.updatedAt),
              } as SplitBillSessionRecord;
            })
            .filter((s) => s.restaurantId === restaurantId);
          rows.sort((a, b) => b.updatedAt - a.updatedAt);
          setSessions(rows);
        },
        () => {}
      )
    );

    const partQuery =
      isOwner || isKitchen
        ? query(collection(db, 'splitBillParticipants'), where('restaurantId', '==', restaurantId), limit(300))
        : query(collection(db, 'splitBillParticipants'), where('customerUid', '==', actorUid), limit(80));

    unsubs.push(
      onSnapshot(
        partQuery,
        (snap) => {
          setParticipants(
            snap.docs
              .map((d) => {
                const x = d.data();
                return {
                  id: d.id,
                  splitBillId: String(x.splitBillId ?? ''),
                  restaurantId: String(x.restaurantId ?? ''),
                  sessionId: String(x.sessionId ?? ''),
                  participantId: String(x.participantId ?? ''),
                  displayName: String(x.displayName ?? ''),
                  seatLabel: String(x.seatLabel ?? ''),
                  customerUid: typeof x.customerUid === 'string' ? x.customerUid : null,
                  allocatedItems: Array.isArray(x.allocatedItems) ? x.allocatedItems : [],
                  foodSubtotal: Number(x.foodSubtotal ?? 0),
                  taxShare: Number(x.taxShare ?? 0),
                  discountShare: Number(x.discountShare ?? 0),
                  otherChargeShare: Number(x.otherChargeShare ?? 0),
                  allocatedAmount: Number(x.allocatedAmount ?? 0),
                  submittedAmount: Number(x.submittedAmount ?? 0),
                  paidAmount: Number(x.paidAmount ?? 0),
                  remainingBalance: Number(x.remainingBalance ?? 0),
                  paymentStatus: x.paymentStatus || 'unpaid',
                  paymentReference: String(x.paymentReference ?? ''),
                  verificationStatus: x.verificationStatus || 'not_submitted',
                  verifiedByUid: typeof x.verifiedByUid === 'string' ? x.verifiedByUid : null,
                  verifiedAt: x.verifiedAt ? toMs(x.verifiedAt) : null,
                  kitchenEligible: Boolean(x.kitchenEligible),
                  kitchenApproved: Boolean(x.kitchenApproved),
                  kitchenApprovedAt: x.kitchenApprovedAt ? toMs(x.kitchenApprovedAt) : null,
                  receiptNumber: String(x.receiptNumber ?? ''),
                  rejectionReason: typeof x.rejectionReason === 'string' ? x.rejectionReason : undefined,
                  refundAmount: typeof x.refundAmount === 'number' ? x.refundAmount : undefined,
                  refundReason: typeof x.refundReason === 'string' ? x.refundReason : undefined,
                  updatedAt: toMs(x.updatedAt),
                } as SplitBillParticipantRecord;
              })
              .filter((p) => p.restaurantId === restaurantId)
          );
        },
        () => {}
      )
    );

    if (isOwner || isKitchen) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'splitBillAuditLogs'), where('restaurantId', '==', restaurantId), limit(200)),
          (snap) => {
            const rows = snap.docs.map((d) => {
              const x = d.data();
              return {
                id: d.id,
                restaurantId: String(x.restaurantId ?? restaurantId),
                splitBillId: String(x.splitBillId ?? ''),
                sessionId: String(x.sessionId ?? ''),
                participantId: typeof x.participantId === 'string' ? x.participantId : null,
                actorUid: String(x.actorUid ?? ''),
                actorRole: x.actorRole || 'owner',
                action: x.action || 'allocation_updated',
                amount: Number(x.amount ?? 0),
                paymentReference: typeof x.paymentReference === 'string' ? x.paymentReference : undefined,
                note: String(x.note ?? ''),
                createdAt: toMs(x.createdAt),
              } as SplitBillAuditLog;
            });
            rows.sort((a, b) => b.createdAt - a.createdAt);
            setAuditLogs(rows);
          },
          () => {}
        )
      );
    }

    return () => unsubs.forEach((fn) => fn());
  }, [restaurantId, actorUid, isOwner, isKitchen]);

  const saveSplitAllocation = async (payload: {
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
  }) => {
    if (!restaurantId || !actorUid) throw new Error('Sign in required to save bill split.');
    const splitBillId = buildSplitBillDocId(restaurantId, payload.sessionId);
    const existingSess = sessions.find((s) => s.id === splitBillId);
    const existingParts = participants.filter((p) => p.splitBillId === splitBillId);

    const foodSubtotal = payload.orders.reduce((s, o) => s + o.subtotal, 0);
    const taxAmount = payload.orders.reduce((s, o) => s + o.taxAmount, 0);
    const discountAmount = payload.orders.reduce((s, o) => s + (o.discountAmount ?? 0), 0);
    const otherCharges = payload.orders.reduce((s, o) => s + (o.deliveryCharge ?? 0), 0);
    const totals = { foodSubtotal, taxAmount, discountAmount, otherCharges };
    const grandTotal = computeConsolidatedGrandTotal(totals);

    let nextParticipants: SplitBillParticipantRecord[] = [];
    let sharedItemsSummary = existingSess?.sharedItemsSummary ?? [];

    if (payload.method === 'pay_full') {
      nextParticipants = computeEqualSplitParticipants({
        splitBillId,
        restaurantId,
        sessionId: payload.sessionId,
        billNumber: payload.billNumber,
        participantNames: [payload.participantNames[0] || 'Full Bill Payer'],
        seatLabels: [payload.seatLabels?.[0] || 'Full Bill'],
        totals,
        existingParticipants: existingParts,
      });
      sharedItemsSummary = [];
    } else if (payload.method === 'equal') {
      nextParticipants = computeEqualSplitParticipants({
        splitBillId,
        restaurantId,
        sessionId: payload.sessionId,
        billNumber: payload.billNumber,
        participantNames: payload.participantNames,
        seatLabels: payload.seatLabels,
        totals,
        existingParticipants: existingParts,
      });
      sharedItemsSummary = [];
    } else if (payload.method === 'item_wise') {
      const lines = extractBillLinesFromOrders(payload.orders);
      const res = computeItemWiseSplit({
        splitBillId,
        restaurantId,
        sessionId: payload.sessionId,
        billNumber: payload.billNumber,
        participantNames: payload.participantNames,
        seatLabels: payload.seatLabels,
        lines,
        assignments: payload.itemAssignments || [],
        totals,
        existingParticipants: existingParts,
      });
      if (!res.isValidCompleteAllocation) {
        throw new Error(res.validationError || 'Assign all items before confirming split.');
      }
      nextParticipants = res.participants;
      sharedItemsSummary = res.sharedItemsSummary;
    } else {
      const res = computeCustomAmountSplit({
        splitBillId,
        restaurantId,
        sessionId: payload.sessionId,
        billNumber: payload.billNumber,
        entries: payload.participantNames.map((displayName, idx) => ({
          displayName,
          seatLabel: payload.seatLabels?.[idx],
          customAmount: payload.customAmounts?.[idx] ?? null,
        })),
        totals,
        existingParticipants: existingParts,
      });
      if (!res.isValid) {
        throw new Error(res.validationError || 'Custom split amounts do not match bill total.');
      }
      nextParticipants = res.participants;
      sharedItemsSummary = [];
    }

    const summary = buildSplitBillSummaryTotals(grandTotal, nextParticipants);
    const batch = writeBatch(db);

    batch.set(
      doc(db, 'splitBillSessions', splitBillId),
      {
        id: splitBillId,
        restaurantId,
        sessionId: payload.sessionId,
        tableId: payload.tableId,
        tableNumber: payload.tableNumber,
        primaryOrderIds: payload.orders.map((o) => o.id),
        billNumber: payload.billNumber,
        method: payload.method,
        participantCount: nextParticipants.length,
        foodSubtotal,
        taxAmount,
        discountAmount,
        otherCharges,
        grandTotal,
        totalVerifiedPayment: summary.totalVerifiedPayment,
        pendingPayment: summary.pendingPayment,
        overallStatus: summary.overallStatus,
        sharedItemsSummary,
        finalReceiptIssued: summary.readyForFinalReceipt,
        usedPaymentReferences: existingSess?.usedPaymentReferences ?? [],
        createdByUid: existingSess?.createdByUid ?? actorUid,
        ...(existingSess ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    for (const p of nextParticipants) {
      batch.set(
        doc(db, 'splitBillParticipants', p.id),
        {
          ...p,
          customerUid: p.customerUid ?? actorUid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    const auditId = `sbaud-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    batch.set(doc(db, 'splitBillAuditLogs', auditId), {
      id: auditId,
      restaurantId,
      splitBillId,
      sessionId: payload.sessionId,
      participantId: null,
      actorUid,
      actorRole,
      action: existingSess ? 'allocation_updated' : 'split_created',
      amount: grandTotal,
      note: `${payload.method.replace('_', ' ')} split saved for ${nextParticipants.length} participant(s).`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { splitBillId, participants: nextParticipants };
  };

  const submitParticipantPaymentClaim = async (params2: {
    splitBillId: string;
    participantId: string;
    amount: number;
    paymentReference: string;
  }) => {
    if (!restaurantId || !actorUid) throw new Error('Sign in required.');
    const sessRef = doc(db, 'splitBillSessions', params2.splitBillId);
    const partDocId = buildParticipantDocId(params2.splitBillId, params2.participantId);
    const partRef = doc(db, 'splitBillParticipants', partDocId);

    await runTransaction(db, async (tx) => {
      const [sessSnap, partSnap] = await Promise.all([tx.get(sessRef), tx.get(partRef)]);
      if (!sessSnap.exists() || !partSnap.exists()) throw new Error('Split bill record not found.');
      const sessData = sessSnap.data() as SplitBillSessionRecord;
      const partData = partSnap.data() as SplitBillParticipantRecord;

      const check = evaluateParticipantPaymentSubmission({
        participant: partData,
        submittedAmount: params2.amount,
        paymentReference: params2.paymentReference,
        usedPaymentReferences: sessData.usedPaymentReferences ?? [],
      });
      if (!check.allowed) throw new Error(check.error);

      tx.update(partRef, {
        submittedAmount: Math.round(params2.amount * 100) / 100,
        paymentReference: check.normalizedRef,
        paymentStatus: 'verification_pending',
        verificationStatus: 'pending_owner_check',
        customerUid: partData.customerUid ?? actorUid,
        updatedAt: serverTimestamp(),
      });

      tx.update(sessRef, {
        usedPaymentReferences: [...(sessData.usedPaymentReferences ?? []), check.normalizedRef],
        updatedAt: serverTimestamp(),
      });
    });

    const auditId = `sbaud-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    await setDoc(doc(db, 'splitBillAuditLogs', auditId), {
      id: auditId,
      restaurantId,
      splitBillId: params2.splitBillId,
      sessionId: sessions.find((s) => s.id === params2.splitBillId)?.sessionId ?? '',
      participantId: params2.participantId,
      actorUid,
      actorRole,
      action: 'payment_submitted',
      amount: params2.amount,
      paymentReference: params2.paymentReference.trim().toUpperCase(),
      note: 'Customer submitted bank transfer reference (awaiting owner verification).',
      createdAt: serverTimestamp(),
    });
  };

  const verifyParticipantPayment = async (params2: {
    splitBillId: string;
    participantId: string;
    verifiedAmount: number;
    note?: string;
  }) => {
    if (!restaurantId || !actorUid || !isOwner) {
      throw new Error('Only the restaurant owner can verify split bill payments.');
    }
    const sessRef = doc(db, 'splitBillSessions', params2.splitBillId);
    const partDocId = buildParticipantDocId(params2.splitBillId, params2.participantId);
    const partRef = doc(db, 'splitBillParticipants', partDocId);
    const siblingParts = participants.filter((p) => p.splitBillId === params2.splitBillId);

    let isFullVerified = false;
    let sessionIdForLog = '';

    await runTransaction(db, async (tx) => {
      const [sessSnap, partSnap] = await Promise.all([tx.get(sessRef), tx.get(partRef)]);
      if (!sessSnap.exists() || !partSnap.exists()) throw new Error('Split bill record not found.');
      const sessData = sessSnap.data() as SplitBillSessionRecord;
      const partData = partSnap.data() as SplitBillParticipantRecord;
      sessionIdForLog = sessData.sessionId;

      const evalRes = evaluateOwnerParticipantVerification({
        participant: partData,
        verifiedCreditAmount: params2.verifiedAmount,
        sharedItemsSummary: sessData.sharedItemsSummary ?? [],
        allParticipants: siblingParts.map((sp) => (sp.participantId === partData.participantId ? partData : sp)),
      });
      if (evalRes.error) throw new Error(evalRes.error);

      isFullVerified = evalRes.isFullVerification;

      const newTotalVerified = Math.round(((sessData.totalVerifiedPayment || 0) + params2.verifiedAmount) * 100) / 100;
      const newPending = Math.max(0, Math.round((sessData.grandTotal - newTotalVerified) * 100) / 100);
      const nextOverall = deriveOverallSplitBillStatus(sessData.grandTotal, newTotalVerified);

      tx.update(partRef, {
        paidAmount: evalRes.newPaidAmount,
        remainingBalance: evalRes.newRemainingBalance,
        paymentStatus: evalRes.newPaymentStatus,
        verificationStatus: evalRes.newVerificationStatus,
        kitchenEligible: evalRes.kitchenEligible,
        verifiedByUid: actorUid,
        verifiedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(sessRef, {
        totalVerifiedPayment: newTotalVerified,
        pendingPayment: newPending,
        overallStatus: nextOverall,
        sharedItemsSummary: evalRes.sharedItemsUpdated,
        finalReceiptIssued: nextOverall === 'paid',
        updatedAt: serverTimestamp(),
      });
    });

    const resultAction: SplitBillAuditLog['action'] = isFullVerified
      ? 'payment_verified'
      : 'partial_payment_verified';

    const auditId = `sbaud-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    await setDoc(doc(db, 'splitBillAuditLogs', auditId), {
      id: auditId,
      restaurantId,
      splitBillId: params2.splitBillId,
      sessionId: sessionIdForLog,
      participantId: params2.participantId,
      actorUid,
      actorRole: isOwner ? 'owner' : 'admin',
      action: resultAction,
      amount: params2.verifiedAmount,
      note: (params2.note || (isFullVerified ? 'Full allocated share verified against bank credit.' : 'Partial contribution verified — kitchen remains locked.')).slice(0, 260),
      createdAt: serverTimestamp(),
    });
  };

  const approveParticipantForKitchen = async (splitBillId: string, participantId: string) => {
    if (!restaurantId || !actorUid || !isOwner) {
      throw new Error('Only the restaurant owner can approve participants for the kitchen.');
    }
    const sess = sessions.find((s) => s.id === splitBillId);
    const part = participants.find((p) => p.splitBillId === splitBillId && p.participantId === participantId);
    if (!sess || !part) throw new Error('Participant record not found.');
    if (part.paymentStatus !== 'verified' || part.remainingBalance > 0) {
      throw new Error(`${part.displayName} must pay 100% of their allocated amount before kitchen approval.`);
    }
    if (!part.kitchenEligible) {
      throw new Error(`${part.displayName} shares a dish whose co-payer has not finished paying. Shared dishes wait for 100% payment.`);
    }
    if (part.kitchenApproved) return;

    const orderNumber = `${sess.billNumber.slice(-6)}-P${participantId.replace('p-', '')}`;
    const orderId = `ord-sp-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const batch = writeBatch(db);

    batch.update(doc(db, 'splitBillParticipants', part.id), {
      kitchenApproved: true,
      kitchenApprovedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (part.allocatedItems.length > 0) {
      batch.set(doc(db, 'restaurants', restaurantId, 'orders', orderId), {
        restaurantId,
        orderNumber,
        customerUid: part.customerUid ?? actorUid,
        customerName: `${part.displayName} (Table ${sess.tableNumber} Split)`.slice(0, 100),
        customerPhone: part.seatLabel.slice(0, 30),
        orderType: 'dine_in',
        tableId: sess.tableId,
        tableNumber: sess.tableNumber,
        sessionId: sess.sessionId,
        isJointOrder: false,
        items: part.allocatedItems.map((l) => ({
          menuItemId: l.menuItemId,
          name: l.itemName,
          price: l.unitPrice,
          quantity: Math.max(1, Math.round(l.quantityPortion)),
          prepTimeMinutes: 12,
          dietary: 'veg',
          ...(l.isShared ? { notes: 'Shared dish — 100% verified' } : {}),
        })),
        subtotal: Math.max(1, part.foodSubtotal),
        discountAmount: part.discountShare,
        taxAmount: part.taxShare,
        totalAmount: Math.max(1, part.allocatedAmount),
        submittedAmount: part.allocatedAmount,
        verifiedPaidAmount: part.paidAmount,
        outstandingAmount: 0,
        paymentStatus: 'verified',
        kitchenStatus: 'approved_sent_to_kitchen',
        kitchenTicketIssued: true,
        status: 'payment_verified',
        approvedByUid: actorUid,
        verifiedByUid: actorUid,
        splitBillId,
        paymentVerifiedAt: serverTimestamp(),
        kitchenApprovedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const auditId = `sbaud-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    batch.set(doc(db, 'splitBillAuditLogs', auditId), {
      id: auditId,
      restaurantId,
      splitBillId,
      sessionId: sess.sessionId,
      participantId,
      actorUid,
      actorRole: 'owner',
      action: 'participant_kitchen_approved',
      amount: part.allocatedAmount,
      note: `Approved ${part.displayName}'s fully paid allocated order immediately for Kitchen KOT (${orderNumber}).`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  };

  const rejectOrRefundParticipantPayment = async (params2: {
    splitBillId: string;
    participantId: string;
    mode: 'reject' | 'refund';
    reason: string;
  }) => {
    if (!restaurantId || !actorUid || !isOwner) {
      throw new Error('Only the restaurant owner can reject or refund payments.');
    }
    const partDocId = buildParticipantDocId(params2.splitBillId, params2.participantId);
    const sess = sessions.find((s) => s.id === params2.splitBillId);
    const part = participants.find((p) => p.id === partDocId);
    if (!sess || !part) throw new Error('Participant not found.');

    const batch = writeBatch(db);
    if (params2.mode === 'reject') {
      batch.update(doc(db, 'splitBillParticipants', partDocId), {
        paymentStatus: 'failed',
        verificationStatus: 'rejected',
        rejectionReason: params2.reason.slice(0, 240),
        kitchenEligible: false,
        updatedAt: serverTimestamp(),
      });
    } else {
      const refundedAmt = part.paidAmount;
      const newTotalVerified = Math.max(0, Math.round((sess.totalVerifiedPayment - refundedAmt) * 100) / 100);
      const newPending = Math.max(0, Math.round((sess.grandTotal - newTotalVerified) * 100) / 100);
      batch.update(doc(db, 'splitBillParticipants', partDocId), {
        paymentStatus: 'refunded',
        verificationStatus: 'refunded',
        paidAmount: 0,
        remainingBalance: part.allocatedAmount,
        refundAmount: refundedAmt,
        refundReason: params2.reason.slice(0, 240),
        kitchenEligible: false,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'splitBillSessions', sess.id), {
        totalVerifiedPayment: newTotalVerified,
        pendingPayment: newPending,
        overallStatus: deriveOverallSplitBillStatus(sess.grandTotal, newTotalVerified),
        finalReceiptIssued: false,
        updatedAt: serverTimestamp(),
      });
    }

    const auditId = `sbaud-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    batch.set(doc(db, 'splitBillAuditLogs', auditId), {
      id: auditId,
      restaurantId,
      splitBillId: sess.id,
      sessionId: sess.sessionId,
      participantId: params2.participantId,
      actorUid,
      actorRole: 'owner',
      action: params2.mode === 'reject' ? 'payment_rejected' : 'refund_recorded',
      amount: part.paidAmount || part.submittedAmount,
      note: params2.reason.slice(0, 260),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  };

  const appendOrderToActiveSplitBill = async (
    splitBillId: string,
    newOrder: Order,
    assignToParticipantId: string
  ) => {
    if (!restaurantId || !actorUid) throw new Error('Sign in required.');
    const sess = sessions.find((s) => s.id === splitBillId);
    const parts = participants.filter((p) => p.splitBillId === splitBillId);
    if (!sess) throw new Error('Split bill session not found.');

    const { updatedSession, updatedParticipants } = appendNewItemsToSplitBill({
      session: sess,
      participants: parts,
      newOrder,
      assignToParticipantId,
    });

    const batch = writeBatch(db);
    batch.set(doc(db, 'splitBillSessions', splitBillId), {
      ...updatedSession,
      updatedAt: serverTimestamp(),
    });
    for (const p of updatedParticipants) {
      batch.set(doc(db, 'splitBillParticipants', p.id), {
        ...p,
        updatedAt: serverTimestamp(),
      });
    }
    const auditId = `sbaud-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    batch.set(doc(db, 'splitBillAuditLogs', auditId), {
      id: auditId,
      restaurantId,
      splitBillId,
      sessionId: sess.sessionId,
      participantId: assignToParticipantId,
      actorUid,
      actorRole,
      action: 'items_appended',
      amount: newOrder.totalAmount,
      note: `Added order ${newOrder.orderNumber} items to active split bill while preserving all verified payments.`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  };

  return {
    sessions,
    participants,
    auditLogs,
    saveSplitAllocation,
    submitParticipantPaymentClaim,
    verifyParticipantPayment,
    approveParticipantForKitchen,
    rejectOrRefundParticipantPayment,
    appendOrderToActiveSplitBill,
  };
}
