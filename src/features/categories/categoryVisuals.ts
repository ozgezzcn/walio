import Baby from 'lucide-react-native/icons/baby';
import BusFront from 'lucide-react-native/icons/bus-front';
import Car from 'lucide-react-native/icons/car';
import CircleEllipsis from 'lucide-react-native/icons/circle-ellipsis';
import Coffee from 'lucide-react-native/icons/coffee';
import Dumbbell from 'lucide-react-native/icons/dumbbell';
import Fuel from 'lucide-react-native/icons/fuel';
import Gift from 'lucide-react-native/icons/gift';
import GraduationCap from 'lucide-react-native/icons/graduation-cap';
import HeartPulse from 'lucide-react-native/icons/heart-pulse';
import House from 'lucide-react-native/icons/house';
import KeyRound from 'lucide-react-native/icons/key-round';
import PawPrint from 'lucide-react-native/icons/paw-print';
import Plane from 'lucide-react-native/icons/plane';
import Repeat from 'lucide-react-native/icons/repeat';
import Shirt from 'lucide-react-native/icons/shirt';
import ShoppingCart from 'lucide-react-native/icons/shopping-cart';
import Smartphone from 'lucide-react-native/icons/smartphone';
import Sparkles from 'lucide-react-native/icons/sparkles';
import Ticket from 'lucide-react-native/icons/ticket';
import Utensils from 'lucide-react-native/icons/utensils';
import Wallet from 'lucide-react-native/icons/wallet';

import type { Category } from '@/domain/models/budget';
import { categoryColorKeys, type CategoryColorKey } from '@/theme/tokens/colors';
import type { IconComponent } from '@/ui/components/IconButton';

/** Curated icon set for categories (DESIGN_SYSTEM §5). Stored as keys, never components. */
export const categoryIcons = {
  'shopping-cart': ShoppingCart,
  utensils: Utensils,
  'bus-front': BusFront,
  house: House,
  'key-round': KeyRound,
  shirt: Shirt,
  sparkles: Sparkles,
  'heart-pulse': HeartPulse,
  ticket: Ticket,
  'graduation-cap': GraduationCap,
  repeat: Repeat,
  'paw-print': PawPrint,
  plane: Plane,
  'circle-ellipsis': CircleEllipsis,
  coffee: Coffee,
  gift: Gift,
  baby: Baby,
  dumbbell: Dumbbell,
  fuel: Fuel,
  car: Car,
  smartphone: Smartphone,
  wallet: Wallet,
} satisfies Record<string, IconComponent>;

export type CategoryIconKey = keyof typeof categoryIcons;

export const CATEGORY_ICON_KEYS = Object.keys(categoryIcons) as CategoryIconKey[];
export const CATEGORY_COLOR_KEYS = categoryColorKeys;

export type CategoryVisual = {
  icon: CategoryIconKey;
  color: CategoryColorKey;
  /** i18n key under categories.names (demo data only; real categories carry their own name). */
  nameKey?: string;
};

function isCategoryIconKey(key: string): key is CategoryIconKey {
  return key in categoryIcons;
}

function isColorKey(key: string): key is CategoryColorKey {
  return (categoryColorKeys as readonly string[]).includes(key);
}

const visualCache = new Map<string, CategoryVisual>();

/**
 * Stored keys → visual; unknown keys (e.g. from an old backup) fall back instead of crashing.
 * Returns one shared object per icon/color pair, so memoized list rows see a stable prop.
 */
export function visualOf(category: Pick<Category, 'icon' | 'color'>): CategoryVisual {
  const icon = isCategoryIconKey(category.icon) ? category.icon : 'circle-ellipsis';
  const color = isColorKey(category.color) ? category.color : 'slate';
  const key = `${icon}|${color}`;
  let visual = visualCache.get(key);
  if (!visual) {
    visual = { icon, color };
    visualCache.set(key, visual);
  }
  return visual;
}

/**
 * Default categories offered in onboarding (name i18n key, icon, color). `weight` is the share (%)
 * used by the suggested split (D-046): typical Turkish household spending, rounded; selected
 * weights summing below 100 leave the rest unallocated as a buffer.
 */
export const DEFAULT_CATEGORIES: readonly {
  key: string;
  icon: CategoryIconKey;
  color: CategoryColorKey;
  weight: number;
}[] = [
  { key: 'market', icon: 'shopping-cart', color: 'green', weight: 25 },
  { key: 'food', icon: 'utensils', color: 'orange', weight: 15 },
  { key: 'transport', icon: 'bus-front', color: 'blue', weight: 10 },
  { key: 'home', icon: 'house', color: 'violet', weight: 30 },
  { key: 'rent', icon: 'key-round', color: 'teal', weight: 35 },
  { key: 'clothing', icon: 'shirt', color: 'pink', weight: 5 },
  { key: 'care', icon: 'sparkles', color: 'rose', weight: 5 },
  { key: 'health', icon: 'heart-pulse', color: 'rose', weight: 5 },
  { key: 'fun', icon: 'ticket', color: 'pink', weight: 8 },
  { key: 'education', icon: 'graduation-cap', color: 'cyan', weight: 8 },
  { key: 'subscriptions', icon: 'repeat', color: 'amber', weight: 3 },
  { key: 'pets', icon: 'paw-print', color: 'amber', weight: 5 },
  { key: 'travel', icon: 'plane', color: 'cyan', weight: 10 },
  { key: 'other', icon: 'circle-ellipsis', color: 'slate', weight: 5 },
];

/**
 * Pre-selected defaults for a NEW onboarding. Existing users' categories are never
 * touched: this only seeds a fresh onboarding draft.
 */
export const PRESELECTED_CATEGORY_KEYS = [
  'market',
  'food',
  'transport',
  'home',
  'clothing',
  'health',
  'fun',
  'subscriptions',
] as const;

/** Suggested-split weight for a custom category (D-046). */
export const CUSTOM_CATEGORY_WEIGHT = 5;

export function suggestionWeight(key: string | null): number {
  return DEFAULT_CATEGORIES.find((c) => c.key === key)?.weight ?? CUSTOM_CATEGORY_WEIGHT;
}
