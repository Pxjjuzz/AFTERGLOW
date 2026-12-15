import { _electron, test, expect } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('update popup appears for a newer release and stays dismissed', async () => {
  const profile = await mkdtemp(path.join(tmpdir(), 'afterglow-update-'));
  const app = await _electron.launch({
    args: ['.'],
    env: { ...process.env, AFTERGLOWV2_USER_DATA: profile },
  });
  try {
    const page = await app.firstWindow();
    await page.route(
      'https://api.github.com/repos/Pxjjuzz/AFTERGLOW/releases/latest',
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            tag_name: 'v9.9.9',
            html_url: 'https://github.com/Pxjjuzz/AFTERGLOW/releases/tag/v9.9.9',
            assets: [
              {
                name: 'AfterGlowV2-9.9.9-Setup.exe',
                browser_download_url:
                  'https://github.com/Pxjjuzz/AFTERGLOW/releases/download/v9.9.9/AfterGlowV2-9.9.9-Setup.exe',
              },
            ],
          }),
        });
      },
    );
    await page.waitForLoadState('domcontentloaded');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('New update has entered the chat!');
    await expect(dialog).toContainText('9.9.9');

    await dialog.getByRole('button', { name: /Later/ }).click();
    await expect(dialog).toHaveCount(0);

    // Dismissal is remembered: reloading must not bring it back.
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  } finally {
    await app.close();
    await rm(profile, { recursive: true, force: true });
  }
});
