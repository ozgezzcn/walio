/**
 * Native: the app process owns its database, so there is nothing to wait for (`null`: the
 * caller continues synchronously). The web build (`tabLock.web.ts`) serializes browser tabs.
 */
export function acquireDatabaseOwnership(_onWait: () => void): Promise<void> | null {
  return null;
}
