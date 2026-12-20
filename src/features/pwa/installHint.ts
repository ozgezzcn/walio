/**
 * When the app may suggest "Add to Home Screen" on its own (D-063). Pure, so it is unit-tested;
 * the web runtime supplies the inputs. The suggestion is a hint, never a gate: it appears at most
 * once until dismissed, only after real use, and never inside the installed app.
 */
export type InstallHintInput = {
  standalone: boolean;
  /** Chromium offered its install prompt, or the device is iOS (manual steps). */
  installable: boolean;
  dismissed: boolean;
  expenseCount: number;
  /** A sheet, update notice or snackbar is showing: never stack another banner on it. */
  busy: boolean;
};

export const INSTALL_HINT_MIN_EXPENSES = 1;

export function shouldOfferInstall(input: InstallHintInput): boolean {
  return (
    !input.standalone &&
    input.installable &&
    !input.dismissed &&
    !input.busy &&
    input.expenseCount >= INSTALL_HINT_MIN_EXPENSES
  );
}

/** iPhone / iPad (iPadOS reports itself as a Mac with touch). */
export function isIosDevice(userAgent: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}
