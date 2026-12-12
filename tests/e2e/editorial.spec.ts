import { _electron, test, expect } from '@playwright/test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('editorial has visible lyrics, its own background, persistence and keyboard picker',async()=>{
  const profile=await mkdtemp(path.join(tmpdir(),'afterglow-editorial-'));
  const media=path.join(profile,'media.json');
  const lrc=path.join(profile,'lyrics.lrc');
  await writeFile(media,JSON.stringify({sessions:[{id:'Test.exe',app:'Test.exe',title:'Test Song',artist:'Test',album:'',status:'paused',position:4,duration:120}]}));
  await writeFile(lrc,'[00:00.00]तुमसे करता हूँ प्यार\n[00:05.00]A quieter little moment\n[00:10.00]Stay');
  await writeFile(path.join(profile,'auto-settings.json'),JSON.stringify({enabled:true,onlineLyrics:true,captureAudio:false,pauseBehavior:'keep',entryDelayMs:0}));
  const app=await _electron.launch({args:['.'],env:{...process.env,AFTERGLOWV2_USER_DATA:profile,AFTERGLOWV2_FAKE_MEDIA:media,AFTERGLOWV2_FAKE_LYRICS:lrc}});
  try {
    const page=await app.firstWindow();
    await page.getByRole('button',{name:'Customize',exact:true}).click();
    await page.locator('summary').filter({hasText:/^Lyrics$/}).click();
    const picker=page.getByLabel('Lyrics style',{exact:true});
    await picker.selectOption('editorial');
    await expect(page.getByTestId('editorial-lyrics')).toBeVisible();
    await expect(page.getByTestId('star-lyrics')).toHaveCount(0);
    await expect(page.locator('.scene-surface canvas')).toHaveCount(1);
    await expect(page.getByTestId('active-lyric')).toHaveText('tumse karta hoon pyaar');
    await expect(picker).toHaveCSS('appearance','base-select');
    await picker.click();
    await page.screenshot({path:test.info().outputPath('editorial-picker.png')});
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button',{name:'Close inspector'})).toBeVisible();
    await page.getByRole('button',{name:'Close inspector'}).click();
    await page.screenshot({path:test.info().outputPath('editorial-scene.png')});
    const colors=await page.getByTestId('editorial-lyrics').evaluate((el)=>{
      const canvas=el as HTMLCanvasElement,c=canvas.getContext('2d')!;
      const data=c.getImageData(0,0,canvas.width,canvas.height).data;
      const colors=new Set<string>();for(let i=0;i<data.length;i+=16)colors.add(`${data[i]},${data[i+1]},${data[i+2]}`);
      return colors.size;
    });
    expect(colors).toBeGreaterThan(10);
    await page.getByRole('button',{name:'Background',exact:true}).click();
    await expect(page.getByTestId('active-lyric')).toHaveText('');
    await expect(page.locator('.scene-surface canvas')).toHaveCount(1);
    await page.getByRole('button',{name:'Both',exact:true}).click();
    await page.reload();
    await expect(page.getByTestId('editorial-lyrics')).toBeVisible();
    await expect(page.getByTestId('active-lyric')).toHaveText('tumse karta hoon pyaar');
  } finally {await app.close();await rm(profile,{recursive:true,force:true});}
});
