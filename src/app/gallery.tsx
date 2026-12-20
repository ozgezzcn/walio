import { Redirect } from 'expo-router';
import type { ComponentType } from 'react';

/**
 * Development-only component gallery (D-036). Same literal `__DEV__` gate as the preview (D-025):
 * production bundles fold it to a redirect and contain no gallery code.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
const Gallery: ComponentType | null = __DEV__
  ? (
      require('@/features/dev-preview/gallery/ComponentGallery') as typeof import('@/features/dev-preview/gallery/ComponentGallery')
    ).ComponentGallery
  : null;
/* eslint-enable @typescript-eslint/no-require-imports */

export default function GalleryRoute() {
  return Gallery ? <Gallery /> : <Redirect href="/" />;
}
