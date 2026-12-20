import {
  auroraCategoryColors,
  auroraPalette,
  midnightCategoryColors,
  midnightPalette,
  type CategoryColor,
  type CategoryColorKey,
} from '../tokens/colors';

export type ThemeName = 'aurora' | 'midnight';
export type ThemePreference = 'system' | 'light' | 'dark';

export type ThemeColors = { readonly [K in keyof typeof auroraPalette]: string };

export type ElevationStyle = {
  shadowColor: string;
  shadowOpacity: number;
  shadowRadius: number;
  shadowOffset: { width: number; height: number };
  elevation: number;
};

export type Theme = {
  name: ThemeName;
  isDark: boolean;
  colors: ThemeColors;
  /** Chart / category palette (chartPalette). */
  categoryColors: Record<CategoryColorKey, CategoryColor>;
  /** Hero ring gradient stops. The only gradient in the UI (DESIGN_SYSTEM §2.1). */
  ringGradient: readonly [string, string];
  elevation: { e1: ElevationStyle; e2: ElevationStyle };
};

const none: ElevationStyle = {
  shadowColor: '#000000',
  shadowOpacity: 0,
  shadowRadius: 0,
  shadowOffset: { width: 0, height: 0 },
  elevation: 0,
};

export const aurora: Theme = {
  name: 'aurora',
  isDark: false,
  colors: auroraPalette,
  categoryColors: auroraCategoryColors,
  ringGradient: ['#6447F0', '#B39CFF'],
  elevation: {
    e1: {
      shadowColor: auroraPalette.shadow,
      shadowOpacity: 0.06,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 },
      elevation: 1,
    },
    e2: {
      shadowColor: auroraPalette.shadow,
      shadowOpacity: 0.12,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 8 },
      elevation: 6,
    },
  },
};

/** Midnight uses surface steps instead of shadows (DESIGN_SYSTEM §4). */
export const midnight: Theme = {
  name: 'midnight',
  isDark: true,
  colors: midnightPalette,
  categoryColors: midnightCategoryColors,
  ringGradient: ['#4C8DFF', '#22D3EE'],
  elevation: { e1: none, e2: none },
};

export const themes: Record<ThemeName, Theme> = { aurora, midnight };

/** Resolves the user preference against the OS scheme. */
export function resolveThemeName(
  preference: ThemePreference,
  systemScheme: 'light' | 'dark' | null | undefined,
): ThemeName {
  if (preference === 'light') return 'aurora';
  if (preference === 'dark') return 'midnight';
  return systemScheme === 'dark' ? 'midnight' : 'aurora';
}
