import { mulberry32 } from '@/features/constellation/layout';
import { editorialFrame, lyricSeed } from './editorial';
import type { LyricLine } from '@/features/lyrics/lrcParser';

export { lyricSeed };

export interface VisionWordBox {
  text: string;
  x: number;
  row: number;
  width: number;
  index: number;
}

export interface VisionLayout {
  words: VisionWordBox[];
  rows: number;
  fontSize: number;
  lineHeight: number;
}

/** Greedy row assignment: a word wraps when it would exceed the row width. */
export function visionRowOfWord(
  widths: readonly number[],
  gap: number,
  maxRowWidth: number,
): number[] {
  const rows: number[] = [];
  let row = 0;
  let cursor = 0;
  widths.forEach((width, i) => {
    if (i > 0) {
      if (cursor + gap + width > maxRowWidth) {
        row += 1;
        cursor = 0;
      } else {
        cursor += gap;
      }
    }
    rows.push(row);
    cursor += width;
  });
  return rows;
}

export function layoutVisionWords(
  words: readonly string[],
  widths: readonly number[],
  gap: number,
  maxRowWidth: number,
  fontSize: number,
  lineHeight: number,
): VisionLayout {
  const rowsOfWord = visionRowOfWord(widths, gap, maxRowWidth);
  const cursors = new Map<number, number>();
  const boxes: VisionWordBox[] = words.map((text, index) => {
    const row = rowsOfWord[index] ?? 0;
    const x = cursors.get(row) ?? 0;
    cursors.set(row, x + (widths[index] ?? 0) + gap);
    return { text, x, row, width: widths[index] ?? 0, index };
  });
  return { words: boxes, rows: (rowsOfWord.at(-1) ?? -1) + 1, fontSize, lineHeight };
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const easeOut = (v: number): number => 1 - Math.pow(1 - clamp01(v), 3);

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

  let fontSize = Math.min(w * 0.092, h * 0.15);
  const font = () => `${fontSize}px "${VISION_FONT}", cursive`;
  ctx.font = font();
  // Fit unusually long individual words without clipping their ascenders.
  const longest = Math.max(1, ...frame.line.words.map(word => ctx.measureText(word).width));
  fontSize *= Math.min(1, w * 0.48 / longest);
  ctx.font = font();
  const gap = fontSize * 0.25, lineHeight = fontSize * 0.95;
  const layout = layoutVisionWords(frame.line.words, frame.line.words.map(word => ctx.measureText(word).width), gap, w * 0.48, fontSize, lineHeight);
  const active = frame.starts.reduce((last, start, i) => timeMs >= start ? i : last, -1);
  const activeRow = layout.words[active]?.row ?? 0;
  const page = Math.floor(activeRow / 2);
  const visible = layout.words.filter(box => Math.floor(box.row / 2) === page && timeMs >= frame.starts[box.index]!);
  const rows = [...new Set(visible.map(box => box.row))];
  const secondRowStart = visible.find(box => box.row % 2 === 1);
  const rowExpansion = secondRowStart ? (reduced ? 1 : easeOut((timeMs - frame.starts[secondRowStart.index]!) / 145)) : 0;
  const end = lines[frame.index + 1]?.startMs ?? frame.line.startMs + 6000;
  const exitDuration = Math.min(220, (end - frame.line.startMs) * 0.15);
  const exit = reduced ? 0 : clamp01((timeMs - end + exitDuration) / exitDuration);
  const reveal = (index: number) => reduced ? 1 : easeOut((timeMs - frame.starts[index]!) / 145);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  for (const row of rows) {
    const words = visible.filter(box => box.row === row);
    const width = words.reduce((sum, box, i) => sum + (box.width + (i ? gap : 0)) * reveal(box.index), 0);
    const centerX = w * 0.285;
    const baseline = h * 0.51 + (row % 2 - rowExpansion / 2) * lineHeight;
    let x = centerX - width / 2;
    for (const box of words) {
      const a = reveal(box.index);
      ctx.save();
      // The reference carries a faint, oversized echo clipped at the left edge.
      ctx.globalAlpha = 0.085 * a * (1 - exit);
      ctx.fillStyle = '#9e8ad4';
      ctx.translate(x - w * 0.25, baseline + fontSize * 0.04); ctx.scale(1.3, 1.25);
      ctx.fillText(box.text, 0, 0);
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = a * (1 - exit);
      ctx.fillStyle = '#fffaf6'; ctx.shadowColor = '#fff0dc';
      ctx.shadowBlur = fontSize * (0.015 + exit * 0.35);
      ctx.filter = `blur(${((1-a) * 0.035 + exit * 0.08) * fontSize}px)`;
      ctx.translate(x, baseline); ctx.scale(1 + exit * 0.08, 1 - exit * 0.6);
      ctx.fillText(box.text, 0, 0);
      ctx.restore();
      if (!reduced) {
        const age = (timeMs - frame.starts[box.index]!) / 650;
        const sparkle = Math.max(0, Math.sin(Math.min(1, age) * Math.PI));
        glint(ctx, x + box.width * 0.72, baseline - fontSize * 0.22, fontSize * 0.32, sparkle * 0.75);
      }
      x += (box.width + gap) * a;
    }
  }
  return frame.line.text;
}
