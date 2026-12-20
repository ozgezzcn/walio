import Sparkles from 'lucide-react-native/icons/sparkles';
import Undo2 from 'lucide-react-native/icons/undo-2';
import { useCallback, useMemo, useRef, useState, type RefObject } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { suggestionDiff, suggestionFor, suggestionStepMinor } from '@/domain/calculations/allocation';
import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { toMinor } from '@/domain/models/money';
import { suggestionWeight } from '@/features/categories/categoryVisuals';
import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing } from '@/theme/tokens/layout';
import { duration } from '@/theme/tokens/motion';
import { typography } from '@/theme/tokens/typography';
import { AllocationDonut } from '@/ui/charts/AllocationDonut';
import { donutModel, UNALLOCATED_ID } from '@/ui/charts/donutGeometry';
import { Button } from '@/ui/components/Button';
import { AnimatedAmount } from '@/ui/typography/AnimatedAmount';
import { Text } from '@/ui/typography/Text';

import { AllocationRow } from '../allocate/AllocationRow';
import { shareOfLimit } from '../allocate/sharePercent';
import type { DraftCategory } from '../onboardingDraft';
import { useAppViewport } from '@/theme/providers/useAppViewport';

/** Advance of one tabular digit relative to the font size, for the static centre size choice. */
const DIGIT_WIDTH_RATIO = 0.62;
/** Room kept above a row scrolled into view, so the sticky summary never covers it. */
const SCROLL_MARGIN = 72;

type Props = {
  /** Selected categories only, in display order. */
  categories: readonly DraftCategory[];
  limitMinor: number;
  format: MoneyFormat;
  scrollRef: RefObject<ScrollViewInstance | null>;
  /** Bottom of the donut block, for the sticky summary threshold. */
  onSummaryBottom: (y: number) => void;
  canUndo: boolean;
  onApplySuggestion: (amountsById: ReadonlyMap<string, number>) => void;
  onUndo: () => void;
  onChange: (id: string, valueMinor: number) => void;
  onEdit: (id: string) => void;
};

/**
 * Allocation: true-ratio donut (tap a segment → its share, list scrolls to the row),
 * limit and allocated figures, a suggestion that is previewed (old → new per row and in total)
 * and only applied on request (undoable), and one row per category with an exact amount and a
 * slider on the same state. Nothing is ever redistributed automatically.
 */
export function AllocateStep({
  categories,
  limitMinor,
  format,
  scrollRef,
  onSummaryBottom,
  canUndo,
  onApplySuggestion,
  onUndo,
  onChange,
  onEdit,
}: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'en' ? 'en' : 'tr';
  const { width } = useAppViewport();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preview, setPreview] = useState<ReadonlyMap<string, number> | null>(null);
  const rowY = useRef(new Map<string, number>());
  const listY = useRef(0);

  const allocatedMinor = categories.reduce((sum, c) => sum + c.limitMinor, 0);
  const unallocatedMinor = limitMinor - allocatedMinor;
  const over = unallocatedMinor < 0;
  const stepMinor = limitMinor > 0 ? suggestionStepMinor(toMinor(limitMinor), format.exponent) : 0;
  const ring = Math.round(Math.min(168, Math.max(116, width * 0.36)));
  const stroke = Math.round(ring * 0.1);
  const model = useMemo(
    () =>
      donutModel(
        categories.map((c) => ({ id: c.id, amountMinor: c.limitMinor })),
        limitMinor,
      ),
    [categories, limitMinor],
  );
  const colorOf = (id: string) => {
    if (id === UNALLOCATED_ID) return theme.colors.border;
    const c = categories.find((x) => x.id === id);
    return c ? theme.categoryColors[c.color].fg : theme.colors.border;
  };
  const selected = categories.find((c) => c.id === selectedId) ?? null;

  const select = (id: string | null) => {
    setSelectedId(id);
    if (id === null || id === UNALLOCATED_ID) return;
    const y = rowY.current.get(id);
    if (y !== undefined)
      scrollRef.current?.scrollTo({ y: Math.max(0, listY.current + y - SCROLL_MARGIN), animated: !reduced });
  };
  const onRowLayout = useCallback((id: string, y: number) => rowY.current.set(id, y), []);

  const openPreview = () => {
    if (limitMinor <= 0) return;
    const proposed = suggestionFor(
      toMinor(limitMinor),
      categories.map((c) => c.limitMinor),
      categories.map((c) => suggestionWeight(c.key)),
      toMinor(stepMinor),
    );
    setPreview(new Map(categories.map((c, i) => [c.id, proposed[i] ?? c.limitMinor])));
  };
  const diff = preview
    ? suggestionDiff(
        categories.map((c) => c.limitMinor),
        categories.map((c) => preview.get(c.id) ?? c.limitMinor),
      )
    : null;

  const centerAmount = over ? -unallocatedMinor : unallocatedMinor;
  const centerVariant = fitsVariant(formatMoney(centerAmount, format), ring - 2 * stroke - spacing.md);

  return (
    <View style={styles.root}>
      <View
        style={styles.summary}
        onLayout={(e: LayoutChangeEvent) =>
          onSummaryBottom(e.nativeEvent.layout.y + e.nativeEvent.layout.height)
        }
      >
        <AllocationDonut
          model={model}
          size={ring}
          strokeWidth={stroke}
          colorOf={colorOf}
          selectedId={selectedId}
          onSelect={select}
          accessibilityLabel={`${t('onboarding.allocated')} ${formatMoney(allocatedMinor, format)}`}
          testID="alloc-donut"
        >
          {selected ? (
            <Animated.View
              key={selected.id}
              entering={reduced ? undefined : FadeIn.duration(duration.fast)}
              style={styles.centerText}
              accessible
              accessibilityLiveRegion="polite"
              accessibilityLabel={t('onboarding.segmentSelected', {
                name: selected.name,
                amount: formatMoney(selected.limitMinor, format),
                percent: shareOfLimit(selected.limitMinor, limitMinor, locale),
              })}
              testID="alloc-donut-selected"
            >
              <Text variant="micro" color="textSecondary" numberOfLines={1}>
                {selected.name}
              </Text>
              <Text variant="label" style={styles.tabular} numberOfLines={1}>
                {formatMoney(selected.limitMinor, format)}
              </Text>
              <Text variant="micro" color="textSecondary">
                {shareOfLimit(selected.limitMinor, limitMinor, locale)}
              </Text>
            </Animated.View>
          ) : (
            <View style={styles.centerText}>
              <Text variant="micro" color={over ? 'danger' : 'textSecondary'}>
                {over ? t('onboarding.over') : t('onboarding.unallocated')}
              </Text>
              <AnimatedAmount
                amountMinor={centerAmount}
                format={format}
                variant={centerVariant}
                color={over ? 'danger' : 'textPrimary'}
                testID="alloc-unallocated"
              />
            </View>
          )}
        </AllocationDonut>
        <View style={styles.stats}>
          <Stat
            label={t('onboarding.limitLabel')}
            value={formatMoney(limitMinor, format)}
            testID="alloc-limit"
          />
          <Stat
            label={t('onboarding.allocated')}
            value={formatMoney(allocatedMinor, format)}
            danger={over}
            testID="alloc-allocated"
          />
        </View>
      </View>

      {preview && diff ? (
        <Animated.View
          entering={reduced ? undefined : FadeIn.duration(duration.fast)}
          style={[styles.preview, { backgroundColor: theme.colors.primarySoft }]}
          testID="alloc-preview"
        >
          <View style={styles.previewHead}>
            <Sparkles size={iconSize.sm} color={theme.colors.primary} strokeWidth={iconStrokeWidth} />
            <Text variant="label" style={styles.flex}>
              {diff.changes.length === 0
                ? t('onboarding.previewSame')
                : t('onboarding.previewTitle', { count: diff.changes.length })}
            </Text>
          </View>
          <Text variant="caption" color="textSecondary" style={styles.tabular} testID="alloc-preview-totals">
            {t('onboarding.previewTotals', {
              before: formatMoney(diff.allocatedBefore, format),
              after: formatMoney(diff.allocatedAfter, format),
            })}
          </Text>
          <Text variant="caption" color="textSecondary">
            {t('onboarding.previewNote')}
          </Text>
          <View style={styles.actions}>
            <View style={styles.flex}>
              <Button
                label={t('common.cancel')}
                variant="ghost"
                onPress={() => setPreview(null)}
                testID="alloc-preview-cancel"
              />
            </View>
            <View style={styles.flex}>
              <Button
                label={t('onboarding.previewApply')}
                disabled={diff.changes.length === 0}
                onPress={() => {
                  onApplySuggestion(preview);
                  setPreview(null);
                }}
                testID="alloc-preview-apply"
              />
            </View>
          </View>
        </Animated.View>
      ) : canUndo ? (
        <Animated.View
          entering={reduced ? undefined : FadeIn.duration(duration.fast)}
          style={[styles.applied, { borderColor: theme.colors.border }]}
          testID="alloc-applied"
        >
          <Sparkles size={iconSize.sm} color={theme.colors.primary} strokeWidth={iconStrokeWidth} />
          <Text variant="label" style={styles.flex}>
            {t('onboarding.previewApplied')}
          </Text>
          <Button
            label={t('common.undo')}
            icon={Undo2}
            variant="ghost"
            onPress={onUndo}
            testID="alloc-undo"
          />
        </Animated.View>
      ) : (
        <Button
          label={t('onboarding.previewOpen')}
          icon={Sparkles}
          variant="secondary"
          disabled={limitMinor <= 0 || categories.length === 0}
          onPress={openPreview}
          testID="alloc-suggest"
        />
      )}

      <View onLayout={(e: LayoutChangeEvent) => (listY.current = e.nativeEvent.layout.y)}>
        {categories.map((c) => (
          <AllocationRow
            key={c.id}
            category={c}
            limitMinor={limitMinor}
            maxMinor={c.limitMinor + Math.max(0, unallocatedMinor)}
            stepMinor={stepMinor}
            format={format}
            proposedMinor={preview?.get(c.id)}
            highlighted={selectedId === c.id}
            onChange={onChange}
            onEdit={onEdit}
            onRowLayout={onRowLayout}
          />
        ))}
      </View>
    </View>
  );
}

/** Largest amount style that fits the donut hole without rescaling after mount. */
function fitsVariant(text: string, room: number): 'amountM' | 'amountS' {
  return text.length * DIGIT_WIDTH_RATIO * typography.amountM.fontSize <= room ? 'amountM' : 'amountS';
}

function Stat({
  label,
  value,
  danger,
  testID,
}: {
  label: string;
  value: string;
  danger?: boolean;
  testID: string;
}) {
  return (
    <View style={styles.stat}>
      <Text variant="caption" color="textSecondary">
        {label}
      </Text>
      <Text
        variant="headline"
        color={danger ? 'danger' : 'textPrimary'}
        style={styles.tabular}
        testID={testID}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md, paddingTop: spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  centerText: { alignItems: 'center', paddingHorizontal: spacing.xs },
  stats: { flex: 1, minWidth: 0, gap: spacing.md },
  stat: { gap: spacing.xs / 2 },
  tabular: { fontVariant: ['tabular-nums'] },
  preview: { padding: spacing.md, borderRadius: radius.md, gap: spacing.xs },
  previewHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  applied: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
