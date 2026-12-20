import { mulberry32 } from '@/features/constellation/layout';
import { editorialFrame, lyricSeed } from './editorial';
import type { LyricLine } from '@/features/lyrics/lrcParser';

export { lyricSeed };

export interface VisionWordBox {
  text: string;
  x: number;
  width: number;
  index: number;
}

export interface VisionLayout {
  words: VisionWordBox[];
  fontSize: number;
  gap: number;
  width: number;
}

/**
 * Fit a phrase on a single line: start from the base size and shrink the
 * whole line until it sits inside maxWidth. Widths are measured at
 * baseFontSize and scaled with the fitted size.
 */
export function layoutVisionWords(
  words: readonly string[],
  widths: readonly number[],
  baseFontSize: number,
  maxWidth: number,
  gapRatio = 0.22,
): VisionLayout {
  const baseGap = baseFontSize * gapRatio;
  const rawWidth =
    widths.reduce((sum, width) => sum + width, 0) + baseGap * Math.max(0, widths.length - 1);
  const fontSize =
    rawWidth > maxWidth && rawWidth > 0 ? baseFontSize * (maxWidth / rawWidth) : baseFontSize;
  const gap = fontSize * gapRatio;
  const scale = fontSize / baseFontSize;
  let x = 0;
  const boxes: VisionWordBox[] = words.map((text, index) => {
    const width = (widths[index] ?? 0) * scale;
    const box = { text, x, width, index };
    x += width + gap;
    return box;
  });
  return { words: boxes, fontSize, gap, width: Math.max(0, x - gap) };
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (v: number): number => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

// Openly licensed, thin signature lettering, bundled for offline output.
export const VISION_FONT = 'WindSong';

/** A seekable edit: each phrase gets its own reproducible sequence of blooms. */
export function visionShotAt(lines: LyricLine[], timeMs: number, seed: number, reduced = false) {
  const frame = editorialFrame(lines, timeMs, seed);
  const start = frame?.line.startMs ?? 0;
  const phraseSeed = (seed ^ lyricSeed(frame?.line.text ?? '') ^ ((frame?.index ?? 0) * 2654435761)) >>> 0;
  const span = 1800 + Math.floor(mulberry32(phraseSeed)() * 400);
  const cycle = reduced ? 0 : Math.floor(Math.max(0, timeMs - start) / span);
  const words = frame?.line.text ?? '';
  const palette = /love|heart|warm|pyaar|dil|ishq/i.test(words) ? [1, 5, 0]
    : /rain|night|tears|alone|raat|baarish|aansoo/i.test(words) ? [2, 4, 3]
    : [0, 1, 2, 3, 4, 5];
  const first = palette[Math.floor(mulberry32(phraseSeed ^ 0x51a7)() * palette.length)]!;
  // A coprime stride avoids adjacent repeats and visits all six flowers.
  const clip = (first + cycle * (phraseSeed % 2 ? 5 : 1)) % 6;
  return { clip, span, progress: reduced ? 0.72 : ((Math.max(0, timeMs - start) % span) / span) };
}

interface VisionGlow {
  phase: number;
  baseY: number;
  radius: number;
  sprite: number;
}
interface VisionPrism {
  index: number;
  phase: number;
  canvas: HTMLCanvasElement;
  offsetX: number;
  offsetY: number;
}
interface VisionBackdrop {
  key: string;
  glows: VisionGlow[];
  prisms: VisionPrism[];
  glowSprites: [HTMLCanvasElement, HTMLCanvasElement];
}
export interface VisionDrawState {
  flower: HTMLCanvasElement | null;
  flowerSource?: HTMLVideoElement;
  flowerTime?: number;
  flowerMask?: { width: number; height: number; gradient: CanvasGradient };
  backdrop?: VisionBackdrop;
}
export function createVisionState(): VisionDrawState { return { flower: null }; }

function makeGlowSprites(): [HTMLCanvasElement, HTMLCanvasElement] {
  const build = (stops: [number, string][]) => {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 256;
    const c = canvas.getContext('2d');
    if (c) {
      const gradient = c.createRadialGradient(128, 128, 0, 128, 128, 128);
      for (const [at, color] of stops) gradient.addColorStop(at, color);
      c.fillStyle = gradient; c.fillRect(0, 0, 256, 256);
    }
    return canvas;
  };
  return [
    build([[0, 'rgba(120,93,255,.19)'], [0.4, 'rgba(84,73,183,.09)'], [1, 'rgba(20,12,60,0)']]),
    build([[0, 'rgba(85,104,255,.24)'], [0.4, 'rgba(84,73,183,.09)'], [1, 'rgba(20,12,60,0)']]),
  ];
}

function makePrismSprite(r: number, blur: number): { canvas: HTMLCanvasElement; offsetX: number; offsetY: number } | null {
  const pad = Math.max(6, blur * 5);
  const left = -r - pad, top = -r - pad;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(r * 2 + pad * 2));
  canvas.height = Math.max(1, Math.ceil(r * 2.8 + pad * 2));
  const c = canvas.getContext('2d');
  if (!c) return null;
  c.translate(-left, -top);
  c.filter = `blur(${blur}px)`;
  const prism = c.createLinearGradient(-r, -r, r, r);
  prism.addColorStop(0, 'rgba(175,122,255,0)');
  prism.addColorStop(0.36, 'rgba(104,135,255,.32)');
  prism.addColorStop(0.52, 'rgba(155,224,234,.38)');
  prism.addColorStop(0.64, 'rgba(255,241,173,.28)');
  prism.addColorStop(1, 'rgba(106,102,255,0)');
  c.fillStyle = prism;
  c.beginPath(); c.moveTo(-r, -r); c.lineTo(r * 0.7, -r * 0.5);
  c.lineTo(r, r * 1.8); c.lineTo(-r * 0.5, r * 0.8); c.closePath(); c.fill();
  return { canvas, offsetX: left, offsetY: top };
}

function glint(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, alpha: number) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = '#fffaf0';
  ctx.shadowColor = '#ffe4be';
  ctx.shadowBlur = radius * 0.45;
  for (let ray = 0; ray < 4; ray++) {
    ctx.save();
    ctx.rotate(ray * Math.PI / 4 + 0.12);
    const r = radius * (ray % 2 ? 0.5 : 1);
    ctx.beginPath();
    ctx.moveTo(-r, 0); ctx.lineTo(0, -radius * 0.025);
    ctx.lineTo(r, 0); ctx.lineTo(0, radius * 0.025);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export function drawVision(
  ctx: CanvasRenderingContext2D, w: number, h: number,
  lines: LyricLine[], timeMs: number, seed: number, reduced: boolean,
  showLyrics: boolean, video: HTMLVideoElement | undefined, state: VisionDrawState,
): string {
  const frame = editorialFrame(lines, timeMs, seed);
  const t = reduced ? 0 : timeMs / 1000;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#07060c'; ctx.fillRect(0, 0, w, h);

  // Feather the footage into the dark stage. The layer is kept at display
  // resolution and refreshed only when the video frame changes, so paused and
  // reduced-motion previews do not copy the same frame on every tick.
  if (video && video.readyState >= 2 && !video.seeking) {
    const scale = Math.abs(ctx.getTransform().a) || 1;
    const targetH = Math.max(1, Math.min(video.videoHeight, Math.round(h * scale)));
    const aspect = video.videoWidth > 0 && video.videoHeight > 0 ? video.videoWidth / video.videoHeight : 800 / 1080;
    const targetW = Math.max(1, Math.round(targetH * aspect));
    state.flower ??= document.createElement('canvas');
    const layer = state.flower;
    const resized = layer.width !== targetW || layer.height !== targetH;
    if (resized) { layer.width = targetW; layer.height = targetH; state.flowerMask = undefined; }
    const cached = !resized && state.flowerSource === video && state.flowerTime === video.currentTime;
    if (!cached) {
      const c = layer.getContext('2d')!;
      c.globalCompositeOperation = 'source-over';
      c.clearRect(0, 0, layer.width, layer.height);
      c.drawImage(video, 0, 0, layer.width, layer.height);
      c.globalCompositeOperation = 'destination-in';
      if (!state.flowerMask || state.flowerMask.width !== layer.width || state.flowerMask.height !== layer.height) {
        const mask = c.createLinearGradient(0, 0, layer.width * 0.16, 0);
        mask.addColorStop(0, 'transparent'); mask.addColorStop(1, '#000');
        state.flowerMask = { width: layer.width, height: layer.height, gradient: mask };
      }
      c.fillStyle = state.flowerMask.gradient; c.fillRect(0, 0, layer.width, layer.height);
      c.globalCompositeOperation = 'source-over';
      state.flowerSource = video;
      state.flowerTime = video.currentTime;
    }
  }
  if (state.flower) {
    const dh = h, dw = dh * 800 / 1080;
    ctx.drawImage(state.flower, w - dw, h - dh, dw, dh);
  }

  // Large defocused edge reflections and blurred prism facets. Their shapes,
  // gradients and blur are rendered once into small sprites; each frame only
  // moves and rotates the sprites instead of rebuilding filters and gradients.
  const rand = mulberry32(seed ^ 0x1ea5);
  const backdropKey = `${h.toFixed(3)}|${seed}`;
  let backdrop = state.backdrop;
  if (!backdrop || backdrop.key !== backdropKey) {
    const glows: VisionGlow[] = [];
    for (let i = 0; i < 5; i++) {
      const phase = rand() * Math.PI * 2;
      const baseY = rand();
      const radius = h * (0.25 + rand() * 0.3);
      glows.push({ phase, baseY, radius, sprite: i % 2 });
    }
    const prisms: VisionPrism[] = [];
    for (let i = 0; i < 3; i++) {
      const phase = rand() * Math.PI * 2;
      const r = h * (0.045 + rand() * 0.025);
      const sprite = makePrismSprite(r, h * 0.018);
      if (sprite) prisms.push({ index: i, phase, ...sprite });
    }
    backdrop = { key: backdropKey, glows, prisms, glowSprites: makeGlowSprites() };
    state.backdrop = backdrop;
  }
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  for (const glow of backdrop.glows) {
    const x = (glow.sprite ? 1.03 : -0.05) * w + Math.sin(t * 0.16 + glow.phase) * w * 0.05;
    const y = (glow.baseY + Math.sin(t * 0.11 + glow.phase) * 0.1) * h;
    const r = glow.radius;
    ctx.drawImage(backdrop.glowSprites[glow.sprite]!, x - r, y - r, r * 2, r * 2);
  }
  for (const prism of backdrop.prisms) {
    const phase = prism.phase;
    const x = w * (0.13 + prism.index * 0.06) + Math.sin(t * 0.21 + phase) * w * 0.07;
    const y = h * (0.18 + prism.index * 0.32) + Math.cos(t * 0.17 + phase) * h * 0.13;
    ctx.save(); ctx.translate(x, y); ctx.rotate(phase + t * 0.045);
    ctx.drawImage(prism.canvas, prism.offsetX, prism.offsetY);
    ctx.restore();
  }
  ctx.restore();
  if (!frame || !showLyrics) return '';

  // One compact line in a consistent size: every phrase uses the same smaller
  // script, whatever its length, and only an extreme line longer than the
  // stage shrinks gently to fit.
  const baseFontSize = Math.min(w * 0.036, h * 0.068);
  const font = (size: number) => `${size}px "${VISION_FONT}", cursive`;
  ctx.font = font(baseFontSize);
  const measured = frame.line.words.map(word => ctx.measureText(word).width);
  const layout = layoutVisionWords(frame.line.words, measured, baseFontSize, w * 0.52);
  const { fontSize } = layout;
  ctx.font = font(fontSize);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';

  const active = frame.starts.reduce((last, at, i) => timeMs >= at ? i : last, -1);
  const visible = layout.words.filter(box => box.index <= active);
  const reveal = (index: number) => {
    const at = frame.starts[index]!;
    if (reduced) return timeMs >= at ? 1 : 0;
    return smooth((timeMs - at) / 240);
  };
  const end = lines[frame.index + 1]?.startMs ?? frame.line.startMs + 6000;
  const exitDuration = Math.min(420, Math.max(120, (end - frame.line.startMs) * 0.22));
  const exitRaw = reduced ? 0 : clamp01((timeMs - end + exitDuration) / exitDuration);
  const exit = exitRaw * exitRaw * (3 - 2 * exitRaw);
  const centerX = w * 0.285;
  const baseline = h * 0.505;
  // Words are laid out for the whole phrase up front and fade in place, so
  // nothing slides, drops or re-centres while the line is being written.
  const startX = centerX - layout.width / 2;
  const y = baseline - exit * fontSize * 0.14;
  for (const box of visible) {
    const a = reveal(box.index);
    const alpha = a * (1 - exit);
    const x = startX + box.x;
    // Faint oversized echo, clipped to the margin left of the line so it
    // reads as a trailing reflection rather than a double exposure.
    if (a > 0 && x > fontSize * 0.5) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, x - fontSize * 0.35, h); ctx.clip();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.07 * alpha;
      ctx.fillStyle = '#9e8ad4';
      ctx.translate(x - w * 0.3, y + fontSize * 0.03); ctx.scale(1.22, 1.18);
      ctx.fillText(box.text, 0, 0);
      ctx.restore();
    }
    // Soft warm halo first, then the crisp ink blended as light so bokeh and
    // bloom highlights come through the strokes instead of sitting under a
    // pasted-on white sticker.
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.42 * alpha;
    ctx.fillStyle = '#fff1df'; ctx.shadowColor = '#ffd6a8';
    ctx.shadowBlur = fontSize * 0.4;
    ctx.fillText(box.text, x, y);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.94 * alpha;
    ctx.fillStyle = '#fff9f1'; ctx.shadowColor = '#ffe6c9';
    ctx.shadowBlur = fontSize * 0.06;
    ctx.fillText(box.text, x, y);
    ctx.restore();
    if (!reduced) {
      const age = (timeMs - frame.starts[box.index]!) / 650;
      const sparkle = Math.max(0, Math.sin(Math.min(1, age) * Math.PI));
      glint(ctx, x + box.width * 0.72, y - fontSize * 0.24, fontSize * 0.3, sparkle * (1 - exit) * 0.7);
    }
  }
  return frame.line.text;
}
