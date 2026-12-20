import { createContext, type ReactNode, useContext, useLayoutEffect, useMemo, useRef } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { clampFontScale, useDeviceFontScale } from '@/hooks/useDeviceFontScale';
import { useReducedMotionPreference } from '@/hooks/useReducedMotionPreference';
import { useSettingsStore } from '@/store/settingsStore';
import { resolveThemeName, themes, type Theme } from '@/theme/themes';
import { duration, easing } from '@/theme/tokens/motion';
import { stackRowsAboveScale, type ScaleRole } from '@/theme/tokens/typography';
import { useAppViewport } from './useAppViewport';

type ThemeContextValue = { theme: Theme; reducedMotion: boolean; fontScale: number };

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Provides the resolved theme. The theme switches immediately (state is truth); a
 * full-screen veil in the previous background color fades out on top, giving a soft
 * dissolve between Aurora and Midnight (MOTION_GUIDELINES: theme transition).
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const preference = useSettingsStore((s) => s.themePreference);
  const systemScheme = useColorScheme();
  const reducedMotion = useReducedMotionPreference();
  const theme = themes[resolveThemeName(preference, systemScheme)];
  const fontScale = useDeviceFontScale();

  const veilOpacity = useSharedValue(0);
  const veilColor = useSharedValue(theme.colors.background);
  const previousTheme = useRef(theme);

  // Layout effect: the veil must cover the new theme before the first paint (no flash).
  useLayoutEffect(() => {
    const previous = previousTheme.current;
    previousTheme.current = theme;
    if (previous.name === theme.name || reducedMotion) return;
    veilColor.set(previous.colors.background);
    veilOpacity.set(1);
    // Built from tokens here (not src/ui helpers): theme sits below ui in the layer order.
    veilOpacity.set(
      withTiming(0, { duration: duration.themeFade, easing: Easing.bezier(...easing.standard) }),
    );
  }, [theme, reducedMotion, veilColor, veilOpacity]);

  const veilStyle = useAnimatedStyle(() => ({
    opacity: veilOpacity.get(),
    backgroundColor: veilColor.get(),
  }));

  const value = useMemo(() => ({ theme, reducedMotion, fontScale }), [theme, reducedMotion, fontScale]);

  return (
    <ThemeContext.Provider value={value}>
      <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
        {children}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, veilStyle]} />
      </View>
    </ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx.theme;
}

/** Effective reduced-motion flag (system + in-app override). */
export function useReducedMotion(): boolean {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useReducedMotion must be used inside ThemeProvider');
  return ctx.reducedMotion;
}

const styles = StyleSheet.create({ root: { flex: 1 } });

/** Font scale for a text role: device scale (or dev override), clamped per role (D-030). */
export function useFontScale(role: ScaleRole): number {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useFontScale must be used inside ThemeProvider');
  return clampFontScale(ctx.fontScale, role);
}

/**
 * True when large text needs rows to stack (label above amount) to keep whole words. The scale is
 * normalised to a 390 pt reference width, so a narrow phone stacks earlier than a wide one.
 */
export function useStackedRows(): boolean {
  const scale = useFontScale('text');
  const { width } = useAppViewport();
  return (scale * REFERENCE_WIDTH) / Math.max(width, 1) > stackRowsAboveScale;
}

const REFERENCE_WIDTH = 390;
