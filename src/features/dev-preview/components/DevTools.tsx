import RotateCcw from 'lucide-react-native/icons/rotate-ccw';
import { PixelRatio, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useSettingsStore, type ReducedMotionSetting } from '@/store/settingsStore';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { PressableScale } from '@/ui/components/PressableScale';
import { Text } from '@/ui/typography/Text';

import { PREVIEW_SCENARIOS } from '../mockData';
import { usePreviewStore } from '../previewStore';

const NEXT_MOTION: Record<ReducedMotionSetting, ReducedMotionSetting> = {
  system: 'on',
  on: 'off',
  off: 'system',
};

/** Font scales to cycle through for visual QA (null = follow the device). */
const FONT_SCALE_STEPS: readonly (number | null)[] = [null, 1.15, 1.3, 1.5, 2];

/**
 * Development-only controls: demo data reset, reduced motion, haptics, a text-size override
 * for visual QA, demo budget scenarios, and the device's real font scale and window size
 * (clipping diagnostics on physical devices).
 */
export function DevTools() {
  const theme = useTheme();
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const reset = usePreviewStore((s) => s.reset);
  const scenario = usePreviewStore((s) => s.scenario);
  const loadScenario = usePreviewStore((s) => s.loadScenario);
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);
  const setReducedMotion = useSettingsStore((s) => s.setReducedMotion);
  const hapticsEnabled = useSettingsStore((s) => s.hapticsEnabled);
  const setHapticsEnabled = useSettingsStore((s) => s.setHapticsEnabled);
  const fontScaleOverride = useSettingsStore((s) => s.fontScaleOverride);
  const setFontScaleOverride = useSettingsStore((s) => s.setFontScaleOverride);

  const nextFontScale = () => {
    const index = FONT_SCALE_STEPS.indexOf(fontScaleOverride);
    setFontScaleOverride(FONT_SCALE_STEPS[(index + 1) % FONT_SCALE_STEPS.length] ?? null);
  };

  return (
    <View
      testID="dev-tools"
      style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}
    >
      <Text variant="label" color="textSecondary" accessibilityRole="header">
        {t('dev.tools')}
      </Text>
      <Text variant="caption" color="textMuted">
        {t('dev.demoNote')}
      </Text>
      <Row
        label={t('dev.scenario')}
        value={t(`dev.scenarios.${scenario}`)}
        onPress={() => {
          const index = PREVIEW_SCENARIOS.indexOf(scenario);
          const next = PREVIEW_SCENARIOS[(index + 1) % PREVIEW_SCENARIOS.length] ?? 'normal';
          loadScenario(next);
        }}
        testID="dev-scenario"
      />
      <Row
        label={t('dev.reducedMotion')}
        value={t(`dev.motion.${reducedMotion}`)}
        onPress={() => setReducedMotion(NEXT_MOTION[reducedMotion])}
        testID="dev-reduced-motion"
      />
      <Row
        label={t('dev.haptics')}
        value={hapticsEnabled ? t('dev.on') : t('dev.off')}
        onPress={() => setHapticsEnabled(!hapticsEnabled)}
        testID="dev-haptics"
      />
      <Row
        label={t('dev.fontScale')}
        value={fontScaleOverride === null ? t('dev.system') : `${Math.round(fontScaleOverride * 100)} %`}
        onPress={nextFontScale}
        testID="dev-font-scale"
      />
      <Text variant="caption" color="textMuted" testID="dev-diagnostics">
        {t('dev.device', {
          scale: PixelRatio.getFontScale().toFixed(2),
          width: Math.round(width),
          height: Math.round(height),
        })}
      </Text>
      <PressableScale
        testID="dev-reset"
        onPress={() => reset()}
        accessibilityRole="button"
        accessibilityLabel={t('dev.reset')}
        style={[styles.reset, { backgroundColor: theme.colors.primarySoft }]}
      >
        <RotateCcw size={iconSize.sm} color={theme.colors.primary} />
        <Text variant="label" color="primary">
          {t('dev.reset')}
        </Text>
      </PressableScale>
    </View>
  );
}

function Row({
  label,
  value,
  onPress,
  testID,
}: {
  label: string;
  value: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      style={styles.row}
    >
      <Text variant="body" style={styles.rowLabel}>
        {label}
      </Text>
      <Text variant="label" color="primary">
        {value}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    minHeight: touchTarget,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  rowLabel: { flex: 1 },
  reset: {
    minHeight: touchTarget,
    borderRadius: radius.sm,
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.sm,
  },
});
