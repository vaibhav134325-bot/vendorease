import { jsPDF } from 'jspdf';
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
} from './orderPaymentEngine';
import { getReadOnlyLegacyPunchline } from './punchlineCore';

export const BILL_BRAND_FOOTER = 'खुश रहिए, खाते रहिए।';

export type ReceiptStageKey =
  | 'order_bill_due'
  | 'order_bill_partial'
  | 'payment_receipt'
  | 'final_served';

export interface ReceiptStageInfo {
  stage: ReceiptStageKey;
  stageNumber: 1 | 2 | 3;
  title: string;
  subtitle: string;
  badgeClass: string;
}

export interface InvoiceLineRenderItem {
  title: string;
  subtitle?: string;
  qty: number;
  rate: number;
  total: number;
}

export interface InvoiceRenderModel {
  billNumber: string;
  fileName: string;
  stageTitle: string;
  stageBadge: string;
  restaurantName: string;
  restaurantSubline: string;
  logoUrl?: string;
  punchlineText: string;
  leftMeta: Array<{ label: string; value: string }>;
  rightMeta: Array<{ label: string; value: string }>;
  items: InvoiceLineRenderItem[];
  subtotal: number;
  discountAmount: number;
  discountLabel?: string;
  gstPercent: number;
  taxAmount: number;
  grandTotal: number;
  verifiedPaid: number;
  balanceDue: number;
  merchantUpiId: string;
  footerLine: string;
}

export function generateUniqueBillNumber(orderNumber?: string): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const ordSuffix = orderNumber
    ? orderNumber.replace(/[^A-Z0-9]/gi, '').slice(-4).toUpperCase()
    : '';
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `BILL-${y}${m}${d}-${ordSuffix || rand}-${rand.slice(0, 2)}`;
}

export function generateSessionBillNumber(tableNumber?: string): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const tbl = (tableNumber || 'TBL')
    .replace(/[^A-Z0-9]/gi, '')
    .slice(0, 4)
    .toUpperCase();
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `BILL-${y}${m}${d}-${tbl}-${rand}`;
}

export function resolveSessionBillNumber(
  session: Pick<DiningSession, 'id' | 'billNumber' | 'tableNumber' | 'createdAt'>
): string {
  if (session.billNumber && session.billNumber.trim().length > 0) {
    return session.billNumber;
  }
  const d = new Date(session.createdAt || Date.now());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const tbl = (session.tableNumber || 'TBL')
    .replace(/[^A-Z0-9]/gi, '')
    .slice(0, 4)
    .toUpperCase();
  const sessCode = session.id.replace(/[^A-Z0-9]/gi, '').slice(-4).toUpperCase() || 'SESS';
  return `BILL-${y}${m}${day}-${tbl}-${sessCode}`;
}

export function resolveOrderBillNumber(order: Pick<Order, 'billNumber' | 'orderNumber' | 'createdAt'>): string {
  if (order.billNumber && order.billNumber.trim().length > 0) {
    return order.billNumber;
  }
  const d = new Date(order.createdAt || Date.now());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const cleanOrd = (order.orderNumber || '0000').replace(/[^A-Z0-9]/gi, '').slice(-4).toUpperCase();
  return `BILL-${y}${m}${day}-${cleanOrd}`;
}

export function resolveBillPunchline(
  target: {
    punchlineText?: string;
    billNumber?: string;
    orderNumber?: string;
    id?: string;
  },
  seedKey?: string
): string {
  if (target.punchlineText && target.punchlineText.trim().length > 0) {
    return target.punchlineText.trim();
  }
  const safeSeed =
    seedKey || target.billNumber || target.orderNumber || target.id || 'vendorease-bill';
  return getReadOnlyLegacyPunchline(safeSeed).text;
}

export function getReceiptStageInfo(
  order: Pick<
    Order,
    'paymentStatus' | 'kitchenStatus' | 'verifiedPaidAmount' | 'totalAmount' | 'outstandingAmount'
  >
): ReceiptStageInfo {
  if (order.kitchenStatus === 'served') {
    return {
      stage: 'final_served',
      stageNumber: 3,
      title: 'Final Served Bill / Receipt',
      subtitle: '100% payment verified & order served at table',
      badgeClass: 'border-[#0E9F8A]/40 bg-[#DDF5EF] text-[#0A6E5F]',
    };
  }

  if (
    order.paymentStatus === 'verified' ||
    (order.paymentStatus === 'paid_awaiting_approval' &&
      order.outstandingAmount === 0 &&
      order.verifiedPaidAmount >= order.totalAmount)
  ) {
    return {
      stage: 'payment_receipt',
      stageNumber: 2,
      title: 'Payment Receipt',
      subtitle:
        order.paymentStatus === 'verified'
          ? 'Bank payment verified — Kitchen ticket active'
          : '100% Payment verified — Awaiting owner kitchen approval',
      badgeClass: 'border-[#0E9F8A]/35 bg-[#DDF5EF] text-[#0A6E5F]',
    };
  }

  if (order.paymentStatus === 'partially_paid') {
    return {
      stage: 'order_bill_partial',
      stageNumber: 1,
      title: 'Order Bill (Partially Paid)',
      subtitle: `₹${order.outstandingAmount} remaining before kitchen approval`,
      badgeClass: 'border-orange-300 bg-orange-50 text-orange-900',
    };
  }

  return {
    stage: 'order_bill_due',
    stageNumber: 1,
    title: 'Order Bill / Payment Due',
    subtitle: 'Instant tax invoice generated — Pay 100% at checkout',
    badgeClass: 'border-[#D9AD63]/50 bg-[#FBF5E8] text-[#8A6118]',
  };
}

export function formatBillTimestamp(ts?: number): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function inrText(amount: number): string {
  const val = Math.round((Number(amount) || 0) * 100) / 100;
  return `₹${val.toLocaleString('en-IN')}`;
}

export function buildOrderInvoiceRenderModel(
  order: Order,
  restaurant: Pick<
    RestaurantProfile,
    'name' | 'tagline' | 'address' | 'phone' | 'gstPercent' | 'merchantUpiId'
  > & { logoUrl?: string }
): InvoiceRenderModel {
  const billNo = resolveOrderBillNumber(order);
  const stage = getReceiptStageInfo(order);
  const serviceValue =
    order.orderType === 'dine_in'
      ? `Table ${order.tableNumber || '—'}${
          order.seatLabels && order.seatLabels.length > 0
            ? ` (${order.seatLabels.join(', ')})`
            : ''
        }`
      : 'Takeaway';

  const items: InvoiceLineRenderItem[] = order.items.map((item) => {
    const title = item.variantLabel ? `${item.name} (${item.variantLabel})` : item.name;
    const subParts: string[] = [];
    if (item.toppingNames && item.toppingNames.length > 0) {
      subParts.push(`+ ${item.toppingNames.join(', ')}`);
    }
    if (item.notes) {
      subParts.push(`Note: ${item.notes}`);
    }
    return {
      title,
      subtitle: subParts.length > 0 ? subParts.join(' · ') : undefined,
      qty: item.quantity,
      rate: item.price,
      total: item.price * item.quantity,
    };
  });

  const rightMeta = [
    { label: 'Date & Time', value: formatBillTimestamp(order.createdAt) },
    { label: 'Payment', value: PAYMENT_STATUS_META[order.paymentStatus].label },
    { label: 'Kitchen', value: KITCHEN_STATUS_META[order.kitchenStatus].label },
  ];
  if (order.upiReferenceInput) {
    rightMeta.push({ label: 'UPI Ref', value: order.upiReferenceInput });
  }

  return {
    billNumber: billNo,
    fileName: `${billNo}.pdf`,
    stageTitle: stage.title,
    stageBadge: `Stage ${stage.stageNumber} of 3`,
    restaurantName: restaurant.name || 'VendorEase Restaurant',
    restaurantSubline:
      [restaurant.address, restaurant.phone].filter(Boolean).join(' · ') ||
      restaurant.tagline ||
      '',
    logoUrl: restaurant.logoUrl,
    punchlineText: resolveBillPunchline(order, billNo),
    leftMeta: [
      { label: 'Bill Number', value: billNo },
      { label: 'Order Number', value: order.orderNumber },
      { label: 'Service', value: serviceValue },
      {
        label: 'Customer',
        value: `${order.customerName}${order.customerPhone ? ` (${order.customerPhone})` : ''}`,
      },
    ],
    rightMeta,
    items,
    subtotal: order.subtotal,
    discountAmount: order.discountAmount ?? 0,
    discountLabel: order.discountLabel || 'Menu Offer Savings',
    gstPercent: restaurant.gstPercent,
    taxAmount: order.taxAmount,
    grandTotal: order.totalAmount,
    verifiedPaid: order.verifiedPaidAmount,
    balanceDue: order.outstandingAmount,
    merchantUpiId: restaurant.merchantUpiId,
    footerLine: BILL_BRAND_FOOTER,
  };
}

export function buildSessionInvoiceRenderModel(
  session: DiningSession,
  sessionOrders: Order[],
  restaurant: Pick<
    RestaurantProfile,
    'name' | 'tagline' | 'address' | 'phone' | 'gstPercent' | 'merchantUpiId'
  > & { logoUrl?: string }
): InvoiceRenderModel {
  const billNo = resolveSessionBillNumber(session);
  const totals = getDefaultSessionTotals(session);
  const orderMap = new Map(sessionOrders.map((o) => [o.id, o]));
  const entries = session.orderSummaries.filter((s) => s.paymentStatus !== 'rejected');

  const uniqueSeatLabels = Array.from(
    new Set(entries.flatMap((s) => s.seatLabels ?? []))
  );

  let derivedSubtotal = 0;
  let derivedDiscount = 0;
  let derivedTax = 0;
  const items: InvoiceLineRenderItem[] = [];

  for (const summary of entries) {
    const matchedOrder = orderMap.get(summary.orderId);
    const list = matchedOrder?.items ?? summary.items ?? [];
    const addedAt = matchedOrder?.createdAt ?? summary.createdAt;
    derivedSubtotal += matchedOrder?.subtotal ?? summary.subtotal ?? 0;
    derivedDiscount += matchedOrder?.discountAmount ?? summary.discountAmount ?? 0;
    derivedTax += matchedOrder?.taxAmount ?? summary.taxAmount ?? 0;

    if (list.length === 0) {
      items.push({
        title: `Order ${summary.orderNumber} (${summary.payerLabel})`,
        subtitle: `${PAYMENT_STATUS_META[summary.paymentStatus].label} · ${KITCHEN_STATUS_META[summary.kitchenStatus].label}`,
        qty: 1,
        rate: summary.totalAmount,
        total: summary.totalAmount,
      });
    } else {
      for (const item of list) {
        const variantStr = item.variantLabel ? ` (${item.variantLabel})` : '';
        const toppingsStr =
          item.toppingNames && item.toppingNames.length > 0
            ? ` + ${item.toppingNames.join(', ')}`
            : '';
        items.push({
          title: `${item.name}${variantStr}${toppingsStr}`,
          subtitle: `${summary.orderNumber} · ${summary.payerLabel} · ${formatBillTimestamp(addedAt)}`,
          qty: item.quantity,
          rate: item.price,
          total: item.price * item.quantity,
        });
      }
    }
  }

  const finalSubtotal =
    typeof session.subtotal === 'number' && session.subtotal > 0
      ? session.subtotal
      : derivedSubtotal;
  const finalDiscount =
    typeof session.discountAmount === 'number' && session.discountAmount > 0
      ? session.discountAmount
      : derivedDiscount;
  const finalTax =
    typeof session.taxAmount === 'number' && session.taxAmount >= 0
      ? session.taxAmount
      : derivedTax;

  return {
    billNumber: billNo,
    fileName: `${billNo}-Table-${session.tableNumber}.pdf`,
    stageTitle: 'Consolidated Table Bill',
    stageBadge: `Bill: ${SESSION_BILL_STATUS_META[totals.billPaymentStatus].label}`,
    restaurantName: restaurant.name || 'VendorEase Restaurant',
    restaurantSubline:
      [restaurant.address, restaurant.phone].filter(Boolean).join(' · ') ||
      restaurant.tagline ||
      '',
    logoUrl: restaurant.logoUrl,
    punchlineText: resolveBillPunchline(session, billNo),
    leftMeta: [
      { label: 'Bill Number', value: billNo },
      {
        label: 'Table & Seats',
        value: `Table ${session.tableNumber}${
          uniqueSeatLabels.length > 0 ? ` (${uniqueSeatLabels.join(', ')})` : ''
        }`,
      },
      {
        label: 'Orders Included',
        value: entries.map((e) => e.orderNumber).join(', ') || '—',
      },
    ],
    rightMeta: [
      { label: 'Opened At', value: formatBillTimestamp(session.createdAt) },
      {
        label: 'Session Status',
        value: `${session.status === 'active' ? 'Active Table' : 'Closed'} · ${totals.verifiedOrderCount}/${totals.orderCount} paid`,
      },
      {
        label: 'Bill Status',
        value: SESSION_BILL_STATUS_META[totals.billPaymentStatus].label,
      },
    ],
    items,
    subtotal: finalSubtotal,
    discountAmount: finalDiscount,
    discountLabel: 'Total Menu Offer Savings',
    gstPercent: restaurant.gstPercent,
    taxAmount: finalTax,
    grandTotal: totals.consolidatedTotal,
    verifiedPaid: totals.verifiedPaidTotal,
    balanceDue: totals.outstandingTotal,
    merchantUpiId: restaurant.merchantUpiId,
    footerLine: BILL_BRAND_FOOTER,
  };
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

async function tryLoadLogoImage(logoUrl?: string): Promise<HTMLImageElement | null> {
  if (!logoUrl || typeof Image === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 1500);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = logoUrl;
  });
}

/**
 * Renders the permanent VendorEase branded invoice on high-DPI HTML5 canvases so Unicode Devanagari
 * Hindi punchlines & footer lines render with 100% crisp browser font shaping inside A4 PDFs.
 */
async function renderInvoiceModelToPdf(model: InvoiceRenderModel): Promise<void> {
  if (typeof document === 'undefined') return;

  if (document.fonts && typeof document.fonts.ready !== 'undefined') {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((r) => setTimeout(r, 800)),
      ]);
    } catch {
      // Proceed even if font promise rejects
    }
  }

  const logoImg = await tryLoadLogoImage(model.logoUrl);

  // Crisp 2x A4 proportion canvas: 1190 x 1684 px (~144 DPI)
  const PAGE_W = 1190;
  const PAGE_H = 1684;
  const M = 68;
  const CW = PAGE_W - M * 2;
  const SANS = '"DM Sans", "Noto Sans Devanagari", system-ui, sans-serif';
  const DISPLAY = '"Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';
  const MONO = '"JetBrains Mono", ui-monospace, monospace';

  const pages: HTMLCanvasElement[] = [];

  const createCanvasPage = () => {
    const c = document.createElement('canvas');
    c.width = PAGE_W;
    c.height = PAGE_H;
    const context = c.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize PDF canvas context.');
    }
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, PAGE_W, PAGE_H);
    pages.push(c);
    return context;
  };

  let ctx = createCanvasPage();
  let y = 56;

  // 1. Midnight Navy Branded Header Banner (#101B2D)
  const headerH = 164;
  drawRoundedRect(ctx, M, y, CW, headerH, 24);
  ctx.fillStyle = '#101B2D';
  ctx.fill();

  let titleStartX = M + 32;
  if (logoImg) {
    const logoSize = 84;
    const lx = M + 28;
    const ly = y + 40;
    drawRoundedRect(ctx, lx, ly, logoSize, logoSize, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.save();
    drawRoundedRect(ctx, lx, ly, logoSize, logoSize, 16);
    ctx.clip();
    ctx.drawImage(logoImg, lx, ly, logoSize, logoSize);
    ctx.restore();
    titleStartX = lx + logoSize + 24;
  }

  ctx.textBaseline = 'top';
  ctx.fillStyle = '#D9AD63';
  ctx.font = `700 18px ${DISPLAY}`;
  ctx.fillText(model.stageTitle.toUpperCase(), titleStartX, y + 32);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 32px ${DISPLAY}`;
  ctx.fillText(model.restaurantName, titleStartX, y + 60, CW - 380);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = `400 18px ${SANS}`;
  ctx.fillText(model.restaurantSubline, titleStartX, y + 106, CW - 380);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#D9AD63';
  ctx.font = `700 22px ${MONO}`;
  ctx.fillText(model.billNumber, M + CW - 32, y + 36);

  ctx.fillStyle = '#DDF5EF';
  ctx.font = `600 17px ${SANS}`;
  ctx.fillText(model.stageBadge, M + CW - 32, y + 72);

  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 15px ${DISPLAY}`;
  ctx.fillText('VENDOREASE OFFICIAL TAX INVOICE', M + CW - 32, y + 114);
  ctx.textAlign = 'left';

  y += headerH + 22;

  // 2. Signature Hindi Punchline Strip (Warm Parchment #FBF8F1 with Warm Gold Accent #D9AD63)
  ctx.font = `600 25px ${DISPLAY}`;
  const punchWrapped = wrapCanvasText(ctx, `“${model.punchlineText}”`, CW - 92);
  const punchBoxH = Math.max(82, 34 + punchWrapped.length * 36);

  drawRoundedRect(ctx, M, y, CW, punchBoxH, 18);
  ctx.fillStyle = '#FBF8F1';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E8D5B0';
  ctx.stroke();

  // Teal/Gold left accent bar inside quote strip
  drawRoundedRect(ctx, M + 16, y + 16, 7, punchBoxH - 32, 4);
  ctx.fillStyle = '#D9AD63';
  ctx.fill();

  ctx.fillStyle = '#182435';
  ctx.textAlign = 'center';
  let py = y + 20;
  for (const line of punchWrapped) {
    ctx.fillText(line, M + CW / 2, py);
    py += 36;
  }
  ctx.textAlign = 'left';

  y += punchBoxH + 22;

  // 3. Soft Off-White Metadata Panel (#F7F8FA)
  const metaRows = Math.max(model.leftMeta.length, model.rightMeta.length);
  const metaH = 34 + metaRows * 34;
  drawRoundedRect(ctx, M, y, CW, metaH, 18);
  ctx.fillStyle = '#F7F8FA';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#E3E8F0';
  ctx.stroke();

  for (let i = 0; i < metaRows; i += 1) {
    const ry = y + 22 + i * 34;
    const leftEntry = model.leftMeta[i];
    if (leftEntry) {
      ctx.fillStyle = '#738094';
      ctx.font = `600 17px ${SANS}`;
      ctx.fillText(`${leftEntry.label}:`, M + 26, ry);
      const labelW = ctx.measureText(`${leftEntry.label}: `).width;
      ctx.fillStyle = '#182435';
      ctx.font = `700 17px ${SANS}`;
      ctx.fillText(leftEntry.value, M + 26 + labelW, ry, CW * 0.48 - labelW);
    }

    const rightEntry = model.rightMeta[i];
    if (rightEntry) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#182435';
      ctx.font = `700 17px ${SANS}`;
      const valText = rightEntry.value;
      ctx.fillText(valText, M + CW - 26, ry, CW * 0.36);
      const valW = Math.min(CW * 0.36, ctx.measureText(valText).width);
      ctx.fillStyle = '#738094';
      ctx.font = `500 17px ${SANS}`;
      ctx.fillText(`${rightEntry.label}: `, M + CW - 26 - valW - 4, ry);
      ctx.textAlign = 'left';
    }
  }

  y += metaH + 26;

  // 4. Itemized Table Header
  const drawTableHeader = (targetCtx: CanvasRenderingContext2D, topY: number) => {
    drawRoundedRect(targetCtx, M, topY, CW, 48, 12);
    targetCtx.fillStyle = '#17263D';
    targetCtx.fill();

    targetCtx.fillStyle = '#FFFFFF';
    targetCtx.font = `700 16px ${DISPLAY}`;
    targetCtx.fillText('ITEM & DETAILS', M + 22, topY + 15);
    targetCtx.textAlign = 'right';
    targetCtx.fillText('QTY', M + CW - 310, topY + 15);
    targetCtx.fillText('PRICE', M + CW - 165, topY + 15);
    targetCtx.fillText('TOTAL', M + CW - 22, topY + 15);
    targetCtx.textAlign = 'left';
  };

  drawTableHeader(ctx, y);
  y += 62;

  // 5. Item Rows with Automatic Clean Multi-Page Pagination
  for (let i = 0; i < model.items.length; i += 1) {
    const item = model.items[i];
    ctx.font = `700 20px ${SANS}`;
    const titleLines = wrapCanvasText(ctx, item.title, CW - 410);
    ctx.font = `400 16px ${SANS}`;
    const subLines = item.subtitle ? wrapCanvasText(ctx, item.subtitle, CW - 410) : [];

    const rowHeight = Math.max(
      54,
      14 + titleLines.length * 26 + subLines.length * 22 + 16
    );

    if (y + rowHeight > PAGE_H - 180) {
      ctx = createCanvasPage();
      y = 60;
      drawTableHeader(ctx, y);
      y += 62;
    }

    let ry = y + 6;
    ctx.fillStyle = '#182435';
    ctx.font = `700 20px ${SANS}`;
    for (const tl of titleLines) {
      ctx.fillText(tl, M + 22, ry);
      ry += 26;
    }

    if (subLines.length > 0) {
      ctx.fillStyle = '#738094';
      ctx.font = `400 16px ${SANS}`;
      for (const sl of subLines) {
        ctx.fillText(sl, M + 22, ry);
        ry += 22;
      }
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = '#182435';
    ctx.font = `600 19px ${MONO}`;
    ctx.fillText(String(item.qty), M + CW - 310, y + 6);

    ctx.fillStyle = '#738094';
    ctx.font = `500 19px ${MONO}`;
    ctx.fillText(inrText(item.rate), M + CW - 165, y + 6);

    ctx.fillStyle = '#101B2D';
    ctx.font = `700 20px ${MONO}`;
    ctx.fillText(inrText(item.total), M + CW - 22, y + 6);
    ctx.textAlign = 'left';

    const dividerY = y + rowHeight - 6;
    ctx.strokeStyle = '#E8EEF5';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(M + 10, dividerY);
    ctx.lineTo(M + CW - 10, dividerY);
    ctx.stroke();

    y += rowHeight + 4;
  }

  // Ensure Totals + Brand Footer fit cleanly together
  const totalsNeededH = 340;
  if (y + totalsNeededH > PAGE_H - 56) {
    ctx = createCanvasPage();
    y = 70;
  }

  y += 18;

  // 6. Totals Summary Card
  const summaryRows: Array<{
    label: string;
    value: string;
    color?: string;
    bold?: boolean;
  }> = [];

  if (model.discountAmount > 0) {
    summaryRows.push({
      label: model.discountLabel || 'Discount Savings',
      value: `-${inrText(model.discountAmount)}`,
      color: '#0E9F8A',
      bold: true,
    });
  }
  if (model.subtotal > 0) {
    summaryRows.push({
      label: 'Subtotal',
      value: inrText(model.subtotal),
    });
    summaryRows.push({
      label: `Taxes (GST ${model.gstPercent}%)`,
      value: inrText(model.taxAmount),
    });
  }

  const summaryCardH = 176 + summaryRows.length * 36;
  drawRoundedRect(ctx, M, y, CW, summaryCardH, 20);
  ctx.fillStyle = '#F7F8FA';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#CBD5E1';
  ctx.stroke();

  let sy = y + 24;
  for (const row of summaryRows) {
    ctx.fillStyle = row.color || '#738094';
    ctx.font = `${row.bold ? 700 : 500} 19px ${SANS}`;
    ctx.fillText(row.label, M + 28, sy);

    ctx.textAlign = 'right';
    ctx.fillStyle = row.color || '#182435';
    ctx.font = `${row.bold ? 700 : 600} 19px ${MONO}`;
    ctx.fillText(row.value, M + CW - 28, sy);
    ctx.textAlign = 'left';
    sy += 36;
  }

  // Grand Total Midnight Bar inside Totals Card
  drawRoundedRect(ctx, M + 20, sy + 6, CW - 40, 60, 14);
  ctx.fillStyle = '#101B2D';
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 22px ${DISPLAY}`;
  ctx.fillText('TOTAL AMOUNT', M + 42, sy + 24);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#D9AD63';
  ctx.font = `800 26px ${MONO}`;
  ctx.fillText(inrText(model.grandTotal), M + CW - 42, sy + 22);
  ctx.textAlign = 'left';

  sy += 82;

  ctx.fillStyle = '#0E9F8A';
  ctx.font = `700 18px ${SANS}`;
  ctx.fillText('Verified Paid', M + 28, sy);
  ctx.textAlign = 'right';
  ctx.font = `700 19px ${MONO}`;
  ctx.fillText(inrText(model.verifiedPaid), M + CW - 28, sy);
  ctx.textAlign = 'left';
  sy += 32;

  ctx.fillStyle = model.balanceDue > 0 ? '#B45309' : '#0E9F8A';
  ctx.font = `700 18px ${SANS}`;
  ctx.fillText('Balance Due', M + 28, sy);
  ctx.textAlign = 'right';
  ctx.font = `700 19px ${MONO}`;
  ctx.fillText(inrText(model.balanceDue), M + CW - 28, sy);
  ctx.textAlign = 'left';

  y += summaryCardH + 34;

  // 7. Signature Footer ("खुश रहिए, खाते रहिए।")
  ctx.strokeStyle = '#E3E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(M, y);
  ctx.lineTo(M + CW, y);
  ctx.stroke();

  y += 22;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#101B2D';
  ctx.font = `700 22px ${DISPLAY}`;
  ctx.fillText(model.footerLine, M + CW / 2, y);

  ctx.fillStyle = '#738094';
  ctx.font = `500 15px ${SANS}`;
  ctx.fillText(
    `Merchant UPI: ${model.merchantUpiId}  ·  Powered by VendorEase`,
    M + CW / 2,
    y + 34
  );
  ctx.textAlign = 'left';

  // Write high-DPI pages into A4 jsPDF
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pdfW = doc.internal.pageSize.getWidth();
  const pdfH = doc.internal.pageSize.getHeight();

  pages.forEach((canvas, idx) => {
    if (idx > 0) doc.addPage();
    const imgData = canvas.toDataURL('image/png');
    doc.addImage(imgData, 'PNG', 0, 0, pdfW, pdfH);
  });

  doc.save(model.fileName);
}

export async function downloadOrderBillPdf(
  order: Order,
  restaurant: Pick<
    RestaurantProfile,
    'name' | 'tagline' | 'address' | 'phone' | 'gstPercent' | 'merchantUpiId'
  > & { logoUrl?: string }
): Promise<void> {
  const model = buildOrderInvoiceRenderModel(order, restaurant);
  await renderInvoiceModelToPdf(model);
}

export async function downloadSessionBillPdf(
  session: DiningSession,
  sessionOrders: Order[],
  restaurant: Pick<
    RestaurantProfile,
    'name' | 'tagline' | 'address' | 'phone' | 'gstPercent' | 'merchantUpiId'
  > & { logoUrl?: string }
): Promise<void> {
  const model = buildSessionInvoiceRenderModel(session, sessionOrders, restaurant);
  await renderInvoiceModelToPdf(model);
}
