import { _electron, expect, test } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('white and black theme toggle persists across reloads', async () => {
  const profile = await mkdtemp(path.join(tmpdir(), 'afterglow-theme-'));
  const app = await _electron.launch({
    args: ['.'],
    env: { ...process.env, AFTERGLOWV2_USER_DATA: profile },
  });
  try {
    const page = await app.firstWindow();
    const toggle = page.getByTestId('theme-toggle');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(toggle).toHaveAttribute('aria-checked', 'false');

    await toggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('.studio')).toHaveAttribute('data-theme', 'light');
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(
      await page.evaluate(
        () => getComputedStyle(document.querySelector('.studio') as Element).backgroundColor,
      ),
    ).toBe('rgb(250, 249, 246)');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.getByTestId('theme-toggle')).toHaveAttribute('aria-checked', 'true');
    expect(
      await page.evaluate(
        () => getComputedStyle(document.querySelector('.studio') as Element).backgroundColor,
      ),
    ).toBe('rgb(250, 249, 246)');

    await page.getByTestId('theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByTestId('theme-toggle')).toHaveAttribute('aria-checked', 'false');
  } finally {
    await app.close();
    await rm(profile, { recursive: true, force: true });
  }
});
