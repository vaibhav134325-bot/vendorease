import { useState } from 'react';
import { Coffee, Flame, UtensilsCrossed } from 'lucide-react';
import { MenuItem } from '../types/vendorease';

interface DishVisualProps {
  item: Pick<MenuItem, 'name' | 'category' | 'imageUrl' | 'visualVariant'>;
  className?: string;
}

const VARIANT_IMAGE_FALLBACKS: Record<string, string> = {
  coffee: '/src/assets/images/dish_filter_kaapi_tonic_1797427727273.jpg',
  coldbrew: '/src/assets/images/dish_iced_matcha_latte_1797422242611.jpg',
  fries: '/src/assets/images/dish_masala_crisp_fries_1797427728815.jpg',
  dessert: '/src/assets/images/dish_saffron_tres_leches_1797427729380.jpg',
};

export function DishVisual({ item, className = 'aspect-[4/3]' }: DishVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const resolvedSrc =
    item.imageUrl ||
    (item.visualVariant ? VARIANT_IMAGE_FALLBACKS[item.visualVariant] : undefined);

  if (resolvedSrc && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#EEF2F6] ${className}`}>
        <img
          src={resolvedSrc}
          alt={item.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const variant = item.visualVariant ?? 'plate';

  const palette =
    variant === 'coffee' || variant === 'coldbrew'
      ? 'from-[#EEF2F6] via-[#F5F7FA] to-[#DDF5EF]/60 text-[#17263D]'
      : variant === 'dessert'
      ? 'from-[#FBF5E8] via-[#F5F7FA] to-[#EEF2F6] text-[#8A6118]'
      : 'from-[#DDF5EF]/60 via-[#F5F7FA] to-[#EEF2F6] text-[#0E9F8A]';

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br ${palette} p-4 ${className}`}
    >
      <div
        className="absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
          backgroundSize: '16px 16px',
        }}
      />
      <div className="relative flex h-12 w-12 items-center justify-center rounded-xl border border-[#101B2D]/10 bg-white/90 shadow-xs">
        {variant === 'coffee' || variant === 'coldbrew' ? (
          <Coffee className="h-6 w-6" aria-hidden="true" />
        ) : variant === 'fries' ? (
          <Flame className="h-6 w-6" aria-hidden="true" />
        ) : (
          <UtensilsCrossed className="h-6 w-6" aria-hidden="true" />
        )}
      </div>
      <span className="relative mt-2.5 max-w-[90%] truncate text-center text-xs font-medium text-[#738094]">
        {item.category}
      </span>
    </div>
  );
}
