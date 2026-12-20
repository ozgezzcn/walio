import X from 'lucide-react-native/icons/x';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutRectangle,
  type NativeScrollEvent,
  type ScrollViewInstance,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { applyAmountKey, formatAmountInput, type AmountKey } from '@/domain/calculations/amountInput';
import { previewExpense, type MonthSummary } from '@/domain/calculations/budget';
import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { parseAmount } from '@/domain/calculations/parseAmount';
import type { CategoryId } from '@/domain/models/budget';
import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing, touchTargetLarge } from '@/theme/tokens/layout';
import { duration } from '@/theme/tokens/motion';
import { fadeIn, fadeOut } from '@/ui/animations/motion';
import { PrimaryButton } from '@/ui/components/Button';
import { IconButton } from '@/ui/components/IconButton';
import { Keypad } from '@/ui/components/Keypad';
import { SuccessCheck } from '@/ui/feedback/SuccessCheck';
import { EdgeFade } from '@/ui/layout/EdgeFade';
import { BottomSheet } from '@/ui/layout/BottomSheet';
import { FitText } from '@/ui/typography/FitText';
import { Text, type TextColor } from '@/ui/typography/Text';
import { haptics } from '@/utils/haptics';
import { newId } from '@/utils/ids';

import { previewCategoryVisuals } from '../mockData';
import { usePreviewStore } from '../previewStore';

import { CategoryChip } from '@/features/expenses/components/CategoryChip';

type Props = {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
  summary: MonthSummary;
  format: MoneyFormat;
};

type Phase = 'editing' | 'saving' | 'success';

/** Below these heights the sheet tightens so Save stays on screen (iPhone SE 667, 320×568). */
const SMALL_SCREEN_HEIGHT = 700;
const TINY_SCREEN_HEIGHT = 620;

function isAtEnd({ contentOffset, contentSize, layoutMeasurement }: NativeScrollEvent): boolean {
  return contentOffset.x + layoutMeasurement.width >= contentSize.width - spacing.sm;
}

export function QuickExpenseSheet({ visible, onClose, onSaved, summary, format }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  // Short phones get shorter keys so Save stays on screen (iPhone SE: 667 pt).
  const keyHeight = windowHeight < SMALL_SCREEN_HEIGHT ? touchTargetLarge : touchTargetLarge + spacing.sm;
  const compact = windowHeight < TINY_SCREEN_HEIGHT;
  const chipScroll = useRef<ScrollViewInstance>(null);
  const chipFrames = useRef<Partial<Record<CategoryId, LayoutRectangle>>>({});
  const [chipViewport, setChipViewport] = useState(0);
  const [chipAtEnd, setChipAtEnd] = useState(false);
  const todayLabel = useMemo(
    () =>
      t('expense.today', {
        date: new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-US' : 'tr-TR', {
          day: 'numeric',
          month: 'long',
        }).format(new Date()),
      }),
    [i18n.language, t],
  );
  const reduced = useReducedMotion();
  const saveExpense = usePreviewStore((s) => s.saveExpense);

  const [input, setInput] = useState('');
  const [categoryId, setCategoryId] = useState<CategoryId | null>(null);
  const [phase, setPhase] = useState<Phase>('editing');
  // One idempotency key per entry session. The parent remounts this component only after a
  // successful save, so an accidental dismiss keeps the draft (amount + category) and its key (C2).
  const [operationId] = useState(newId);
  const phaseRef = useRef<Phase>('editing');
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Tallest the preview area has been: the keypad below must not jump when the hint turns
  // into the two-line preview (or back).
  const [previewMinHeight, setPreviewMinHeight] = useState(0);
  const [restored, setRestored] = useState(false);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setRestored(input.length > 0 || categoryId !== null);
  }

  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );

  const parsed = parseAmount(input.length === 0 ? '0' : input, format.exponent);
  const amountMinor = parsed.ok ? parsed.value : null;
  const canSave = amountMinor !== null && amountMinor > 0 && categoryId !== null && phase === 'editing';

  const preview = useMemo(
    () =>
      // Only while editing: after save, `summary` already contains the new expense.
      phase === 'editing' && categoryId && amountMinor !== null && amountMinor > 0
        ? previewExpense(summary, categoryId, amountMinor)
        : null,
    [amountMinor, categoryId, phase, summary],
  );

  const onKey = useCallback(
    (key: AmountKey) => {
      haptics.selection();
      setInput((current) => applyAmountKey(current, key, format.exponent));
    },
    [format.exponent],
  );

  const onSelectCategory = useCallback(
    (id: CategoryId) => {
      haptics.selection();
      setCategoryId(id);
      // Bring the whole selected chip into view, with a little of its neighbour visible.
      const frame = chipFrames.current[id];
      if (frame && chipViewport > 0) {
        const x = Math.max(0, frame.x + frame.width / 2 - chipViewport / 2);
        chipScroll.current?.scrollTo({ x, animated: !reduced });
      }
    },
    [chipViewport, reduced],
  );

  const onSave = () => {
    // Synchronous in-flight lock: a second tap in the same frame is ignored.
    if (phaseRef.current !== 'editing' || amountMinor === null || amountMinor <= 0 || categoryId === null)
      return;
    phaseRef.current = 'saving';
    setPhase('saving');
    const result = saveExpense({ operationId, amountMinor, categoryId });
    if (result === 'invalid') {
      haptics.error();
      phaseRef.current = 'editing';
      setPhase('editing');
      return;
    }
    phaseRef.current = 'success';
    setPhase('success');
    haptics.success();
    // accessibilityLiveRegion is Android-only; announce explicitly for VoiceOver as well.
    AccessibilityInfo.announceForAccessibility(t('expense.saved'));
    onSaved();
    closeTimer.current = setTimeout(onClose, duration.successHold);
  };

  const categoryName = categoryId
    ? t(`categories.names.${previewCategoryVisuals[categoryId]?.nameKey ?? ''}`)
    : '';
  // What was saved, shown on the success state (amount + category stay in view until close).
  const savedLine =
    phase === 'success' && amountMinor !== null
      ? `${formatMoney(amountMinor, format)} · ${categoryName}`
      : null;
  const statusColor = (status: string | undefined): TextColor =>
    status === 'over' || status === 'unbudgeted'
      ? 'danger'
      : status === 'warning'
        ? 'warning'
        : 'textPrimary';

  return (
    <BottomSheet visible={visible} onRequestClose={onClose} closeLabel={t('expense.close')}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text variant="title" accessibilityRole="header">
            {t('expense.title')}
          </Text>
          <Text variant="caption" color="textSecondary">
            {restored ? `${todayLabel} · ${t('expense.draftRestored')}` : todayLabel}
          </Text>
        </View>
        <IconButton icon={X} accessibilityLabel={t('expense.close')} onPress={onClose} testID="sheet-close" />
      </View>

      <FitText
        testID="amount-display"
        variant="amountL"
        color={input.length === 0 ? 'textMuted' : 'textPrimary'}
        containerStyle={compact ? styles.amountCompact : styles.amount}
        accessibilityLabel={`${t('expense.amount')}: ${formatAmountInput(input, format)}`}
        accessibilityLiveRegion="polite"
      >
        {formatAmountInput(input, format)}
      </FitText>

      <View style={styles.chipsFrame}>
        <ScrollView
          ref={chipScroll}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          onLayout={(e) => setChipViewport(e.nativeEvent.layout.width)}
          onScroll={(e) => setChipAtEnd(isAtEnd(e.nativeEvent))}
          scrollEventThrottle={64}
          accessibilityRole="radiogroup"
          accessibilityLabel={t('expense.category')}
          accessibilityHint={t('expense.categoriesScrollHint')}
        >
          {summary.categories.map((c) => {
            const visual = previewCategoryVisuals[c.categoryId];
            if (!visual) return null;
            return (
              <CategoryChip
                key={c.categoryId}
                testID={`chip-${c.categoryId}`}
                visual={visual}
                label={t(`categories.names.${visual.nameKey}`)}
                selected={categoryId === c.categoryId}
                onPress={() => onSelectCategory(c.categoryId)}
                onLayout={(e) => {
                  chipFrames.current[c.categoryId] = e.nativeEvent.layout;
                }}
              />
            );
          })}
        </ScrollView>
        {chipAtEnd ? null : <EdgeFade color={theme.colors.elevatedSurface} />}
      </View>

      <View
        style={{ minHeight: previewMinHeight }}
        onLayout={(e) => {
          const h = Math.ceil(e.nativeEvent.layout.height);
          if (h > previewMinHeight) setPreviewMinHeight(h);
        }}
      >
        {preview ? (
          <Animated.View
            entering={fadeIn(reduced)}
            style={[styles.preview, { backgroundColor: theme.colors.surfaceMuted }]}
            testID="expense-preview"
          >
            {compact ? null : (
              <Text variant="overline" color="textMuted">
                {t('expense.previewTitle').toLocaleUpperCase(i18n.language)}
              </Text>
            )}
            <PreviewLine
              label={t('expense.previewMonth')}
              before={formatMoney(preview.monthRemainingBefore, format)}
              after={formatMoney(preview.monthRemainingAfter, format)}
              afterColor={statusColor(preview.monthStatusAfter)}
              testID="preview-month"
            />
            <PreviewLine
              label={t('expense.previewCategory', { name: categoryName })}
              before={formatMoney(preview.categoryRemainingBefore, format)}
              after={formatMoney(preview.categoryRemainingAfter, format)}
              afterColor={statusColor(preview.categoryStatusAfter)}
              testID="preview-category"
            />
          </Animated.View>
        ) : (
          <Text variant="label" color="textMuted" style={styles.hint} testID="expense-hint">
            {amountMinor === null || amountMinor === 0 ? t('expense.hintStart') : t('expense.chooseCategory')}
          </Text>
        )}
      </View>

      <View style={compact ? styles.keypadCompact : styles.keypad}>
        <Keypad onKey={onKey} decimalSeparator={format.decimalSeparator} keyHeight={keyHeight} />
      </View>

      <View style={styles.save}>
        <PrimaryButton
          testID="save-expense"
          label={
            amountMinor !== null && amountMinor > 0
              ? t('expense.saveAmount', { amount: formatMoney(amountMinor, format) })
              : t('expense.save')
          }
          onPress={onSave}
          disabled={!canSave}
        />
      </View>

      {phase === 'success' ? (
        <Animated.View
          entering={fadeIn(reduced)}
          exiting={fadeOut(reduced)}
          style={[StyleSheet.absoluteFill, styles.success, { backgroundColor: theme.colors.elevatedSurface }]}
          accessibilityLiveRegion="assertive"
          accessibilityLabel={t('expense.saved')}
          testID="expense-success"
        >
          <SuccessCheck />
          <Text variant="headline">{t('expense.saved')}</Text>
          {savedLine ? (
            <Text variant="label" color="textSecondary" testID="expense-success-detail">
              {savedLine}
            </Text>
          ) : null}
        </Animated.View>
      ) : null}
    </BottomSheet>
  );
}

type PreviewLineProps = {
  label: string;
  before: string;
  after: string;
  afterColor: TextColor;
  testID: string;
};

function PreviewLine({ label, before, after, afterColor, testID }: PreviewLineProps) {
  const { t } = useTranslation();
  return (
    <View
      style={styles.previewLine}
      testID={testID}
      accessible
      accessibilityLabel={t('expense.previewA11y', { label, before, after })}
    >
      <Text variant="label" color="textSecondary" style={styles.previewLabel}>
        {label}
      </Text>
      <Text variant="label" color="textMuted" style={styles.previewValue}>
        {before} →{' '}
        <Text variant="amountM" color={afterColor}>
          {after}
        </Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  headerText: { flex: 1, minWidth: 0 },
  amount: { marginVertical: spacing.md },
  amountCompact: { marginVertical: spacing.xs },
  keypad: { marginTop: spacing.md },
  keypadCompact: { marginTop: spacing.sm },
  chipsFrame: { marginHorizontal: -spacing.lg },
  chips: { gap: spacing.sm, paddingVertical: spacing.xs, paddingHorizontal: spacing.lg },
  preview: {
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  // Wraps the after-value onto its own line instead of squeezing or truncating the label.
  previewLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    columnGap: spacing.sm,
  },
  previewLabel: { flexGrow: 1 },
  previewValue: { flexShrink: 0, marginLeft: 'auto' },
  hint: { textAlign: 'center', marginTop: spacing.md },
  save: { marginTop: spacing.md },
  success: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
});
