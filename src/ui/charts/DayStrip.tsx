import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing } from '@/theme/tokens/layout';

import type { DayKind } from '@/domain/calculations/onboardingPlan';

const MARK_HEIGHT = 6;
const TODAY_DOT = 4;

/**
 * Month at a glance: one equal mark per day (no heights, so it never reads as an equalizer).
 * Past days are muted, the days still covered by the budget carry the theme colour, and today
 * also gets a dot underneath. The amount never changes this strip.
 */
export function DayStrip({
  days,
  accessibilityLabel,
  testID,
}: {
  days: readonly DayKind[];
  accessibilityLabel: string;
  testID?: string;
}) {
  const theme = useTheme();
  return (
    <View
      style={styles.root}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      <View style={styles.marks}>
        {days.map((kind, i) => (
          <View key={i} style={styles.cell}>
            <View
              testID={`day-${kind}`}
              style={[
                styles.mark,
                {
                  backgroundColor: kind === 'past' ? theme.colors.border : theme.colors.primary,
                  opacity: kind === 'left' ? 0.55 : 1,
                },
              ]}
            />
            <View
              style={[
                styles.dot,
                { backgroundColor: kind === 'today' ? theme.colors.primary : 'transparent' },
              ]}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: 'stretch', paddingHorizontal: spacing.xs },
  marks: { flexDirection: 'row', gap: 2 },
  cell: { flex: 1, alignItems: 'center', gap: 3 },
  mark: { alignSelf: 'stretch', height: MARK_HEIGHT, borderRadius: radius.full },
  dot: { width: TODAY_DOT, height: TODAY_DOT, borderRadius: radius.full },
});
