import CalendarDays from 'lucide-react-native/icons/calendar-days';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronUp from 'lucide-react-native/icons/chevron-up';
import Trash2 from 'lucide-react-native/icons/trash';
import X from 'lucide-react-native/icons/x';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Pressable,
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

import {
  amountInputFromMinor,
  applyAmountKey,
  formatAmountInput,
  type AmountKey,
} from '@/domain/calculations/amountInput';
import { previewExpenseChange, type CategoryImpact } from '@/domain/calculations/budget';
import { toLocalDate } from '@/domain/calculations/calendar';
import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { parseAmount } from '@/domain/calculations/parseAmount';
import { NOTE_MAX_LENGTH, validateExpense } from '@/domain/calculations/validation';
import type { CategoryId, ExpenseRecord, LocalDate, ExpenseId } from '@/domain/models/budget';
import { DataError } from '@/data/repositories/errors';
import { visualOf } from '@/features/categories/categoryVisuals';
import { useAppStore } from '@/store/appStore';
import { useCategories } from '@/hooks/useCategories';
import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import {
  iconSize,
  iconStrokeWidth,
  radius,
  spacing,
  touchTarget,
  touchTargetLarge,
} from '@/theme/tokens/layout';
import { duration } from '@/theme/tokens/motion';
import { fadeIn, fadeOut } from '@/ui/animations/motion';
import { Button, PrimaryButton } from '@/ui/components/Button';
import { IconButton } from '@/ui/components/IconButton';
import { Keypad } from '@/ui/components/Keypad';
import { TextField } from '@/ui/components/TextField';
import { SuccessCheck } from '@/ui/feedback/SuccessCheck';
import { BottomSheet } from '@/ui/layout/BottomSheet';
import { EdgeFade } from '@/ui/layout/EdgeFade';
import { FitText } from '@/ui/typography/FitText';
import { Text, type TextColor } from '@/ui/typography/Text';
import { haptics } from '@/utils/haptics';
import { newId } from '@/utils/ids';

import { CategoryChip } from './components/CategoryChip';
import { DateChips } from './components/DateChips';
import { lastUsedCategory, orderByRecentUse } from './recentCategories';

export type ExpenseRequest =
  { mode: 'create'; categoryId?: CategoryId } | { mode: 'edit'; expense: ExpenseRecord };

type Props = {
  visible: boolean;
  request: ExpenseRequest;
  format: MoneyFormat;
  onClose: () => void;
  /** Called once the write has completed (values on screen are already the new truth). */
  onSaved: () => void;
  onDeleted: (id: ExpenseId) => void;
};

type Phase = 'editing' | 'saving' | 'success';

const SMALL_SCREEN_HEIGHT = 700;
const TINY_SCREEN_HEIGHT = 620;

function isAtEnd({ contentOffset, contentSize, layoutMeasurement }: NativeScrollEvent): boolean {
  return contentOffset.x + layoutMeasurement.width >= contentSize.width - spacing.sm;
}

function statusColor(status: string | undefined): TextColor {
  if (status === 'over' || status === 'unbudgeted') return 'danger';
  return status === 'warning' ? 'warning' : 'textPrimary';
}

/**
 * Add / edit expense (EX-1…EX-9). Only amount + category are required; date (default today)
 * and note sit behind "Tarih ve not". The write completes before any success animation, and a
 * failed save keeps the typed values (no data loss). One operation id per entry session (C2).
 */
export function ExpenseSheet({ visible, request, format, onClose, onSaved, onDeleted }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { height: windowHeight } = useWindowDimensions();
  const keyHeight = windowHeight < SMALL_SCREEN_HEIGHT ? touchTargetLarge : touchTargetLarge + spacing.sm;
  const compact = windowHeight < TINY_SCREEN_HEIGHT;

  const today = useAppStore((s) => s.today);
  const categories = useCategories();
  const month = useAppStore((s) => s.month);
  const addExpense = useAppStore((s) => s.addExpense);
  const editExpense = useAppStore((s) => s.editExpense);
  const removeExpense = useAppStore((s) => s.removeExpense);

  const editing = request.mode === 'edit' ? request.expense : null;
  const [input, setInput] = useState(() =>
    editing ? amountInputFromMinor(editing.amountMinor, format.exponent) : '',
  );
  // Pickable categories: active ones, plus the archived category an edited expense already has (V6),
  // most recently used first (EX-3) — this and the previous month's entries.
  const choices = useMemo(() => {
    const pickable = categories.filter((c) => c.archivedAt === null || c.id === editing?.categoryId);
    return orderByRecentUse(pickable, [...(month?.expenses ?? []), ...(month?.previous.expenses ?? [])]);
  }, [categories, editing?.categoryId, month]);
  // A new expense starts on the last used category (one tap fewer for repeats, D-048); the chip
  // stays visible and selected, so changing it is still one tap.
  const [categoryId, setCategoryId] = useState<CategoryId | null>(() => {
    if (editing) return editing.categoryId;
    if (request.mode === 'create' && request.categoryId) return request.categoryId;
    return lastUsedCategory(choices, [...(month?.expenses ?? []), ...(month?.previous.expenses ?? [])]);
  });
  // null = "today", which follows the store's day (rolls over at midnight while the sheet is open).
  const [pickedDate, setPickedDate] = useState<LocalDate | null>(() => editing?.spentOn ?? null);
  const spentOn = pickedDate ?? toLocalDate(today);
  const [note, setNote] = useState(() => editing?.note ?? '');
  const [showMore, setShowMore] = useState(
    () => Boolean(editing?.note) || (editing ? editing.spentOn !== toLocalDate(today) : false),
  );
  const [phase, setPhase] = useState<Phase>('editing');
  const [error, setError] = useState<string | null>(null);
  const [operationId] = useState(newId);
  const phaseRef = useRef<Phase>('editing');
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [previewMinHeight, setPreviewMinHeight] = useState(0);
  const chipScroll = useRef<ScrollViewInstance>(null);
  const chipFrames = useRef<Partial<Record<string, LayoutRectangle>>>({});
  const [chipViewport, setChipViewport] = useState(0);
  const [chipAtEnd, setChipAtEnd] = useState(false);

  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );

  const parsed = parseAmount(input.length === 0 ? '0' : input, format.exponent);
  const amountMinor = parsed.ok ? parsed.value : null;
  const ready = amountMinor !== null && amountMinor > 0 && categoryId !== null;

  // Before = the month as stored now; after = the month once this write lands (C4): an edit
  // replaces the old expense (never subtracted twice), a category change gives the old category
  // its money back, a date leaving the month gives the month its money back.
  const preview = useMemo(() => {
    if (phase !== 'editing' || !ready || !month?.plan) return null;
    return previewExpenseChange(month.plan, month.expenses, editing, { amountMinor, categoryId, spentOn });
  }, [amountMinor, categoryId, editing, month, phase, ready, spentOn]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const onKey = useCallback(
    (key: AmountKey) => {
      haptics.selection();
      setError(null);
      setInput((current) => applyAmountKey(current, key, format.exponent));
    },
    [format.exponent],
  );

  const onSelectCategory = useCallback(
    (id: CategoryId) => {
      haptics.selection();
      setCategoryId(id);
      const frame = chipFrames.current[id];
      if (frame && chipViewport > 0) {
        chipScroll.current?.scrollTo({
          x: Math.max(0, frame.x + frame.width / 2 - chipViewport / 2),
          animated: !reduced,
        });
      }
    },
    [chipViewport, reduced],
  );

  const onSave = async () => {
    if (phaseRef.current !== 'editing' || amountMinor === null || categoryId === null) return;
    const validation = validateExpense({ amountMinor, spentOn, note, today });
    if (validation) {
      haptics.error();
      setError(t(`expense.errors.${validation}`));
      return;
    }
    phaseRef.current = 'saving';
    setPhase('saving');
    try {
      const payload = { amountMinor, categoryId, spentOn, note };
      if (editing) await editExpense(editing.id, payload);
      else await addExpense(operationId, payload);
    } catch (e) {
      haptics.error();
      phaseRef.current = 'editing';
      setPhase('editing');
      const reason = e instanceof DataError ? (e.detail?.reason as string | undefined) : undefined;
      setError(
        reason
          ? t(`expense.errors.${reason}`, { defaultValue: t('expense.saveFailed') })
          : t('expense.saveFailed'),
      );
      return;
    }
    phaseRef.current = 'success';
    setPhase('success');
    haptics.success();
    const message = editing ? t('expense.updated') : t('expense.saved');
    AccessibilityInfo.announceForAccessibility(message);
    onSaved();
    closeTimer.current = setTimeout(onClose, duration.successHold);
  };

  const onDelete = async () => {
    if (!editing || phaseRef.current !== 'editing') return;
    // First tap arms, second tap deletes (no accidental loss; undo follows in the snackbar).
    if (!confirmDelete) {
      haptics.warning();
      setConfirmDelete(true);
      return;
    }
    phaseRef.current = 'saving';
    try {
      await removeExpense(editing.id);
      haptics.warning();
      onDeleted(editing.id);
      onClose();
    } catch {
      phaseRef.current = 'editing';
      setError(t('expense.saveFailed'));
    }
  };

  const selected = categoryId ? choices.find((c) => c.id === categoryId) : undefined;
  const dateLabel = useMemo(() => {
    const [y, m, d] = spentOn.split('-').map(Number);
    const formatted = new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-US' : 'tr-TR', {
      day: 'numeric',
      month: 'long',
    }).format(new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1));
    return spentOn === toLocalDate(today) ? t('expense.today', { date: formatted }) : formatted;
  }, [i18n.language, spentOn, t, today]);

  return (
    <BottomSheet
      visible={visible}
      onRequestClose={onClose}
      closeLabel={t('expense.close')}
      testID="expense-sheet"
    >
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text variant="title" accessibilityRole="header">
            {editing ? t('expense.editTitle') : t('expense.title')}
          </Text>
          <Text variant="caption" color="textSecondary" testID="expense-date-label">
            {dateLabel}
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

      <View style={styles.bleed}>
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
          {choices.map((c) => (
            <CategoryChip
              key={c.id}
              testID={`chip-${c.id}`}
              visual={visualOf(c)}
              label={c.name}
              selected={categoryId === c.id}
              onPress={() => onSelectCategory(c.id)}
              onLayout={(e) => {
                chipFrames.current[c.id] = e.nativeEvent.layout;
              }}
            />
          ))}
        </ScrollView>
        {chipAtEnd ? null : <EdgeFade color={theme.colors.elevatedSurface} />}
      </View>

      <Pressable
        testID="expense-more"
        onPress={() => setShowMore((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: showMore }}
        accessibilityLabel={t('expense.more')}
        style={styles.moreToggle}
      >
        <CalendarDays size={iconSize.sm} color={theme.colors.primary} strokeWidth={iconStrokeWidth} />
        <Text variant="label" color="primary">
          {t('expense.more')}
        </Text>
        {showMore ? (
          <ChevronUp size={iconSize.sm} color={theme.colors.primary} strokeWidth={iconStrokeWidth} />
        ) : (
          <ChevronDown size={iconSize.sm} color={theme.colors.primary} strokeWidth={iconStrokeWidth} />
        )}
      </Pressable>
      {showMore ? (
        <View style={styles.more}>
          <View style={styles.bleed}>
            <DateChips value={spentOn} today={today} onChange={setPickedDate} />
          </View>
          <TextField
            label={t('expense.note')}
            placeholder={t('expense.notePlaceholder')}
            value={note}
            onChangeText={setNote}
            maxLength={NOTE_MAX_LENGTH}
            helper={`${note.length}/${NOTE_MAX_LENGTH}`}
            testID="expense-note"
            returnKeyType="done"
          />
        </View>
      ) : null}

      <View
        style={{ minHeight: previewMinHeight }}
        onLayout={(e) => {
          const h = Math.ceil(e.nativeEvent.layout.height);
          if (h > previewMinHeight) setPreviewMinHeight(h);
        }}
      >
        {error ? (
          <Text
            variant="label"
            color="danger"
            style={styles.hint}
            testID="expense-error"
            accessibilityLiveRegion="assertive"
          >
            {error}
          </Text>
        ) : preview && selected ? (
          <Animated.View
            entering={fadeIn(reduced)}
            style={[styles.preview, { backgroundColor: theme.colors.surfaceMuted }]}
            testID="expense-preview"
          >
            <View style={styles.previewHead}>
              {compact ? null : (
                <Text variant="overline" color="textMuted" style={styles.previewLabel}>
                  {t('expense.previewTitle').toLocaleUpperCase(i18n.language)}
                </Text>
              )}
              <Text variant="label" color="textSecondary" testID="preview-delta" style={styles.previewValue}>
                {deltaText(preview.monthSpentDeltaMinor, editing !== null, format, t)}
              </Text>
            </View>
            <PreviewLine
              label={t('expense.previewMonth')}
              before={formatMoney(preview.monthRemainingBeforeMinor, format)}
              after={formatMoney(preview.monthRemainingAfterMinor, format)}
              afterColor={statusColor(preview.monthStatusAfter)}
              testID="preview-month"
            />
            {preview.categories.map((impact, index) => {
              const name = categories.find((c) => c.id === impact.categoryId)?.name ?? '—';
              return (
                <PreviewLine
                  key={impact.categoryId}
                  label={t('expense.previewCategory', { name })}
                  before={formatMoney(impact.remainingBeforeMinor, format)}
                  after={formatMoney(impact.remainingAfterMinor, format)}
                  afterColor={statusColor(impact.statusAfter)}
                  testID={index === 0 ? 'preview-category' : 'preview-previous-category'}
                />
              );
            })}
            <LimitWarning impact={preview.categories[0]} name={selected.name} format={format} />
          </Animated.View>
        ) : (
          <Text variant="label" color="textMuted" style={styles.hint} testID="expense-hint">
            {amountMinor === null || amountMinor === 0
              ? t('expense.hintStart')
              : categoryId === null
                ? t('expense.chooseCategory')
                : month?.plan
                  ? ''
                  : t('expense.noPlanHint')}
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
          onPress={() => void onSave()}
          disabled={!ready || phase !== 'editing'}
          loading={phase === 'saving'}
        />
        {editing ? (
          <Button
            label={confirmDelete ? t('expense.deleteConfirm') : t('expense.delete')}
            onPress={() => void onDelete()}
            variant={confirmDelete ? 'danger' : 'ghost'}
            size="medium"
            icon={Trash2}
            testID={confirmDelete ? 'delete-expense-confirm' : 'delete-expense'}
          />
        ) : null}
      </View>

      {phase === 'success' ? (
        <Animated.View
          entering={fadeIn(reduced)}
          exiting={fadeOut(reduced)}
          style={[StyleSheet.absoluteFill, styles.success, { backgroundColor: theme.colors.elevatedSurface }]}
          accessibilityLiveRegion="assertive"
          accessibilityLabel={editing ? t('expense.updated') : t('expense.saved')}
          testID="expense-success"
        >
          <SuccessCheck />
          <Text variant="headline">{editing ? t('expense.updated') : t('expense.saved')}</Text>
          {amountMinor !== null && selected ? (
            <Text variant="label" color="textSecondary">
              {`${formatMoney(amountMinor, format)} · ${selected.name}`}
            </Text>
          ) : null}
        </Animated.View>
      ) : null}
    </BottomSheet>
  );
}

/** "Bu işlem: ₺750,00" (add) / "Fark: +₺250,00" (edit) — what this write changes in the month. */
function deltaText(
  deltaMinor: number,
  isEdit: boolean,
  format: MoneyFormat,
  t: ReturnType<typeof useTranslation>['t'],
): string {
  if (!isEdit) return t('expense.previewThis', { amount: formatMoney(deltaMinor, format) });
  if (deltaMinor === 0) return t('expense.previewNoChange');
  const sign = deltaMinor > 0 ? '+' : '−';
  return t('expense.previewDiff', { amount: `${sign}${formatMoney(Math.abs(deltaMinor), format)}` });
}

/** Saving is never blocked by a limit (§10); the sheet only says so before it happens. */
function LimitWarning({
  impact,
  name,
  format,
}: {
  impact: CategoryImpact | undefined;
  name: string;
  format: MoneyFormat;
}) {
  const { t } = useTranslation();
  if (!impact || impact.remainingAfterMinor >= 0) return null;
  const text =
    impact.limitMinor <= 0
      ? t('expense.noCategoryBudget', { name })
      : impact.remainingBeforeMinor < 0
        ? t('expense.alreadyOver', { name })
        : t('expense.willExceed', { name, amount: formatMoney(-impact.remainingAfterMinor, format) });
  return (
    <Text variant="caption" color="warning" testID="preview-warning" accessibilityLiveRegion="polite">
      {text}
    </Text>
  );
}

function PreviewLine({
  label,
  before,
  after,
  afterColor,
  testID,
}: {
  label: string;
  before: string;
  after: string;
  afterColor: TextColor;
  testID: string;
}) {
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
  bleed: { marginHorizontal: -spacing.lg },
  chips: { gap: spacing.sm, paddingVertical: spacing.xs, paddingHorizontal: spacing.lg },
  moreToggle: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
  },
  more: { gap: spacing.sm },
  preview: {
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  previewLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    columnGap: spacing.sm,
  },
  previewLabel: { flexGrow: 1 },
  previewHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm },
  previewValue: { flexShrink: 0, marginLeft: 'auto' },
  hint: { textAlign: 'center', marginTop: spacing.sm },
  save: { marginTop: spacing.md, gap: spacing.xs },
  success: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
});
