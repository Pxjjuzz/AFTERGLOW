import { LATEST_RELEASE_URL, latestUpdateFromRelease, type UpdateInfo } from './update';

const LAST_CHECK_KEY = 'afterglow.update.lastCheckAt';
const DISMISSED_KEY = 'afterglow.update.dismissedVersion';
const CHECK_INTERVAL_MS = 30 * 60 * 1000;

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** One checker per mounted window; concurrent focus/visibility events share its guard. */
export function createUpdateChecker(getVersion: () => Promise<string>) {
  let checking = false;
  let lastSuccess: number | null = null;

  return async (): Promise<UpdateInfo | null> => {
    if (checking) return null;
    const now = Date.now();
    const stored = Number(readStored(LAST_CHECK_KEY));
    const last = lastSuccess ?? stored;
    // A future timestamp can survive a clock correction; do not let it suppress checks.
    if (Number.isFinite(last) && last > 0 && now >= last && now - last < CHECK_INTERVAL_MS) {
      return null;
    }

    checking = true;
    try {
      const [version, response] = await Promise.all([
        getVersion(),
        fetch(LATEST_RELEASE_URL, {
          headers: { Accept: 'application/vnd.github+json' },
          signal: AbortSignal.timeout(8000),
        }),
      ]);
      if (!response.ok) return null;
      const info = latestUpdateFromRelease(await response.json(), version);
      // Only successful checks start the cooldown. Failures retry on the next focus.
      lastSuccess = Date.now();
      try {
        localStorage.setItem(LAST_CHECK_KEY, String(lastSuccess));
      } catch {
        // The in-memory timestamp still throttles this window when storage is unavailable.
      }
      if (info && readStored(DISMISSED_KEY) === info.version) return null;
      return info;
    } catch {
      return null;
    } finally {
      checking = false;
    }
  };
}
