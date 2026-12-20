import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { parseMonthKey, toLocalDate, toMonthKey } from '@/domain/calculations/calendar';
import { AmountSheet } from '@/features/budget/components/AmountSheet';
import { CategoryEditorSheet, type CategoryDraft } from '@/features/budget/components/CategoryEditorSheet';
import { formatMonthLabel } from '@/features/app-shell/useMonthView';
import { useMoneyFormat } from '@/hooks/useMoneyFormat';
import { useAppStore } from '@/store/appStore';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { PrimaryButton } from '@/ui/components/Button';
import { Text } from '@/ui/typography/Text';
import { haptics } from '@/utils/haptics';
import { newId } from '@/utils/ids';

import { AllocationStatus } from './allocate/AllocationStatus';
import { StickySummary } from './allocate/StickySummary';
import { OnboardingFrame } from './OnboardingFrame';
import {
  initialDraft,
  ONBOARDING_STEPS,
  onboardingDraftSchema,
  type DraftCategory,
  type OnboardingDraft,
} from './onboardingDraft';
import { AllocateStep } from './steps/AllocateStep';
import { CategoriesStep } from './steps/CategoriesStep';
import { LimitStep } from './steps/LimitStep';
import { WelcomeStep } from './steps/WelcomeStep';

/** Month name alone ("Aralık"), for "… Aralık sonuna kadar …". */
function monthName(key: ReturnType<typeof toMonthKey>, language: string): string {
  const { year, month } = parseMonthKey(key);
  return new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'tr-TR', { month: 'long' }).format(
    new Date(year, month - 1, 1),
  );
}

/**
 * First-run flow (D-054):
 * Welcome (sample, optional name, currency) → 1 Monthly budget → 2 Categories → 3 Allocation.
 * The draft is saved after every change, so a restart resumes where the user left; the create is
 * one transaction (settings + categories + first plan + first-month start day), so it never
 * half-completes, and a second create is refused by the repository. The success screen is shown
 * by AppRoot only after that transaction committed.
 */
export function OnboardingScreen() {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const today = useAppStore((s) => s.today);
  const loadDraft = useAppStore((s) => s.loadOnboardingDraft);
  const saveDraft = useAppStore((s) => s.saveOnboardingDraft);
  const finishOnboarding = useAppStore((s) => s.finishOnboarding);
  const [draft, setDraft] = useState<OnboardingDraft | null>(null);
  const [restored, setRestored] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [amountFor, setAmountFor] = useState<DraftCategory | null>(null);
  const [editor, setEditor] = useState<{ key: number; category: DraftCategory | null } | null>(null);
  /** Amounts before the last applied suggestion (undo); cleared by any manual change. */
  const [undoAmounts, setUndoAmounts] = useState<ReadonlyMap<string, number> | null>(null);
  const [summaryBottom, setSummaryBottom] = useState(0);
  const editorKey = useRef(0);
  /** Synchronous guard: a double tap reaches finish twice before `busy` re-renders. */
  const saving = useRef(false);
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const scrollY = useSharedValue(0);
  const format = useMoneyFormat(draft?.currency ?? 'TRY');
  const monthKey = toMonthKey(today);

  useEffect(() => {
    let alive = true;
    void loadDraft(onboardingDraftSchema)
      .catch(() => null)
      .then((stored) => {
        if (!alive) return;
        if (stored && stored.step !== 'welcome') setRestored(true);
        setDraft(stored ?? initialDraft((key) => t(`categories.names.${key}`)));
      });
    return () => {
      alive = false;
    };
  }, [loadDraft, t]);

  // Persist every change (best effort: a failed draft write must never block onboarding).
  useEffect(() => {
    if (draft) void saveDraft(draft).catch(() => undefined);
  }, [draft, saveDraft]);

  const update = useCallback(
    (patch: Partial<OnboardingDraft> | ((d: OnboardingDraft) => Partial<OnboardingDraft>)) => {
      setDraft((current) =>
        current ? { ...current, ...(typeof patch === 'function' ? patch(current) : patch) } : current,
      );
    },
    [],
  );
  const onLimit = useCallback((limitMinor: number) => update({ limitMinor }), [update]);
  const setAmount = useCallback(
    (id: string, limitMinor: number) => {
      setUndoAmounts(null);
      update((d) => ({ categories: d.categories.map((c) => (c.id === id ? { ...c, limitMinor } : c)) }));
    },
    [update],
  );

  const stepIndex = draft ? ONBOARDING_STEPS.indexOf(draft.step) : 0;
  const go = useCallback(
    (delta: 1 | -1) => {
      haptics.selection();
      setFailed(false);
      setRestored(false);
      setDirection(delta);
      setUndoAmounts(null);
      scrollY.set(0);
      update((d) => ({
        step: ONBOARDING_STEPS[
          Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, ONBOARDING_STEPS.indexOf(d.step) + delta))
        ],
      }));
    },
    [scrollY, update],
  );

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stepIndex === 0) return false;
      go(-1);
      return true;
    });
    return () => sub.remove();
  }, [go, stepIndex]);

  const openAmount = useCallback(
    (id: string) => setAmountFor(draft?.categories.find((c) => c.id === id) ?? null),
    [draft],
  );

  if (!draft) return <View style={[styles.flex, { backgroundColor: theme.colors.background }]} />;

  const selected = draft.categories.filter((c) => c.selected);
  const allocated = selected.reduce((sum, c) => sum + c.limitMinor, 0);
  const unallocated = draft.limitMinor - allocated;
  const nameOf = (key: string) => t(`categories.names.${key}`);

  const applySuggestion = (amounts: ReadonlyMap<string, number>) => {
    haptics.selection();
    setUndoAmounts(new Map(selected.map((c) => [c.id, c.limitMinor])));
    update((d) => ({
      categories: d.categories.map((c) => {
        const next = amounts.get(c.id);
        return next === undefined ? c : { ...c, limitMinor: next };
      }),
    }));
  };
  const undo = () => {
    if (!undoAmounts) return;
    haptics.selection();
    const previous = undoAmounts;
    setUndoAmounts(null);
    update((d) => ({
      categories: d.categories.map((c) => {
        const before = previous.get(c.id);
        return before === undefined ? c : { ...c, limitMinor: before };
      }),
    }));
  };

  const finish = async () => {
    // V4: never above the limit; the button is disabled too, this guards the double tap.
    if (saving.current || unallocated < 0 || draft.limitMinor <= 0 || selected.length === 0) return;
    saving.current = true;
    setBusy(true);
    setFailed(false);
    try {
      await finishOnboarding({
        userName: draft.userName.trim() || null,
        currency: draft.currency,
        monthKey,
        limitMinor: draft.limitMinor,
        startedOn: toLocalDate(today),
        categories: selected.map((c) => ({
          id: c.id,
          name: c.name.trim(),
          icon: c.icon,
          color: c.color,
          limitMinor: c.limitMinor,
        })),
      });
      haptics.success();
    } catch {
      // Nothing was written (one transaction); every input stays for the retry.
      haptics.error();
      setFailed(true);
      setBusy(false);
      saving.current = false;
    }
  };

  const toggle = (id: string) => {
    haptics.selection();
    update((d) => ({
      categories: d.categories.map((c) => (c.id === id ? { ...c, selected: !c.selected } : c)),
    }));
  };
  const openEditor = (id: string | null) => {
    editorKey.current += 1;
    setEditor({ key: editorKey.current, category: draft.categories.find((c) => c.id === id) ?? null });
  };
  const saveCustom = async (input: CategoryDraft) => {
    const existing = editor?.category;
    update((d) => ({
      categories: existing
        ? d.categories.map((c) => (c.id === existing.id ? { ...c, ...input } : c))
        : [...d.categories, { id: newId(), key: null, ...input, selected: true, limitMinor: 0 }],
    }));
  };

  const restoredNote = restored ? (
    <Text variant="caption" color="primary" testID="draft-restored">
      {t('onboarding.draftKept')}
    </Text>
  ) : null;

  const frame = {
    step: stepIndex,
    screenKey: draft.step,
    direction,
    onBack: () => go(-1),
    scrollRef,
    scrollY,
  };

  let screen;
  switch (draft.step) {
    case 'welcome':
      screen = (
        <OnboardingFrame
          {...frame}
          testID="onboarding-welcome"
          footer={
            <PrimaryButton label={t('onboarding.start')} onPress={() => go(1)} testID="onboarding-next" />
          }
        >
          {restoredNote}
          <WelcomeStep
            userName={draft.userName}
            currency={draft.currency}
            format={format}
            nameOf={nameOf}
            onChangeName={(userName) => update({ userName })}
            onChangeCurrency={(currency) => update({ currency })}
          />
        </OnboardingFrame>
      );
      break;
    case 'limit':
      screen = (
        <OnboardingFrame
          {...frame}
          title={t('onboarding.limitHeader')}
          testID="onboarding-limit"
          footer={
            <PrimaryButton
              label={t('common.continue')}
              onPress={() => go(1)}
              disabled={draft.limitMinor <= 0}
              testID="onboarding-next"
            />
          }
        >
          {restoredNote}
          <LimitStep
            key={draft.currency}
            initialMinor={draft.limitMinor}
            currency={draft.currency}
            format={format}
            today={today}
            userName={draft.userName}
            monthName={monthName(monthKey, i18n.language)}
            onChange={onLimit}
          />
        </OnboardingFrame>
      );
      break;
    case 'categories':
      screen = (
        <OnboardingFrame
          {...frame}
          title={t('onboarding.categoriesHeader')}
          testID="onboarding-categories"
          footer={
            <>
              <Text
                variant="label"
                color={selected.length === 0 ? 'danger' : 'textSecondary'}
                style={styles.center}
                testID="selected-count"
                accessibilityLiveRegion="polite"
              >
                {selected.length === 0
                  ? t('onboarding.needCategory')
                  : t('onboarding.selectedCount', { count: selected.length })}
              </Text>
              <PrimaryButton
                label={t('common.continue')}
                onPress={() => go(1)}
                disabled={selected.length === 0}
                testID="onboarding-next"
              />
            </>
          }
        >
          {restoredNote}
          <CategoriesStep
            categories={draft.categories}
            onToggle={toggle}
            onAddCustom={() => openEditor(null)}
            onEditCustom={openEditor}
          />
        </OnboardingFrame>
      );
      break;
    case 'allocate':
      screen = (
        <OnboardingFrame
          {...frame}
          title={t('onboarding.allocateHeader')}
          testID="onboarding-allocate"
          overlay={
            <StickySummary
              limitMinor={draft.limitMinor}
              allocatedMinor={allocated}
              format={format}
              scrollY={scrollY}
              threshold={summaryBottom}
            />
          }
          footer={
            <>
              <AllocationStatus unallocatedMinor={unallocated} failed={failed} format={format} />
              <PrimaryButton
                label={busy ? t('onboarding.creating') : t('onboarding.finish')}
                onPress={() => void finish()}
                loading={busy}
                disabled={unallocated < 0}
                testID="onboarding-finish"
              />
            </>
          }
        >
          {restoredNote}
          <AllocateStep
            categories={selected}
            limitMinor={draft.limitMinor}
            format={format}
            scrollRef={scrollRef}
            onSummaryBottom={setSummaryBottom}
            canUndo={undoAmounts !== null}
            onApplySuggestion={applySuggestion}
            onUndo={undo}
            onChange={setAmount}
            onEdit={openAmount}
          />
        </OnboardingFrame>
      );
      break;
    default: {
      const exhaustive: never = draft.step;
      screen = exhaustive;
    }
  }

  return (
    <View style={styles.flex}>
      {screen}
      {amountFor ? (
        <AmountSheet
          key={amountFor.id}
          visible
          title={t('budgetEdit.categoryLimit', { name: amountFor.name })}
          subtitle={formatMonthLabel(monthKey, i18n.language)}
          initialMinor={amountFor.limitMinor}
          format={format}
          allowZero
          // Not blocked here: an amount above the free room shows the over state on the
          // allocation screen and disables "create" until the user lowers a row (no auto-rebalance).
          onSubmit={async (limitMinor) => setAmount(amountFor.id, limitMinor)}
          onClose={() => setAmountFor(null)}
        />
      ) : null}
      {editor ? (
        <CategoryEditorSheet
          key={editor.key}
          visible
          category={editor.category}
          takenNames={draft.categories
            .filter((c) => c.selected && c.id !== editor.category?.id)
            .map((c) => c.name)}
          onSubmit={saveCustom}
          onRemove={
            editor.category
              ? async () => {
                  const id = editor.category?.id;
                  update((d) => ({ categories: d.categories.filter((c) => c.id !== id) }));
                }
              : undefined
          }
          onClose={() => setEditor(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
});
