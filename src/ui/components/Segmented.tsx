import { useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { Text } from '@/ui/typography/Text';

/** Narrowest segment; below this the control stacks vertically (large text, 320 pt screens). */
const SEGMENT_MIN_WIDTH = 88;
const PRESSED_OPACITY = 0.7;

type Props<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Each segment gets `${testID}-${value}`. */
  testID: string;
  accessibilityLabel?: string;
};

/** Single-choice segmented control (radio group): selected segment raised on a muted track. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  testID,
  accessibilityLabel,
}: Props<T>) {
  const theme = useTheme();
  // A 2+1 wrap reads as two unrelated rows: when the segments don't all fit on one line, stack
  // them all instead (same order, full width).
  const [stacked, setStacked] = useState(false);
  const onLayout = (e: LayoutChangeEvent) => {
    const inner = e.nativeEvent.layout.width - 2 * spacing.xs;
    const needed = options.length * SEGMENT_MIN_WIDTH + (options.length - 1) * spacing.xs;
    setStacked(inner < needed);
  };
  return (
    <View
      onLayout={onLayout}
      style={[
        styles.track,
        stacked ? styles.trackStacked : null,
        { backgroundColor: theme.colors.surfaceMuted },
      ]}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: selected, selected }}
            aria-checked={selected}
            style={({ pressed }) => [
              styles.segment,
              stacked ? styles.segmentStacked : null,
              selected ? { backgroundColor: theme.colors.surface, borderColor: theme.colors.border } : null,
              pressed ? styles.pressed : null,
            ]}
            testID={`${testID}-${o.value}`}
          >
            <Text variant="label" color={selected ? 'textPrimary' : 'textSecondary'} style={styles.text}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: radius.md,
    padding: spacing.xs,
    gap: spacing.xs,
  },
  trackStacked: { flexDirection: 'column' },
  segmentStacked: { flexBasis: 'auto', minWidth: 0 },
  pressed: { opacity: PRESSED_OPACITY },
  segment: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: SEGMENT_MIN_WIDTH,
    minHeight: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    paddingHorizontal: spacing.sm,
  },
  text: { textAlign: 'center' },
});
