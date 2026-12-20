import { create } from 'zustand';

import i18n, { resolveLanguage, type LanguageSetting } from '@/i18n';
import type { ThemePreference } from '@/theme/themes';

export type ReducedMotionSetting = 'system' | 'on' | 'off';

type SettingsState = {
  themePreference: ThemePreference;
  reducedMotion: ReducedMotionSetting;
  hapticsEnabled: boolean;
  language: LanguageSetting;
  /** Dev-only override of the OS font scale (visual QA); null = follow the device. */
  fontScaleOverride: number | null;
  setThemePreference: (preference: ThemePreference) => void;
  setReducedMotion: (setting: ReducedMotionSetting) => void;
  setHapticsEnabled: (enabled: boolean) => void;
  /** Applies at once (no restart): every screen re-renders through react-i18next. */
  setLanguage: (setting: LanguageSetting) => void;
  setFontScaleOverride: (scale: number | null) => void;
  /** Re-reads the device language when the preference is "system" (app back in foreground). */
  syncSystemLanguage: () => void;
};

/**
 * App preferences, persisted to SQLite (SE-1, SE-4, SE-5).
 */
export const useSettingsStore = create<SettingsState>()((set, get) => ({
  themePreference: 'system',
  reducedMotion: 'system',
  hapticsEnabled: true,
  language: 'system',
  fontScaleOverride: null,
  setThemePreference: (themePreference) => set({ themePreference }),
  setReducedMotion: (reducedMotion) => set({ reducedMotion }),
  setHapticsEnabled: (hapticsEnabled) => set({ hapticsEnabled }),
  setLanguage: (language) => {
    const next = resolveLanguage(language);
    if (i18n.language !== next) void i18n.changeLanguage(next);
    set({ language });
  },
  setFontScaleOverride: (fontScaleOverride) => set({ fontScaleOverride }),
  syncSystemLanguage: () => {
    if (get().language !== 'system') return; // a manual choice is never overridden
    const next = resolveLanguage('system');
    if (i18n.language !== next) void i18n.changeLanguage(next);
  },
}));
