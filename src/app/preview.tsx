import { Redirect } from 'expo-router';
import type { ComponentType } from 'react';

/**
 * Development-only demo dashboard on mock data (D-025, visual QA scenarios). The literal
 * `__DEV__` ternary with an inline require is constant-folded by Metro, so production bundles
 * contain no preview or mock code and the route redirects to the real app.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
const Preview: ComponentType | null = __DEV__
  ? (
      require('@/features/dev-preview/DevPreviewScreen') as typeof import('@/features/dev-preview/DevPreviewScreen')
    ).DevPreviewScreen
  : null;
/* eslint-enable @typescript-eslint/no-require-imports */

export default function PreviewRoute() {
  return Preview ? <Preview /> : <Redirect href="/" />;
}
