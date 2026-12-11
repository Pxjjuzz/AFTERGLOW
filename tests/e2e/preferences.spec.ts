import { _electron, expect, test } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('minimum window layout, editing and restored tray output', async () => {
  const profile = await mkdtemp(path.join(tmpdir(), 'afterglow-prefs-'));
  const launch = () => _electron.launch({args:['.'],env:{...process.env, AFTERGLOWV2_USER_DATA:profile}});
  let app = await launch();
  try {
    const page = await app.firstWindow();
    const shell = await app.browserWindow(page);
    await shell.evaluate(w=>w.setSize(860,600));
    await page.getByRole('button',{name:'Customize',exact:true}).click();
    await page.getByRole('slider',{name:/Intensity/}).press('ArrowRight');
    await page.locator('summary').filter({hasText:/^Lyrics$/}).click();
    await page.getByRole('checkbox',{name:'Surrounding lines'}).check();
    await page.getByRole('combobox',{name:/Alignment/}).selectOption('left');
    await expect(page.getByLabel('Show lyrics')).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(page.locator('aside')).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.getByLabel('Output',{exact:true}).selectOption('overlay');
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    const restore = page.getByLabel('Restore active output at launch');
    await restore.click();
    await expect(restore).toBeChecked();
    await page.getByRole('button',{name:'Performance',exact:true}).click();
    await page.getByRole('combobox',{name:/Rendering quality/}).selectOption('custom');
    await page.getByRole('slider',{name:/Render detail/}).press('ArrowLeft');
    await page.getByRole('combobox',{name:/Frame rate limit/}).selectOption('60');
    await page.getByRole('button',{name:'Display',exact:true}).click();
    await page.getByRole('slider',{name:/Scale/}).press('ArrowLeft');
    await page.getByRole('slider',{name:/Vertical position/}).press('ArrowLeft');
    await page.getByRole('button',{name:'Experience',exact:true}).click();
    await page.getByRole('button',{name:'Activate',exact:true}).click();
    await expect(page.locator('footer')).toContainText('Overlay active');
    const state = await page.evaluate(()=>window.afterglow.desktop.get());
    expect(state.options.scale).toBeLessThan(1);
    await page.evaluate(()=>window.afterglow.window.close());
    await expect.poll(()=>shell.evaluate(w=>w.isVisible())).toBe(false);
    expect((await page.evaluate(()=>window.afterglow.desktop.get())).active).toBe(true);
    await app.close();
    app = await launch();
    const studio = await app.waitForEvent('window',{predicate:w=>w.url().includes('mode=settings'),timeout:5000}).catch(()=>app.windows().find(w=>w.url().includes('mode=settings')));
    if(!studio)throw Error('Studio did not reopen.');
    await expect(studio.locator('footer')).toContainText('Overlay active');
    expect((await studio.evaluate(()=>window.afterglow.desktop.get())).options.scale).toBe(state.options.scale);
    await studio.getByRole('button',{name:'Stop experience'}).click();
  } finally {
    await app.close();
    await rm(profile,{recursive:true,force:true});
  }
});
