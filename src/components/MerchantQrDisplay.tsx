import { QRCodeSVG } from 'qrcode.react';

interface MerchantQrDisplayProps {
  merchantAccountName: string;
  merchantUpiId: string;
  amount?: number;
  note?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function buildUpiUri(
  upiId: string,
  payeeName: string,
  amount?: number,
  note?: string
): string {
  const params = new URLSearchParams({
    pa: upiId.trim(),
    pn: payeeName.trim(),
    cu: 'INR',
  });
  if (typeof amount === 'number' && amount > 0) {
    params.set('am', amount.toFixed(2));
  }
  if (note && note.trim()) {
    params.set('tn', note.trim().slice(0, 60));
  }
  return `upi://pay?${params.toString()}`;
}

export function MerchantQrDisplay({
  merchantAccountName,
  merchantUpiId,
  amount,
  note,
  size = 'md',
}: MerchantQrDisplayProps) {
  const pixelSize = size === 'sm' ? 128 : size === 'lg' ? 216 : 168;
  const upiUri = buildUpiUri(merchantAccountName ? merchantUpiId : merchantUpiId, merchantAccountName, amount, note);

  return (
    <div className="inline-flex flex-col items-center rounded-xl border border-[#E3E8F0] bg-white p-4 shadow-xs">
      <div className="rounded-lg border border-[#F0F3F7] bg-white p-2.5">
        <QRCodeSVG
          value={upiUri}
          size={pixelSize}
          level="M"
          bgColor="#FFFFFF"
          fgColor="#101B2D"
          title={`Merchant UPI QR code for ${merchantAccountName} (${merchantUpiId})`}
        />
      </div>
      <p className="mt-2.5 max-w-[220px] truncate text-xs font-bold text-[#182435]">
        {merchantAccountName}
      </p>
      <p className="max-w-[220px] truncate font-mono text-[11px] text-[#738094]">
        {merchantUpiId}
      </p>
      {typeof amount === 'number' && amount > 0 && (
        <p className="mt-1.5 rounded-md bg-[#DDF5EF] px-2.5 py-0.5 font-mono text-xs font-bold text-[#0A6E5F] tabular-nums">
          Payable: ₹{amount.toLocaleString('en-IN')}
        </p>
      )}
      <span className="mt-1.5 text-[11px] text-[#738094]">
        Live UPI ID QR · Scan with any UPI app
      </span>
    </div>
  );
}
