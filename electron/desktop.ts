import {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  powerMonitor,
  screen,
} from "electron";
import { readFile, writeFile, rename } from "node:fs/promises";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import path from "node:path";
import { asset } from './assets';
import {
  desktopDefaults,
  type DesktopCommand,
  type DesktopOptions,
  type DesktopState,
} from "../shared/studio";

function sanitize(options: Partial<DesktopOptions>): DesktopOptions {
  const next = { ...desktopDefaults };
  for (const key of [
    "top",
    "closeToTray",
    "restore",
    "minimized",
    "startup",
    "automatic",
    "pauseFullscreen",
  ] as const) {
    if (typeof options[key] === "boolean") next[key] = options[key];
  }
  for (const key of ["opacity", "scale", "x", "y"] as const) {
    const v = options[key];
    if (typeof v === "number" && Number.isFinite(v))
      next[key] = Math.max(
        key === "scale" || key === "opacity" ? 0.1 : 0,
        Math.min(1, v),
      );
  }
  if (options.mode === "overlay") next.mode = "overlay";
  if (Number.isInteger(options.monitor)) next.monitor = options.monitor!;
  if (
    typeof options.shortcut === "string" &&
    /^Control\+Alt\+F(?:[1-9]|1[0-2])$/.test(options.shortcut)
  )
    next.shortcut = options.shortcut;
  return next;
}

export class Desktop {
  options = { ...desktopDefaults };
  window: BrowserWindow | null = null;
  private paused = false;
  private fullscreen = false;
  private watcher: ChildProcess | null = null;
  private error = "";
  private queue: Promise<unknown> = Promise.resolve();
  private file = path.join(app.getPath("userData"), "desktop.json");
  constructor(
    private shell: () => BrowserWindow | null,
    private create: (bounds: Electron.Rectangle) => BrowserWindow,
    private changed: () => void,
  ) {}
  state(): DesktopState {
    return {
      options: this.options,
      studioVisible:
        !!this.shell()?.isVisible() && !this.shell()?.isMinimized(),
      paused: this.paused || (this.fullscreen && this.options.pauseFullscreen),
      active: !!this.window,
      error: this.error,
      monitors: screen
        .getAllDisplays()
        .map((d, i) => ({ id: d.id, label: d.label || "Display " + (i + 1) })),
    };
  }
  publish() {
    const state = this.state();
    const throttle = !state.active || state.paused;
    const contents = this.shell()?.webContents;
    if (contents && contents.getBackgroundThrottling() !== throttle)
      contents.setBackgroundThrottling(throttle);
    for (const win of [this.shell(), this.window])
      if (win && !win.isDestroyed())
        win.webContents.send("desktop:changed", state);
    this.changed();
    return state;
  }
  async init() {
    let resume = false;
    try {
      const saved = JSON.parse(await readFile(this.file, "utf8"));
      this.options = sanitize(saved.options ?? {});
      resume = saved.active === true && this.options.restore;
    } catch {
      /* Missing or invalid preferences use defaults. */
    }
    const verify = (event: Electron.IpcMainInvokeEvent, read = false) => {
      if (
        event.sender !== this.shell()?.webContents &&
        !(read && event.sender === this.window?.webContents)
      )
        throw Error("Unknown studio window.");
    };
    ipcMain.handle("desktop:get", (e) => {
      verify(e, true);
      return this.state();
    });
    ipcMain.handle("desktop:command", (e, c) => {
      verify(e);
      return this.command(c);
    });
    ipcMain.handle("desktop:configure", (e, p) => {
      verify(e);
      return this.configure(p);
    });
    const refresh = () => {
      if (this.window) void this.command("start");
      else this.publish();
    };
    screen.on("display-removed", refresh);
    screen.on("display-added", refresh);
    screen.on("display-metrics-changed", refresh);
    powerMonitor.on("resume", refresh);
    if (!this.bind(this.options.shortcut))
      this.error = "Hide shortcut is in use. Choose another in Settings.";
    if (resume) await this.command("start");
  }
  private bind(key: string) {
    return globalShortcut.register(key, () => {
      if (this.window) void this.command("stop");
    });
  }
  dispose() {
    globalShortcut.unregister(this.options.shortcut);
    this.destroy();
  }
  private destroy() {
    this.watcher?.kill();
    this.watcher = null;
    const win = this.window;
    this.window = null;
    this.paused = false;
    this.fullscreen = false;
    if (win && !win.isDestroyed()) win.destroy();
  }
  private async watch(win: BrowserWindow) {
    const source = await readFile(
      asset('output-watch.ps1'),
      "utf8",
    );
    if (win.isDestroyed()) return;
    const args = [
      win.getNativeWindowHandle().readBigUInt64LE(),
      process.pid,
      this.options.mode === "wallpaper" ? "$true" : "$false",
    ].join(" ");
    const script = "& {\n" + source + "\n} " + args;
    const child = spawn(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-EncodedCommand",
        Buffer.from(script, "utf16le").toString("base64"),
      ],
      { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] },
    );
    this.watcher = child;
    const lines = createInterface({ input: child.stdout });
    lines.on("line", (line) => {
      if (this.window !== win) return;
      if (line === "detached") {
        void this.command("start");
        return;
      }
      if (line !== "fullscreen" && line !== "desktop") return;
      this.fullscreen = line === "fullscreen";
      this.applyVisibility();
      this.publish();
    });
    child.on("error", () => {
      if (this.window === win) {
        this.error = "Desktop visibility monitor is unavailable.";
        this.publish();
      }
    });
  }
  private applyVisibility() {
    if (this.options.pauseFullscreen && this.fullscreen) this.window?.hide();
    else this.window?.showInactive();
  }
  private bounds(o: DesktopOptions) {
    const display =
      screen.getAllDisplays().find((d) => d.id === o.monitor) ??
      screen.getPrimaryDisplay();
    const b = { ...display.bounds };
    if (o.mode === "overlay") {
      const width = Math.round(b.width * o.scale),
        height = Math.round(b.height * o.scale);
      b.x += Math.round((b.width - width) * o.x);
      b.y += Math.round((b.height - height) * o.y);
      b.width = width;
      b.height = height;
    }
    return b;
  }
  private async open() {
    this.destroy();
    if (process.platform !== "win32") throw Error("Desktop output requires Windows.");
    const o=this.options;
    const win = this.create(this.bounds(o));
    this.window = win;
    win.setIgnoreMouseEvents(true);
    win.webContents.once("render-process-gone", () => {
      if (this.window === win)
        void this.run(async () => {
          this.destroy();
          throw Error("Renderer stopped. Activate to retry.");
        });
    });
    win.once("closed", () => {
      if (this.window === win) {
        this.destroy();
        if (o.mode==='wallpaper') void this.command('start');
        else this.publish();
      }
    });
    try {
      if (o.mode === "wallpaper") {
        const source = await readFile(
          asset('desktop-host.ps1'),
          "utf8",
        );
        const handle = win.getNativeWindowHandle().readBigUInt64LE();
        const rect=screen.dipToScreenRect(win,this.bounds(o));
        const script = "& {\n" + source + "\n} " + [handle,rect.x,rect.y,rect.width,rect.height].join(' ');
        await promisify(execFile)(
          "powershell.exe",
          [
            "-NoProfile",
            "-NonInteractive",
            "-EncodedCommand",
            Buffer.from(script, "utf16le").toString("base64"),
          ],
          { windowsHide: true, timeout: 12000 },
        );
      } else {
        win.setBounds(this.bounds(o));
        win.setAlwaysOnTop(o.top, "floating");
        win.setOpacity(o.opacity);
      }
      win.showInactive();
      await this.watch(win);
    } catch {
      this.destroy();
      throw Error(
        "Desktop output could not attach. Check the selected display or try Overlay.",
      );
    }
  }
  private run(action: () => Promise<void>) {
    const task = this.queue.then(async () => {
      this.error = "";
      try {
        await action();
        await writeFile(
          this.file + ".tmp",
          JSON.stringify({ options: this.options, active: !!this.window }),
        );
        await rename(this.file + ".tmp", this.file);
      } catch (err) {
        this.error =
          err instanceof Error ? err.message : "Desktop output failed.";
      }
      return this.publish();
    });
    this.queue = task.catch(() => undefined);
    return task;
  }
  command(c: DesktopCommand) {
    return this.run(async () => {
      if (c === "start") await this.open();
      else if (c === "stop") this.destroy();
      else if (c === "pause" && this.window) this.paused = !this.paused;
    });
  }
  configure(patch: Partial<DesktopOptions>) {
    return this.run(async () => {
      const old = this.options;
      const next = sanitize({ ...old, ...patch });
      if (next.shortcut !== old.shortcut) {
        if (!this.bind(next.shortcut)) throw Error("That shortcut is in use.");
        globalShortcut.unregister(old.shortcut);
      }
      if (next.startup !== old.startup || next.minimized !== old.minimized)
        app.setLoginItemSettings({
          openAtLogin: next.startup,
          args: next.minimized ? ["--hidden"] : [],
        });
      this.options = next;
      if (!this.window) return;
      if (next.pauseFullscreen !== old.pauseFullscreen) this.applyVisibility();
      if (old.mode !== next.mode || (next.mode==='wallpaper' && next.monitor!==old.monitor)) {
        const paused=this.paused;
        await this.open();
        this.paused=paused;
      } else if (next.mode === "overlay") {
        if (next.monitor!==old.monitor || next.scale!==old.scale || next.x!==old.x || next.y!==old.y) this.window.setBounds(this.bounds(next));
        this.window.setOpacity(next.opacity);
        this.window.setAlwaysOnTop(next.top, "floating");
      }
    });
  }
}
