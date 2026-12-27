import { mulberry32 } from '@/features/constellation/layout';
import type { LyricLine } from '@/features/lyrics/lrcParser';
import { editorialFrame, lyricSeed } from './editorial';

export type OrbColorKind = 'maroon' | 'ink' | 'teal';
export type OrbCaseMode = 'lower' | 'upper' | 'title' | 'mixed';
export type OrbRole = 'hero' | 'costar' | 'second' | 'support';

export const ORB_FONT_STACK = '"SF Pro Display", "Inter", sans-serif';

// Glyph widths track the reference closely: a broad heavy face
// gives the tall, tight letterforms seen in the reference frames.
const WORD_XSCALE = 1.02;

// Sampled from the reference frames: very dark burgundy, midnight ink with an
// indigo lean, and a saturated blue-green accent.
export const ORB_PALETTE: Record<OrbColorKind, readonly string[]> = {
  maroon: ['#320a0d', '#360b0e', '#2c080b', '#3a0c10'],
  ink: ['#0b0622', '#0a0816', '#08080f', '#12060f'],
  teal: ['#0d3f5c', '#0b3953', '#10466a', '#0a334b'],
};

const CONNECTOR =
  /^(a|the|and|or|but|if|then|to|of|in|on|out|with|without|at|as|is|are|am|be|been|being|not|that|this|than|for|from|by|up|down|so|no|my|your|our|its|their|me|you|it|us|them|him|her|dont|doesnt|didnt|isnt|arent|wasnt|werent|cant|couldnt|wont|wouldnt|shouldnt|aint|havent|hasnt|hadnt|im|ive|ill|id)$/i;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

function isPronounI(word: string) {
  return /^i(?:['’](?:m|ll|ve|d))?$/i.test(word.trim());
}

function withUppercaseI(word: string) {
  return isPronounI(word) ? word.replace(/^i/, 'I') : word;
}

function cleanWord(word: string) {
  return word.replace(/[^\p{L}'’]/gu, '');
}

function isConnector(word: string) {
  return CONNECTOR.test(word.replace(/['’]/g, ''));
}

export function orbCaseText(text: string, mode: OrbCaseMode, rng: () => number): string {
  if (isPronounI(text)) return 'I' + text.slice(1).toLowerCase();
  if (mode === 'lower') return withUppercaseI(text.toLowerCase());
  if (mode === 'upper') return text.toUpperCase();
  if (mode === 'title') {
    let first = true;
    return Array.from(text)
      .map((char) => {
        if (!/\p{L}/u.test(char)) return char;
        const out = first ? char.toUpperCase() : char.toLowerCase();
        first = false;
        return out;
      })
      .join('');
  }
  const chars = Array.from(text);
  const letters = chars.reduce((count, char) => count + (/\p{L}/u.test(char) ? 1 : 0), 0);
  if (letters < 2) return withUppercaseI(text.toLowerCase());
  // Alternate upper runs of one or two letters with single lowercase letters,
  // the rhythm of "CaRe", "BeCaME", "ROaD" or "aN" in the reference.
  for (let attempt = 0; attempt < 12; attempt++) {
    const flags: boolean[] = [];
    let upper = letters > 2 ? rng() < 0.86 : rng() < 0.4;
    while (flags.length < letters) {
      const run = upper ? 1 + (rng() < 0.15 ? 1 : 0) : 1;
      for (let k = 0; k < run && flags.length < letters; k++) flags.push(upper);
      upper = !upper;
    }
    const upperCount = flags.filter(Boolean).length;
    if (upperCount === 0 || upperCount === letters) continue;
    let li = 0;
    return chars
      .map((char) => {
        if (!/\p{L}/u.test(char)) return char;
        const next = flags[li] ? char.toUpperCase() : char.toLowerCase();
        li++;
        return next;
      })
      .join('');
  }
  let seen = 0;
  return chars
    .map((char) => {
      if (!/\p{L}/u.test(char)) return char;
      const out = seen % 2 === 0 ? char.toUpperCase() : char.toLowerCase();
      seen++;
      return out;
    })
    .join('');
}

export interface OrbWordPlan {
  index: number;
  text: string;
  display: string;
  caseMode: OrbCaseMode;
  colorKind: OrbColorKind;
  color: string;
  weight: number;
  fontSize: number;
  x: number;
  y: number;
  rotation: number;
  width: number;
  height: number;
  role: OrbRole;
}

export interface OrbLinePlan {
  words: OrbWordPlan[];
  focusRolls: number[];
  focusJitterX: number[];
  focusJitterY: number[];
  focusWidth: number[];
  posterRoll: number;
  posterPanX: number;
  posterPanY: number;
  seed: number;
}

/** Width of `text` at a 100px font size in the chosen weight. */
export type OrbMeasure = (text: string, weight: number) => number;

// Poster slots in normalized frame coordinates, ordered as one continuous
// snake across the crown: top row left to right, second row right to left,
// then shoulders, flanks and bottom fallback. Words are placed strictly in
// lyric order along this path, so the camera walks from word to word with
// short, even moves instead of jumping around the frame.
const POSTER_SLOTS: ReadonlyArray<readonly [number, number]> = [
  // Top row, left to right.
  [0.12, 0.1],
  [0.28, 0.08],
  [0.44, 0.1],
  [0.6, 0.08],
  [0.76, 0.1],
  [0.88, 0.12],
  // Second row, right to left.
  [0.84, 0.19],
  [0.68, 0.17],
  [0.52, 0.195],
  [0.36, 0.175],
  [0.2, 0.195],
  [0.1, 0.22],
  // Shoulders, left to right.
  [0.16, 0.29],
  [0.33, 0.28],
  [0.67, 0.28],
  [0.84, 0.29],
  // Outer flanks.
  [0.07, 0.36],
  [0.93, 0.36],
  // Bottom fallback for very long lines.
  [0.18, 0.82],
  [0.82, 0.82],
  [0.32, 0.93],
  [0.68, 0.93],
];

interface Box {
  x: number;
  y: number;
  hw: number;
  hh: number;
}

function rotatedBox(
  x: number,
  y: number,
  width: number,
  height: number,
  rotation: number,
): Box {
  const c = Math.abs(Math.cos(rotation));
  const s = Math.abs(Math.sin(rotation));
  return {
    x,
    y,
    hw: (width * c + height * s) / 2,
    hh: (width * s + height * c) / 2,
  };
}

function overlaps(a: Box, b: Box, gap: number) {
  return (
    Math.abs(a.x - b.x) < a.hw + b.hw + gap &&
    Math.abs(a.y - b.y) < a.hh + b.hh + gap
  );
}

// Supporting words may hang well past the frame edges (that bleed is part of
// the composition), but enough of the word has to remain on screen to read.
function fitsPoster(box: Box, w: number, h: number, edge: boolean) {
  const visW = Math.min(w, box.x + box.hw) - Math.max(0, box.x - box.hw);
  const visH = Math.min(h, box.y + box.hh) - Math.max(0, box.y - box.hh);
  const fullW = Math.min(box.hw * 2, w);
  const fullH = Math.min(box.hh * 2, h);
  if (visW < 2 || visH < 2) return false;
  const needW = fullW * (edge ? 0.72 : 0.97);
  const needH = fullH * (edge ? 0.8 : 1);
  if (visW < Math.min(needW, w * 0.03) || visH < Math.min(needH, h * 0.02)) {
    return false;
  }
  if (!edge && (box.x + box.hw > w * 0.99 || box.x - box.hw < w * 0.01)) {
    return false;
  }
  return box.y + box.hh < h * 1.04 && box.y - box.hh > -h * 0.03;
}

export function planOrbLine(
  inputWords: readonly string[],
  lineIndex: number,
  w: number,
  h: number,
  seed: number,
  measure: OrbMeasure,
): OrbLinePlan {
  const words = inputWords.map((word) => word.trim()).filter(Boolean);
  const n = words.length;
  const planSeed =
    (seed ^ lyricSeed(words.join(' ')) ^ Math.imul((lineIndex + 1) >>> 0, 2654435761)) >>> 0;
  const rng = mulberry32(planSeed);
  const unit = Math.min(w, h * 1.25);
  const minFs = unit * 0.06;
  const heroIndex = Math.max(0, n - 1);

  // Pick the co-star: a long content word other than the hero.
  let costarIndex = -1;
  if (n === 2) costarIndex = 0;
  else if (n > 2) {
    let best = -Infinity;
    for (let i = 0; i < n - 1; i++) {
      const clean = cleanWord(words[i]!);
      const base = isConnector(words[i]!) ? -1.4 : Math.min(clean.length, 10);
      const score = base + rng() * 2.6;
      if (score > best) {
        best = score;
        costarIndex = i;
      }
    }
  }

  let secondIndex = -1;
  if (n >= 4 && costarIndex >= 0) {
    let best = -Infinity;
    for (let i = 0; i < n - 1; i++) {
      if (i === costarIndex) continue;
      const clean = cleanWord(words[i]!);
      if (isConnector(words[i]!) || clean.length < 3) continue;
      const base = Math.min(clean.length, 10) + (i === heroIndex - 1 ? 0.6 : 0);
      const score = base + rng() * 2.4;
      if (score > best) {
        best = score;
        secondIndex = i;
      }
    }
  }

  const entries: OrbWordPlan[] = words.map((text, index) => {
    const role: OrbRole =
      index === heroIndex
        ? 'hero'
        : index === costarIndex
          ? 'costar'
          : index === secondIndex
            ? 'second'
            : 'support';
    const connector = isConnector(text);
    const pick = rng();
    const letters = cleanWord(text).length;
    let caseMode: OrbCaseMode;
    if (isPronounI(text)) caseMode = 'upper';
    else if (role === 'hero') {
      // Long hero words read best as clean title or caps; short ones get the
      // playful mixed treatment ("ROaD", "FaIR", "CaRe").
      caseMode =
        n === 1 || letters >= 8
          ? 'title'
          : letters >= 6
            ? 'upper'
            : 'mixed';
    } else if (connector) {
      caseMode = pick < 0.97 ? 'lower' : 'title';
    } else if (letters <= 2) {
      caseMode = 'mixed';
    } else {
      caseMode = pick < 0.42 ? 'title' : pick < 0.77 ? 'mixed' : 'upper';
    }
    const display = orbCaseText(text, caseMode, rng);
    const weight = role !== 'support' || connector || rng() < 0.45 ? 800 : 700;
    return {
      index,
      text,
      display,
      caseMode,
      colorKind: 'ink',
      color: ORB_PALETTE.ink[0]!,
      weight,
      fontSize: 0,
      x: 0,
      y: 0,
      rotation: 0,
      width: 0,
      height: 0,
      role,
    };
  });

  // Colours: the hero is always burgundy; pronouns written as I stay ink;
  // short function words lean teal about a third of the time; longer content
  // words are burgundy roughly a third of the time and ink otherwise, with a
  // non-hero burgundy accent almost always present on multi-word lines.
  for (const entry of entries) {
    if (entry.role === 'hero') {
      entry.colorKind = 'maroon';
      continue;
    }
    if (isPronounI(entry.text)) {
      entry.colorKind = 'ink';
      continue;
    }
    const clean = cleanWord(entry.text);
    const connector = isConnector(entry.text);
    const roll = rng();
    if (connector) {
      entry.colorKind = roll < 0.66 ? 'teal' : roll < 0.97 ? 'ink' : 'maroon';
    } else if (clean.length <= 2) {
      // Two-letter content words ("aN", "my", "go") read as burgundy stamps
      // far more often than as ink.
      entry.colorKind = roll < 0.58 ? 'maroon' : roll < 0.9 ? 'ink' : 'teal';
    } else {
      // The supporting lead is usually ink while the secondary word carries the
      // burgundy accent, as "BeCaME" over "She" in the reference.
      const maroonChance =
        entry.role === 'costar' ? 0.5 : entry.role === 'second' ? 0.66 : 0.26;
      entry.colorKind =
        roll < maroonChance ? 'maroon' : roll < maroonChance + 0.03 ? 'teal' : 'ink';
    }
  }
  if (
    n >= 3 &&
    !entries.some((entry) => entry.role !== 'hero' && entry.colorKind === 'maroon') &&
    rng() < 0.85
  ) {
    const pool = entries.filter(
      (entry) => entry.role !== 'hero' && !isPronounI(entry.text) && !isConnector(entry.text),
    );
    if (pool.length) {
      const target = pool[Math.floor(rng() * pool.length)];
      if (target) target.colorKind = 'maroon';
    }
  }
  if (n >= 4 && !entries.some((entry) => entry.colorKind === 'teal') && rng() < 0.8) {
    const pool = entries.filter(
      (entry) => entry.role !== 'hero' && !isPronounI(entry.text),
    );
    const shortPool = pool.filter(
      (entry) => isConnector(entry.text) || cleanWord(entry.text).length <= 3,
    );
    const pickFrom = shortPool.length ? shortPool : pool;
    const target = pickFrom[Math.floor(rng() * pickFrom.length)];
    if (target) target.colorKind = 'teal';
  }
  for (const entry of entries) {
    const palette = ORB_PALETTE[entry.colorKind];
    entry.color = palette[Math.floor(rng() * palette.length)] ?? palette[0]!;
  }

  const hasDescender = (text: string) => /[gjpqy]/i.test(text) || /[Q,]/.test(text);
  const warp = (text: string, weight: number) => Math.max(1, measure(text, weight)) * WORD_XSCALE;

  // Sizes: the hero fills most of the frame width at poster time and some
  // lines pick a tighter hero. Supporting words sit at poster scale (most are
  // a fifth to a third of frame width) with the occasional larger co-star.
  const heroModeRoll = rng();
  for (const entry of entries) {
    const clean = cleanWord(entry.text);
    const connector = isConnector(entry.text);
    const w100 = warp(entry.display, entry.weight);
    let fs: number;
    if (entry.role === 'hero') {
      let targetW: number;
      if (n === 1) targetW = (0.78 + rng() * 0.12) * w;
      else if (heroModeRoll < 0.26) {
        targetW = (0.6 + rng() * 0.16) * w;
      } else {
        targetW = clamp(0.86 + (rng() - 0.5) * 0.2, 0.68, 0.95) * w;
      }
      fs = clamp((targetW * 100) / w100, unit * 0.21, unit * 0.56);
    } else if (entry.role === 'costar') {
      fs = unit * (rng() < 0.4 ? 0.28 + rng() * 0.07 : 0.17 + rng() * 0.11);
    } else if (entry.role === 'second') {
      fs = unit * (0.15 + rng() * 0.12);
    } else if (isPronounI(entry.text)) {
      fs = unit * (0.1 + rng() * 0.035);
    } else if (connector) {
      fs = unit * (clean.length <= 2 ? 0.12 + rng() * 0.12 : 0.11 + rng() * 0.09);
    } else if (clean.length >= 9) {
      fs = unit * (0.1 + rng() * 0.05);
    } else if (clean.length >= 6) {
      fs = unit * (0.12 + rng() * 0.06);
    } else {
      fs = unit * (0.14 + rng() * 0.1);
    }
    if (entry.role !== 'hero') {
      const maxW = (entry.role === 'costar' ? 0.48 : entry.role === 'second' ? 0.4 : 0.36) * w;
      fs = Math.min(fs, (maxW * 100) / w100);
    }
    entry.fontSize = Math.max(minFs * 0.9, fs);
    entry.width = (w100 * entry.fontSize) / 100;
    entry.height = entry.fontSize * (hasDescender(entry.display) ? 0.86 : 0.74);
    // Poster words stay upright; keeping rng consumed preserves layout seeds.
    rng();
    entry.rotation = 0;
  }

  const placed: Box[] = [];
  const hero = entries[heroIndex]!;
  if (hero) {
    hero.x = w * (0.5 + (rng() - 0.5) * 0.12);
    const heroHigh = n >= 4 && rng() < 0.16;
    hero.y =
      h *
      (n === 1
        ? 0.5
        : 0.492 + (heroHigh ? -0.04 : 0) + (rng() - 0.5) * 0.035);
    const box = rotatedBox(hero.x, hero.y, hero.width, hero.height, hero.rotation);
    const minX = box.hw - w * 0.02;
    const maxX = w - box.hw + w * 0.02;
    if (minX <= maxX) hero.x = clamp(hero.x, minX, maxX);
    placed.push(rotatedBox(hero.x, hero.y, hero.width, hero.height, hero.rotation));
  }

  // Keep lyric order: the first word takes the first slot on the path, the
  // next word the next free slot, and so on up to the hero.
  const others = entries.filter((entry) => entry.role !== 'hero');

  const heroBox = placed[0] ?? null;
  const gap = unit * 0.023;
  // Margin a word needs around itself so neighbours never touch.
  const clearance = (box: Box, other: Box) => overlaps(box, other, gap);
  // Words are laid down in lyric order and never overlap. If the next slot is
  // taken the search wraps round the path, and when the poster is genuinely
  // packed the type steps down until the word fits cleanly.
  let cursor = -1;
  const trySlot = (entry: OrbWordPlan, slotIndex: number): Box | null => {
    const [sx, sy] = POSTER_SLOTS[slotIndex]!;
    const x = sx * w + (rng() - 0.5) * w * 0.025;
    const y = sy * h + (rng() - 0.5) * h * 0.016;
    // Reserve room for the local tilt even when the camera pulls back.
    const box = rotatedBox(x, y, entry.width, entry.height, .125);
    if (!fitsPoster(box, w, h, false)) return null;
    if (heroBox && clearance(box, heroBox)) return null;
    for (const other of placed) {
      if (clearance(box, other)) return null;
    }
    entry.x = x;
    entry.y = y;
    entry.rotation = 0;
    placed.push(box);
    cursor = slotIndex;
    return box;
  };
  const placeWord = (entry: OrbWordPlan): boolean => {
    const floor = minFs * 0.5;
    for (let attempt = 0; attempt < 12; attempt++) {
      const start = cursor + 1;
      for (let step = 0; step < POSTER_SLOTS.length; step++) {
        const slotIndex = (start + step) % POSTER_SLOTS.length;
        if (trySlot(entry, slotIndex)) return true;
      }
      if (entry.fontSize <= floor) break;
      const scale = Math.max(floor / entry.fontSize, 0.88);
      entry.fontSize *= scale;
      entry.width *= scale;
      entry.height *= scale;
    }
    return false;
  };
  // Every word gets a slot; anything that still cannot fit even at the size
  // floor waits just outside the frame instead of landing on top of the line.
  others.forEach((entry, rank) => {
    if (placeWord(entry)) return;
    const park: ReadonlyArray<readonly [number, number]> = [
      [1.26, 0.22],
      [-0.26, 0.3],
      [0.5, 1.24],
      [0.5, -0.2],
    ];
    const [px, py] = park[rank % park.length]!;
    entry.x = px * w;
    entry.y = py * h;
    entry.rotation = 0;
  });

  const focusRolls = entries.map(
    () => (rng() < 0.5 ? -1 : 1) * (0.02 + rng() * 0.075),
  );
  const focusJitterX = entries.map(() => (rng() - 0.5) * 2);
  const focusJitterY = entries.map(() => (rng() - 0.5) * 2);
  const heroWidthFrac = hero ? hero.width / w : 0.7;
  const focusWidth = entries.map((entry) => {
    const letters = cleanWord(entry.text).length;
    if (entry.role === 'hero') {
      return clamp(heroWidthFrac * (0.94 + rng() * 0.12), 0.56, 0.95);
    }
    return letters <= 2 ? 0.4 + rng() * 0.16 : 0.56 + rng() * 0.18;
  });
  const posterRoll = (rng() - 0.5) * 0.03;
  const posterPanX = (rng() - 0.5) * 16;
  const posterPanY = (rng() - 0.5) * 14;

  return {
    words: entries,
    focusRolls,
    focusJitterX,
    focusJitterY,
    focusWidth,
    posterRoll,
    posterPanX,
    posterPanY,
    seed: planSeed,
  };
}

// ---------------------------------------------------------------------------
// Globe grid + camera
// ---------------------------------------------------------------------------

const GLOBE_LIMIT = 1.82;
const BASE_CELL_FRAC = .112;

interface Camera {
  x: number;
  y: number;
  zoom: number;
  roll: number;
}

const ease = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

function blend(a: Camera, b: Camera, t: number): Camera {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    zoom: a.zoom * Math.pow(b.zoom / a.zoom, t),
    roll: a.roll + (b.roll - a.roll) * t,
  };
}

// A camera path in the same surface coordinates as the typeset words.
// Sample it directly at any song time, including the shutter interval.
export function orbCamera(plan: OrbLinePlan, starts: number[], end: number,
  time: number, w: number, h: number, reduced: boolean): Camera {
  const poster = {x: w / 2, y: h * .51, zoom: 1, roll: 0};
  if (reduced || !starts.length) return poster;
  const span = Math.min(w, h * 1.32);
  const focus = (i: number): Camera => {
    const word = plan.words[i]!;
    const zoom = clamp(Math.min(
      span * plan.focusWidth[i]! * 1.22 / word.width,
      span * .43 / word.fontSize,
    ), .88, 5.2);
    return {
      x: word.x + plan.focusJitterX[i]! * span * .045 / zoom,
      y: word.y + plan.focusJitterY[i]! * span * .035 / zoom,
      zoom,
      roll: plan.focusRolls[i]! * .52,
    };
  };
  const first = focus(0);
  let camera = blend({...first, x:first.x + span * .13, zoom:first.zoom * 1.38},
    first, ease((time - starts[0]! + 35) / 205));
  for (let i=1; i<starts.length; i++) {
    const cue = starts[i]!;
    const duration = Math.min(330, (cue - starts[i-1]!) * .93);
    if (time < cue - duration * .61) break;
    const t = ease((time - cue) / Math.max(1,duration) + .61);
    camera = blend(camera,focus(i),t);
    camera.zoom *= 1 - .19 * Math.sin(Math.PI*t);
  }
  // Let longer vowels breathe between the fast camera moves.
  const phase = (time-starts[0]!)/610;
  camera.zoom *= 1 + .047*Math.sin(phase);
  camera.y += span*.025*Math.sin(phase*1.6)/camera.zoom;
  const last = starts.at(-1)!;
  const tail = Math.max(1,end-last);
  camera = blend(camera,poster,ease((time-last-tail*.10)/Math.min(510,tail*.54)));
  const sweep = ease(1-(end-time)/Math.min(195,tail*.32));
  camera.x -= span * .97 * sweep;
  camera.zoom *= 1 + .43 * sweep;
  return camera;
}

interface OrbWordRuntime {
  plan: OrbWordPlan;
  base: HTMLCanvasElement;
  texW: number;
  texH: number;
  texScale: number;
}

interface OrbLineRuntime {
  key: string;
  plan: OrbLinePlan;
  words: OrbWordRuntime[];
}

function buildWordRuntime(
  plan: OrbLinePlan,
  measureCanvas: HTMLCanvasElement,
  focusZooms: number[],
): OrbWordRuntime[] {
  const out: OrbWordRuntime[] = [];
  const probe = measureCanvas.getContext('2d')!;
  for (const word of plan.words) {
    const maxZoom = clamp(focusZooms[word.index] ?? 1.5, 1.05, 6.6) * 1.05;
    const texScale = clamp(maxZoom, 2.1, 6.2);
    const fontPx = clamp(word.fontSize * texScale, 24, 1000);
    probe.font = `${word.weight} ${fontPx}px ${ORB_FONT_STACK}`;
    const metrics = probe.measureText(word.display);
    const ascent = metrics.actualBoundingBoxAscent || fontPx * 0.72;
    const descent = metrics.actualBoundingBoxDescent || fontPx * 0.02;
    const pad = Math.ceil(fontPx * 0.08 + 4);
    const texW = Math.max(2, Math.ceil(metrics.width * WORD_XSCALE + pad * 2));
    const texH = Math.max(2, Math.ceil(ascent + descent + pad * 2));
    const base = document.createElement('canvas');
    base.width = texW;
    base.height = texH;
    const bctx = base.getContext('2d')!;
    bctx.save();
    bctx.scale(WORD_XSCALE, 1);
    bctx.font = `${word.weight} ${fontPx}px ${ORB_FONT_STACK}`;
    bctx.textAlign = 'left';
    bctx.textBaseline = 'alphabetic';
    bctx.fillStyle = word.color;
    bctx.shadowColor = 'rgba(10, 6, 28, 0.22)';
    bctx.shadowBlur = Math.max(1, fontPx * 0.018);
    bctx.shadowOffsetY = Math.max(0.5, fontPx * 0.01);
    bctx.fillText(word.display, pad / WORD_XSCALE, pad + ascent);
    bctx.shadowColor = 'transparent';
    bctx.shadowBlur = 0;
    bctx.shadowOffsetY = 0;
    bctx.fillText(word.display, pad / WORD_XSCALE, pad + ascent);
    bctx.restore();
    out.push({ plan: word, base, texW, texH, texScale: fontPx / Math.max(1, word.fontSize) });
  }
  return out;
}

export function createOrbScene() {
  let runtime: OrbLineRuntime | undefined;
  const measureCanvas=document.createElement('canvas');
  const probe=measureCanvas.getContext('2d')!;

  function ensureLine(frame: NonNullable<ReturnType<typeof editorialFrame>>,
    w:number,h:number,seed:number):OrbLineRuntime {
    const key=[frame.index,w,h,seed].join('/');
    if(runtime?.key===key)return runtime;
    const measure: OrbMeasure = (text, weight) => {
      probe.font = `${weight} 100px ${ORB_FONT_STACK}`;
      return probe.measureText(text).width;
    };
    const width=Math.min(w,h*1.32);
    const height=Math.min(h,width*1.35);
    const plan=planOrbLine(frame.line.words,frame.index,width,height,seed,measure);
    for(const word of plan.words){
      word.x+=(w-width)/2;
      word.y+=(h-height)/2;
    }
    const zooms=plan.words.map(word=>Math.min(5.2,width*.45/word.fontSize, width/word.width));
    runtime={key,plan,words:buildWordRuntime(plan,measureCanvas,zooms)};
    return runtime;
  }

  function drawGrid(ctx:CanvasRenderingContext2D, w:number, h:number, cam:Camera, limit:number) {
    const span = Math.min(w,h*1.32);
    const cell = span * BASE_CELL_FRAC;
    const step = cell * cam.zoom;
    // Invert the lens at the corners to draw only the visible patch.
    const radius = Math.hypot(w,h)*.53;
    const extent = -limit*Math.log(1-radius/limit);
    const path = new Path2D();
    for(const vertical of [true,false]){
      const origin = (vertical ? cam.x : cam.y)*cam.zoom;
      for(let offset = -extent + ((extent-origin)%step); offset<=extent; offset+=step){
        for(let j=0;j<=48;j++){
          const t=extent*(j/24-1);
          const d=Math.hypot(t,offset);
          const k=d>0 ? -limit*Math.expm1(-d/limit)/d : 1;
          const x=(vertical?offset:t)*k;
          const y=(vertical?t:offset)*k;
          if(j===0)path.moveTo(x,y);
          else path.lineTo(x,y);
        }
      }
    }
    ctx.save();
    ctx.translate(w*.5,h*.515);
    ctx.rotate(cam.roll);
    const scale=Math.max(.65,span/300);
    ctx.strokeStyle='rgba(24,14,64,.14)';
    ctx.lineWidth=scale*(1.25+cam.zoom*.63);
    ctx.stroke(path);
    ctx.strokeStyle='rgba(12,7,44,.59)';
    ctx.lineWidth=scale*(.5+cam.zoom*.13);
    ctx.stroke(path);
    ctx.restore();
  }

  function paintBackground(ctx: CanvasRenderingContext2D, w: number, h: number) {
    // Lavender glow measured from the reference frames: bright spot slightly
    // below the middle, falling to deep indigo at the corners.
    const cx = w / 2;
    const cy = h * 0.521;
    const radius = Math.max(w, h) * 0.6;
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    const stops: ReadonlyArray<readonly [number, number, number, number]> = [
      [0.0, 201, 156, 246],
      [0.1, 197, 151, 242],
      [0.2, 183, 140, 232],
      [0.3, 157, 121, 215],
      [0.4, 127, 97, 189],
      [0.5, 100, 79, 163],
      [0.6, 74, 64, 130],
      [0.7, 53, 51, 100],
      [0.8, 43, 41, 79],
      [0.9, 34, 33, 61],
      [1.0, 29, 29, 54],
    ];
    for (const [at, r, g, b] of stops) gradient.addColorStop(at, `rgb(${r}, ${g}, ${b})`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  }

  // Draws a word as if printed directly on the globe surface. The radial
  // barrel map used by the wireframe (r = L * (1 - exp(-s / L)) around the
  // flat point) is applied to every texture strip with its local Jacobian, so
  // glyphs bend and foreshorten exactly like the grid lines underneath them.
  function paintWordOnGlobe(
    ctx: CanvasRenderingContext2D,
    tex: OrbWordRuntime,
    flatX: number,
    flatY: number,
    baseFx: number,
    baseFy: number,
    rotation: number,
    spawnScale: number,
    alpha: number,
    L: number,
    maxStrips: number,
  ) {
    if (alpha <= 0.003) return;
    const scale = spawnScale / tex.texScale;
    const cosR = Math.cos(rotation);
    const sinR = Math.sin(rotation);
    const mapPoint = (lx: number, ly: number): [number, number, number, number, number, number] => {
      const fx = baseFx + scale * (lx * cosR - ly * sinR);
      const fy = baseFy + scale * (lx * sinR + ly * cosR);
      const rho = Math.hypot(fx, fy);
      const r = L * (1 - Math.exp(-rho / L));
      const k = rho > 1e-4 ? r / rho : 1;
      const sx = flatX + fx * k;
      const sy = flatY + fy * k;
      // Radial Jacobian of the barrel map in flat-screen space.
      const dr = Math.exp(-rho / L);
      const nx = rho > 1e-4 ? fx / rho : 1;
      const ny = rho > 1e-4 ? fy / rho : 0;
      const nxx = nx * nx;
      const nyy = ny * ny;
      const j00 = dr * nxx + k * (1 - nxx);
      const j01 = (dr - k) * nx * ny;
      const j11 = dr * nyy + k * (1 - nyy);
      const a = j00 * scale * cosR + j01 * scale * sinR;
      const b = j01 * scale * cosR + j11 * scale * sinR;
      const c = -j00 * scale * sinR + j01 * scale * cosR;
      const d = -j01 * scale * sinR + j11 * scale * cosR;
      return [sx, sy, a, b, c, d];
    };
    const strips = Math.max(4, Math.min(maxStrips, Math.ceil(tex.texW / 56)));
    const stripW = tex.texW / strips;
    ctx.save();
    ctx.globalAlpha = alpha;
    for (let s = 0; s < strips; s++) {
      const sx = s * stripW;
      const sw = Math.min(tex.texW - sx, stripW + Math.max(1,1.3/scale));
      if (sw <= 0) continue;
      const lxm = sx + stripW / 2 - tex.texW / 2;
      const [px, py, a, b, c, d] = mapPoint(lxm, 0);
      ctx.save();
      ctx.transform(a, b, c, d, px - a * lxm, py - b * lxm);
      ctx.drawImage(tex.base, sx, 0, sw, tex.texH, sx - tex.texW / 2, -tex.texH / 2, sw, tex.texH);
      ctx.restore();
    }
    ctx.restore();
  }

  function draw(ctx: CanvasRenderingContext2D, w: number, h: number,
    lines: LyricLine[], timeMs: number, seed: number, reduced: boolean, showLyrics=true): string {
    if(w<2 || h<2)return '';
    paintBackground(ctx,w,h);
    const frame=showLyrics ? editorialFrame(lines,timeMs,seed) : null;
    const limit=Math.hypot(w,h)*.5*GLOBE_LIMIT;
    if(!frame){
      drawGrid(ctx,w,h,{x:w/2,y:h/2,zoom:reduced?1:2.6+.6*Math.cos(timeMs/600),roll:0},limit);
      return '';
    }
    const rt=ensureLine(frame,w,h,seed);
    const {plan,words}=rt;
    const end=lines[frame.index+1]?.startMs??frame.line.startMs+6000;
    const at=(time:number)=>orbCamera(plan,frame.starts,end,time,w,h,reduced);
    const cam=at(timeMs);
    drawGrid(ctx,w,h,cam,limit);
    const previous=at(timeMs-22);
    const dx=(cam.x-previous.x)*cam.zoom;
    const dy=(cam.y-previous.y)*cam.zoom;
    const zoomDelta=previous.zoom/cam.zoom-1;
    const span=Math.min(w,h*1.32);
    const speed=Math.hypot(dx,dy,zoomDelta*span);
    const fade=reduced?1:ease((end-timeMs)/Math.min(110,Math.max(1,(end-frame.starts.at(-1)!)*.23)));
    for(const tex of words){
      const word=tex.plan;
      const age=timeMs-frame.starts[word.index]!;
      if(age<0)continue;
      const enter=reduced?1:ease(age/110);
      const px=(word.x-cam.x)*cam.zoom;
      const py=(word.y-cam.y)*cam.zoom;
      const cos=Math.cos(cam.roll),sin=Math.sin(cam.roll);
      const x=px*cos-py*sin, y=px*sin+py*cos;
      const d=Math.hypot(x,y);
      const k=d ? -limit*Math.expm1(-d/limit)/d : 1;
      const margin=(word.width+word.height)*cam.zoom*.6;
      if(Math.abs(x*k)>w*.5+margin || Math.abs(y*k)>h*.52+margin)continue;
      const tilt=reduced?0:plan.focusRolls[word.index]!*(word.role==='hero' ? .22 : 1.3);
      const rotation=cam.roll+tilt;
      // Sample the local shutter path. The first frames streak in the
      // direction of travel, then resolve to the sharp curved texture.
      const smear=Math.min(.18*span,speed*.72+(1-enter)*span*.12);
      const taps=smear>span*.012?Math.min(10,Math.ceil(smear/span*65)+2):1;
      const angle=Math.atan2(dy+y*zoomDelta,dx+x*zoomDelta);
      for(let j=taps-1;j>=0;j--){
        const trail=smear*j/taps;
        const alpha=fade*(.18+.82*enter)*(taps===1?1:2.1/taps);
        paintWordOnGlobe(ctx,tex,w*.5,h*.515,
          x+trail*Math.cos(angle),y+trail*Math.sin(angle),rotation,
          cam.zoom*(.8+.2*enter),alpha,limit,taps===1?32:12);
      }
    }
    return frame.line.text;
  }

  return { draw };
}

// Grid shape constants exposed for tests and tuning.
export const ORB_GRID_TUNING = {
  globeLimit: GLOBE_LIMIT,
  baseCellFrac: BASE_CELL_FRAC,
} as const;
