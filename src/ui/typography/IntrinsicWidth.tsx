import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { minAmountFitScale } from '@/theme/tokens/typography';

type Props = { children: ReactNode; onWidth: (width: number) => void; testID?: string };

/**
 * Measures the unconstrained (single-line) width of its children. A horizontal ScrollView lays
 * its content out without a width limit on every platform; a plain row would be capped by its
 * parent on native (Yoga), so a "natural" width read there can never exceed the available width.
 * Invisible, zero height, hidden from accessibility.
 */
export function IntrinsicWidth({ children, onWidth, testID }: Props) {
  return (
    <View style={styles.hidden} pointerEvents="none" aria-hidden>
      <ScrollView
        testID={testID}
        horizontal
        scrollEnabled={false}
        showsHorizontalScrollIndicator={false}
        onContentSizeChange={(width) => onWidth(width)}
      >
        {children}
      </ScrollView>
    </View>
  );
}

/** Largest factor (2-decimal floor, ≥ min) at which `natural` fits into `available` (minus a safety margin). */
export function fitFactor(available: number, natural: number, min = minAmountFitScale): number {
  // 1 pt margin: measured and drawn widths can differ by a fraction of a pixel (sub-pixel glyph
  // advances), which is enough to trigger an ellipsis on a single-line text.
  const room = available - FIT_SAFETY;
  if (available <= 0 || natural <= room) return 1;
  return Math.max(min, Math.floor((room / natural) * 100) / 100);
}

const FIT_SAFETY = 1;

const styles = StyleSheet.create({
  hidden: { position: 'absolute', left: 0, right: 0, top: 0, height: 0, overflow: 'hidden', opacity: 0 },
});
