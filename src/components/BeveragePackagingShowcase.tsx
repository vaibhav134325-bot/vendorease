import React, { useState } from 'react';
import { ImagePlus, ShieldAlert, Upload } from 'lucide-react';
import { isSafeApprovedLogoUrl } from '../data/indiaBeverageCatalogue';
import { BeverageContainerType, BeverageLogoStatus } from '../types/vendorease';
import { BeverageBrandLogo } from './BeverageBrandLogo';

interface BeveragePackagingShowcaseProps {
  brandName: string;
  productName: string;
  category: string;
  accentHex?: string;
  containerType: BeverageContainerType;
  packSizesLabel: string;
  logoUrl?: string;
  logoStatus?: BeverageLogoStatus;
  productImageUrl?: string;
  onUploadLogo?: () => void;
  onUploadPhoto?: () => void;
}

/**
 * Minimal neutral container silhouette (NOT a fake brand logo or trademarked label).
 * Indicates physical format: Bottle, Can, Tetra Pak, or Pouch when official imagery is pending.
 */
function ContainerSilhouette({ containerType }: { containerType: BeverageContainerType }) {
  if (containerType === 'Can') {
    return (
      <svg viewBox="0 0 64 96" className="h-20 w-14 text-[#101B2D]/20" aria-hidden="true">
        <rect x="18" y="6" width="28" height="6" rx="2" fill="currentColor" />
        <rect x="14" y="12" width="36" height="72" rx="6" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <line x1="14" y1="22" x2="50" y2="22" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
        <line x1="14" y1="74" x2="50" y2="74" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
      </svg>
    );
  }
  if (containerType === 'Tetra Pak') {
    return (
      <svg viewBox="0 0 64 96" className="h-20 w-14 text-[#101B2D]/20" aria-hidden="true">
        <polygon points="16,18 48,18 44,8 20,8" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <rect x="16" y="18" width="32" height="68" rx="2" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <circle cx="32" cy="13" r="2.5" fill="currentColor" />
      </svg>
    );
  }
  if (containerType === 'Pouch') {
    return (
      <svg viewBox="0 0 64 96" className="h-20 w-14 text-[#101B2D]/20" aria-hidden="true">
        <path
          d="M18 14h28l4 66a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6l4-66z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <line x1="18" y1="22" x2="46" y2="22" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 96" className="h-20 w-14 text-[#101B2D]/20" aria-hidden="true">
      <rect x="25" y="6" width="14" height="8" rx="2" fill="currentColor" />
      <path
        d="M26 14v12l-9 14v40a8 8 0 0 0 8 8h14a8 8 0 0 0 8-8V40l-9-14V14"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
      />
      <line x1="18" y1="48" x2="46" y2="48" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
      <line x1="18" y1="68" x2="46" y2="68" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
    </svg>
  );
}

/**
 * Full-width aspect-[4/3] visual header matching ReadyMadeCataloguePanel food cards.
 * STRICT authenticity guarantee:
 * - Renders ONLY verified / owner-uploaded official photos and logos.
 * - Never generates fake brand logos, never reuses generic images across distinct branded drinks.
 * - Shows a crisp, clearly marked placeholder when an authorized image is not yet uploaded.
 */
export function BeveragePackagingShowcase({
  brandName,
  productName,
  category,
  accentHex = '#101B2D',
  containerType,
  packSizesLabel,
  logoUrl,
  logoStatus = 'brand_fallback',
  productImageUrl,
  onUploadLogo,
  onUploadPhoto,
}: BeveragePackagingShowcaseProps) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const cleanPhoto = (productImageUrl || '').trim();
  const hasAuthenticPhoto =
    Boolean(cleanPhoto) && isSafeApprovedLogoUrl(cleanPhoto) && !photoFailed;
  const hasAuthenticLogo =
    Boolean((logoUrl || '').trim()) && logoStatus !== 'brand_fallback' && isSafeApprovedLogoUrl(logoUrl || '');

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-t-2xl border-b border-[#E3E8F0] bg-[#F5F7FA]">
      {/* Brand colour top accent ribbon (neutral color bar, NOT a fake logo) */}
      <div
        className="absolute inset-x-0 top-0 z-10 h-1.5"
        style={{ backgroundColor: accentHex || '#101B2D' }}
        aria-hidden="true"
      />

      {hasAuthenticPhoto ? (
        <img
          src={cleanPhoto}
          alt={`${brandName} ${productName} official packaging`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setPhotoFailed(true)}
          className="h-full w-full bg-white object-contain p-3"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-b from-[#FFFFFF] via-[#F8FAFC] to-[#EEF2F7] px-4 py-5 text-center">
          <div className="flex items-center gap-3">
            <ContainerSilhouette containerType={containerType} />
            <div className="text-left">
              <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: accentHex || '#101B2D' }}>
                {brandName}
              </p>
              <p className="max-w-[170px] font-display text-sm font-bold leading-tight text-[#182435]">
                {productName}
              </p>
              <p className="mt-0.5 font-mono text-[10px] font-medium text-[#738094]">
                {containerType} · {packSizesLabel}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-md border border-[#D9AD63]/60 bg-[#FBF5E8] px-2.5 py-1 text-[10px] font-semibold text-[#8A6118]">
            <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Official Brand Image Pending</span>
          </div>
        </div>
      )}

      {/* Top-left overlaid official brand logo OR honest monogram emblem */}
      <div className="absolute left-3 top-3.5 z-10 flex items-center gap-2">
        <BeverageBrandLogo
          brandName={brandName}
          logoUrl={hasAuthenticLogo ? logoUrl : ''}
          logoStatus={hasAuthenticLogo ? logoStatus : 'brand_fallback'}
          accentHex={accentHex}
          size="md"
        />
      </div>

      {/* Top-right category & asset verification status */}
      <div className="absolute right-3 top-3.5 z-10 flex flex-col items-end gap-1">
        <span className="rounded-md bg-[#101B2D]/90 px-2 py-0.5 text-[10px] font-semibold text-white">
          {category}
        </span>
        <span
          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
            hasAuthenticPhoto
              ? 'bg-[#DDF5EF] text-[#086E5F]'
              : 'border border-[#DCE3EC] bg-white/95 text-[#5B677B]'
          }`}
        >
          {hasAuthenticPhoto ? 'Authorized Packaging' : 'Placeholder'}
        </span>
      </div>

      {/* Bottom owner upload actions for authorized brand assets */}
      {(onUploadPhoto || onUploadLogo) && (
        <div className="absolute bottom-2.5 right-2.5 z-10 flex items-center gap-1.5">
          {onUploadPhoto && (
            <button
              type="button"
              onClick={onUploadPhoto}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3EC] bg-white/95 px-2 py-1 text-[10px] font-semibold text-[#182435] shadow-2xs hover:border-[#0E9F8A] hover:text-[#0E9F8A]"
              title={`Upload official ${productName} packaging photo`}
            >
              <ImagePlus className="h-3 w-3" aria-hidden="true" />
              Photo
            </button>
          )}
          {onUploadLogo && (
            <button
              type="button"
              onClick={onUploadLogo}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3EC] bg-white/95 px-2 py-1 text-[10px] font-semibold text-[#182435] shadow-2xs hover:border-[#0E9F8A] hover:text-[#0E9F8A]"
              title={`Upload official ${brandName} logo`}
            >
              <Upload className="h-3 w-3" aria-hidden="true" />
              Logo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
