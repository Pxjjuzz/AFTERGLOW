import { _electron, test, expect } from '@playwright/test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

for(const style of ['editorial','daisies','vision','orb','cutout','starsV2'] as const) test(`${style} has visible lyrics, its own background, persistence and keyboard picker`,async()=>{
  const profile=await mkdtemp(path.join(tmpdir(),'afterglow-editorial-'));
  const media=path.join(profile,'media.json');
  const lrc=path.join(profile,'lyrics.lrc');
  await writeFile(media,JSON.stringify({sessions:[{id:'Test.exe',app:'Test.exe',title:'Test Song',artist:'Test',album:'',status:'paused',position:4,duration:120}]}));
  await writeFile(lrc,'[00:00.00]तुमसे करता हूँ प्यार\n[00:05.00]Rain on the leaves\n[00:10.00]Stay');
  await writeFile(path.join(profile,'auto-settings.json'),JSON.stringify({enabled:true,onlineLyrics:true,captureAudio:false,pauseBehavior:'keep',entryDelayMs:0}));
  const app=await _electron.launch({args:['.'],env:{...process.env,AFTERGLOWV2_USER_DATA:profile,AFTERGLOWV2_FAKE_MEDIA:media,AFTERGLOWV2_FAKE_LYRICS:lrc}});
  try {
    const page=await app.firstWindow();
    await page.getByRole('button',{name:'Customize',exact:true}).click();
    await page.locator('summary').filter({hasText:/^Lyrics$/}).click();
    const picker=page.getByLabel('Lyrics style',{exact:true});
    await picker.selectOption(style);
    await expect(page.getByTestId(style+'-lyrics')).toBeVisible();
    await expect(page.getByTestId('star-lyrics')).toHaveCount(0);
    await expect(page.locator('.scene-surface canvas')).toHaveCount(1);
    await expect(page.getByTestId('active-lyric')).toHaveText('tumse karta hoon pyaar');
    await expect(picker).toHaveCSS('appearance','base-select');
    await picker.click();
    await page.screenshot({path:test.info().outputPath(style+'-picker.png')});
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button',{name:'Close inspector'})).toBeVisible();
    await page.getByRole('button',{name:'Close inspector'}).click();
    await page.screenshot({path:test.info().outputPath(style+'-scene.png')});
    const colors=await page.getByTestId(style+'-lyrics').evaluate((el)=>{
      const canvas=el as HTMLCanvasElement,c=canvas.getContext('2d')!;
      const data=c.getImageData(0,0,canvas.width,canvas.height).data;
      const colors=new Set<string>();for(let i=0;i<data.length;i+=16)colors.add(`${data[i]},${data[i+1]},${data[i+2]}`);
      return colors.size;
    });
    expect(colors).toBeGreaterThan(2);
    await page.getByRole('button',{name:'Background',exact:true}).click();
    await expect(page.getByTestId('active-lyric')).toHaveText('');
    await expect(page.locator('.scene-surface canvas')).toHaveCount(1);
    await page.getByRole('button',{name:'Both',exact:true}).click();
    await page.reload();
    await expect(page.getByTestId(style+'-lyrics')).toBeVisible();
    await expect(page.getByTestId('active-lyric')).toHaveText('tumse karta hoon pyaar');
    if(style==='cutout') {
      const canvas=page.getByTestId('cutout-lyrics');
      const counts=await canvas.evaluate(async el=>{
        const c=el as HTMLCanvasElement;
        const ctx=c.getContext('2d')!;
        const fill=ctx.fillRect;
        let calls=0;
        ctx.fillRect=(...args)=>{calls++;fill.apply(ctx,args);};
        const wait=()=>new Promise(resolve=>setTimeout(resolve,250));
        try {
          await wait();
          const idle=calls;
          c.style.width='75%';
          await wait();
          return {idle,afterResize:calls};
        } finally {
          c.style.removeProperty('width');
          ctx.fillRect=fill;
        }
      });
      expect(counts.idle).toBe(0);
      expect(counts.afterResize).toBeGreaterThan(0);
    }
    if(style==='starsV2') {
      const canvas=page.getByTestId('starsV2-lyrics');
      const capture=async(position:number,name:string)=>{
        await writeFile(media,JSON.stringify({sessions:[{id:'Test.exe',app:'Test.exe',title:'Test Song',artist:'Test',album:'',status:'paused',position,duration:120}]}));
        await expect.poll(()=>page.evaluate(async()=>(await window.afterglow.auto.getStatus()).currentTrack?.position)).toBe(position);
        await expect(canvas).toHaveAttribute('data-position',String(position*1000));
        await canvas.screenshot({path:test.info().outputPath(name+'.png')});
        return canvas.evaluate(el=>{
          const c=el as HTMLCanvasElement;
          const data=c.getContext('2d')!.getImageData(0,0,c.width,c.height).data;
          const samples:number[]=[];
          for(let i=0;i<data.length;i+=64)samples.push(data[i]!);
          return samples;
        });
      };
      const opening=await capture(0.3,'opening');
      const full=await capture(4,'full');
      const difference=(frame:number[])=>frame.reduce((sum,n,i)=>sum+Math.abs(n-opening[i]!),0)/frame.length;
      expect(difference(full)).toBeGreaterThan(1);
      await capture(4.99,'reset');
      await capture(5.12,'next');
      // Chromium can round antialiased edge pixels differently after readback.
      expect(difference(await capture(0.3,'replay'))).toBeLessThan(.1);
      await page.getByRole('button',{name:'Customize',exact:true}).click();
      await page.locator('summary').filter({hasText:/^Lyrics$/}).click();
      await expect(page.getByLabel('Gold colour')).toBeVisible();
      await page.getByLabel('Lyrics style',{exact:true}).selectOption('stars');
      await expect(page.getByTestId('star-lyrics')).toBeVisible();
    }
    if(style==='vision') {
      const canvas = page.getByTestId('vision-lyrics');
      await expect(canvas).toHaveAttribute('data-video-ready', 'true');
      const pixels = () => canvas.evaluate(el => {
        const c = el as HTMLCanvasElement;
        const data = c.getContext('2d')!.getImageData(0,0,c.width,c.height).data;
        const samples:number[]=[];
        for(let i=0;i<data.length;i+=256) samples.push(data[i]!,data[i+1]!,data[i+2]!);
        return samples;
      });
      const difference = (a:number[], b:number[]) => a.reduce((sum,value,i)=>sum+Math.abs(value-b[i]!),0)/a.length;
      const before = await pixels();
      const beforeTime = await canvas.getAttribute('data-video-time');
      await page.waitForTimeout(300);
      expect(difference(await pixels(), before)).toBeLessThan(0.1);
      const seek = async(position:number, status='paused') => writeFile(media, JSON.stringify({sessions:[{id:'Test.exe',app:'Test.exe',title:'Test Song',artist:'Test',album:'',status,position,duration:120}]}));
      await seek(4.4);
      await expect.poll(() => canvas.getAttribute('data-video-time')).not.toBe(beforeTime);
      await expect(canvas).toHaveAttribute('data-video-ready', 'true');
      expect(difference(await pixels(), before)).toBeGreaterThan(0.5);
      await seek(4);
      await expect.poll(() => canvas.getAttribute('data-video-time')).toBe(beforeTime);
      await expect(canvas).toHaveAttribute('data-video-ready', 'true');
      expect(difference(await pixels(), before)).toBeLessThan(1);
      await seek(5.5, 'playing');
      await expect(page.getByTestId('active-lyric')).toHaveText('Rain on the leaves');
      const moving = await canvas.getAttribute('data-video-time');
      await expect.poll(() => canvas.getAttribute('data-video-time')).not.toBe(moving);
      await page.getByRole('button', {name:'Pause preview', exact:true}).click();
      await expect(canvas).toHaveAttribute('data-video-ready', 'true');
      await page.waitForTimeout(200);
      const frozen = await pixels();
      await page.waitForTimeout(300);
      expect(difference(await pixels(), frozen)).toBeLessThan(0.1);
      await page.screenshot({path:test.info().outputPath('vision-moving-flower.png')});
      await page.getByRole('button', {name:'Resume preview', exact:true}).click();
      await page.getByRole('button',{name:'Settings',exact:true}).click();
      await page.getByRole('button',{name:'Performance',exact:true}).click();
      await page.getByLabel('Reduce motion').check();
      await seek(6);
      await page.getByRole('button',{name:'Experience',exact:true}).click();
      await expect(canvas).toHaveAttribute('data-video-ready', 'true');
      const heldTime = await canvas.getAttribute('data-video-time');
      await seek(7);
      await expect.poll(()=>page.evaluate(async()=>(await window.afterglow.auto.getStatus()).currentTrack?.position)).toBe(7);
      expect(await canvas.getAttribute('data-video-time')).toBe(heldTime);
    }
    if(style==='daisies') {
      const signature=()=>page.getByTestId('daisies-lyrics').evaluate(el=>{
        const canvas=el as HTMLCanvasElement;
        const data=canvas.getContext('2d')!.getImageData(0,0,canvas.width,canvas.height).data;
        const samples:number[]=[];
        for(let i=0;i<data.length;i+=256)samples.push(data[i]!,data[i+1]!,data[i+2]!);
        return samples;
      });
      const original=await signature();
      const seek=async(position:number)=>writeFile(media,JSON.stringify({sessions:[{id:'Test.exe',app:'Test.exe',title:'Test Song',artist:'Test',album:'',status:'paused',position,duration:120}]}));
      await seek(7);
      await expect(page.getByTestId('active-lyric')).toHaveText('Rain on the leaves');
      const rain=await signature();
      expect(rain.reduce((sum,value,i)=>sum+Math.abs(value-original[i]!),0)/rain.length).toBeGreaterThan(3);
      await page.screenshot({path:test.info().outputPath('daisies-rain.png')});
      await seek(4);
      await expect(page.getByTestId('active-lyric')).toHaveText('tumse karta hoon pyaar');
      const replay=await signature();
      expect(replay.length).toBe(original.length);
      // GPU/CPU readback can change antialiasing by a few levels at cut edges.
      const difference=replay.reduce((sum,value,i)=>sum+Math.abs(value-original[i]!),0)/replay.length;
      expect(difference).toBeLessThan(1);
      await seek(4.5);
      await expect.poll(signature).not.toEqual(replay);
      await page.getByRole('button',{name:'Settings',exact:true}).click();
      await page.getByRole('button',{name:'Performance',exact:true}).click();
      await page.getByLabel('Reduce motion').check();
      await page.getByRole('button',{name:'Experience',exact:true}).click();
      await expect(page.getByTestId('active-lyric')).toHaveText('tumse karta hoon pyaar');
      await expect.poll(async()=>(await signature()).some(value=>value>0)).toBe(true);
      const reduced=await signature();
      await seek(4);
      await expect.poll(()=>page.evaluate(async()=>(await window.afterglow.auto.getStatus()).currentTrack?.position)).toBe(4);
      const reducedReplay=await signature();
      expect(reducedReplay.reduce((sum,value,i)=>sum+Math.abs(value-reduced[i]!),0)/reducedReplay.length).toBeLessThan(1);
      await page.getByRole('button',{name:'Customize',exact:true}).click();
      await page.locator('summary').filter({hasText:/^Lyrics$/}).click();
      await page.getByLabel('Lyrics style',{exact:true}).selectOption('stars');
      await expect(page.getByTestId('star-lyrics')).toBeVisible();
      await expect(page.getByTestId('daisies-lyrics')).toHaveCount(0);
    }
  } finally {await app.close();await rm(profile,{recursive:true,force:true});}
});
