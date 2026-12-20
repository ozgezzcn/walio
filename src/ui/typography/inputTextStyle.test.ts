import { Platform } from 'react-native';

import { typography, webMinInputFontSize } from '@/theme/tokens/typography';

import { inputTextStyle } from './Text';

describe('inputTextStyle', () => {
  const original = Platform.OS;
  afterEach(() => {
    Platform.OS = original;
  });

  it('keeps the body size on native', () => {
    Platform.OS = 'ios';
    expect(inputTextStyle(1).fontSize).toBe(typography.body.fontSize);
  });

  it('never goes below 16 px on the web, so iOS Safari does not zoom on focus', () => {
    Platform.OS = 'web';
    const style = inputTextStyle(1);
    expect(style.fontSize).toBe(webMinInputFontSize);
    expect(style.lineHeight).toBeGreaterThanOrEqual(webMinInputFontSize);
  });

  it('keeps larger user text sizes on the web', () => {
    Platform.OS = 'web';
    expect(inputTextStyle(1.3).fontSize).toBeCloseTo(typography.body.fontSize * 1.3);
  });
});
