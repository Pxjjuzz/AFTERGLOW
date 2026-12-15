import { useEffect, useRef, type RefObject } from 'react';
import { parseLrc } from '@/features/lyrics/lrcParser';
import { lyricSeed } from './editorial';
import { createVisionState, drawVision, type VisionDrawState } from './vision';
import type { Signal } from './Stage';
import type { Look } from './scenes';
import lilyBloomUrl from './assets/vision-lily-bloom.png';
import lilyBudUrl from './assets/vision-lily-bud.png';
import whiteLilyUrl from './assets/vision-white-lily.png';
import tulipBudUrl from './assets/vision-tulip-bud.png';
import carnationUrl from './assets/vision-carnation.png';
import roseUrl from './assets/vision-rose.png';

const SPRITE_URLS = [lilyBloomUrl, lilyBudUrl, whiteLilyUrl, tulipBudUrl, carnationUrl, roseUrl];

export function VisionScene({
  signal,
  look,
  paused,
}: {
  signal: RefObject<Signal>;
  look: Look;
  paused: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const frozen = useRef<number | null>(null);
  const sprites = useRef<HTMLImageElement[]>([]);
  const state = useRef<VisionDrawState>(createVisionState());

  useEffect(() => {
    sprites.current = SPRITE_URLS.map((url) => {
      const img = new Image();
      img.src = url;
      return img;
    });
  }, []);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    let source = '';
    let lines: import('@/features/lyrics/lrcParser').LyricLine[] = [];
    let seed = 0;
    let id = 0;
    let last = 0;
    let disposed = false;
    const reduced = look.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const paint = (now: number) => {
      id = requestAnimationFrame(paint);
      if (document.hidden || now - last < 1000 / look.fps - 1) return;
      last = now;
      const sample = signal.current;
      if (sample.lrc !== source) {
        source = sample.lrc;
        const parsed = parseLrc(source);
        lines = parsed.ok ? parsed.lyrics.lines : [];
        seed = lyricSeed(source);
        frozen.current = null;
        state.current = createVisionState();
      }
      const time = sample.time * 1000 + (sample.playing ? Math.max(0, Date.now() - sample.at) : 0) - look.offset;
      if (!paused) frozen.current = null;
      else frozen.current ??= time;
      const text = drawVision(
        ctx,
        el.clientWidth,
        el.clientHeight,
        lines,
        frozen.current ?? time,
        seed,
        reduced,
        look.lyrics,
        sprites.current,
        state.current,
        now,
      );
      if (label.current && label.current.textContent !== text) label.current.textContent = text;
    };
    const resize = () => {
      const d = Math.min(devicePixelRatio, 2);
      el.width = Math.max(1, Math.round(el.clientWidth * d));
      el.height = Math.max(1, Math.round(el.clientHeight * d));
      ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    void Promise.all([
      document.fonts.load('400 48px "Allura"'),
      document.fonts.load('500 48px "Cormorant Garamond"'),
    ])
      .catch(() => undefined)
      .finally(() => {
        if (!disposed) id = requestAnimationFrame(paint);
      });
    return () => {
      disposed = true;
      observer.disconnect();
      cancelAnimationFrame(id);
    };
  }, [signal, look.offset, look.fps, look.reduced, look.lyrics, look.lyricStyle, look.romanize, paused]);

  return (
    <>
      <canvas className="studio-canvas" ref={canvas} data-testid="vision-lyrics" />
      <span ref={label} className="sr-only" data-testid="active-lyric" aria-live="polite" />
    </>
  );
}
