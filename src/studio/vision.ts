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

export interface VisionDrawState {
  flower: HTMLCanvasElement | null;
}
export function createVisionState(): VisionDrawState { return { flower: null }; }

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

  // Feather the footage into the dark stage. Cache the last decoded frame
  // during a seek so a decoder never introduces a black flash.
  if (video && video.readyState >= 2 && !video.seeking) {
    state.flower ??= document.createElement('canvas');
    const layer = state.flower;
    if (layer.width !== video.videoWidth || layer.height !== video.videoHeight) {
      layer.width = video.videoWidth; layer.height = video.videoHeight;
    }
    const c = layer.getContext('2d')!;
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, layer.width, layer.height);
    c.drawImage(video, 0, 0);
    c.globalCompositeOperation = 'destination-in';
    const mask = c.createLinearGradient(0, 0, layer.width * 0.16, 0);
    mask.addColorStop(0, 'transparent'); mask.addColorStop(1, '#000');
    c.fillStyle = mask; c.fillRect(0, 0, layer.width, layer.height);
    c.globalCompositeOperation = 'source-over';
  }
  if (state.flower) {
    const dh = h, dw = dh * 800 / 1080;
    ctx.drawImage(state.flower, w - dw, h - dh, dw, dh);
  }

  // Large defocused edge reflections, leaving the handwriting's center dark.
  const rand = mulberry32(seed ^ 0x1ea5);
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 5; i++) {
    const phase = rand() * Math.PI * 2;
    const x = (i % 2 ? 1.03 : -0.05) * w + Math.sin(t * 0.16 + phase) * w * 0.05;
    const y = (rand() + Math.sin(t * 0.11 + phase) * 0.1) * h;
    const r = h * (0.25 + rand() * 0.3);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, i % 2 ? 'rgba(85,104,255,.24)' : 'rgba(120,93,255,.19)');
    glow.addColorStop(0.4, 'rgba(84,73,183,.09)');
    glow.addColorStop(1, 'rgba(20,12,60,0)');
    ctx.fillStyle = glow; ctx.fillRect(x-r, y-r, r*2, r*2);
  }
  // Defocused prism facets, like reflections through glass in the reference.
  for (let i = 0; i < 3; i++) {
    const phase = rand() * Math.PI * 2;
    const x = w * (0.13 + i * 0.06) + Math.sin(t * 0.21 + phase) * w * 0.07;
    const y = h * (0.18 + i * 0.32) + Math.cos(t * 0.17 + phase) * h * 0.13;
    const r = h * (0.045 + rand() * 0.025);
    ctx.save(); ctx.translate(x, y); ctx.rotate(phase + t * 0.045);
    ctx.filter = `blur(${h * 0.018}px)`;
    const prism = ctx.createLinearGradient(-r, -r, r, r);
    prism.addColorStop(0, 'rgba(175,122,255,0)');
    prism.addColorStop(0.36, 'rgba(104,135,255,.32)');
    prism.addColorStop(0.52, 'rgba(155,224,234,.38)');
    prism.addColorStop(0.64, 'rgba(255,241,173,.28)');
    prism.addColorStop(1, 'rgba(106,102,255,0)');
    ctx.fillStyle = prism;
    ctx.beginPath(); ctx.moveTo(-r, -r); ctx.lineTo(r * 0.7, -r * 0.5);
    ctx.lineTo(r, r * 1.8); ctx.lineTo(-r * 0.5, r * 0.8); ctx.closePath(); ctx.fill();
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
