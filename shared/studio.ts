export type OutputMode = "wallpaper" | "overlay";
export interface DesktopOptions {
  mode: OutputMode;
  monitor: number;
  opacity: number;
  scale: number;
  x: number;
  y: number;
  top: boolean;
  closeToTray: boolean;
  restore: boolean;
  minimized: boolean;
  startup: boolean;
  shortcut: string;
  automatic: boolean;
  pauseFullscreen: boolean;
}
export const desktopDefaults: DesktopOptions = {
  mode: "wallpaper",
  monitor: 0,
  opacity: 0.8,
  scale: 1,
  x: 0.5,
  y: 0.5,
  top: true,
  closeToTray: true,
  restore: false,
  minimized: false,
  startup: false,
  shortcut: "Control+Alt+F10",
  automatic: false,
  pauseFullscreen: true,
};
export interface DesktopState {
  options: DesktopOptions;
  active: boolean;
  studioVisible: boolean;
  paused: boolean;
  error: string;
  monitors: { id: number; label: string }[];
}
export type DesktopCommand = "start" | "stop" | "pause";
export interface DesktopApi {
  get(): Promise<DesktopState>;
  configure(options: Partial<DesktopOptions>): Promise<DesktopState>;
  command(command: DesktopCommand): Promise<DesktopState>;
  subscribe(callback: (state: DesktopState) => void): () => void;
}
