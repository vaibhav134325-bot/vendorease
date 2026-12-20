import { useState } from 'react';
import { buildBrandFallbackMonogram } from '../lib/beverageEngine';
import { BeverageLogoStatus } from '../types/vendorease';

interface BeverageBrandLogoProps {
  brandName: string;
  logoUrl?: string;
  logoStatus?: BeverageLogoStatus;
  accentHex?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BeverageBrandLogoProps['size']>, string> = {
  xs: 'h-7 w-7 rounded-md p-1 text-[10px]',
  sm: 'h-9 w-9 rounded-lg p-1 text-[11px]',
  md: 'h-12 w-12 rounded-xl p-1.5 text-xs',
  lg: 'h-16 w-16 rounded-2xl p-2 text-sm',
};

/**
 * Renders the authentic brand logo asset strictly separate from product photographs.
 * Never substitutes emojis or broken links; gracefully falls back to a typographic
 * monogram emblem when logoStatus === 'brand_fallback' or no asset URL is verified.
 */
export function BeverageBrandLogo({
  brandName,
  logoUrl,
  logoStatus = 'brand_fallback',
  accentHex = '#101B2D',
  size = 'md',
  className = '',
}: BeverageBrandLogoProps) {
  const [failed, setFailed] = useState(false);
  const cleanUrl = (logoUrl || '').trim();
  const canRenderImg = Boolean(cleanUrl) && logoStatus !== 'brand_fallback' && !failed;
  const sizeClass = SIZE_CLASSES[size];

  if (canRenderImg) {
    return (
      <div
        className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-[#E3E8F0] bg-white shadow-2xs ${sizeClass} ${className}`}
        title={`${brandName} official logo`}
      >
        <img
          src={cleanUrl}
          alt={`${brandName} brand logo`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  const monogram = buildBrandFallbackMonogram(brandName);

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-[#E3E8F0] bg-[#101B2D] font-display font-bold tracking-tight text-white shadow-2xs ${sizeClass} ${className}`}
      style={{
        backgroundColor: accentHex || '#101B2D',
      }}
      title={`${brandName} monogram`}
      aria-label={`${brandName} monogram`}
    >
      <span className="leading-none select-none">{monogram}</span>
    </div>
  );
}
