import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useSettingsStore } from '@/store/settingsStore';

import { resolveReducedMotion, useReducedMotionPreference } from './useReducedMotionPreference';

describe('resolveReducedMotion', () => {
  it.each([
    ['system', true, true],
    ['system', false, false],
    ['on', false, true],
    ['off', true, false],
  ] as const)('setting %p with system %p → %p', (setting, system, expected) => {
    expect(resolveReducedMotion(setting, system)).toBe(expected);
  });
});

describe('useReducedMotionPreference', () => {
  let listener: ((value: boolean) => void) | undefined;

  beforeEach(() => {
    useSettingsStore.setState({ reducedMotion: 'system' });
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
      _event: string,
      handler: (v: boolean) => void,
    ) => {
      listener = handler;
      return { remove: jest.fn() };
    }) as unknown as typeof AccessibilityInfo.addEventListener);
  });

  afterEach(() => jest.restoreAllMocks());

  it('follows live OS changes and the in-app override', async () => {
    const { result } = await renderHook(() => useReducedMotionPreference());
    await act(async () => {});
    expect(result.current).toBe(false);

    await act(async () => listener?.(true));
    expect(result.current).toBe(true);

    await act(async () => useSettingsStore.getState().setReducedMotion('off'));
    expect(result.current).toBe(false);
  });
});
