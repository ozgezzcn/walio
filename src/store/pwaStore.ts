import { create } from 'zustand';

/** How the browser treats this origin's storage (StorageManager.persisted()). */
export type StorageMode = 'persistent' | 'best-effort' | 'unknown';

/**
 * Web-only session state of the installable app (D-063): service worker update, install
 * availability and storage mode. Native builds never write it.
 */
type PwaState = {
  /** A new version finished installing and waits for the user to apply it. */
  updateReady: boolean;
  /** The browser offered its own install prompt (Chromium `beforeinstallprompt`). */
  canPrompt: boolean;
  /** Running as an installed app (standalone window). */
  standalone: boolean;
  /** The install sheet (iOS steps / browser menu hint) is open. */
  installSheetOpen: boolean;
  storage: StorageMode;
  set: (patch: Partial<Omit<PwaState, 'set'>>) => void;
};

export const usePwaStore = create<PwaState>()((set) => ({
  updateReady: false,
  canPrompt: false,
  standalone: false,
  installSheetOpen: false,
  storage: 'unknown',
  set: (patch) => set(patch),
}));
