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
  const videos = useRef<HTMLVideoElement[]>([]);
  const state = useRef<VisionDrawState>(createVisionState());

  useEffect(() => {
    const clips = CLIPS.map(url => {
      const video = document.createElement('video');
      video.muted = true; video.playsInline = true; video.preload = 'auto';
      video.src = url; video.load();
      return video;
    });
    videos.current = clips;
    return () => {
      clips.forEach(video => { video.pause(); video.removeAttribute('src'); video.load(); });
      videos.current = [];
    };
  }, []);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const clips = videos.current;
    const pauseClips = () => clips.forEach(video => video.pause());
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
      const at = frozen.current ?? time;
      const shot = visionShotAt(lines, at, seed, reduced);
      const video = clips[shot.clip]!;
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
    };
  }, [signal, look.offset, look.fps, look.reduced, look.lyrics, look.lyricStyle, look.romanize, paused]);

  return (
    <>
      <canvas className="studio-canvas" ref={canvas} data-testid="vision-lyrics" />
      <span ref={label} className="sr-only" data-testid="active-lyric" aria-live="polite" />
    </>
  );
}
