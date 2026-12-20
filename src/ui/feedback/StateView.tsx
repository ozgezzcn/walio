import CircleAlert from 'lucide-react-native/icons/circle-exclamation-point';
import Inbox from 'lucide-react-native/icons/inbox';
import type { ComponentType } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/providers/ThemeProvider';
import { iconStrokeWidth, radius, spacing } from '@/theme/tokens/layout';
import { Button } from '@/ui/components/Button';
import { Text } from '@/ui/typography/Text';

type Icon = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

type ActionProps = { actionLabel?: string; onAction?: () => void; testID?: string };

const ICON_BOX = 56;

function Frame({
  icon: IconComponent,
  tone,
  title,
  body,
  actionLabel,
  onAction,
  testID,
}: ActionProps & { icon: Icon; tone: 'primary' | 'danger'; title: string; body?: string }) {
  const theme = useTheme();
  return (
    <View style={styles.frame} testID={testID}>
      <View
        style={[
          styles.icon,
          { backgroundColor: tone === 'danger' ? theme.colors.dangerSoft : theme.colors.primarySoft },
        ]}
      >
        <IconComponent size={28} color={theme.colors[tone]} strokeWidth={iconStrokeWidth} />
      </View>
      <Text variant="headline" style={styles.center} accessibilityRole="header">
        {title}
      </Text>
      {body ? (
        <Text variant="body" color="textSecondary" style={styles.center}>
          {body}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          onPress={onAction}
          variant={tone === 'danger' ? 'secondary' : 'primary'}
          size="medium"
          testID={testID ? `${testID}-action` : undefined}
        />
      ) : null}
    </View>
  );
}

/** Empty list or screen: icon + one sentence + at most one action (mobile-ui-ux §8). */
export function EmptyState(props: ActionProps & { title: string; body?: string; icon?: Icon }) {
  return <Frame {...props} icon={props.icon ?? Inbox} tone="primary" />;
}

/** Recoverable error: keeps the page, explains, offers retry. Never shows raw error text. */
export function ErrorState(props: ActionProps & { title: string; body?: string }) {
  return <Frame {...props} icon={CircleAlert} tone="danger" />;
}

/** Loading placeholder for whole screens (short waits only; lists use skeleton rows). */
export function LoadingState({ label, testID }: { label: string; testID?: string }) {
  const theme = useTheme();
  return (
    <View style={styles.frame} testID={testID} accessibilityRole="progressbar" accessibilityLabel={label}>
      <ActivityIndicator color={theme.colors.primary} size="large" />
      <Text variant="label" color="textSecondary">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingVertical: spacing['2xl'],
    paddingHorizontal: spacing.lg,
  },
  icon: {
    width: ICON_BOX,
    height: ICON_BOX,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { textAlign: 'center' },
});
