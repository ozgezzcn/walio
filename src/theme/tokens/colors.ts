/**
 * Raw palettes. Only theme definitions in `src/theme/themes` may read this file;
 * components consume colors through `useTheme()` (docs/DESIGN_SYSTEM.md §2).
 */

export type CategoryColorKey =
  'violet' | 'blue' | 'cyan' | 'teal' | 'green' | 'amber' | 'orange' | 'rose' | 'pink' | 'slate';

export type CategoryColor = { fg: string; bg: string };

export const categoryColorKeys: readonly CategoryColorKey[] = [
  'violet',
  'blue',
  'cyan',
  'teal',
  'green',
  'amber',
  'orange',
  'rose',
  'pink',
  'slate',
];

export const auroraPalette = {
  background: '#F5F4FA',
  surface: '#FFFFFF',
  elevatedSurface: '#FFFFFF',
  surfaceMuted: '#EFEDF6',
  primary: '#6447F0',
  primarySoft: '#EEEAFF',
  onPrimary: '#FFFFFF',
  secondary: '#A894FF',
  accent: '#8B5CF6',
  textPrimary: '#14122A',
  textSecondary: '#524F69',
  textMuted: '#686583',
  border: '#E8E5F1',
  borderStrong: '#8C88A6',
  success: '#0B7A53',
  warning: '#A15400',
  danger: '#B4243E',
  warningSoft: '#FDF1DC',
  dangerSoft: '#FDE8EC',
  overlay: 'rgba(20, 18, 42, 0.38)',
  shadow: '#3E2AA6',
  glow: 'rgba(100, 71, 240, 0.16)',
} as const;

export const midnightPalette = {
  background: '#060A17',
  surface: '#0D1430',
  elevatedSurface: '#152045',
  surfaceMuted: '#131C3C',
  primary: '#4D8EFF',
  primarySoft: '#14254E',
  onPrimary: '#05102A',
  secondary: '#6E7BFF',
  accent: '#22D3EE',
  textPrimary: '#EDF2FF',
  textSecondary: '#ABB7DA',
  textMuted: '#8B97BD',
  border: '#1E2954',
  borderStrong: '#5A6894',
  success: '#34D399',
  warning: '#FBBF24',
  danger: '#FF6B81',
  warningSoft: '#3A2E12',
  dangerSoft: '#3D1720',
  overlay: 'rgba(2, 4, 12, 0.66)',
  shadow: '#000000',
  glow: 'rgba(77, 142, 255, 0.32)',
} as const;

export const auroraCategoryColors: Record<CategoryColorKey, CategoryColor> = {
  violet: { fg: '#6447F0', bg: '#EEEAFF' },
  blue: { fg: '#2F62D9', bg: '#E3EDFF' },
  cyan: { fg: '#0C7C92', bg: '#DDF6FA' },
  teal: { fg: '#0D7A6E', bg: '#DAF5F1' },
  green: { fg: '#24803A', bg: '#E2F5E5' },
  amber: { fg: '#9A6410', bg: '#FDF1DC' },
  orange: { fg: '#C2521D', bg: '#FDE8DD' },
  rose: { fg: '#C42A45', bg: '#FDE3E8' },
  pink: { fg: '#B02C7C', bg: '#FBE3F1' },
  slate: { fg: '#4F5A73', bg: '#E9ECF2' },
};

export const midnightCategoryColors: Record<CategoryColorKey, CategoryColor> = {
  violet: { fg: '#A08BFF', bg: '#251F4D' },
  blue: { fg: '#5B9DFF', bg: '#16274F' },
  cyan: { fg: '#22D3EE', bg: '#0E3440' },
  teal: { fg: '#2DD4BF', bg: '#0E3833' },
  green: { fg: '#4ADE80', bg: '#123622' },
  amber: { fg: '#FBBF24', bg: '#3A2E12' },
  orange: { fg: '#FB923C', bg: '#3D2414' },
  rose: { fg: '#FF6B81', bg: '#3D1720' },
  pink: { fg: '#F472B6', bg: '#3B1630' },
  slate: { fg: '#A6B3D6', bg: '#1E2747' },
};
