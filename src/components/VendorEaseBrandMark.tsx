interface BrandMarkProps {
  size?: number;
  className?: string;
}

export function VendorEaseIconSvg({ size = 32, className = '' }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="16" fill="#101B2D" />
      <path
        d="M42.5 19.2A17 17 0 1 0 38 48.2"
        stroke="#D9AD63"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <path
        d="M36 22.8A11.5 11.5 0 0 0 21.8 39"
        stroke="#D9AD63"
        strokeOpacity="0.55"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M25.5 32.5L31.5 38.8L46.5 21.5"
        stroke="#0E9F8A"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function VendorEaseLogo({
  variant = 'light',
  compact = false,
}: {
  variant?: 'light' | 'dark';
  compact?: boolean;
}) {
  const wordmarkColor = variant === 'dark' ? 'text-white' : 'text-[#101B2D]';
  const accentColor = variant === 'dark' ? 'text-[#0E9F8A]' : 'text-[#0E9F8A]';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <VendorEaseIconSvg size={compact ? 28 : 34} className="shrink-0" />
      {!compact && (
        <span className={`font-display text-[19px] font-bold tracking-tight ${wordmarkColor}`}>
          Vendor<span className={accentColor}>Ease</span>
        </span>
      )}
    </span>
  );
}
