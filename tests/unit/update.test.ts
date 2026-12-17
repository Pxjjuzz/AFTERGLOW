import { describe, expect, it } from 'vitest';
import { compareVersions, latestUpdateFromRelease } from '@/studio/update';

describe('update detection', () => {
  it('compares dotted versions numerically', () => {
    expect(compareVersions('2.5.0', '2.4.1')).toBeGreaterThan(0);
    expect(compareVersions('v2.4.1', '2.4.1')).toBe(0);
    expect(compareVersions('2.4.1', '2.10.0')).toBeLessThan(0);
    expect(compareVersions('2.4', '2.4.0')).toBe(0);
  });

  it('offers a stable release to users on a prerelease of the same version', () => {
    expect(compareVersions('2.6.3', '2.6.3-beta.1')).toBeGreaterThan(0);
    expect(compareVersions('2.6.3-beta.1', '2.6.3')).toBeLessThan(0);
    const update = latestUpdateFromRelease({
      tag_name: 'v2.6.3',
      html_url: 'https://github.com/Pxjjuzz/AFTERGLOW/releases/tag/v2.6.3',
    }, '2.6.3-beta.1');
    expect(update?.version).toBe('2.6.3');
  });

  it('orders prerelease identifiers numerically and ignores build metadata', () => {
    expect(compareVersions('2.6.3-beta.10', '2.6.3-beta.2')).toBeGreaterThan(0);
    expect(compareVersions('2.6.3-beta', '2.6.3-beta.1')).toBeLessThan(0);
    expect(compareVersions('2.6.3-1', '2.6.3-alpha')).toBeLessThan(0);
    expect(compareVersions('2.6.3-rc.1', '2.6.3-beta.10')).toBeGreaterThan(0);
    expect(compareVersions('2.6.3+build.1', '2.6.3+build.2')).toBe(0);
    expect(compareVersions('2.6.3-beta.1+build.1', '2.6.3-beta.1+build.2')).toBe(0);
  });

  it('offers the setup asset from a newer release', () => {
    const release = {
      tag_name: 'v2.5.0',
      html_url: 'https://github.com/Pxjjuzz/AFTERGLOW/releases/tag/v2.5.0',
      assets: [
        { name: 'notes.txt', browser_download_url: 'https://github.com/x/notes.txt' },
        {
          name: 'AfterGlowV2-2.5.0-Setup.exe',
          browser_download_url:
            'https://github.com/Pxjjuzz/AFTERGLOW/releases/download/v2.5.0/AfterGlowV2-2.5.0-Setup.exe',
        },
      ],
    };
    const update = latestUpdateFromRelease(release, '2.4.1');
    expect(update?.version).toBe('2.5.0');
    expect(update?.downloadUrl).toContain('AfterGlowV2-2.5.0-Setup.exe');
    expect(update?.releaseUrl).toContain('/releases/tag/v2.5.0');
  });

  it('stays quiet for same, older, or malformed releases', () => {
    const base = {
      html_url: 'https://github.com/Pxjjuzz/AFTERGLOW/releases/tag/v2.4.1',
      assets: [],
    };
    expect(latestUpdateFromRelease({ ...base, tag_name: 'v2.4.1' }, '2.4.1')).toBeNull();
    expect(latestUpdateFromRelease({ ...base, tag_name: 'v2.3.0' }, '2.4.1')).toBeNull();
    expect(latestUpdateFromRelease({ tag_name: 'v9.9.9' }, '2.4.1')).toBeNull();
    expect(latestUpdateFromRelease(null, '2.4.1')).toBeNull();
    expect(latestUpdateFromRelease('nope', '2.4.1')).toBeNull();
  });

  it('falls back to the release page when there is no setup asset', () => {
    const update = latestUpdateFromRelease(
      {
        tag_name: 'v3.0.0',
        html_url: 'https://github.com/Pxjjuzz/AFTERGLOW/releases/tag/v3.0.0',
        assets: [{ name: 'portable.zip', browser_download_url: 'https://github.com/x.zip' }],
      },
      '2.4.1',
    );
    expect(update?.downloadUrl).toBe(update?.releaseUrl);
  });
});
