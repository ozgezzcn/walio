import Moon from 'lucide-react-native/icons/moon';
import Sun from 'lucide-react-native/icons/sun';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing } from '@/theme/tokens/layout';
import { sectionEntrance } from '@/ui/animations/motion';
import { BrandMark } from '@/ui/components/BrandMark';
import { IconButton } from '@/ui/components/IconButton';
import { FitText } from '@/ui/typography/FitText';
import { Text } from '@/ui/typography/Text';

type Props = { monthLabel: string; onToggleTheme: () => void };

/**
 * Compact header: mark + wordmark, the active month as plain text (no month picker yet, so it
 * must not look tappable), a small Demo badge, and the theme toggle.
 */
export function PreviewHeader({ monthLabel, onToggleTheme }: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { t } = useTranslation();

  return (
    <Animated.View entering={sectionEntrance(0, reduced)} style={styles.row}>
      <BrandMark size={36} />
      <View style={styles.brand}>
        <FitText
          variant="title"
          accessibilityRole="header"
          testID="brand-name"
          containerStyle={styles.wordmark}
        >
          {t('app.wordmark')}
        </FitText>
        <Text variant="caption" color="textSecondary" testID="month-label">
          {monthLabel}
        </Text>
      </View>
      <View
        style={[
          styles.demo,
          { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border },
        ]}
        accessible
        accessibilityLabel={t('app.demoA11y')}
        testID="demo-badge"
      >
        <Text variant="micro" color="textSecondary">
          {t('app.demo')}
        </Text>
      </View>
      <IconButton
        testID="theme-toggle"
        icon={theme.isDark ? Sun : Moon}
        accessibilityLabel={theme.isDark ? t('header.themeLight') : t('header.themeDark')}
        onPress={onToggleTheme}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  brand: { flex: 1, minWidth: 0 },
  wordmark: { alignItems: 'flex-start' },
  demo: {
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
});
