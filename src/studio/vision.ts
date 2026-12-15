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

interface VisionSnapshot {
  index: number;
  layout: VisionLayout;
  starts: number[];
  timeMs: number;
  flower: number;
}

export interface VisionDrawState {
  lastIndex: number;
  lastFlower: number;
  pan: number;
  current: VisionSnapshot | null;
  prev: VisionSnapshot | null;
  prevChangedAtMs: number;
}

export function createVisionState(): VisionDrawState {
  return { lastIndex: -1, lastFlower: 0, pan: 0, current: null, prev: null, prevChangedAtMs: 0 };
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

// Warm/cool wash tint per flower sprite slot.
const FLOWER_WASH = [
  '238,130,175',
  '214,84,112',
  '205,214,255',
  '205,185,255',
  '232,92,134',
  '255,122,172',
];

export function drawVision(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  lines: LyricLine[],
  timeMs: number,
  seed: number,
  reduced: boolean,
  showLyrics: boolean,
  sprites: HTMLImageElement[],
  state: VisionDrawState,
  nowMs: number,
): string {
  const frame = editorialFrame(lines, timeMs, seed);
  const motionTime = reduced ? 0 : timeMs;

  // --- Background: near-black violet haze with bloom wash ---
  ctx.clearRect(0, 0, w, h);
  const base = ctx.createRadialGradient(w * 0.62, h * 0.42, 0, w * 0.55, h * 0.5, Math.max(w, h) * 0.85);
  base.addColorStop(0, '#171126');
  base.addColorStop(0.55, '#0a0812');
  base.addColorStop(1, '#050408');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  const flowerIndex = frame
    ? Math.floor(mulberry32((seed ^ (frame.index * 2654435761)) >>> 0)() * Math.max(1, sprites.length)) % Math.max(1, sprites.length)
    : state.lastFlower;
  const wash = FLOWER_WASH[flowerIndex % FLOWER_WASH.length] ?? FLOWER_WASH[0]!;
  const washGrad = ctx.createRadialGradient(w * 0.76, h * 0.62, 0, w * 0.76, h * 0.62, Math.min(w, h) * 0.62);
  washGrad.addColorStop(0, `rgba(${wash},0.20)`);
  washGrad.addColorStop(1, `rgba(${wash},0)`);
  ctx.fillStyle = washGrad;
  ctx.fillRect(0, 0, w, h);

  // --- Drifting bokeh blobs and foreground light shapes ---
  const rand = mulberry32((seed ^ 0xb10b) >>> 0);
  const blobColors = ['148,158,255', '196,150,255', '255,182,222', '126,204,255'];
  for (let i = 0; i < 13; i += 1) {
    const bx = (0.05 + rand() * 0.9) * w + (reduced ? 0 : Math.sin(motionTime * 0.00005 * (0.5 + rand()) + i * 1.7) * w * 0.02);
    const by = rand() * h;
    const br = (0.05 + rand() * 0.15) * Math.min(w, h);
    const alpha = 0.035 + rand() * 0.06 * (0.75 + 0.25 * Math.sin(motionTime * 0.0004 + i * 2.3));
    const g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
    const col = blobColors[Math.floor(rand() * blobColors.length)]!;
    g.addColorStop(0, `rgba(${col},${Math.max(0, alpha)})`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(bx - br, by - br, br * 2, br * 2);
  }
  for (let i = 0; i < 4; i += 1) {
    const fx = (i % 2 === 0 ? -0.05 : 1.05) * w + (reduced ? 0 : Math.sin(motionTime * 0.00003 + i * 2.4) * w * 0.03);
    const fy = (i < 2 ? -0.05 : 1.05) * h;
    const fr = Math.min(w, h) * (0.35 + rand() * 0.2);
    const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, fr);
    g.addColorStop(0, 'rgba(170,180,255,0.07)');
    g.addColorStop(1, 'rgba(170,180,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
  }

  // --- Flowers: previous blooms out, current blooms in with the words ---
  const bloom = frame && frame.starts.length
    ? frame.starts.reduce((sum, s) => sum + easeOut((timeMs - s) / 600), 0) / frame.starts.length
    : 0;
  const flowerCx = w * 0.76;
  const flowerCy = h * 0.63;
  const drawFlower = (idx: number, alpha: number, scale: number, rot: number): void => {
    const img = sprites[idx];
    if (!img || !img.complete || !img.naturalWidth || alpha <= 0.01) return;
    const size = Math.min(w, h) * 0.68 * scale;
    const dw = size;
    const dh = size * (img.naturalHeight / img.naturalWidth);
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.translate(flowerCx, flowerCy);
    ctx.rotate(rot);
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
  };

  if (frame && frame.index !== state.lastIndex) {
    if (state.current && state.lastIndex >= 0) {
      state.prev = state.current;
      state.prevChangedAtMs = nowMs;
    }
    state.lastIndex = frame.index;
  }
  const sway = reduced ? 0 : Math.sin(motionTime * 0.00035) * 0.025;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  if (state.prev && sprites.length > 0) {
    const age = (nowMs - state.prevChangedAtMs) / 700;
    if (age < 1) {
      drawFlower(state.prev.flower, (1 - age) * 0.8, 1.04, -sway);
    } else {
      state.prev = null;
    }
  }
  if (sprites.length > 0) {
    drawFlower(flowerIndex, 0.5 + 0.5 * bloom, 0.84 + 0.18 * bloom, sway);
  }
  ctx.restore();
  if (frame) state.lastFlower = flowerIndex;

  // --- Dust and flower sparkles ---
  const dust = mulberry32((seed ^ 0xd057) >>> 0);
  ctx.save();
  for (let i = 0; i < 42; i += 1) {
    const x = dust() * w;
    const y = dust() * h;
    const tw = 0.3 + 0.7 * Math.abs(Math.sin(motionTime * 0.0006 * (0.5 + dust()) + i));
    ctx.globalAlpha = 0.35 * tw;
    ctx.fillStyle = '#fff4e0';
    const r = 0.8 + dust() * 1.6;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  if (bloom > 0.35 && !reduced) {
    const sparkRand = mulberry32((seed ^ (flowerIndex * 97 + 5)) >>> 0);
    ctx.save();
    ctx.strokeStyle = '#fff3df';
    for (let i = 0; i < 6; i += 1) {
      const x = flowerCx + (sparkRand() - 0.5) * Math.min(w, h) * 0.5;
      const y = flowerCy + (sparkRand() - 0.5) * Math.min(w, h) * 0.4;
      const r = (3 + sparkRand() * 7) * (0.6 + 0.4 * Math.sin(motionTime * 0.002 + i * 1.9));
      const a = Math.max(0, (bloom - 0.35) * (0.4 + 0.6 * Math.abs(Math.sin(motionTime * 0.0016 + i * 2.2))));
      if (a <= 0.02 || r <= 1) continue;
      ctx.globalAlpha = a;
      ctx.lineWidth = Math.max(1, r * 0.14);
      ctx.beginPath();
      ctx.moveTo(x - r, y);
      ctx.lineTo(x + r, y);
      ctx.moveTo(x, y - r);
      ctx.lineTo(x, y + r);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (!frame || !showLyrics) return '';

  // --- Handwritten words, appearing one by one ---
  const fontSize = Math.min(84, Math.max(17, Math.min(w * 0.052, h * 0.068)));
  const lineHeight = fontSize * 1.3;
  const gap = fontSize * 0.3;
  ctx.font = `${fontSize}px Allura, "Cormorant Garamond", Georgia, serif`;
  const widths = frame.line.words.map((word) => ctx.measureText(word).width);
  const layout = layoutVisionWords(frame.line.words, widths, gap, w * 0.48, fontSize, lineHeight);
  const snapshot: VisionSnapshot = {
    index: frame.index,
    layout,
    starts: [...frame.starts],
    timeMs,
    flower: flowerIndex,
  };
  state.current = snapshot;

  const activeIndex = frame.starts.reduce(
    (last, s, i) => (timeMs >= s ? i : last),
    -1,
  );
  const baseX = w * 0.055;
  const indentOf = (row: number): number => row * fontSize * 0.9;
  const activeBox = activeIndex >= 0 ? layout.words[activeIndex] : undefined;
  const panTarget = reduced || !activeBox
    ? 0
    : Math.max(0, baseX + indentOf(activeBox.row) + activeBox.x - w * 0.34);
  state.pan += (panTarget - state.pan) * (reduced ? 1 : 0.09);
  const firstBaseline = h * 0.44 - ((layout.rows - 1) * lineHeight) / 2;

  const drawWords = (
    lay: VisionLayout,
    starts: number[],
    atTime: number,
    xShift: number,
    alphaScale: number,
    activeIdx: number,
  ): void => {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    for (const box of lay.words) {
      const start = starts[box.index];
      if (start === undefined || atTime < start) continue;
      const a = easeOut((atTime - start) / 380) * alphaScale;
      if (a <= 0.01) continue;
      const isActive = box.index === activeIdx;
      ctx.save();
      ctx.globalAlpha = Math.min(1, a);
      ctx.shadowColor = isActive ? 'rgba(255,244,224,0.9)' : 'rgba(255,240,220,0.45)';
      ctx.shadowBlur = fontSize * (isActive ? 0.22 : 0.1);
      ctx.fillStyle = isActive ? '#ffffff' : '#fff6ec';
      const y = firstBaseline + box.row * lineHeight + (1 - a) * fontSize * 0.2;
      ctx.fillText(box.text, baseX - state.pan + indentOf(box.row) + box.x + xShift, y);
      ctx.restore();
    }
  };

  if (state.prev && state.prev.index !== frame.index) {
    const age = (nowMs - state.prevChangedAtMs) / 520;
    if (age < 1) {
      drawWords(
        state.prev.layout,
        state.prev.starts,
        state.prev.timeMs,
        -easeOut(age) * w * 0.3,
        (1 - age) * 0.5,
        -1,
      );
    } else {
      state.prev = null;
    }
  }
  drawWords(layout, frame.starts, timeMs, 0, 1, activeIndex);
  return frame.line.text;
}
