import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { useSettingsStore } from '@/store/settingsStore';

/** Single entry point for haptics; respects the user setting (SE-4). Map: MOTION_GUIDELINES §4. */
function enabled(): boolean {
  return Platform.OS !== 'web' && useSettingsStore.getState().hapticsEnabled;
}

function ignore(): void {
  // Haptics are best-effort feedback; failures must never affect the action.
}

export const haptics = {
  selection(): void {
    if (enabled()) Haptics.selectionAsync().catch(ignore);
  },
  success(): void {
    if (enabled()) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(ignore);
  },
  warning(): void {
    if (enabled()) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(ignore);
  },
  error(): void {
    if (enabled()) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(ignore);
  },
  impact(): void {
    if (enabled()) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(ignore);
  },
};
