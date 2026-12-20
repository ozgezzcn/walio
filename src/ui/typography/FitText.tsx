import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';

import { IntrinsicWidth, fitFactor } from './IntrinsicWidth';
import { Text, type TextProps } from './Text';

type Props = Omit<TextProps, 'sizeFactor' | 'numberOfLines' | 'adjustsFontSizeToFit'> & {
  containerStyle?: StyleProp<ViewStyle>;
};

/**
 * Single-line text that shrinks (down to `minAmountFitScale`) to fit its container instead of
 * clipping, wrapping or showing an ellipsis. The natural width is measured unscaled in a hidden
 * copy, so the factor never feeds back into its own measurement.
 */
export function FitText({ containerStyle, style, children, ...rest }: Props) {
  const [available, setAvailable] = useState(0);
  const [natural, setNatural] = useState(0);
  const factor = fitFactor(available, natural);

  const onContainer = (e: LayoutChangeEvent) => {
    const width = Math.floor(e.nativeEvent.layout.width);
    // Hidden (display: none) containers report 0: keep the last real measurement.
    if (width > 0) setAvailable(width);
  };

  return (
    <View style={[styles.container, containerStyle]} onLayout={onContainer}>
      <IntrinsicWidth onWidth={(w) => setNatural(Math.ceil(w))}>
        {/* Style-only copy: no testID / accessibility props, so it never duplicates the real text. */}
        <Text variant={rest.variant} style={style}>
          {children}
        </Text>
      </IntrinsicWidth>
      <Text {...rest} sizeFactor={factor} numberOfLines={1} style={style}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignSelf: 'stretch', alignItems: 'center', minWidth: 0 },
});
