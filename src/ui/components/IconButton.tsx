import type { ComponentType } from 'react';
import { StyleSheet } from 'react-native';

import { useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, touchTarget } from '@/theme/tokens/layout';

import { PressableScale } from './PressableScale';

export type IconComponent = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

type Props = {
  icon: IconComponent;
  accessibilityLabel: string;
  onPress: () => void;
  testID?: string;
};

export function IconButton({ icon: Icon, accessibilityLabel, onPress, testID }: Props) {
  const theme = useTheme();
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[styles.button, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}
    >
      <Icon size={iconSize.md} color={theme.colors.textPrimary} strokeWidth={iconStrokeWidth} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
