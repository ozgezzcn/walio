import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import Smartphone from 'lucide-react-native/icons/smartphone';
import X from 'lucide-react-native/icons/x';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, ReduceMotion } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { useAppStore } from '@/store/appStore';
import { usePwaStore } from '@/store/pwaStore';
import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { duration } from '@/theme/tokens/motion';
import { Button } from '@/ui/components/Button';
import { Text } from '@/ui/typography/Text';

import { InstallSheet } from './InstallSheet.web';
import { shouldOfferInstall } from './installHint';
import {
  applyUpdate,
  dismissInstallHint,
  isInstallHintDismissed,
  isIos,
  promptInstall,
} from './webRuntime.web';

type Props = {
  bottomOffset: number;
  /** A sheet or snackbar is showing: notices wait, so they never cover an entry in progress. */
  busy: boolean;
};

/**
 * Small notices above the tab bar (D-063): "new version ready" (applied only when the user taps
 * it) and, once, "add to Home Screen". Both can be dismissed; neither blocks the app.
 */
export function PwaNotice({ bottomOffset, busy }: Props) {
  const { t } = useTranslation();
  const updateReady = usePwaStore((s) => s.updateReady);
  const canPrompt = usePwaStore((s) => s.canPrompt);
  const standalone = usePwaStore((s) => s.standalone);
  const sheetOpen = usePwaStore((s) => s.installSheetOpen);
  const expenseCount = useAppStore((s) => s.month?.expenses.length ?? 0);
  const [updateHidden, setUpdateHidden] = useState(false);
  const [installDismissed, setInstallDismissed] = useState(isInstallHintDismissed);

  const dismissInstall = () => {
    dismissInstallHint();
    setInstallDismissed(true);
  };

  let notice = null;
  if (updateReady && !updateHidden && !busy) {
    notice = (
      <Notice
        key="update"
        icon={RefreshCw}
        title={t('pwa.updateReady')}
        actionLabel={t('pwa.update')}
        onAction={applyUpdate}
        onDismiss={() => setUpdateHidden(true)}
        testID="pwa-update"
        bottomOffset={bottomOffset}
      />
    );
  } else if (
    !sheetOpen &&
    shouldOfferInstall({
      standalone,
      installable: canPrompt || isIos(),
      dismissed: installDismissed,
      expenseCount,
      busy: busy || updateReady,
    })
  ) {
    notice = (
      <Notice
        key="install"
        icon={Smartphone}
        title={t('pwa.installTitle')}
        body={t('pwa.installBody')}
        actionLabel={canPrompt ? t('pwa.install') : t('pwa.howTo')}
        onAction={() => {
          if (canPrompt) {
            void promptInstall().then((outcome) => {
              if (outcome !== 'unavailable') dismissInstall();
            });
          } else {
            usePwaStore.getState().set({ installSheetOpen: true });
          }
        }}
        onDismiss={dismissInstall}
        testID="pwa-install"
        bottomOffset={bottomOffset}
      />
    );
  }

  return (
    <>
      {notice}
      <InstallSheet />
    </>
  );
}

function Notice({
  icon: Icon,
  title,
  body,
  actionLabel,
  onAction,
  onDismiss,
  testID,
  bottomOffset,
}: {
  icon: typeof Smartphone;
  title: string;
  body?: string;
  actionLabel: string;
  onAction: () => void;
  onDismiss: () => void;
  testID: string;
  bottomOffset: number;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const motion = reduced ? ReduceMotion.Always : ReduceMotion.Never;
  return (
    <Animated.View
      entering={FadeInDown.duration(duration.fast).reduceMotion(motion)}
      exiting={FadeOutDown.duration(duration.micro).reduceMotion(motion)}
      style={[styles.wrap, { bottom: bottomOffset }]}
      testID={testID}
      accessibilityRole="alert"
    >
      <View
        style={[
          styles.card,
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          theme.elevation.e2,
        ]}
      >
        <View style={[styles.icon, { backgroundColor: theme.colors.primarySoft }]}>
          <Icon size={iconSize.md} color={theme.colors.primary} strokeWidth={iconStrokeWidth} />
        </View>
        <View style={styles.text}>
          <Text variant="label">{title}</Text>
          {body ? (
            <Text variant="caption" color="textSecondary">
              {body}
            </Text>
          ) : null}
        </View>
        <Button label={actionLabel} onPress={onAction} size="medium" testID={`${testID}-action`} />
        <Pressable
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel={t('pwa.dismiss')}
          hitSlop={spacing.sm}
          style={styles.close}
          testID={`${testID}-dismiss`}
        >
          <X size={iconSize.sm} color={theme.colors.textMuted} strokeWidth={iconStrokeWidth} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.lg, right: spacing.lg },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  icon: {
    width: touchTarget - spacing.sm,
    height: touchTarget - spacing.sm,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
  close: {
    width: touchTarget - spacing.md,
    height: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
