import { MainShell } from '@/features/app-shell/MainShell';
import { OnboardingScreen } from '@/features/onboarding/OnboardingScreen';
import { OnboardingSuccess } from '@/features/onboarding/OnboardingSuccess';
import { Platform } from 'react-native';

import { useAppStore } from '@/store/appStore';
import { useSettingsStore } from '@/store/settingsStore';

import { AppDataGate } from './AppDataGate';

/**
 * Dev-only visual QA (web): `/?fontScale=1.3` simulates a large system font on the real app,
 * like the preview's font tool. Never active in production builds or on devices.
 */
if (__DEV__ && Platform.OS === 'web' && typeof window !== 'undefined') {
  const scale = Number(new URLSearchParams(window.location.search).get('fontScale'));
  if (scale >= 1 && scale <= 3) useSettingsStore.getState().setFontScaleOverride(scale);
}

/** Entry of the real app: database gate, then onboarding until it completes, then the tabs. */
export function AppRoot() {
  return (
    <AppDataGate>
      <OnboardedSwitch />
    </AppDataGate>
  );
}

function OnboardedSwitch() {
  const onboarded = useAppStore((s) => Boolean(s.settings?.onboardingCompletedAt));
  // Set only together with the committed settings (session-only), so a reopened app goes
  // straight to the dashboard and the success screen never appears for an unsaved plan.
  const success = useAppStore((s) => s.onboardingSuccess);
  const dismiss = useAppStore((s) => s.dismissOnboardingSuccess);
  if (!onboarded) return <OnboardingScreen />;
  if (success) return <OnboardingSuccess plan={success} onDone={dismiss} />;
  return <MainShell />;
}
