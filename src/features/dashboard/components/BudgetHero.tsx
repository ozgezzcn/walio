import CircleAlert from 'lucide-react-native/icons/circle-exclamation-point';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import Gauge from 'lucide-react-native/icons/gauge';
import TrendingUp from 'lucide-react-native/icons/trending-up';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { monthState, type MonthState, type MonthSummary } from '@/domain/calculations/budget';
import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import type { BudgetPace } from '@/domain/calculations/pace';
import { formatPermille, overPermille, usedPermille } from '@/domain/calculations/percent';
import { toMinor } from '@/domain/models/money';
import { useReducedMotion, useStackedRows, useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing } from '@/theme/tokens/layout';
import { sectionEntrance } from '@/ui/animations/motion';
import { ProgressBar } from '@/ui/components/ProgressBar';
import { AnimatedAmount } from '@/ui/typography/AnimatedAmount';
import { Text } from '@/ui/typography/Text';

type Props = {
  summary: MonthSummary;
  dailyAvailableMinor: number;
  daysLeft: number;
  format: MoneyFormat;
  delayMs: number;
  /**
   * Month relative to today (R1): `current` shows today's allowance, `past` the month result,
   * `future` the planned amount per day. Never "today you can spend" outside the current month.
   */
  period?: 'current' | 'past' | 'future';
  /** R7 statement (current month); `none` shows nothing. */
  pace?: BudgetPace;
  /** Section entrance (first dashboard visit of the session only). */
  animateEntrance?: boolean;
};

const BAR_HEIGHT = 10;

type Tone = 'primary' | 'warning' | 'danger';

function toneOf(summary: MonthSummary): Tone {
  if (summary.status === 'over' || summary.status === 'unbudgeted') return 'danger';
  return summary.status === 'warning' ? 'warning' : 'primary';
}

/**
 * Remaining-first hero. The remaining amount owns a full-width line (fit-scales,
 * never clips). One consumption bar (spent of the monthly limit, never the category split) with
 * spent and budget under the bar's two ends; the pill says how much is left (P6, floored) or how
 * far the limit is exceeded (P6a). Today's allowance (R1/R6) and one R7 statement follow.
 */
export function BudgetHero({
  summary,
  dailyAvailableMinor,
  daysLeft,
  format,
  delayMs,
  period = 'current',
  pace = { kind: 'none' },
  animateEntrance = true,
}: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { t, i18n } = useTranslation();
  const stacked = useStackedRows();
  const locale = i18n.language === 'en' ? 'en' : 'tr';
  const state = monthState(summary);
  const over = summary.remainingMinor < 0;
  const spentOut = state === 'exact' || over;
  const tone = toneOf(summary);
  const toneColor = theme.colors[tone];
  // Left while something is left; exactly used up → %100 used; over → how far ABOVE the limit
  // (10.450 of 10.000 → %4,5 over, P6a), never the used share (%104,5).
  const percent = over
    ? formatPermille(overPermille(summary.limitMinor, summary.spentMinor), locale, true)
    : spentOut
      ? formatPermille(summary.usedPermille, locale, summary.spentMinor > 0)
      : formatPermille(
          usedPermille(summary.limitMinor, toMinor(Math.max(0, summary.remainingMinor))),
          locale,
          summary.remainingMinor > 0,
        );
  const pillSoft =
    tone === 'danger'
      ? theme.colors.dangerSoft
      : tone === 'warning'
        ? theme.colors.warningSoft
        : theme.colors.primarySoft;

  return (
    <Animated.View
      entering={animateEntrance ? sectionEntrance(1, reduced) : undefined}
      style={[
        styles.card,
        { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
        theme.elevation.e1,
      ]}
      testID="budget-hero"
    >
      <View style={styles.labelRow}>
        <View style={styles.label}>
          {/* Over budget = icon + text + color (never color alone). */}
          {over ? (
            <CircleAlert size={iconSize.sm} color={theme.colors.danger} strokeWidth={iconStrokeWidth} />
          ) : null}
          <Text variant="label" color={over ? 'danger' : 'textSecondary'} style={styles.flexText}>
            {over ? t('hero.overLabel') : t('hero.remaining')}
          </Text>
        </View>
        <View
          style={[styles.pill, { backgroundColor: pillSoft }]}
          accessible
          accessibilityLabel={
            over
              ? t('hero.overA11y', { percent })
              : spentOut
                ? t('hero.percentA11y', { percent })
                : t('hero.leftA11y', { percent })
          }
        >
          <Text
            variant="label"
            color={tone === 'primary' ? 'primary' : tone}
            testID="hero-percent"
            aria-hidden
          >
            {percent}
          </Text>
          <Text variant="caption" color={tone === 'primary' ? 'primary' : tone} aria-hidden>
            {spentOut ? (over ? t('hero.ringOver') : t('hero.used')) : t('hero.left')}
          </Text>
        </View>
      </View>

      <AnimatedAmount
        testID="hero-remaining"
        amountMinor={over ? -summary.remainingMinor : summary.remainingMinor}
        format={format}
        variant="amountXL"
        fractionVariant="title"
        color={over ? 'danger' : 'textPrimary'}
        fit
        delayMs={delayMs}
        style={styles.amount}
      />

      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('hero.barA11y', {
          limit: formatMoney(summary.limitMinor, format),
          spent: formatMoney(summary.spentMinor, format),
          remaining: formatMoney(summary.remainingMinor, format),
        })}
        accessibilityValue={{
          min: 0,
          max: 100,
          now: Math.min(100, Math.floor(summary.usedPermille / 10)),
          text: t('hero.percentA11y', {
            percent: formatPermille(summary.usedPermille, locale, summary.spentMinor > 0),
          }),
        }}
        style={styles.barWrap}
        testID="hero-bar"
      >
        <ProgressBar
          progress={summary.usedPermille / 1000}
          color={toneColor}
          height={BAR_HEIGHT}
          delayMs={delayMs}
        />
      </View>

      <View style={styles.ends}>
        <End label={t('hero.spent')}>
          <AnimatedAmount
            testID="hero-spent"
            amountMinor={summary.spentMinor}
            format={format}
            variant="amountS"
            fit
            delayMs={delayMs}
          />
        </End>
        <End label={t('hero.budgetLabel')} right>
          <AnimatedAmount
            testID="hero-limit"
            amountMinor={summary.limitMinor}
            format={format}
            variant="amountS"
            align="right"
            fit
          />
        </End>
      </View>

      {period === 'past' ? (
        <PastResult remainingMinor={summary.remainingMinor} format={format} />
      ) : spentOut ? (
        <OverNotice
          state={state}
          overText={formatMoney(-summary.remainingMinor, format)}
          daysLeft={daysLeft}
        />
      ) : (
        <View
          style={[
            styles.daily,
            stacked ? styles.dailyStacked : null,
            { backgroundColor: theme.colors.primarySoft },
          ]}
        >
          <View style={styles.flexText}>
            <Text variant="label" color="textPrimary">
              {period === 'future' ? t('dashboard.futurePerDay') : t('hero.dailyAvailable')}
            </Text>
            {period === 'current' ? (
              <Text variant="caption" color="textSecondary">
                {t('hero.daysLeft', { count: daysLeft })}
              </Text>
            ) : null}
          </View>
          <AnimatedAmount
            testID="hero-daily"
            amountMinor={dailyAvailableMinor}
            format={format}
            variant="amountM"
            color="primary"
            align={stacked ? 'left' : 'right'}
            delayMs={delayMs}
            style={styles.noShrink}
          />
        </View>
      )}

      {period === 'current' ? <PaceLine pace={pace} /> : null}
    </Animated.View>
  );
}

/** R7 line for the statements the notices above do not already make (on track / ahead / near). */
function PaceLine({ pace }: { pace: BudgetPace }) {
  const theme = useTheme();
  const { t } = useTranslation();
  if (pace.kind !== 'on-track' && pace.kind !== 'ahead' && pace.kind !== 'near-limit') return null;
  const tone = pace.kind === 'on-track' ? 'success' : 'warning';
  const Icon = pace.kind === 'on-track' ? CircleCheck : pace.kind === 'ahead' ? TrendingUp : Gauge;
  const text =
    pace.kind === 'on-track'
      ? t('hero.paceOnTrack')
      : pace.kind === 'ahead'
        ? t('hero.paceAhead')
        : t('hero.paceNear');
  return (
    <View style={styles.pace} testID={`hero-pace-${pace.kind}`} accessibilityLiveRegion="polite">
      <Icon size={iconSize.sm} color={theme.colors[tone]} strokeWidth={iconStrokeWidth} />
      <Text variant="caption" color={tone} style={styles.flexText}>
        {text}
      </Text>
    </View>
  );
}

/**
 * Replaces "today you can spend" once the month is used up: a daily allowance of zero says
 * nothing, the overage and the days still to go do (icon + text + color).
 */
function OverNotice({
  state,
  overText,
  daysLeft,
}: {
  state: MonthState;
  overText: string;
  daysLeft: number;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const exact = state === 'exact';
  const tone = exact ? 'warning' : 'danger';
  const Icon = exact ? CircleCheck : CircleAlert;
  const message =
    state === 'exact'
      ? t('hero.exactNotice')
      : state === 'extreme'
        ? `${t('hero.overNotice', { amount: overText })} ${t('hero.extremeNotice')}`
        : t('hero.overNotice', { amount: overText });
  return (
    <View
      testID="hero-notice"
      accessibilityRole="text"
      style={[styles.notice, { backgroundColor: exact ? theme.colors.warningSoft : theme.colors.dangerSoft }]}
    >
      <Icon size={iconSize.md} color={theme.colors[tone]} strokeWidth={iconStrokeWidth} />
      <View style={styles.flexText}>
        <Text variant="label" color={tone}>
          {message}
        </Text>
        {daysLeft > 0 ? (
          <Text variant="caption" color="textSecondary">
            {t('hero.daysLeftSentence', { count: daysLeft })}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** Past months: the final result instead of an allowance (R1). */
function PastResult({ remainingMinor, format }: { remainingMinor: number; format: MoneyFormat }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const over = remainingMinor < 0;
  const message =
    remainingMinor === 0
      ? t('dashboard.pastExact')
      : over
        ? t('dashboard.pastOver', { amount: formatMoney(-remainingMinor, format) })
        : t('dashboard.pastUnder', { amount: formatMoney(remainingMinor, format) });
  const Icon = over ? CircleAlert : CircleCheck;
  return (
    <View
      testID="hero-past-result"
      style={[styles.notice, { backgroundColor: over ? theme.colors.dangerSoft : theme.colors.primarySoft }]}
    >
      <Icon
        size={iconSize.md}
        color={over ? theme.colors.danger : theme.colors.primary}
        strokeWidth={iconStrokeWidth}
      />
      <View style={styles.flexText}>
        <Text variant="caption" color="textSecondary">
          {t('dashboard.pastResult')}
        </Text>
        <Text variant="label" color={over ? 'danger' : 'textPrimary'}>
          {message}
        </Text>
      </View>
    </View>
  );
}

function End({ label, right, children }: { label: string; right?: boolean; children: ReactNode }) {
  return (
    // Columns stretch: `fit` measures the full column width (a shrink-wrapped column would
    // scale the amount down to nothing).
    <View style={styles.end}>
      <Text variant="caption" color="textSecondary" style={right ? styles.rightText : null}>
        {label}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.md,
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  label: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  pill: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs / 2,
    borderRadius: radius.full,
    flexShrink: 0,
  },
  amount: { alignSelf: 'stretch', marginTop: -spacing.sm },
  barWrap: { justifyContent: 'center', paddingVertical: spacing.xs },
  ends: { flexDirection: 'row', gap: spacing.md, marginTop: -spacing.xs },
  end: { flex: 1, minWidth: 0, gap: 2 },
  rightText: { textAlign: 'right' },
  daily: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  dailyStacked: { flexDirection: 'column', alignItems: 'stretch', gap: spacing.xs },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  pace: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: -spacing.xs },
  flexText: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  noShrink: { flexShrink: 0 },
});
