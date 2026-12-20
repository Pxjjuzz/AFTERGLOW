import { useEffect, useRef, type RefObject } from 'react';
import { parseLrc } from '@/features/lyrics/lrcParser';
import { lyricSeed } from './editorial';
import { createVisionState, drawVision, type VisionDrawState } from './vision';
import type { Signal } from './Stage';
import type { Look } from './scenes';
import pinkLily from './assets/vision/pink-lily.mp4?url';
import rose from './assets/vision/rose.mp4?url';
import ivoryLily from './assets/vision/ivory-lily.mp4?url';
import carnation from './assets/vision/carnation.mp4?url';
import twinLilies from './assets/vision/twin-lilies.mp4?url';
import amberLily from './assets/vision/amber-lily.mp4?url';
import { visionShotAt, VISION_FONT } from './vision';

const CLIPS = [pinkLily, rose, ivoryLily, carnation, twinLilies, amberLily];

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
  const videos = useRef<Map<number, HTMLVideoElement>>(new Map());
  const state = useRef<VisionDrawState>(createVisionState());

  useEffect(() => {
    const loaded = videos.current;
    return () => {
      for (const video of loaded.values()) {
        video.pause();
        video.removeAttribute('src');
        video.load();
      }
      loaded.clear();
    };
  }, []);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const clips = videos.current;
    const pauseClips = () => clips.forEach(video => video.pause());
    const ensureClip = (index: number): HTMLVideoElement => {
      let video = clips.get(index);
      if (!video) {
        video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.preload = 'auto';
        video.src = CLIPS[index]!;
        video.load();
        clips.set(index, video);
      }
      return video;
    };
    // Keep only the playing clip and the next one warm instead of downloading
    // and holding all six videos for the whole session.
    const trimClips = (current: number, next: number) => {
      for (const [index, video] of clips) {
        if (index === current || index === next) continue;
        video.pause();
        video.removeAttribute('src');
        video.load();
        clips.delete(index);
      }
    };
    const visibility = () => { if (document.hidden) pauseClips(); };
    document.addEventListener('visibilitychange', visibility);
    let activeClip = -1;
    let playPending = false;
    let source = '';
    let lines: import('@/features/lyrics/lrcParser').LyricLine[] = [];
    let seed = 0;
    let id = 0;
    let last = 0;
    let disposed = false;
    const reduced = look.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const paint = (now: number) => {
      id = 0;
      if (document.hidden) {
        if (!paused) id = requestAnimationFrame(paint);
        return;
      }
      if (now - last < 1000 / look.fps - 1) {
        id = requestAnimationFrame(paint);
        return;
      }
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
      const at = frozen.current ?? time;
      const shot = visionShotAt(lines, at, seed, reduced);
      const next = visionShotAt(lines, at + shot.span, seed, reduced);
      const video = ensureClip(shot.clip);
      ensureClip(next.clip);
      trimClips(shot.clip, next.clip);
      const changed = activeClip !== shot.clip;
      if (changed) { pauseClips(); activeClip = shot.clip; }
      const running = sample.playing && !paused && !reduced;
      if (Number.isFinite(video.duration) && video.duration > 0) {
        const duration = Math.max(0, video.duration - 1 / 60);
        const target = shot.progress * duration;
        video.playbackRate = Math.max(0.25, Math.min(4, duration * 1000 / shot.span));
        if (!video.seeking && (changed || Math.abs(video.currentTime - target) > (running ? 0.12 : 0.025))) {
          video.currentTime = target;
        }
        if (running && video.paused && !playPending) {
          playPending = true;
          void video.play().catch(() => undefined).finally(() => { playPending = false; });
        } else if (!running) video.pause();
      }
      el.dataset.clip = String(shot.clip);
      el.dataset.videoReady = String(video.readyState >= 2 && !video.seeking);
      el.dataset.videoTime = String(video.currentTime);
      const text = drawVision(
        ctx,
        el.clientWidth,
        el.clientHeight,
        lines,
        at,
        seed,
        reduced,
        look.lyrics,
        video,
        state.current,
      );
      if (label.current && label.current.textContent !== text) label.current.textContent = text;
      // A paused preview is a still image: stop the loop once the clip frame
      // is ready instead of repainting the same canvas dozens of times a second.
      if (!paused || el.dataset.videoReady !== 'true') id = requestAnimationFrame(paint);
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
    // While paused the animation loop is stopped; watch only for a new lyric
    // document so a track change can still replace the frozen frame.
    let watch = 0;
    if (paused) {
      watch = window.setInterval(() => {
        if (!disposed && !document.hidden && signal.current.lrc !== source) {
          paint(performance.now());
        }
      }, 250);
    }
    void Promise.all([
      document.fonts.load(`400 48px "${VISION_FONT}"`),
      document.fonts.load('500 48px "Cormorant Garamond"'),
    ])
      .catch(() => undefined)
      .finally(() => {
        if (!disposed) id = requestAnimationFrame(paint);
      });
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', visibility);
      pauseClips();
      observer.disconnect();
      cancelAnimationFrame(id);
      window.clearInterval(watch);
    };
  }, [signal, look.offset, look.fps, look.reduced, look.lyrics, look.lyricStyle, look.romanize, paused]);

  return (
    <>
      <canvas className="studio-canvas" ref={canvas} data-testid="vision-lyrics" />
      <span ref={label} className="sr-only" data-testid="active-lyric" aria-live="polite" />
    </>
  );
}
