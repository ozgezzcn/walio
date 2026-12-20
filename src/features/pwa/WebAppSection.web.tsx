import HardDrive from 'lucide-react-native/icons/hard-drive';
import Smartphone from 'lucide-react-native/icons/smartphone';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ActionRow, InfoRow, Section } from '@/features/settings/SettingsRows';
import { usePwaStore } from '@/store/pwaStore';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing } from '@/theme/tokens/layout';
import { Text } from '@/ui/typography/Text';

import { promptInstall } from './webRuntime.web';

/**
 * Settings → Web app (D-063): where the data lives and how safe it is, the install entry point
 * (always reachable here, even after the one-time notice was dismissed) and the hosting note
 * for the privacy text.
 */
export function WebAppSection() {
  const theme = useTheme();
  const { t } = useTranslation();
  const standalone = usePwaStore((s) => s.standalone);
  const canPrompt = usePwaStore((s) => s.canPrompt);
  const storage = usePwaStore((s) => s.storage);
  const storageLabel =
    storage === 'persistent'
      ? t('pwa.storagePersistent')
      : storage === 'best-effort'
        ? t('pwa.storageBestEffort')
        : t('pwa.storageUnknown');

  return (
    <Section title={t('pwa.section')}>
      <View
        style={[styles.notice, { backgroundColor: theme.colors.primarySoft }]}
        testID="web-storage-notice"
      >
        <HardDrive size={iconSize.md} color={theme.colors.primary} strokeWidth={iconStrokeWidth} />
        <Text variant="caption" color="textPrimary" style={styles.flex}>
          {t('pwa.storageNotice')}
        </Text>
      </View>
      <InfoRow label={t('pwa.storage')} value={storageLabel} testID="web-storage-mode" />
      {standalone ? (
        <InfoRow label={t('pwa.appMode')} value={t('pwa.installedValue')} testID="web-installed" />
      ) : (
        <ActionRow
          icon={Smartphone}
          label={t('pwa.installRow')}
          caption={t('pwa.installRowHint')}
          onPress={() => {
            if (canPrompt) void promptInstall();
            else usePwaStore.getState().set({ installSheetOpen: true });
          }}
          testID="web-install"
        />
      )}
      <Text variant="caption" color="textMuted" testID="web-hosting-notice">
        {t('pwa.hostingNotice')}
      </Text>
    </Section>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  notice: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    alignItems: 'flex-start',
  },
});
