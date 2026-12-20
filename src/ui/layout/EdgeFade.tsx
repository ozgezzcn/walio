import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { spacing } from '@/theme/tokens/layout';

type Props = {
  color: string;
  /** Thickness of the fade (width for `right`, height for `bottom`). */
  size?: number;
  /** `right`: horizontal list continues; `bottom`: content scrolls under a floating bar. */
  edge?: 'right' | 'bottom';
  testID?: string;
};

/** Gradient into the background colour at one edge (scroll affordance / floating bar scrim). */
export function EdgeFade({ color, size = spacing['2xl'], edge = 'right', testID = 'edge-fade' }: Props) {
  const horizontal = edge === 'right';
  const id = `edgeFade-${edge}`;
  return (
    <View
      style={[horizontal ? styles.right : styles.bottom, horizontal ? { width: size } : { height: size }]}
      testID={testID}
      aria-hidden
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2={horizontal ? '1' : '0'} y2={horizontal ? '0' : '1'}>
            <Stop offset="0" stopColor={color} stopOpacity={0} />
            <Stop offset={horizontal ? '1' : '0.55'} stopColor={color} stopOpacity={horizontal ? 1 : 0.92} />
            <Stop offset="1" stopColor={color} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  right: { position: 'absolute', top: 0, bottom: 0, right: 0, pointerEvents: 'none' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, pointerEvents: 'none' },
});
