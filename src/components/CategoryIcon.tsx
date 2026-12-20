import { CategoryIconName } from '../types/vendorease';
import {
  CakeSlice,
  Citrus,
  Coffee,
  Cookie,
  CupSoda,
  Droplets,
  Flame,
  GlassWater,
  IceCreamBowl,
  Pizza,
  Sandwich,
  Soup,
  Sparkles,
  Utensils,
  UtensilsCrossed,
  Wine,
} from 'lucide-react';

interface CategoryIconProps {
  name?: CategoryIconName | string;
  className?: string;
}

export function CategoryIcon({ name, className = 'h-4 w-4' }: CategoryIconProps) {
  switch (name) {
    case 'pizza':
      return <Pizza className={className} aria-hidden="true" />;
    case 'burger':
    case 'sandwich':
      return <Sandwich className={className} aria-hidden="true" />;
    case 'pasta':
    case 'chinese':
    case 'momos':
      return <Soup className={className} aria-hidden="true" />;
    case 'south_indian':
    case 'north_indian':
      return <UtensilsCrossed className={className} aria-hidden="true" />;
    case 'snacks':
      return <Cookie className={className} aria-hidden="true" />;
    case 'starters':
      return <Flame className={className} aria-hidden="true" />;
    case 'main_course':
      return <Utensils className={className} aria-hidden="true" />;
    case 'desserts':
      return <CakeSlice className={className} aria-hidden="true" />;
    case 'cold_drinks':
      return <CupSoda className={className} aria-hidden="true" />;
    case 'juices':
      return <Citrus className={className} aria-hidden="true" />;
    case 'mocktails':
      return <Wine className={className} aria-hidden="true" />;
    case 'shakes':
      return <IceCreamBowl className={className} aria-hidden="true" />;
    case 'tea_coffee':
      return <Coffee className={className} aria-hidden="true" />;
    case 'water':
      return <Droplets className={className} aria-hidden="true" />;
    case 'utensils':
    default:
      return name === 'mocktails' ? (
        <Sparkles className={className} aria-hidden="true" />
      ) : name === 'water' ? (
        <GlassWater className={className} aria-hidden="true" />
      ) : (
        <UtensilsCrossed className={className} aria-hidden="true" />
      );
  }
}
