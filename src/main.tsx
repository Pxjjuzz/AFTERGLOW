import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '@fontsource/anton/latin-400.css';
import '@fontsource/windsong/latin-400.css';
import '@fontsource/cormorant-garamond/latin-300-italic.css';
import '@fontsource/cormorant-garamond/latin-400.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-700.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/inter/latin-800.css';
import '@fontsource/playfair-display/latin-400.css';
import '@fontsource/playfair-display/latin-500.css';
import '@fontsource/playfair-display/latin-400-italic.css';
import '@fontsource/spline-sans-mono/latin-400.css';
import '@fontsource/spline-sans-mono/latin-500.css';
import '@/styles/sf-pro.css';

import '@/styles/index.css';
import { App } from '@/app/App';
import { Studio } from '@/studio/Studio';
import { Output } from '@/studio/runtime';
import { OverlayApp } from '@/auto/OverlayApp';
import { initRomanizer } from '@/features/lyrics/initRomanizer';
import { readTheme } from '@/studio/theme';

const container = document.getElementById('root');

if (!container) {
  throw new Error('AfterGlowV2 could not find its root element.');
}

const mode = new URLSearchParams(window.location.search).get('mode');

if (mode === 'settings') {
  const theme = readTheme();
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}

// Warm the bundled SF Pro faces so the Constellation canvas paints with the
// real font on its first frame instead of the fallback.
void Promise.all(
  [500, 600, 700, 800].map(weight => document.fonts.load(`${weight} 48px "SF Pro Display"`)),
).catch(() => undefined);

void initRomanizer().catch(error => {
  console.error('Hindi romanization initialization failed', error);
  const notice = document.createElement('div');
  notice.setAttribute('role', 'alert');
  notice.textContent = 'Hindi romanization could not load. Restart AfterGlow or reinstall the latest version. Original lyrics will be shown.';
  notice.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;background:#3c2020;color:#fff;padding:12px;font:14px sans-serif';
  document.body.append(notice);
}).then(() => createRoot(container).render(
  <StrictMode>
    {mode === 'overlay' ? <OverlayApp /> : mode === 'output' ? <Output /> : mode === 'settings' ? <Studio /> : <App />}
  </StrictMode>,
));
