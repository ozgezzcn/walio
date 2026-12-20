import Archive from 'lucide-react-native/icons/archive';
import Check from 'lucide-react-native/icons/check';
import X from 'lucide-react-native/icons/x';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { validateCategoryName, CATEGORY_NAME_MAX_LENGTH } from '@/domain/calculations/validation';
import type { Category } from '@/domain/models/budget';
import {
  CATEGORY_COLOR_KEYS,
  CATEGORY_ICON_KEYS,
  categoryIcons,
  visualOf,
  type CategoryIconKey,
} from '@/features/categories/categoryVisuals';
import { useTheme } from '@/theme/providers/ThemeProvider';
import type { CategoryColorKey } from '@/theme/tokens/colors';
import { iconSize, iconStrokeWidth, radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { Button, PrimaryButton } from '@/ui/components/Button';
import { IconButton } from '@/ui/components/IconButton';
import { TextField } from '@/ui/components/TextField';
import { BottomSheet } from '@/ui/layout/BottomSheet';
import { Text } from '@/ui/typography/Text';

export type CategoryDraft = { name: string; icon: CategoryIconKey; color: CategoryColorKey };

type Props = {
  visible: boolean;
  /** Existing category to edit, or null to create. */
  category: Pick<Category, 'name' | 'icon' | 'color'> | null;
  /** Names of other active categories (V9 uniqueness). */
  takenNames: readonly string[];
  onSubmit: (draft: CategoryDraft) => Promise<void>;
  /** Archive (used) / remove (unused); only for an existing category. */
  onRemove?: () => Promise<void>;
  onClose: () => void;
};

/** Name, icon and color of a category. Icons come from the curated set; colors are palette keys. */
export function CategoryEditorSheet({ visible, category, takenNames, onSubmit, onRemove, onClose }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const initial = category
    ? visualOf(category)
    : { icon: 'wallet' as CategoryIconKey, color: 'violet' as CategoryColorKey };
  const [name, setName] = useState(category?.name ?? '');
  const [icon, setIcon] = useState<CategoryIconKey>(initial.icon);
  const [color, setColor] = useState<CategoryColorKey>(initial.color);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const nameError = validateCategoryName(name, takenNames);
  const palette = theme.categoryColors[color];

  // Removing asks for a second tap (like deleting an expense); one call at a time; errors shown.
  const [confirmRemove, setConfirmRemove] = useState(false);
  const remove = async () => {
    if (!onRemove || busy) return;
    if (!confirmRemove) {
      setConfirmRemove(true);
      return;
    }
    setBusy(true);
    try {
      await onRemove();
      onClose();
    } catch {
      setFailure(t('errors.generic'));
      setConfirmRemove(false);
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setTouched(true);
    if (nameError || busy) return;
    setBusy(true);
    try {
      await onSubmit({ name: name.trim(), icon, color });
      onClose();
    } catch {
      setFailure(t('expense.saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onRequestClose={onClose}
      closeLabel={t('common.close')}
      testID="category-editor"
    >
      <View style={styles.header}>
        <Text variant="title" accessibilityRole="header" style={styles.flex}>
          {category ? t('categoryEditor.editTitle') : t('categoryEditor.createTitle')}
        </Text>
        <IconButton
          icon={X}
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          testID="category-editor-close"
        />
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <TextField
          label={t('categoryEditor.name')}
          value={name}
          onChangeText={(v) => {
            setName(v);
            setFailure(null);
          }}
          onBlur={() => setTouched(true)}
          maxLength={CATEGORY_NAME_MAX_LENGTH + 4}
          error={touched && nameError ? t(`categoryEditor.errors.${nameError}`) : (failure ?? undefined)}
          testID="category-name"
          autoCapitalize="sentences"
        />
        <Text variant="label" color="textSecondary">
          {t('categoryEditor.icon')}
        </Text>
        <View
          style={styles.grid}
          accessibilityRole="radiogroup"
          accessibilityLabel={t('categoryEditor.icon')}
        >
          {CATEGORY_ICON_KEYS.map((key) => {
            const Icon = categoryIcons[key];
            const selected = key === icon;
            return (
              <Pressable
                key={key}
                testID={`icon-${key}`}
                onPress={() => setIcon(key)}
                accessibilityRole="radio"
                accessibilityLabel={key}
                accessibilityState={{ checked: selected, selected }}
                aria-checked={selected}
                style={[
                  styles.cell,
                  {
                    backgroundColor: selected ? palette.bg : theme.colors.surfaceMuted,
                    borderColor: selected ? palette.fg : 'transparent',
                  },
                ]}
              >
                <Icon
                  size={iconSize.md}
                  color={selected ? palette.fg : theme.colors.textSecondary}
                  strokeWidth={iconStrokeWidth}
                />
              </Pressable>
            );
          })}
        </View>
        <Text variant="label" color="textSecondary">
          {t('categoryEditor.color')}
        </Text>
        <View
          style={styles.grid}
          accessibilityRole="radiogroup"
          accessibilityLabel={t('categoryEditor.color')}
        >
          {CATEGORY_COLOR_KEYS.map((key) => {
            const selected = key === color;
            const swatch = theme.categoryColors[key];
            return (
              <Pressable
                key={key}
                testID={`color-${key}`}
                onPress={() => setColor(key)}
                accessibilityRole="radio"
                accessibilityLabel={t(`categoryEditor.colors.${key}`)}
                accessibilityState={{ checked: selected, selected }}
                aria-checked={selected}
                style={[
                  styles.cell,
                  { backgroundColor: swatch.bg, borderColor: selected ? swatch.fg : 'transparent' },
                ]}
              >
                <View style={[styles.dot, { backgroundColor: swatch.fg }]}>
                  {selected ? <Check size={14} color={swatch.bg} strokeWidth={3} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
      <View style={styles.actions}>
        <PrimaryButton
          label={t('common.save')}
          onPress={() => void submit()}
          loading={busy}
          disabled={Boolean(touched && nameError)}
          testID="category-save"
        />
        {category && onRemove ? (
          <Button
            label={confirmRemove ? t('categoryEditor.removeConfirm') : t('categoryEditor.remove')}
            onPress={() => void remove()}
            disabled={busy}
            variant={confirmRemove ? 'danger' : 'ghost'}
            size="medium"
            icon={Archive}
            accessibilityHint={t('categoryEditor.archiveBody')}
            testID={confirmRemove ? 'category-remove-confirm' : 'category-remove'}
          />
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { gap: spacing.md, paddingVertical: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cell: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.sm,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 22, height: 22, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  actions: { gap: spacing.xs, paddingTop: spacing.sm },
});
