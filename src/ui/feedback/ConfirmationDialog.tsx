import { useEffect } from 'react';
import { BackHandler, Modal, Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing } from '@/theme/tokens/layout';
import { Button } from '@/ui/components/Button';
import { Text } from '@/ui/typography/Text';

type Props = {
  visible: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** Destructive confirmations use the danger look; cancel stays the easy default. */
  destructive?: boolean;
  confirmDisabled?: boolean;
  loading?: boolean;
  testID?: string;
};

/**
 * Centred confirmation for consequential actions only (reset, restore). Everyday deletes use
 * Undo instead (D-008 UX rule). Built on RN Modal: focus is trapped and the background is
 * hidden from screen readers by the platform.
 */
export function ConfirmationDialog({
  visible,
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  destructive = false,
  confirmDisabled = false,
  loading = false,
  testID,
}: Props) {
  const theme = useTheme();

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onCancel();
      return true;
    });
    return () => sub.remove();
  }, [onCancel, visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.root} testID={testID}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.overlay }]}
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel={cancelLabel}
        />
        <View
          accessibilityViewIsModal
          role="alertdialog"
          style={[styles.card, { backgroundColor: theme.colors.elevatedSurface }, theme.elevation.e2]}
        >
          <Text variant="title" accessibilityRole="header">
            {title}
          </Text>
          <Text variant="body" color="textSecondary">
            {body}
          </Text>
          <View style={styles.actions}>
            <Button
              label={confirmLabel}
              onPress={onConfirm}
              variant={destructive ? 'danger' : 'primary'}
              disabled={confirmDisabled}
              loading={loading}
              testID={testID ? `${testID}-confirm` : undefined}
            />
            <Button
              label={cancelLabel}
              onPress={onCancel}
              variant="ghost"
              testID={testID ? `${testID}-cancel` : undefined}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', padding: spacing.xl },
  card: { borderRadius: radius.lg, padding: spacing.xl, gap: spacing.md },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
});
