export type Theme = 'dark' | 'light';

export const themeKey = 'afterglow.theme';

export function readTheme(): Theme {
  try {
    return localStorage.getItem(themeKey) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  try {
    localStorage.setItem(themeKey, theme);
  } catch {
    // Storage can be unavailable in hardened profiles; the toggle still works for this session.
  }
  const synced = window.afterglow?.app?.setTheme?.(theme);
  if (synced) void synced.catch(() => undefined);
}
