import { isIosDevice, shouldOfferInstall, type InstallHintInput } from './installHint';

const base: InstallHintInput = {
  standalone: false,
  installable: true,
  dismissed: false,
  expenseCount: 1,
  busy: false,
};

describe('install hint', () => {
  it('is offered after the first expense in an installable browser tab', () => {
    expect(shouldOfferInstall(base)).toBe(true);
  });

  it.each<[string, Partial<InstallHintInput>]>([
    ['inside the installed app', { standalone: true }],
    ['when the browser cannot install', { installable: false }],
    ['after the user dismissed it', { dismissed: true }],
    ['before any real use', { expenseCount: 0 }],
    ['while a sheet or another notice is showing', { busy: true }],
  ])('is never offered %s', (_, patch) => {
    expect(shouldOfferInstall({ ...base, ...patch })).toBe(false);
  });
});

describe('iOS detection', () => {
  it('recognises iPhone and iPadOS (desktop-class user agent with touch)', () => {
    expect(isIosDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true);
    expect(isIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
  });

  it('does not treat a Mac without touch or Android as iOS', () => {
    expect(isIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
    expect(isIosDevice('Mozilla/5.0 (Linux; Android 15; Pixel 9)', 5)).toBe(false);
  });
});
