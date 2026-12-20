/**
 * One browser tab owns the database at a time (D-063). expo-sqlite's web backend keeps exclusive
 * OPFS access handles, so a second tab could not open the file anyway; with a Web Lock it waits
 * calmly ("open in another tab") and continues on its own once the owning tab closes, instead
 * of failing or racing for the files. The lock is held for the page's lifetime.
 */
const LOCK_NAME = 'walio-database';

let owned: Promise<void> | null = null;
let ownedNow = false;

/** `null` when this tab already owns the database (or tabs cannot be coordinated): no wait. */
export function acquireDatabaseOwnership(onWait: () => void): Promise<void> | null {
  if (ownedNow) return null;
  if (owned) return owned;
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  // Without the Locks API the exclusive file handles still protect the data (the open fails
  // with the retry state); never block the app on a missing API.
  if (!locks) return null;
  owned = new Promise<void>((resolve, reject) => {
    const hold = () => {
      ownedNow = true;
      resolve();
      return new Promise<never>(() => undefined);
    };
    void locks
      .request(LOCK_NAME, { ifAvailable: true }, (lock) => {
        if (lock) return hold();
        onWait();
        return locks.request(LOCK_NAME, hold);
      })
      .catch((error: unknown) => {
        owned = null;
        reject(error instanceof Error ? error : new Error('database-lock-failed'));
      });
  });
  return owned;
}
