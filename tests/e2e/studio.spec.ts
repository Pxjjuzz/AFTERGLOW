import { _electron, test, expect } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

test("scene and lyrics type selection, presets, Windows output and resource sample", async () => {
  const profile = await mkdtemp(path.join(tmpdir(), "afterglow-studio-"));
  const app = await _electron.launch({
    args: ["."],
    env: { ...process.env, AFTERGLOWV2_USER_DATA: profile },
  });
  try {
    const page = await app.firstWindow();
    await expect(page.getByRole("heading", { name: "Flux" })).toBeVisible();
    await page.getByRole('button',{name:'Lyrics',exact:true}).click();
    await expect(page.getByRole('button',{name:'Lyrics',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(page.getByTestId('star-lyrics')).toBeVisible();
    await page.getByRole('button',{name:'Background',exact:true}).click();
    await expect(page.locator('.lyrics-help')).toHaveCount(0);
    await page.getByRole('button',{name:'Both',exact:true}).click();
    await page.screenshot({path:test.info().outputPath('experience.png')});
    await page.getByRole("button", { name: "Customize", exact: true }).click();
    await page.getByText("Presets", { exact: true }).click();
    await page.getByLabel("Preset name").fill("Copper");
    await page.getByRole("button", { name: "Save preset" }).click();
    await page.getByRole("button", { name: "Close inspector" }).click();
    await page.getByRole("button", { name: "Customize", exact: true }).click();
    for (const name of [
      "Constellation",
      "Pulse",
      "Bloom",
      "Spectrum",
      "Noir",
      "Echo",
    ]) {
      await page.getByLabel("Scene", { exact: true }).selectOption(name);
      await expect(page.getByRole("heading", { name })).toBeVisible();
    }
    await page.reload();
    await expect(page.getByRole("heading", { name: "Echo" })).toBeVisible();
    await page.getByRole("button", { name: "Scenes", exact: true }).click();
    await page.locator(".scene-list button").filter({ hasText: "Pulse" }).click();
    await expect(page.locator(".audition h2")).toHaveText("Pulse");
    await page.getByRole("button", { name: "Apply scene" }).click();
    await expect(page.getByRole("heading", { name: "Pulse" })).toBeVisible();
    await page.getByRole("button", { name: "Scenes", exact: true }).click();
    await page.getByRole("button", { name: "Copper", exact: true }).click();
    await page.getByRole("button", { name: "Apply scene" }).click();
    await expect(page.getByRole("heading", { name: "Flux" })).toBeVisible();
    await page.getByRole("button", { name: "Lyrics type", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Lyrics type" })).toBeVisible();
    await page
      .getByRole("button", { name: "Editorial — burgundy & mauve", exact: true })
      .click();
    await expect(page.getByTestId("editorial-lyrics")).toBeVisible();
    // The preview shows sample words, or the real line if a track is
    // already playing on this machine — either way it must have text.
    await expect
      .poll(
        async () =>
          ((await page.getByTestId("active-lyric").textContent()) ?? "").trim().length,
      )
      .toBeGreaterThan(0);
    await page.getByRole("button", { name: "Constellation words", exact: true }).click();
    await expect(page.getByTestId("star-lyrics")).toBeVisible();
    await expect
      .poll(
        async () =>
          ((await page.getByTestId("active-lyric").textContent()) ?? "").trim().length,
      )
      .toBeGreaterThan(0);
    await page.getByRole("button", { name: "Experience", exact: true }).click();
    await page.evaluate(()=>window.afterglow.desktop.configure({pauseFullscreen:false}));
    await page.getByLabel("Output", { exact: true }).selectOption("overlay");
    await page.getByRole("button", { name: "Activate", exact: true }).click();
    await expect(page.locator("footer")).toContainText("Overlay active");
    const inspect = () =>
      app.evaluate(({ app, BrowserWindow }) => ({
        processes: app
          .getAppMetrics()
          .map((p) => ({
            pid:p.pid,
            type: p.type,
            cpu: p.cpu.percentCPUUsage,
            workingSetKB: p.memory.workingSetSize,
          })),
        windows: BrowserWindow.getAllWindows().map((w) => ({
          url: w.webContents.getURL().split("?").pop(),
          focusable: w.isFocusable(),
          visible: w.isVisible(),
          bounds: w.getBounds(),
        })),
      }));
    const audioPath = path.join(
      process.cwd(),
      "samples",
      "afterglow-sample.wav",
    );
    await page.evaluate(async (file) => {
      const prepared = await window.afterglow.media.prepare(file);
      if (!prepared.ok) throw Error(prepared.error.message);
      const audio = document.createElement("audio");
      audio.id = "bench-audio";
      audio.src = prepared.source.url;
      audio.loop = true;
      audio.volume = 0.15;
      document.body.append(audio);
      await audio.play();
    }, audioPath);
    await expect
      .poll(() =>
        page.evaluate(
          async () => (await window.afterglow.auto.getStatus()).audioLevel,
        ),
      )
      .toBeGreaterThan(0.001);
    await inspect();
    await page.waitForTimeout(5000);
    console.log(
      "Overlay + preview, Flux, balanced, 30 fps",
      JSON.stringify(await inspect()),
    );
    expect((await inspect()).windows.find(w=>w.url==='mode=output')?.visible).toBe(true);
    const shell = await app.browserWindow(page);
    await shell.evaluate((w) => w.hide());
    await inspect();
    await new Promise((resolve) => setTimeout(resolve, 5000));
    const background=await inspect();
    expect(background.windows.find(w=>w.url==='mode=output')?.visible).toBe(true);
    console.log("Overlay only, studio hidden", JSON.stringify(background));
    const ids=(await inspect()).processes.map(p=>p.pid).join('|');
    const query = "(Get-Counter '\\GPU Engine(*)\\Utilization Percentage' -SampleInterval 1 -MaxSamples 3).CounterSamples | Where-Object { $_.InstanceName -match '^pid_("+ids+")_.*engtype_3D$' } | Measure-Object CookedValue -Maximum | Select-Object -ExpandProperty Maximum";
    const gpu=await promisify(execFile)('powershell.exe',['-NoProfile','-Command',query],{windowsHide:true,timeout:15000}).catch(()=>null);
    console.log('Peak single 3D engine counter, 3 samples (%)',gpu?.stdout.trim()||'unavailable');
    await shell.evaluate((w) => w.show());
    await page.evaluate(() => window.afterglow.desktop.command("pause"));
    await expect(page.locator("footer")).toContainText("Paused");
    await page.getByRole("button", { name: "Stop experience" }).click();
    await page.getByLabel("Output", { exact: true }).selectOption("wallpaper");
    await page.getByRole("button", { name: "Activate", exact: true }).click();
    await expect(page.locator("footer")).toContainText("Wallpaper active", {
      timeout: 20000,
    });
    const output=app.windows().find(w=>w.url().includes('mode=output'));
    expect(output).toBeTruthy();
    const geometry=await app.evaluate(({BrowserWindow,screen})=>({display:screen.getPrimaryDisplay().bounds,host:BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('mode=output'))?.getBounds()}));
    console.log('Wallpaper geometry',JSON.stringify(geometry));
    expect(geometry.host).toEqual(geometry.display);
    await page.getByRole("button", { name: "Stop experience" }).click();
    await expect(page.locator("footer")).toContainText("Output inactive");
  } finally {
    await app.close();
    await rm(profile, { recursive: true, force: true });
  }
});
