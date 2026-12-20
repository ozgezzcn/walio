import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/providers/ThemeProvider';
import type { CategoryColorKey } from '@/theme/tokens/colors';
import { iconSize, iconStrokeWidth, radius } from '@/theme/tokens/layout';

import type { IconComponent } from './IconButton';

type Props = { icon: IconComponent; colorKey: CategoryColorKey; size?: number };

export function CategoryIcon({ icon: Icon, colorKey, size = 40 }: Props) {
  const theme = useTheme();
  const c = theme.categoryColors[colorKey];
  return (
    <View style={[styles.box, { width: size, height: size, backgroundColor: c.bg }]}>
      <Icon size={size > 36 ? iconSize.md : iconSize.sm} color={c.fg} strokeWidth={iconStrokeWidth} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
});
