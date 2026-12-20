import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { useAppStore } from '@/store/appStore';
import { useTheme } from '@/theme/providers/ThemeProvider';

import { requestPersistentStorage, startWebRuntime } from './webRuntime.web';

/**
 * Keeps the browser chrome in step with the app (D-063): document language, status/toolbar colour
 * and page background follow the in-app language and theme; starts the service worker and asks
 * for persistent storage once there is a plan worth keeping.
 */
export function WebAppRuntime() {
  const theme = useTheme();
  const { i18n } = useTranslation();
  const onboarded = useAppStore((s) => Boolean(s.settings?.onboardingCompletedAt));

  useEffect(() => startWebRuntime(), []);

  useEffect(() => {
    document.documentElement.lang = i18n.language;
  }, [i18n.language]);

  useEffect(() => {
    const color = theme.colors.background;
    for (const meta of Array.from(document.querySelectorAll('meta[name="theme-color"]'))) meta.remove();
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = color;
    document.head.appendChild(meta);
    document.documentElement.style.backgroundColor = color;
    document.body.style.backgroundColor = color;
    document.documentElement.style.colorScheme = theme.isDark ? 'dark' : 'light';
  }, [theme]);

  useEffect(() => {
    if (onboarded) void requestPersistentStorage();
  }, [onboarded]);

  return null;
}
