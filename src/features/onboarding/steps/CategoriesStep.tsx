import Plus from 'lucide-react-native/icons/plus';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { categoryIcons } from '@/features/categories/categoryVisuals';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing } from '@/theme/tokens/layout';
import { PressableScale } from '@/ui/components/PressableScale';
import { Text } from '@/ui/typography/Text';

import type { DraftCategory } from '../onboardingDraft';
import { CategoryTile, DISC } from './CategoryTile';
import { useAppViewport } from '@/theme/providers/useAppViewport';

const COLUMNS = 3;

type Props = {
  categories: readonly DraftCategory[];
  onToggle: (id: string) => void;
  onAddCustom: () => void;
  onEditCustom: (id: string) => void;
};

/**
 * Categories: three columns of discs, the custom option always last. The selected
 * count lives in the footer, above the button (never inside it).
 */
export function CategoriesStep({ categories, onToggle, onAddCustom, onEditCustom }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { width } = useAppViewport();
  const tileWidth = Math.floor((width - 2 * spacing.lg - (COLUMNS - 1) * spacing.sm) / COLUMNS);
  return (
    <View style={styles.root}>
      <View style={styles.copy}>
        <Text variant="display" accessibilityRole="header">
          {t('onboarding.categoriesTitle')}
        </Text>
        <Text variant="body" color="textSecondary">
          {t('onboarding.categoriesBody')}
        </Text>
      </View>
      <View style={styles.grid}>
        {categories.map((c) => (
          <CategoryTile
            key={c.id}
            id={c.id}
            name={c.name}
            icon={categoryIcons[c.icon]}
            color={c.color}
            selected={c.selected}
            width={tileWidth}
            onToggle={onToggle}
            onEdit={c.key === null ? onEditCustom : undefined}
            testID={`pick-${c.key ?? c.id}`}
          />
        ))}
        <PressableScale
          onPress={onAddCustom}
          accessibilityRole="button"
          accessibilityLabel={t('onboarding.customCategory')}
          testID="add-custom"
          containerStyle={{ width: tileWidth }}
          style={styles.tile}
        >
          <View style={[styles.customDisc, { borderColor: theme.colors.borderStrong }]}>
            <Plus size={iconSize.lg} color={theme.colors.textSecondary} strokeWidth={iconStrokeWidth} />
          </View>
          <Text variant="caption" color="textSecondary" numberOfLines={2} style={styles.name}>
            {t('onboarding.customCategory')}
          </Text>
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.xl, paddingTop: spacing.sm },
  copy: { gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.md },
  tile: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs },
  customDisc: {
    width: DISC,
    height: DISC,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { textAlign: 'center' },
});
