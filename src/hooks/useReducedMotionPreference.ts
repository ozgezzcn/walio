import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useReducedMotion as useStartupReducedMotion } from 'react-native-reanimated';

import { useSettingsStore, type ReducedMotionSetting } from '@/store/settingsStore';

/** In-app setting overrides the OS setting unless it is "system" (SE-5). */
export function resolveReducedMotion(setting: ReducedMotionSetting, systemReduced: boolean): boolean {
  if (setting === 'on') return true;
  if (setting === 'off') return false;
  return systemReduced;
}

/**
 * Live reduced-motion preference. Seeded synchronously from Reanimated's startup value (so the
 * first frame already respects the OS setting), then kept live via AccessibilityInfo.
 */
export function useReducedMotionPreference(): boolean {
  const setting = useSettingsStore((s) => s.reducedMotion);
  const startupReduced = useStartupReducedMotion();
  const [systemReduced, setSystemReduced] = useState(startupReduced);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (mounted) setSystemReduced(value);
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemReduced);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return resolveReducedMotion(setting, systemReduced);
}
