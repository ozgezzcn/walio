import { router } from 'expo-router';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import Pencil from 'lucide-react-native/icons/pencil';
import Plus from 'lucide-react-native/icons/plus';
import SlidersHorizontal from 'lucide-react-native/icons/sliders-horizontal';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { formatMoney } from '@/domain/calculations/formatMoney';
import { toMinor } from '@/domain/models/money';
import { formatPermille, overPermille, usedPermille } from '@/domain/calculations/percent';
import type { CategoryId, ExpenseId, ExpenseRecord } from '@/domain/models/budget';
import type { AmountRequest } from '@/features/app-shell/ShellContext';
import { categoryVisualOrFallback, useMonthView } from '@/features/app-shell/useMonthView';
import { AmountSheet } from '@/features/budget/components/AmountSheet';
import { CategoryEditorSheet } from '@/features/budget/components/CategoryEditorSheet';
import { useLimitRequests } from '@/features/budget/useLimitRequests';
import { shortDate } from '@/features/dashboard/DashboardTab';
import { ExpenseRow } from '@/features/expenses/components/ExpenseRow';
import { ExpenseSheet, type ExpenseRequest } from '@/features/expenses/ExpenseSheet';
import { useMoneyFormat } from '@/hooks/useMoneyFormat';
import { useAppStore } from '@/store/appStore';
import { useCategories } from '@/hooks/useCategories';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing } from '@/theme/tokens/layout';
import { categoryIcons } from '@/features/categories/categoryVisuals';
import { Button } from '@/ui/components/Button';
import { CategoryIcon } from '@/ui/components/CategoryIcon';
import { IconButton } from '@/ui/components/IconButton';
import { ProgressBar } from '@/ui/components/ProgressBar';
import { EmptyState } from '@/ui/feedback/StateView';
import { Snackbar } from '@/ui/feedback/Snackbar';
import { Text } from '@/ui/typography/Text';

/**
 * Category detail for the selected month: limit / spent / remaining, its expenses, quick add.
 * The expense list is virtualized (a busy category can hold hundreds of rows a month).
 */
export function CategoryDetailScreen({ categoryId }: { categoryId: CategoryId }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation();
  const view = useMonthView();
  const currency = useAppStore((s) => s.settings?.currency ?? 'TRY');
  const undoRemove = useAppStore((s) => s.undoRemove);
  const categories = useCategories();
  const editCategory = useAppStore((s) => s.editCategory);
  const removeCategory = useAppStore((s) => s.removeCategory);
  const format = useMoneyFormat(currency);
  const requests = useLimitRequests(format);
  const [amount, setAmount] = useState<{ key: number; request: AmountRequest | null; visible: boolean }>({
    key: 0,
    request: null,
    visible: false,
  });
  const [editorOpen, setEditorOpen] = useState<{ key: number; visible: boolean }>({ key: 0, visible: false });
  const locale = i18n.language === 'en' ? 'en' : 'tr';
  const [sheet, setSheet] = useState<{ key: number; request: ExpenseRequest; visible: boolean }>({
    key: 0,
    request: { mode: 'create', categoryId },
    visible: false,
  });
  const [snack, setSnack] = useState<{ key: number; message: string; expenseId: ExpenseId | null } | null>(
    null,
  );

  const category = view?.categoryById.get(categoryId);
  const row = view?.summary.categories.find((c) => c.categoryId === categoryId);
  const expenses = useMemo(
    () => view?.expenses.filter((e) => e.categoryId === categoryId) ?? [],
    [categoryId, view?.expenses],
  );
  const open = useCallback(
    (request: ExpenseRequest) => setSheet((s) => ({ key: s.key + 1, request, visible: true })),
    [],
  );
  const onPressExpense = useCallback((expense: ExpenseRecord) => open({ mode: 'edit', expense }), [open]);

  if (!view || !category) {
    return (
      <View style={[styles.root, styles.centered, { backgroundColor: theme.colors.background }]}>
        <EmptyState
          title={t('errors.generic')}
          actionLabel={t('common.back')}
          onAction={() => router.back()}
          testID="category-missing"
        />
      </View>
    );
  }
  const visual = categoryVisualOrFallback(category);
  const palette = theme.categoryColors[visual.color];
  const limit = row?.limitMinor ?? 0;
  const spent = row?.spentMinor ?? 0;
  const remaining = limit - spent;
  const permille = limit > 0 && row ? usedPermille(row.limitMinor, row.spentMinor) : 0;
  const over = limit > 0 && remaining < 0;
  const archived = category.archivedAt !== null;
  const sheetOpen = sheet.visible || amount.visible || editorOpen.visible;
  const showSnack = (message: string) =>
    setSnack((s) => ({ key: (s?.key ?? 0) + 1, message, expenseId: null }));
  const card = [styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }];

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]} testID="category-detail">
      <FlatList
        data={expenses}
        keyExtractor={(e) => e.id}
        aria-hidden={sheetOpen}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + 120 },
        ]}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <View style={styles.header}>
              <IconButton
                icon={ChevronLeft}
                accessibilityLabel={t('common.back')}
                onPress={() => router.back()}
                testID="detail-back"
              />
              <CategoryIcon icon={categoryIcons[visual.icon]} colorKey={visual.color} />
              <View style={styles.flex}>
                <Text variant="title" accessibilityRole="header">
                  {category.name}
                </Text>
                <Text variant="caption" color="textSecondary">
                  {archived ? `${view.monthLabel} · ${t('categoryDetail.archived')}` : view.monthLabel}
                </Text>
              </View>
              {archived ? null : (
                <IconButton
                  icon={Pencil}
                  accessibilityLabel={`${t('categoryEditor.editTitle')}: ${category.name}`}
                  onPress={() => setEditorOpen((e) => ({ key: e.key + 1, visible: true }))}
                  testID="detail-edit-category"
                />
              )}
            </View>

            <View style={card} testID="detail-summary">
              <Metric
                label={
                  limit <= 0
                    ? t('categoryDetail.remaining')
                    : over
                      ? t('categoryDetail.over')
                      : t('categoryDetail.remaining')
                }
                value={
                  limit > 0
                    ? formatMoney(over ? -remaining : remaining, format)
                    : t('categories.notAllocated')
                }
                danger={over}
                big
                testID="detail-remaining"
              />
              {limit > 0 ? (
                <ProgressBar
                  progress={permille / 1000}
                  color={remaining < 0 ? theme.colors.danger : palette.fg}
                />
              ) : null}
              <View style={styles.metrics}>
                <Metric
                  label={t('categoryDetail.spent')}
                  value={formatMoney(spent, format)}
                  testID="detail-spent"
                />
                <Metric
                  label={t('categoryDetail.limit')}
                  value={limit > 0 ? formatMoney(limit, format) : '—'}
                  testID="detail-limit"
                />
                {limit > 0 ? (
                  <Metric
                    label={over ? t('categoryDetail.overShare') : t('analysis.used')}
                    value={
                      over
                        ? formatPermille(
                            overPermille(row?.limitMinor ?? toMinor(0), row?.spentMinor ?? toMinor(0)),
                            locale,
                            true,
                          )
                        : formatPermille(permille, locale, spent > 0)
                    }
                    danger={over}
                    testID="detail-used"
                  />
                ) : null}
              </View>
              {limit <= 0 && spent > 0 ? (
                <Text variant="caption" color="warning" testID="detail-no-budget">
                  {t('categories.spentNoBudget', { spent: formatMoney(spent, format) })}
                </Text>
              ) : null}
              {requests && !archived ? (
                <Button
                  label={t('budgetEdit.editLimit')}
                  onPress={() =>
                    setAmount((a) => ({
                      key: a.key + 1,
                      request: requests.category(category),
                      visible: true,
                    }))
                  }
                  variant="secondary"
                  size="medium"
                  icon={SlidersHorizontal}
                  testID="detail-edit-limit"
                />
              ) : null}
            </View>
            <Text variant="headline" accessibilityRole="header">
              {t('categoryDetail.expenses')}
            </Text>
          </View>
        }
        ListEmptyComponent={<EmptyState title={t('categoryDetail.empty')} testID="detail-empty" />}
        renderItem={({ item }) => (
          <ExpenseRow
            expense={item}
            categoryName={category.name}
            visual={visual}
            dateLabel={shortDate(item.spentOn, i18n.language)}
            format={format}
            onPress={onPressExpense}
            backdrop="background"
          />
        )}
        initialNumToRender={12}
        windowSize={7}
      />

      {!archived && view.period !== 'future' ? (
        <View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, spacing.lg), backgroundColor: theme.colors.background },
          ]}
        >
          <Button
            label={t('categoryDetail.add')}
            onPress={() => open({ mode: 'create', categoryId })}
            icon={Plus}
            testID="detail-add"
          />
        </View>
      ) : null}

      {snack !== null ? (
        <Snackbar
          id={snack.key}
          message={snack.message}
          actionLabel={snack.expenseId ? t('common.undo') : undefined}
          onAction={() => {
            const target = snack.expenseId;
            if (!target) return;
            undoRemove(target).catch(() =>
              setSnack((s) => ({ key: (s?.key ?? 0) + 1, message: t('errors.generic'), expenseId: null })),
            );
          }}
          onDismiss={() => setSnack(null)}
          bottomOffset={insets.bottom + 96}
        />
      ) : null}

      {amount.request ? (
        <AmountSheet
          key={`amount-${amount.key}`}
          visible={amount.visible}
          format={format}
          {...amount.request}
          onClose={() => setAmount((a) => ({ ...a, visible: false }))}
        />
      ) : null}
      {editorOpen.key > 0 ? (
        <CategoryEditorSheet
          key={`editor-${editorOpen.key}`}
          visible={editorOpen.visible}
          category={category}
          takenNames={categories
            .filter((c) => c.archivedAt === null && c.id !== category.id)
            .map((c) => c.name)}
          onSubmit={(draft) => editCategory(category.id, draft)}
          onRemove={async () => {
            // Used categories are archived (C7): their expenses and history stay intact.
            const result = await removeCategory(category.id);
            if (result === 'archived') showSnack(t('categoryEditor.archived'));
            else router.back();
          }}
          onClose={() => setEditorOpen((e) => ({ ...e, visible: false }))}
        />
      ) : null}

      <ExpenseSheet
        key={sheet.key}
        visible={sheet.visible}
        request={sheet.request}
        format={format}
        onClose={() => setSheet((s) => ({ ...s, visible: false }))}
        onSaved={() => undefined}
        onDeleted={(expenseId) =>
          setSnack((s) => ({ key: (s?.key ?? 0) + 1, message: t('expense.deleted'), expenseId }))
        }
      />
    </View>
  );
}

function Metric({
  label,
  value,
  danger = false,
  big = false,
  testID,
}: {
  label: string;
  value: string;
  danger?: boolean;
  big?: boolean;
  testID: string;
}) {
  return (
    <View style={styles.metric} testID={testID} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant="caption" color="textSecondary">
        {label}
      </Text>
      <Text variant={big ? 'amountL' : 'amountS'} color={danger ? 'danger' : 'textPrimary'}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centered: { justifyContent: 'center' },
  content: { paddingHorizontal: spacing.lg },
  listHeader: { gap: spacing.lg, paddingBottom: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.md,
  },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm },
  metric: { flexGrow: 1, flexBasis: '33%', gap: spacing.xs },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
});
