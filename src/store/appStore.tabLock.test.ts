import { openTestDb } from '@/data/testing/testDb';

import { BOOT_TIMEOUT_MS, useAppStore } from './appStore';

// The web build lets one browser tab own the database; simulate a tab that has to wait.
let release: () => void = () => undefined;
let notifyWait: () => void = () => undefined;
jest.mock('@/data/db/tabLock', () => ({
  acquireDatabaseOwnership: (onWait: () => void) => {
    notifyWait = onWait;
    return new Promise<void>((resolve) => {
      release = resolve;
    });
  },
}));

const NOW = new Date(2026, 11, 15, 10);

afterEach(() => {
  jest.useRealTimers();
});

it('waits as "blocked" while another tab owns the data — no timeout — then opens normally', async () => {
  jest.useFakeTimers();
  const open = jest.fn(() => openTestDb(':memory:'));
  const booting = useAppStore.getState().boot(open, NOW);
  notifyWait();
  expect(useAppStore.getState().status).toBe('blocked');

  // Waiting longer than the boot timeout is not an error: the database was never opened.
  jest.advanceTimersByTime(BOOT_TIMEOUT_MS * 3);
  await Promise.resolve();
  expect(useAppStore.getState().status).toBe('blocked');
  expect(open).not.toHaveBeenCalled();

  jest.useRealTimers();
  release();
  await booting;
  expect(open).toHaveBeenCalledTimes(1);
  expect(useAppStore.getState().status).toBe('ready');
});
