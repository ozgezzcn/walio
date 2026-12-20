import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { categoryIcons, DEFAULT_CATEGORIES } from '@/features/categories/categoryVisuals';
import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import type { CategoryColorKey } from '@/theme/tokens/colors';
import { radius, spacing } from '@/theme/tokens/layout';
import { duration, easing, spring, stagger } from '@/theme/tokens/motion';
import { Reveal } from '@/ui/animations/Reveal';
import { SegmentRing } from '@/ui/charts/SegmentRing';
import { CategoryIcon } from '@/ui/components/CategoryIcon';
import { ProgressBar } from '@/ui/components/ProgressBar';
import { AnimatedAmount } from '@/ui/typography/AnimatedAmount';
import { Text } from '@/ui/typography/Text';

import { DEMO, demoMonth } from './demoMonth';

/**
 * Stage start times (ms). 1 icons · 2 icons become the ring · 3 dashboard · 4 sample expense ·
 * 5 numbers update. Everything settles in about 2.4 s; the form below is usable from the start.
 */
const STAGE_AT = [0, 120, 500, 850, 1350, 1600] as const;
const FINAL_STAGE = STAGE_AT.length - 1;
const ICON_TILE = 24;
const BAR_HEIGHT = 4;
const EXPENSE_RISE = 6;

type Props = {
  format: MoneyFormat;
  nameOf: (key: string) => string;
  compact: boolean;
  /** Smallest screens: no category bars (amount, ring and the sample expense stay). */
  tiny: boolean;
  ringSize: number;
};

/** Welcome illustration: category icons turn into the budget ring, then one sample expense lands. */
export function WelcomeDemo({ format, nameOf, compact, tiny, ringSize }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [stage, setStage] = useState(reduced ? FINAL_STAGE : 0);
  useEffect(() => {
    if (reduced) return;
    const timers = STAGE_AT.slice(1).map((at, i) => setTimeout(() => setStage(i + 1), at));
    return () => timers.forEach(clearTimeout);
  }, [reduced]);

  // Whole units only: a round sample month reads faster than kuruş, and stays a clear illustration.
  const demoFormat = useMemo<MoneyFormat>(() => ({ ...format, exponent: 0 }), [format]);
  const toUnits = (minor: number) => Math.floor(minor / 100); // demo amounts are defined with 2 decimals
  const month = demoMonth(stage >= 5);
  const stroke = Math.round(ringSize * 0.11);
  const allocated = DEMO.categories.reduce((sum, c) => sum + c.limitMinor, 0);
  const parts = [
    ...DEMO.categories.map((c) => ({
      key: c.key,
      color: theme.categoryColors[c.color].fg,
      weight: c.limitMinor,
    })),
    { key: 'free', color: theme.colors.surfaceMuted, weight: DEMO.limitMinor - allocated },
  ];
  // Bars only where there is room: 375×667 keeps the privacy row fully on the first view.
  const rows = month.rows.slice(0, compact || tiny ? 0 : 2);
  const expenseName = nameOf(DEMO.expense.categoryKey);

  return (
    <View
      style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}
      accessible
      accessibilityLabel={t('onboarding.demoA11y')}
      testID="welcome-demo"
    >
      <View style={styles.top}>
        <View style={styles.flex}>
          <Reveal shown={stage >= 3} style={styles.labelRow}>
            <Text variant="caption" color="textSecondary">
              {t('onboarding.demoRemaining')}
            </Text>
            <View style={[styles.tag, { backgroundColor: theme.colors.surfaceMuted }]}>
              <Text variant="micro" color="textSecondary">
                {t('onboarding.demoTag')}
              </Text>
            </View>
          </Reveal>
          <Reveal shown={stage >= 3}>
            <AnimatedAmount
              amountMinor={toUnits(month.remainingMinor)}
              format={demoFormat}
              variant="amountXL"
              testID="welcome-demo-remaining"
            />
          </Reveal>
        </View>
        <View style={{ width: ringSize, height: ringSize }}>
          {stage >= 2 ? (
            <SegmentRing
              parts={parts}
              size={ringSize}
              strokeWidth={stroke}
              gapDeg={3}
              drawMs={duration.chart}
            />
          ) : null}
          {DEMO.categories.map((c, i) => (
            <OrbitIcon
              key={c.key}
              index={i}
              colorKey={c.color}
              iconKey={c.key}
              midShare={midShare(i)}
              ringSize={ringSize}
              stroke={stroke}
              stage={stage}
            />
          ))}
        </View>
      </View>
      {rows.length > 0 ? (
        <Reveal shown={stage >= 3} style={styles.rows}>
          {rows.map((r) => {
            const meta = DEMO.categories.find((c) => c.key === r.key);
            const color = theme.categoryColors[meta?.color ?? 'slate'].fg;
            return (
              <View key={r.key} style={styles.row}>
                <View style={styles.rowText}>
                  <Text variant="caption" numberOfLines={1} style={styles.flex}>
                    {nameOf(r.key)}
                  </Text>
                  <Text variant="caption" color="textSecondary" style={styles.tabular}>
                    {`${formatMoney(toUnits(r.spentMinor), demoFormat)} / ${formatMoney(toUnits(r.limitMinor), demoFormat)}`}
                  </Text>
                </View>
                <ProgressBar progress={r.spentMinor / r.limitMinor} color={color} height={BAR_HEIGHT} />
              </View>
            );
          })}
        </Reveal>
      ) : null}
      <Reveal
        shown={stage >= 4}
        rise={EXPENSE_RISE}
        style={[styles.expense, { backgroundColor: theme.colors.surfaceMuted }]}
        testID="welcome-demo-expense"
      >
        <CategoryIcon icon={categoryIcons['shopping-cart']} colorKey="green" size={ICON_TILE} />
        <Text variant="caption" style={styles.flex} numberOfLines={1}>
          {expenseName}
        </Text>
        <Text variant="label" style={styles.tabular}>
          {`−${formatMoney(toUnits(DEMO.expense.amountMinor), demoFormat)}`}
        </Text>
      </Reveal>
    </View>
  );
}

/** Middle of category i's arc, as a share of the full circle (true limit ratios). */
function midShare(index: number): number {
  let start = 0;
  for (let i = 0; i < index; i += 1) start += (DEMO.categories[i]?.limitMinor ?? 0) / DEMO.limitMinor;
  return start + (DEMO.categories[index]?.limitMinor ?? 0) / DEMO.limitMinor / 2;
}

type OrbitProps = {
  index: number;
  colorKey: CategoryColorKey;
  iconKey: string;
  midShare: number;
  ringSize: number;
  stroke: number;
  stage: number;
};

/** A category icon sitting on its own arc: pops in (stage 1), then melts into its colour (stage 2). */
function OrbitIcon({ index, colorKey, iconKey, midShare: share, ringSize, stroke, stage }: OrbitProps) {
  const reduced = useReducedMotion();
  const shown = useSharedValue(0);
  const visible = stage >= 1 && stage < 2;
  useEffect(() => {
    if (reduced) {
      shown.set(0);
      return;
    }
    shown.set(
      visible
        ? withDelay(index * stagger.step, withSpring(1, spring.bouncy))
        : withTiming(0, { duration: duration.fast, easing: Easing.bezier(...easing.standard) }),
    );
  }, [index, reduced, shown, visible]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, shown.get()),
    transform: [{ scale: 0.4 + 0.6 * shown.get() }],
  }));
  const r = (ringSize - stroke) / 2;
  const angle = share * 2 * Math.PI - Math.PI / 2;
  const left = ringSize / 2 + r * Math.cos(angle) - ICON_TILE / 2;
  const top = ringSize / 2 + r * Math.sin(angle) - ICON_TILE / 2;
  const icon = DEFAULT_CATEGORIES.find((c) => c.key === iconKey)?.icon ?? 'wallet';
  return (
    <Animated.View style={[styles.orbit, { left, top }, style]} aria-hidden>
      <CategoryIcon icon={categoryIcons[icon]} colorKey={colorKey} size={ICON_TILE} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: spacing.xl },
  tag: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.full },
  rows: { gap: spacing.sm },
  row: { gap: spacing.xs },
  rowText: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  expense: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
  },
  orbit: { position: 'absolute' },
  tabular: { fontVariant: ['tabular-nums'] },
});
