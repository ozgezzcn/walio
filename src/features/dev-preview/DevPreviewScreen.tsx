import ChartPie from 'lucide-react-native/icons/chart-pie';
import History from 'lucide-react-native/icons/rotate-ccw-clock';
import House from 'lucide-react-native/icons/house';
import Wallet from 'lucide-react-native/icons/wallet';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { useMoneyFormat } from '@/hooks/useMoneyFormat';
import { useSettingsStore } from '@/store/settingsStore';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { spacing } from '@/theme/tokens/layout';
import { duration } from '@/theme/tokens/motion';
import { BOTTOM_NAV_ADD_OVERHANG, BOTTOM_NAV_HEIGHT, BottomNav, type NavItem } from '@/ui/layout/BottomNav';
import { haptics } from '@/utils/haptics';

import { PreviewHeader } from './components/PreviewHeader';
import { QuickExpenseSheet } from './components/QuickExpenseSheet';
import { isPreviewScenario } from './mockData';
import { usePreviewStore } from './previewStore';
import { AnalysisTab } from './tabs/AnalysisTab';
import { BudgetTab } from './tabs/BudgetTab';
import { HistoryTab } from './tabs/HistoryTab';
import { SummaryTab } from './tabs/SummaryTab';
import { usePreviewDashboard } from './usePreviewDashboard';

type TabKey = 'summary' | 'budget' | 'analysis' | 'history';
const TAB_KEYS: readonly TabKey[] = ['summary', 'budget', 'analysis', 'history'];

/**
 * Development preview: the dashboard on demo data (scenarios for visual QA) inside the
 * bottom navigation. Tabs stay mounted (hidden, not unmounted) so switching back never replays
 * entrance animations and keeps scroll position.
 */
export function DevPreviewScreen() {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const format = useMoneyFormat();
  const { summary, today, daysLeft, dailyAvailableMinor } = usePreviewDashboard();
  const expenses = usePreviewStore((s) => s.expenses);
  const loadScenario = usePreviewStore((s) => s.loadScenario);
  // Visual QA deep link on web: `?scenario=over` loads a demo state (dev preview only).
  useEffect(() => {
    const scenario = webSearchParam('scenario');
    if (isPreviewScenario(scenario)) loadScenario(scenario);
  }, [loadScenario]);
  const setThemePreference = useSettingsStore((s) => s.setThemePreference);
  const [tab, setTab] = useState<TabKey>('summary');
  const [sheetVisible, setSheetVisible] = useState(false);
  const [valueDelay, setValueDelay] = useState(0);
  // A new entry session (fresh form + idempotency key) starts only after a save; dismissing
  // the sheet keeps the draft for the next open.
  const [sessionKey, setSessionKey] = useState(0);
  const savedRef = useRef(false);
  const scrollRefs = useRef<Partial<Record<TabKey, ScrollViewInstance | null>>>({});

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-US' : 'tr-TR', {
        month: 'long',
        year: 'numeric',
      }).format(new Date(today.year, today.month - 1, 1)),
    [i18n.language, today.month, today.year],
  );

  const navItems = useMemo(
    () =>
      [
        { key: 'summary', label: t('nav.summary'), icon: House },
        { key: 'budget', label: t('nav.budget'), icon: Wallet },
        { key: 'analysis', label: t('nav.analysis'), icon: ChartPie, badge: t('nav.soon') },
        { key: 'history', label: t('nav.history'), icon: History },
      ] as const satisfies readonly NavItem<TabKey>[],
    [t],
  );

  const onSelectTab = useCallback(
    (key: TabKey) => {
      haptics.selection();
      // Re-tapping the active tab scrolls it to the top (platform convention).
      if (key === tab) scrollRefs.current[key]?.scrollTo({ y: 0, animated: true });
      setTab(key);
    },
    [tab],
  );
  const toggleTheme = useCallback(
    () => setThemePreference(theme.isDark ? 'light' : 'dark'),
    [setThemePreference, theme.isDark],
  );
  const openSheet = useCallback(() => {
    haptics.impact();
    setValueDelay(0);
    if (savedRef.current) {
      savedRef.current = false;
      setSessionKey((k) => k + 1);
    }
    setSheetVisible(true);
  }, []);
  const closeSheet = useCallback(() => setSheetVisible(false), []);
  const onSaved = useCallback(() => {
    savedRef.current = true;
    setValueDelay(duration.afterSaveDelay);
  }, []);

  const bottomPadding =
    BOTTOM_NAV_HEIGHT + BOTTOM_NAV_ADD_OVERHANG + Math.max(insets.bottom, spacing.md) + spacing.lg;

  const renderTab = (key: TabKey) => {
    switch (key) {
      case 'summary':
        return (
          <SummaryTab
            summary={summary}
            dailyAvailableMinor={dailyAvailableMinor}
            daysLeft={daysLeft}
            format={format}
            delayMs={valueDelay}
          />
        );
      case 'budget':
        return <BudgetTab summary={summary} format={format} />;
      case 'analysis':
        return <AnalysisTab />;
      case 'history':
        return <HistoryTab expenses={expenses} format={format} />;
      default: {
        const exhaustive: never = key;
        return exhaustive;
      }
    }
  };

  return (
    <View style={styles.root}>
      {TAB_KEYS.map((key) => (
        <ScrollView
          key={key}
          ref={(node) => {
            scrollRefs.current[key] = node;
          }}
          testID={`tab-${key}`}
          style={[StyleSheet.absoluteFill, key === tab ? null : styles.hidden]}
          aria-hidden={key !== tab || sheetVisible}
          scrollIndicatorInsets={{ bottom: bottomPadding - spacing.lg }}
          contentContainerStyle={[
            styles.content,
            { paddingTop: insets.top + spacing.md, paddingBottom: bottomPadding },
          ]}
        >
          {key === 'summary' ? <PreviewHeader monthLabel={monthLabel} onToggleTheme={toggleTheme} /> : null}
          {renderTab(key)}
        </ScrollView>
      ))}

      <View style={styles.navLayer} aria-hidden={sheetVisible}>
        <BottomNav
          items={navItems}
          active={tab}
          onSelect={onSelectTab}
          onAdd={openSheet}
          addLabel={t('nav.add')}
          accessibilityLabel={t('nav.label')}
          bottomInset={insets.bottom}
        />
      </View>

      <QuickExpenseSheet
        key={sessionKey}
        visible={sheetVisible}
        onClose={closeSheet}
        onSaved={onSaved}
        summary={summary}
        format={format}
      />
    </View>
  );
}

function webSearchParam(name: string): string | null {
  if (Platform.OS !== 'web' || typeof globalThis.location === 'undefined') return null;
  return new URLSearchParams(globalThis.location.search).get(name);
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hidden: { display: 'none' },
  navLayer: { ...StyleSheet.absoluteFill, pointerEvents: 'box-none' },
  content: { paddingHorizontal: spacing.lg, gap: spacing.lg },
});
