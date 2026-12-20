import { Platform, useWindowDimensions } from 'react-native';

import { webMaxAppWidth } from '../tokens/layout';

/**
 * Size of the area the app is drawn in. Native: the window. Web: the window height, but the
 * width is capped at `webMaxAppWidth` because the page centres the phone layout on wide screens
 * (layouts sized from the window width would otherwise overflow the centred column).
 */
export function useAppViewport(): { width: number; height: number } {
  const { width, height } = useWindowDimensions();
  return { width: Platform.OS === 'web' ? Math.min(width, webMaxAppWidth) : width, height };
}
