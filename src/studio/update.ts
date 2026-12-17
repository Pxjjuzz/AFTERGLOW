export interface UpdateInfo {
  /** Version without the leading "v", e.g. "2.5.0". */
  version: string;
  tag: string;
  /** Direct Setup.exe asset URL when the release ships one, else the release page. */
  downloadUrl: string;
  releaseUrl: string;
}

export const LATEST_RELEASE_URL =
  'https://api.github.com/repos/Pxjjuzz/AFTERGLOW/releases/latest';
export const RELEASES_URL = 'https://github.com/Pxjjuzz/AFTERGLOW/releases';
export const REPO_URL = 'https://github.com/Pxjjuzz/AFTERGLOW';
export const PROFILE_URL = 'https://github.com/Pxjjuzz';

function versionParts(value: string): number[] {
  return value
    .trim()
    .replace(/^v/i, '')
    .split('+')[0]!
    .split('-')[0]!
    .split('.')
    .map((part) => Number.parseInt(part, 10) || 0);
}

/** Positive when a is newer than b, negative when older, 0 when equal. */
export function compareVersions(a: string, b: string): number {
  const left = versionParts(a);
  const right = versionParts(b);
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff;
  }
  // Stable releases outrank prereleases of the same core version.
  // Build metadata does not affect precedence.
  const prerelease = (value: string): string[] => {
    const version = value.trim().split('+')[0]!;
    const dash = version.indexOf('-');
    return dash < 0 ? [] : version.slice(dash + 1).split('.');
  };
  const leftPre = prerelease(a);
  const rightPre = prerelease(b);
  if (leftPre.length === 0 && rightPre.length === 0) return 0;
  if (leftPre.length === 0) return 1;
  if (rightPre.length === 0) return -1;
  for (let i = 0; i < Math.max(leftPre.length, rightPre.length); i += 1) {
    const l = leftPre[i];
    const r = rightPre[i];
    if (l === undefined) return -1;
    if (r === undefined) return 1;
    if (l === r) continue;
    const lNumeric = /^\d+$/.test(l);
    const rNumeric = /^\d+$/.test(r);
    if (lNumeric && rNumeric) return BigInt(l) > BigInt(r) ? 1 : -1;
    if (lNumeric !== rNumeric) return lNumeric ? -1 : 1;
    return l > r ? 1 : -1;
  }
  return 0;
}

function httpsGithubUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    if (url.hostname !== 'github.com' && !url.hostname.endsWith('.github.com')) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Pick the downloadable update out of a GitHub latest-release payload.
 * Returns null when the payload is malformed or not actually newer.
 */
export function latestUpdateFromRelease(
  payload: unknown,
  currentVersion: string,
): UpdateInfo | null {
  if (payload === null || typeof payload !== 'object') return null;
  const release = payload as Record<string, unknown>;
  const tag = typeof release.tag_name === 'string' ? release.tag_name.trim() : '';
  if (!tag) return null;
  const version = tag.replace(/^v/i, '');
  if (compareVersions(version, currentVersion) <= 0) return null;
  const releaseUrl = httpsGithubUrl(release.html_url);
  if (!releaseUrl) return null;
  let downloadUrl = releaseUrl;
  const assets = Array.isArray(release.assets) ? release.assets : [];
  for (const asset of assets) {
    if (asset === null || typeof asset !== 'object') continue;
    const entry = asset as Record<string, unknown>;
    const name = typeof entry.name === 'string' ? entry.name : '';
    if (!/setup\.exe$/i.test(name)) continue;
    const candidate = httpsGithubUrl(entry.browser_download_url);
    if (candidate) {
      downloadUrl = candidate;
      break;
    }
  }
  return { version, tag, downloadUrl, releaseUrl };
}
