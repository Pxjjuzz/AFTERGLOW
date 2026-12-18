import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUpdateChecker } from '@/studio/updateChecker';

const LAST_CHECK_KEY = 'afterglow.update.lastCheckAt';
const now = 1_800_000_000_000;
const release = {
  tag_name: 'v3.0.0',
  html_url: 'https://github.com/Pxjjuzz/AFTERGLOW/releases/tag/v3.0.0',
};
const response = () => new Response(JSON.stringify(release));

let stored: Map<string, string>;
let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(now);
  stored = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
  fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => response());
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('update check recovery', () => {
  it('retries after an offline failure instead of waiting 30 minutes', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    const check = createUpdateChecker(async () => '2.6.3');
    expect(await check()).toBeNull();
    expect(stored.has(LAST_CHECK_KEY)).toBe(false);
    expect((await check())?.version).toBe('3.0.0');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([403, 500, 503])('retries after an HTTP %i failure', async (status) => {
    fetchMock.mockResolvedValueOnce(new Response('', { status }));
    const check = createUpdateChecker(async () => '2.6.3');
    expect(await check()).toBeNull();
    expect((await check())?.version).toBe('3.0.0');
  });

  it('retries when the response body cannot be parsed', async () => {
    fetchMock.mockResolvedValueOnce(new Response('not JSON'));
    const check = createUpdateChecker(async () => '2.6.3');
    expect(await check()).toBeNull();
    expect((await check())?.version).toBe('3.0.0');
  });

  it('throttles successful checks across windows until the interval expires', async () => {
    const check = createUpdateChecker(async () => '2.6.3');
    expect((await check())?.version).toBe('3.0.0');
    expect(await createUpdateChecker(async () => '2.6.3')()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.mocked(Date.now).mockReturnValue(now + 30 * 60 * 1000);
    expect((await check())?.version).toBe('3.0.0');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('checks and throttles in memory when local storage is unavailable', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('storage unavailable'); },
      setItem: () => { throw new Error('storage unavailable'); },
    });
    const check = createUpdateChecker(async () => '2.6.3');
    expect((await check())?.version).toBe('3.0.0');
    expect(await check()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each(['NaN', 'Infinity', '-1', String(now + 86_400_000)])(
    'recovers from an invalid or future saved timestamp (%s)', async (timestamp) => {
      stored.set(LAST_CHECK_KEY, timestamp);
      expect((await createUpdateChecker(async () => '2.6.3')())?.version).toBe('3.0.0');
    },
  );

  it('does not duplicate requests when focus and visibility events overlap', async () => {
    let resolveFetch!: (value: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => { resolveFetch = resolve; }));
    const check = createUpdateChecker(async () => '2.6.3');
    const pending = check();
    expect(await check()).toBeNull();
    resolveFetch(response());
    expect((await pending)?.version).toBe('3.0.0');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps dismissed versions hidden and throttles checks with no newer release', async () => {
    stored.set('afterglow.update.dismissedVersion', '3.0.0');
    expect(await createUpdateChecker(async () => '2.6.3')()).toBeNull();
    expect(stored.get(LAST_CHECK_KEY)).toBe(String(now));
    stored.clear();
    const check = createUpdateChecker(async () => '3.0.0');
    expect(await check()).toBeNull();
    expect(await check()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
