import { usePwaStore } from '@/store/pwaStore';

import { isIosDevice } from './installHint';

/**
 * Browser side of the installable app (D-063): service worker registration and updates, the
 * install prompt, standalone detection and persistent storage. Production builds only register
 * the worker, so Metro and the dev server are never served from a cache.
 */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;
const INSTALL_HINT_KEY = 'walio.installHint';

let started = false;
let installPrompt: InstallPromptEvent | null = null;
let registration: ServiceWorkerRegistration | null = null;
/** Set when the user taps "Update": the next controller change must reload this page. */
let updateRequested = false;

const setPwa = (patch: Parameters<ReturnType<typeof usePwaStore.getState>['set']>[0]) =>
  usePwaStore.getState().set(patch);

function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}

export function isIos(): boolean {
  return isIosDevice(navigator.userAgent, navigator.maxTouchPoints ?? 0);
}

/** Starts once per page; safe to call from every render path. */
export function startWebRuntime(): void {
  if (started || typeof window === 'undefined') return;
  started = true;

  setPwa({ standalone: isStandalone() });
  window
    .matchMedia('(display-mode: standalone)')
    .addEventListener('change', () => setPwa({ standalone: isStandalone() }));
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // shown from Walio's own notice instead of the browser's mini-bar
    installPrompt = event as InstallPromptEvent;
    setPwa({ canPrompt: true });
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    setPwa({ canPrompt: false });
  });

  void readStorageMode();
  if (!__DEV__ && 'serviceWorker' in navigator) void registerServiceWorker();
}

async function registerServiceWorker(): Promise<void> {
  const container = navigator.serviceWorker;
  // A page that started without a controller is claimed by the first worker: no reload then,
  // unless the user asked for an update (a tab open since the first install gets updates too).
  const hadController = container.controller !== null;
  let reloading = false;
  container.addEventListener('controllerchange', () => {
    if ((!hadController && !updateRequested) || reloading) return;
    reloading = true; // one reload per activation: never a loop
    window.location.reload();
  });

  try {
    registration = await container.register('/sw.js', { scope: '/', updateViaCache: 'none' });
  } catch {
    return; // no offline support (e.g. private mode); the app itself keeps working
  }
  const reg = registration;
  const watch = (worker: ServiceWorker | null) => {
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && container.controller) setPwa({ updateReady: true });
    });
  };
  if (reg.waiting && container.controller) setPwa({ updateReady: true });
  watch(reg.installing);
  reg.addEventListener('updatefound', () => watch(reg.installing));

  let lastCheck = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - lastCheck < UPDATE_CHECK_INTERVAL_MS) return;
    lastCheck = Date.now();
    void reg.update().catch(() => undefined);
  });
}

/** Activates the waiting version; the page reloads once the new worker controls it. */
export function applyUpdate(): void {
  const waiting = registration?.waiting;
  if (waiting) {
    updateRequested = true;
    waiting.postMessage({ type: 'SKIP_WAITING' });
  } else window.location.reload();
}

export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const prompt = installPrompt;
  if (!prompt) return 'unavailable';
  installPrompt = null; // a prompt event can be used once
  setPwa({ canPrompt: false });
  await prompt.prompt();
  return (await prompt.userChoice).outcome;
}

export function isInstallHintDismissed(): boolean {
  try {
    return window.localStorage.getItem(INSTALL_HINT_KEY) === 'dismissed';
  } catch {
    return false;
  }
}

export function dismissInstallHint(): void {
  try {
    window.localStorage.setItem(INSTALL_HINT_KEY, 'dismissed');
  } catch {
    // Storage blocked: the hint simply may appear again in a later session.
  }
}

async function readStorageMode(): Promise<void> {
  try {
    const persisted = await navigator.storage?.persisted?.();
    setPwa({ storage: persisted === undefined ? 'unknown' : persisted ? 'persistent' : 'best-effort' });
  } catch {
    setPwa({ storage: 'unknown' });
  }
}

/**
 * Asks the browser not to evict this origin's data under storage pressure. Browsers decide by
 * their own heuristics (installed app, engagement); a refusal changes nothing for the user.
 */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (!navigator.storage?.persist || (await navigator.storage.persisted())) return;
    await navigator.storage.persist();
  } catch {
    // Not supported: data stays in best-effort storage, as before.
  }
  await readStorageMode();
}
