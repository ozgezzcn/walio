import Share from 'lucide-react-native/icons/share';
import SquarePlus from 'lucide-react-native/icons/square-plus';
import X from 'lucide-react-native/icons/x';
import type { ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { usePwaStore } from '@/store/pwaStore';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { Button } from '@/ui/components/Button';
import { IconButton } from '@/ui/components/IconButton';
import { BottomSheet } from '@/ui/layout/BottomSheet';
import { Text } from '@/ui/typography/Text';

import { isIos } from './webRuntime.web';

type StepIcon = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

/**
 * "Add to Home Screen" guide for browsers without an install prompt: the three Safari steps on
 * iPhone/iPad, a one-line browser-menu hint elsewhere.
 */
export function InstallSheet() {
  const theme = useTheme();
  const { t } = useTranslation();
  const open = usePwaStore((s) => s.installSheetOpen);
  const close = () => usePwaStore.getState().set({ installSheetOpen: false });
  const steps: [StepIcon | null, string][] = [
    [Share, t('pwa.iosStep1')],
    [SquarePlus, t('pwa.iosStep2')],
    [null, t('pwa.iosStep3')],
  ];

  return (
    <BottomSheet visible={open} onRequestClose={close} closeLabel={t('common.close')} testID="install-sheet">
      <View style={styles.header}>
        <Text variant="title" accessibilityRole="header" style={styles.flex}>
          {t('pwa.sheetTitle')}
        </Text>
        <IconButton icon={X} accessibilityLabel={t('common.close')} onPress={close} testID="install-close" />
      </View>
      {isIos() ? (
        <View style={styles.steps} testID="install-ios-steps">
          {steps.map(([Icon, label], index) => (
            <View key={label} style={styles.step}>
              <View style={[styles.badge, { backgroundColor: theme.colors.primarySoft }]}>
                <Text variant="label" color="primary">
                  {index + 1}
                </Text>
              </View>
              <Text variant="body" style={styles.flex}>
                {label}
              </Text>
              {Icon ? (
                <Icon size={iconSize.md} color={theme.colors.primary} strokeWidth={iconStrokeWidth} />
              ) : null}
            </View>
          ))}
        </View>
      ) : (
        <Text variant="body" color="textSecondary" testID="install-other-hint">
          {t('pwa.otherBody')}
        </Text>
      )}
      <View style={styles.footer}>
        <Button label={t('pwa.done')} onPress={close} testID="install-done" />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  steps: { gap: spacing.md },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
  badge: {
    width: touchTarget - spacing.md,
    height: touchTarget - spacing.md,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { marginTop: spacing.lg },
});
