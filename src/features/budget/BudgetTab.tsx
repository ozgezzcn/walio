import { router } from 'expo-router';
import ArchiveRestore from 'lucide-react-native/icons/archive-arrow-up';
import Pencil from 'lucide-react-native/icons/pencil';
import Plus from 'lucide-react-native/icons/plus';
import SlidersHorizontal from 'lucide-react-native/icons/sliders-horizontal';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { DataError } from '@/data/repositories/errors';
import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { formatPermille, usedPermille } from '@/domain/calculations/percent';
import type { Category, CategoryId } from '@/domain/models/budget';
import { toMinor } from '@/domain/models/money';
import { useShell } from '@/features/app-shell/ShellContext';
import { useMonthView } from '@/features/app-shell/useMonthView';
import { categoryIcons, visualOf } from '@/features/categories/categoryVisuals';
import { useAppStore } from '@/store/appStore';
import { useCategories } from '@/hooks/useCategories';
import { useReducedMotion, useStackedRows, useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { duration } from '@/theme/tokens/motion';
import { AllocationDonut } from '@/ui/charts/AllocationDonut';
import { donutModel, UNALLOCATED_ID } from '@/ui/charts/donutGeometry';
import { Button } from '@/ui/components/Button';
import { CategoryIcon } from '@/ui/components/CategoryIcon';
import { EmptyState } from '@/ui/feedback/StateView';
import { FitText } from '@/ui/typography/FitText';
import { Text } from '@/ui/typography/Text';
import { newId } from '@/utils/ids';

import { useLimitRequests } from './useLimitRequests';
import { useAppViewport } from '@/theme/providers/useAppViewport';

/** Donut size: a third of the screen width, within readable bounds. */
const DONUT_MIN = 112;
/** Below this width the card action buttons use short labels so they never wrap to own lines. */
const COMPACT_WIDTH = 360;
const DONUT_MAX = 148;
const DONUT_STROKE = 14;

/**
 * Budget management: the monthly limit and how it is split (donut, synced with the
 * list), allocated / unallocated, category limits (slider + exact entry, live impact), category
 * create / edit / archive / restore and the way into each category's detail.
 */
export function BudgetTab({ format }: { format: MoneyFormat }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { t, i18n } = useTranslation();
  const shell = useShell();
  const view = useMonthView();
  const { width } = useAppViewport();
  const categories = useCategories();
  const createCategory = useAppStore((s) => s.createCategory);
  const editCategory = useAppStore((s) => s.editCategory);
  const removeCategory = useAppStore((s) => s.removeCategory);
  const restoreCategory = useAppStore((s) => s.restoreCategory);
  const requests = useLimitRequests(format);
  const stacked = useStackedRows();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const locale = i18n.language === 'en' ? 'en' : 'tr';

  if (!view) return null;
  // C7: limits of past months are history; only the current and future months are editable.
  const readOnly = view.period === 'past';
  const { summary } = view;
  const allocatedMinor = summary.limitMinor - summary.unallocatedMinor;
  const card = [styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }];
  const active = categories.filter((c) => c.archivedAt === null);
  const archived = categories.filter((c) => c.archivedAt !== null);
  const rowOf = new Map(summary.categories.map((c) => [c.categoryId, c]));
  const share = (minor: number) =>
    formatPermille(usedPermille(summary.limitMinor, toMinor(minor)), locale, minor > 0);
  const compact = width < COMPACT_WIDTH;
  const ring = Math.max(DONUT_MIN, Math.min(DONUT_MAX, Math.round(width / 3)));
  const model = donutModel(
    active.map((c) => ({ id: c.id, amountMinor: rowOf.get(c.id)?.limitMinor ?? 0 })),
    summary.limitMinor,
  );
  const colorOf = (id: string) => {
    const c = id === UNALLOCATED_ID ? undefined : categories.find((x) => x.id === id);
    return c ? theme.categoryColors[visualOf(c).color].fg : theme.colors.border;
  };
  const selected = selectedId ? active.find((c) => c.id === selectedId) : undefined;

  const openEditor = (category: Category | null) =>
    shell.openCategoryEditor({
      category,
      onSubmit: async (draft) => {
        if (category) await editCategory(category.id, draft);
        else await createCategory({ id: newId(), ...draft }, 0);
      },
      onRemove: category
        ? async () => {
            const result = await removeCategory(category.id);
            shell.showSnack(
              result === 'archived' ? t('categoryEditor.archived') : t('categoryEditor.removed'),
            );
          }
        : undefined,
    });
  const openDetail = (id: CategoryId) => router.push({ pathname: '/category/[id]', params: { id } });

  return (
    <View style={styles.stack}>
      <View style={styles.titleRow}>
        <Text variant="title" accessibilityRole="header" style={styles.flex}>
          {t('budget.title')}
        </Text>
        <Text variant="label" color="textSecondary">
          {view.monthLabel}
        </Text>
      </View>

      {!view.hasPlan ? (
        <View style={card}>
          <EmptyState
            title={t('dashboard.noPlanTitle')}
            body={t('budgetEdit.noPlan')}
            actionLabel={readOnly ? undefined : t('dashboard.createPlan')}
            onAction={readOnly ? undefined : () => shell.selectTab('summary')}
            testID="budget-no-plan"
          />
        </View>
      ) : (
        <View style={card} testID="budget-summary">
          <View style={styles.limitRow}>
            <Text variant="label" color="textSecondary" style={styles.grow}>
              {t('budget.limit')}
            </Text>
            <Button
              label={compact ? t('budgetEdit.editShort') : t('budgetEdit.editLimit')}
              accessibilityLabel={t('budgetEdit.editLimit')}
              onPress={() => requests && shell.openAmount(requests.monthly())}
              disabled={readOnly || !requests}
              variant="secondary"
              size="medium"
              icon={Pencil}
              testID="edit-monthly-limit"
            />
          </View>
          {/* Own full-width line: large limits scale down instead of wrapping. */}
          <FitText variant="amountL" testID="budget-limit" containerStyle={styles.limitAmount}>
            {formatMoney(summary.limitMinor, format)}
          </FitText>
          {readOnly ? (
            <Text variant="caption" color="textMuted" testID="budget-past-note">
              {t('budgetEdit.pastReadOnly')}
            </Text>
          ) : null}
          <View style={stacked ? styles.splitStacked : styles.split}>
            <AllocationDonut
              model={model}
              size={ring}
              strokeWidth={DONUT_STROKE}
              colorOf={colorOf}
              selectedId={selectedId}
              onSelect={setSelectedId}
              accessibilityLabel={`${t('budgetEdit.distribution')}: ${t('budget.allocated')} ${formatMoney(allocatedMinor, format)}, ${t('budget.unallocated')} ${formatMoney(summary.unallocatedMinor, format)}`}
              testID="budget-donut"
            >
              {selected ? (
                <Animated.View
                  key={selected.id}
                  entering={reduced ? undefined : FadeIn.duration(duration.fast)}
                  style={styles.center}
                  testID="budget-donut-selected"
                >
                  <Text variant="micro" color="textSecondary" numberOfLines={1}>
                    {selected.name}
                  </Text>
                  <Text variant="label">{share(rowOf.get(selected.id)?.limitMinor ?? 0)}</Text>
                </Animated.View>
              ) : (
                <View style={styles.center}>
                  <Text variant="micro" color="textSecondary">
                    {t('budget.allocated')}
                  </Text>
                  <Text variant="label">{share(allocatedMinor)}</Text>
                </View>
              )}
            </AllocationDonut>
            <View style={styles.stats}>
              <Stat
                label={t('budget.allocated')}
                value={formatMoney(allocatedMinor, format)}
                testID="budget-allocated"
              />
              <Stat
                label={t('budget.unallocated')}
                value={formatMoney(summary.unallocatedMinor, format)}
                hint={summary.unallocatedMinor > 0 ? t('budget.unallocatedHint') : undefined}
                testID="budget-unallocated"
              />
            </View>
          </View>
        </View>
      )}

      <View style={card}>
        <View style={styles.titleRow}>
          <Text variant="headline" accessibilityRole="header" style={styles.grow}>
            {t('categories.title')}
          </Text>
          <Button
            label={compact ? t('budgetEdit.addShort') : t('budgetEdit.addCategory')}
            accessibilityLabel={t('budgetEdit.addCategory')}
            onPress={() => openEditor(null)}
            variant="secondary"
            size="medium"
            icon={Plus}
            testID="add-category"
          />
        </View>
        {active.map((category, index) => {
          const visual = visualOf(category);
          const row = rowOf.get(category.id);
          const limit = row?.limitMinor ?? 0;
          const spent = row?.spentMinor ?? 0;
          const isSelected = category.id === selectedId;
          const caption =
            limit > 0
              ? t('budget.rowCaption', { share: share(limit), spent: formatMoney(spent, format) })
              : spent > 0
                ? t('categories.spentNoBudget', { spent: formatMoney(spent, format) })
                : t('categories.notAllocated');
          return (
            <View key={category.id} style={styles.rowWrap} testID={`budget-row-${category.id}`}>
              {index > 0 ? <View style={[styles.divider, { backgroundColor: theme.colors.border }]} /> : null}
              <View style={[styles.row, isSelected ? { backgroundColor: theme.colors.primarySoft } : null]}>
                <Pressable
                  onPress={() => openEditor(category)}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('categoryEditor.editTitle')}: ${category.name}`}
                  style={styles.iconButton}
                  testID={`edit-category-${category.id}`}
                >
                  <CategoryIcon icon={categoryIcons[visual.icon]} colorKey={visual.color} />
                </Pressable>
                <Pressable
                  style={styles.rowBody}
                  onPress={() => openDetail(category.id)}
                  onFocus={() => setSelectedId(category.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${category.name}: ${limit > 0 ? formatMoney(limit, format) : t('categories.notAllocated')}. ${caption}`}
                  accessibilityHint={t('budget.openDetail')}
                  testID={`budget-open-${category.id}`}
                >
                  <View style={stacked ? styles.rowTopStacked : styles.rowTop}>
                    <Text variant="label" numberOfLines={2} style={styles.name}>
                      {category.name}
                    </Text>
                    <Text
                      variant="amountS"
                      color={limit > 0 ? 'textPrimary' : 'textMuted'}
                      style={styles.amount}
                    >
                      {limit > 0 ? formatMoney(limit, format) : '—'}
                    </Text>
                  </View>
                  <Text variant="caption" color={limit <= 0 && spent > 0 ? 'warning' : 'textMuted'}>
                    {caption}
                  </Text>
                </Pressable>
                {view.hasPlan && !readOnly && requests ? (
                  <Pressable
                    onPress={() => {
                      setSelectedId(category.id);
                      shell.openAmount(requests.category(category));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={t('budgetEdit.categoryLimit', { name: category.name })}
                    style={styles.iconButton}
                    testID={`category-limit-${category.id}`}
                  >
                    <SlidersHorizontal
                      size={iconSize.md}
                      color={theme.colors.primary}
                      strokeWidth={iconStrokeWidth}
                    />
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>

      {archived.length > 0 ? (
        <View style={card} testID="archived-categories">
          <Text variant="label" color="textSecondary" accessibilityRole="header">
            {t('budgetEdit.archivedTitle')}
          </Text>
          <Text variant="caption" color="textMuted">
            {t('budgetEdit.archivedNote')}
          </Text>
          {archived.map((category) => {
            const visual = visualOf(category);
            return (
              <View key={category.id} style={styles.archivedRow}>
                <CategoryIcon icon={categoryIcons[visual.icon]} colorKey={visual.color} size={32} />
                <Text variant="body" color="textSecondary" style={styles.flex}>
                  {category.name}
                </Text>
                <Pressable
                  onPress={() =>
                    restoreCategory(category.id).catch((e: unknown) =>
                      shell.showSnack(
                        e instanceof DataError && e.code === 'category-name'
                          ? t('categoryEditor.errors.duplicate')
                          : t('errors.generic'),
                      ),
                    )
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${t('categoryEditor.restore')}: ${category.name}`}
                  style={styles.iconButton}
                  testID={`restore-${category.id}`}
                >
                  <ArchiveRestore
                    size={iconSize.md}
                    color={theme.colors.primary}
                    strokeWidth={iconStrokeWidth}
                  />
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function Stat({
  label,
  value,
  hint,
  testID,
}: {
  label: string;
  value: string;
  hint?: string;
  testID: string;
}) {
  return (
    <View
      style={styles.stat}
      testID={testID}
      accessible
      accessibilityLabel={`${label}: ${value}${hint ? `. ${hint}` : ''}`}
    >
      <Text variant="caption" color="textSecondary">
        {label}
      </Text>
      <Text variant="amountS">{value}</Text>
      {hint ? (
        <Text variant="micro" color="textMuted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.md,
  },
  limitRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
  limitAmount: { marginTop: -spacing.sm, alignItems: 'flex-start' },
  rowWrap: { gap: 0 },
  divider: { height: StyleSheet.hairlineWidth },
  split: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  splitStacked: { alignItems: 'center', gap: spacing.md },
  center: { alignItems: 'center', paddingHorizontal: spacing.sm },
  stats: { flex: 1, minWidth: 0, gap: spacing.md, alignSelf: 'stretch', justifyContent: 'center' },
  stat: { gap: 2 },
  flex: { flex: 1, minWidth: 0 },
  /** Grows but never squeezes below its words: the action wraps to the next line instead. */
  grow: { flexGrow: 1 },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    marginHorizontal: -spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  rowBody: { flex: 1, minWidth: 0, gap: 2, minHeight: touchTarget, justifyContent: 'center' },
  rowTop: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, alignItems: 'center' },
  rowTopStacked: { gap: spacing.xs },
  name: { flexShrink: 1 },
  amount: { marginLeft: 'auto' },
  archivedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  iconButton: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
});
