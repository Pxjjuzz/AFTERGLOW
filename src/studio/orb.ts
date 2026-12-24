import { mulberry32 } from '@/features/constellation/layout';
import type { LyricLine } from '@/features/lyrics/lrcParser';
import { editorialFrame, lyricSeed } from './editorial';

export type OrbColorKind = 'maroon' | 'ink' | 'teal';
export type OrbCaseMode = 'lower' | 'upper' | 'title' | 'mixed';
export type OrbRole = 'hero' | 'costar' | 'second' | 'support';

export const ORB_FONT_STACK = '"SF Pro Display", "Inter", sans-serif';

// The reference type is a tight display cut. Squeezing glyphs horizontally
// keeps the cap-height to line-width ratio of the reference words.
const WORD_XSCALE = 0.86;

// Sampled from the reference frames: very dark burgundy, midnight ink with an
// indigo lean, and a saturated blue-green accent.
export const ORB_PALETTE: Record<OrbColorKind, readonly string[]> = {
  maroon: ['#320a0d', '#360b0e', '#2c080b', '#3a0c10'],
  ink: ['#0b0622', '#0a0816', '#08080f', '#12060f'],
  teal: ['#0d3f5c', '#0b3953', '#10466a', '#0a334b'],
};

const CONNECTOR =
  /^(a|an|the|and|or|but|if|then|to|of|in|on|with|without|at|as|is|be|am|are|was|were|my|me|you|it|we|he|they|so|no|not|that|this|don|do|did|does|for|from|by|up|down|than)$/i;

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
  for (let attempt = 0; attempt < 8; attempt++) {
    let upper = 0;
    const mixed = chars.map((char) => {
      if (!/\p{L}/u.test(char)) return char;
      if (rng() < 0.5) {
        upper++;
        return char.toUpperCase();
      }
      return char.toLowerCase();
    });
    if (upper > 0 && upper < letters) return mixed.join('');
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
  posterRoll: number;
  posterPanX: number;
  posterPanY: number;
  seed: number;
}

/** Width of `text` at a 100px font size in the chosen weight. */
export type OrbMeasure = (text: string, weight: number) => number;

// Poster slots in normalized frame coordinates. The upper band carries the
// co-star, second word and smaller connectors; a few low corner slots let
// large words sit beside the hero or bleed off the frame edges.
const COSTAR_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [0.19, 0.29],
  [0.8, 0.3],
  [0.43, 0.32],
  [0.16, 0.41],
  [0.73, 0.25],
  [0.31, 0.22],
  [0.13, 0.2],
  [0.86, 0.4],
  [0.6, 0.36],
  [0.42, 0.15],
  [0.68, 0.14],
  [0.11, 0.34],
];

const SECOND_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [0.45, 0.33],
  [0.83, 0.33],
  [0.19, 0.3],
  [0.36, 0.15],
  [0.68, 0.15],
  [0.11, 0.33],
  [0.3, 0.2],
  [0.55, 0.2],
  [0.85, 0.34],
  [0.16, 0.44],
  [0.62, 0.37],
  [0.24, 0.13],
];

const SUPPORT_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [0.36, 0.085],
  [0.66, 0.11],
  [0.2, 0.13],
  [0.8, 0.15],
  [0.5, 0.07],
  [0.12, 0.25],
  [0.88, 0.27],
  [0.28, 0.2],
  [0.62, 0.21],
  [0.07, 0.38],
  [0.93, 0.4],
  [0.06, 0.46],
  [0.94, 0.47],
  [0.42, 0.1],
  [0.74, 0.24],
  [0.24, 0.36],
  [0.75, 0.37],
  [0.5, 0.25],
  [0.1, 0.1],
  [0.9, 0.08],
  [0.04, 0.24],
  [0.96, 0.22],
  [0.04, 0.62],
  [0.96, 0.63],
  [0.15, 0.74],
  [0.85, 0.75],
  [0.32, 0.86],
  [0.68, 0.88],
  [0.06, 0.86],
  [0.94, 0.86],
  [0.36, 0.14],
  [0.64, 0.14],
];

function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = out[i]!;
    out[i] = out[j]!;
    out[j] = a;
  }
  return out;
}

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

function fitsFrame(
  box: Box,
  w: number,
  h: number,
  maxBleedX: number,
  maxBleedY: number,
) {
  const visW = Math.min(w, box.x + box.hw) - Math.max(0, box.x - box.hw);
  const visH = Math.min(h, box.y + box.hh) - Math.max(0, box.y - box.hh);
  if (visW <= 0 || visH <= 0) return false;
  return (
    visW >= box.hw * 2 * (1 - maxBleedX) &&
    visH >= box.hh * 2 * (1 - maxBleedY) &&
    box.x + box.hw > w * 0.02 &&
    box.x - box.hw < w * 0.98 &&
    box.y + box.hh < h * 0.985 &&
    box.y - box.hh > h * 0.012
  );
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
      const base = CONNECTOR.test(clean) ? -1.4 : Math.min(clean.length, 10);
      const score = base + rng() * 2.6;
      if (score > best) {
        best = score;
        costarIndex = i;
      }
    }
  }

  let secondIndex = -1;
  if (n >= 4 && costarIndex >= 0 && rng() < 0.84) {
    let best = -Infinity;
    for (let i = 0; i < n - 1; i++) {
      if (i === costarIndex) continue;
      const clean = cleanWord(words[i]!);
      const base =
        (CONNECTOR.test(clean) ? -0.8 : Math.min(clean.length, 10)) +
        (i === heroIndex - 1 ? 0.6 : 0);
      const score = base + rng() * 2.4;
      if (score > best) {
        best = score;
        secondIndex = i;
      }
    }
  }

  const entries: OrbWordPlan[] = words.map((text, index) => {
    const clean = cleanWord(text);
    const role: OrbRole =
      index === heroIndex
        ? 'hero'
        : index === costarIndex
          ? 'costar'
          : index === secondIndex
            ? 'second'
            : 'support';
    const connector = CONNECTOR.test(clean);
    const pick = rng();
    let caseMode: OrbCaseMode;
    if (isPronounI(text)) caseMode = 'upper';
    else if (role === 'hero') {
      caseMode = pick < 0.42 ? 'mixed' : pick < 0.74 ? 'upper' : pick < 0.96 ? 'title' : 'lower';
    } else if (connector) {
      caseMode = pick < 0.72 ? 'lower' : pick < 0.9 ? 'title' : pick < 0.97 ? 'upper' : 'mixed';
    } else {
      caseMode = pick < 0.3 ? 'title' : pick < 0.58 ? 'upper' : pick < 0.88 ? 'mixed' : 'lower';
    }
    const display = orbCaseText(text, caseMode, rng);
    const weight =
      role === 'hero'
        ? 800
        : connector || clean.length <= 1
          ? 600
          : rng() < 0.3
            ? 600
            : 700;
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

  // Colours: the hero is always burgundy; one non-hero word carries the teal
  // accent (usually a small connector or the co-star), the rest lean ink.
  for (const entry of entries) {
    if (entry.role === 'hero') entry.colorKind = 'maroon';
  }
  if (n <= 2) {
    for (const entry of entries) {
      if (entry.role === 'hero') continue;
      entry.colorKind = rng() < 0.6 ? 'teal' : 'ink';
    }
  } else {
    const candidates = entries.filter((entry) => entry.role !== 'hero');
    let tealPick = candidates[0]!;
    let bestWeight = -1;
    for (const entry of candidates) {
      const short = cleanWord(entry.text).length <= 2;
      const base =
        entry.role === 'costar'
          ? 1.3
          : entry.role === 'second'
            ? 1.1
            : short || isPronounI(entry.text)
              ? 2.4
              : 0.7;
      const score = base + rng() * 1.4;
      if (score > bestWeight) {
        bestWeight = score;
        tealPick = entry;
      }
    }
    for (const entry of candidates) {
      if (entry === tealPick) entry.colorKind = 'teal';
      else if (entry.role === 'costar') entry.colorKind = rng() < 0.6 ? 'maroon' : 'ink';
      else if (entry.role === 'second') entry.colorKind = rng() < 0.55 ? 'ink' : 'maroon';
      else entry.colorKind = rng() < 0.78 ? 'ink' : 'maroon';
    }
  }
  for (const entry of entries) {
    const palette = ORB_PALETTE[entry.colorKind];
    entry.color = palette[Math.floor(rng() * palette.length)] ?? palette[0]!;
  }

  const hasDescender = (text: string) => /[gjpqy]/i.test(text) || /[Q,]/.test(text);
  const warp = (text: string, weight: number) => Math.max(1, measure(text, weight)) * WORD_XSCALE;

  // Sizes: the hero is fitted to the frame width; other words take poster-scale
  // tiers, with short words allowed to grow tall. Long lines sometimes use a
  // medium hero so the supporting words share the frame.
  const heroModeRoll = rng();
  for (const entry of entries) {
    const clean = cleanWord(entry.text);
    const connector = CONNECTOR.test(clean);
    const w100 = warp(entry.display, entry.weight);
    let fs: number;
    if (entry.role === 'hero') {
      let targetW: number;
      if (n === 1) targetW = (0.58 + rng() * 0.12) * w;
      else if (n >= 5 && heroModeRoll < 0.3) {
        targetW = (0.58 + rng() * 0.12) * w;
      } else {
        targetW = (0.78 + rng() * 0.12) * w;
      }
      fs = clamp((targetW * 100) / w100, unit * 0.12, unit * 0.44);
    } else if (entry.role === 'costar') {
      fs = unit * (0.2 + rng() * 0.12);
    } else if (entry.role === 'second') {
      fs = unit * (0.18 + rng() * 0.12);
    } else if (isPronounI(entry.text)) {
      fs = unit * (0.2 + rng() * 0.06);
    } else if (connector) {
      fs = unit * (clean.length <= 2 ? 0.11 + rng() * 0.07 : 0.15 + rng() * 0.07);
    } else if (clean.length >= 7) {
      fs = unit * (0.13 + rng() * 0.05);
    } else {
      fs = unit * (0.16 + rng() * 0.07);
    }
    if (entry.role !== 'hero') {
      const maxFs = (0.62 * w * 100) / w100;
      fs = Math.min(fs, maxFs);
    }
    entry.fontSize = Math.max(minFs, fs);
    entry.width = (w100 * entry.fontSize) / 100;
    entry.height = entry.fontSize * (hasDescender(entry.display) ? 0.86 : 0.74);
    entry.rotation =
      entry.role === 'hero'
        ? (rng() - 0.5) * 0.08
        : (rng() < 0.5 ? -1 : 1) * (connector && entry.role === 'support' ? 0.07 : 0.12);
  }

  const placed: Box[] = [];
  const hero = entries[heroIndex]!;
  if (hero) {
    hero.x = w * (0.5 + (rng() - 0.5) * 0.04);
    const heroHigh = n >= 4 && rng() < 0.24;
    hero.y =
      h *
      (n === 1 ? 0.51 : heroHigh ? 0.4 + (rng() - 0.5) * 0.04 : 0.535 + (rng() - 0.5) * 0.03);
    const box = rotatedBox(hero.x, hero.y, hero.width, hero.height, hero.rotation);
    const minX = box.hw + w * 0.015;
    const maxX = w - box.hw - w * 0.015;
    if (minX <= maxX) hero.x = clamp(hero.x, minX, maxX);
    placed.push(rotatedBox(hero.x, hero.y, hero.width, hero.height, hero.rotation));
  }

  const others = entries
    .filter((entry) => entry.role !== 'hero')
    .sort((a, b) => {
      const rank = (role: OrbRole) => (role === 'costar' ? 3 : role === 'second' ? 2 : 1);
      return rank(b.role) - rank(a.role) || b.fontSize - a.fontSize || a.index - b.index;
    });

  const placeWord = (entry: OrbWordPlan, relax = 0): boolean => {
    const pool =
      entry.role === 'costar'
        ? shuffled(COSTAR_SLOTS, rng)
        : entry.role === 'second'
          ? shuffled(SECOND_SLOTS, rng)
          : shuffled(SUPPORT_SLOTS, rng);
    const gap = unit * (relax === 0 ? (entry.role === 'support' ? 0.006 : 0.012) : 0.001);
    let fallback: Box | null = null;
    let fallbackX = 0;
    let fallbackY = 0;
    let fallbackOverlap = Infinity;
    const baseTilt =
      entry.role === 'costar' ? 0.12 : entry.role === 'second' ? 0.115 : 0.1;
    for (const [sx, sy] of pool) {
      const x = sx * w + (rng() - 0.5) * w * 0.05;
      const y = sy * h + (rng() - 0.5) * h * 0.028;
      const side = sx < 0.5 ? -1 : 1;
      const mag = baseTilt * (0.55 + rng() * 0.6) * (rng() < 0.86 ? 1 : -0.45);
      const rot = side * mag;
      const box = rotatedBox(x, y, entry.width, entry.height, rot);
      entry.rotation = rot;
      const edge = sx < 0.12 || sx > 0.88;
      const corner = sx < 0.08 || sx > 0.92;
      const bleedX = edge
        ? entry.role === 'support' || corner
          ? 0.46
          : 0.24
        : 0.05;
      const bleedY = sy < 0.06 ? 0.3 : 0.04;
      if (!fitsFrame(box, w, h, bleedX, bleedY)) continue;
      const overlap = placed.reduce(
        (sum, other) => sum + (overlaps(box, other, gap) ? 1 : 0),
        0,
      );
      if (overlap === 0) {
        entry.x = x;
        entry.y = y;
        placed.push(box);
        return true;
      }
      if (overlap < fallbackOverlap) {
        fallbackOverlap = overlap;
        fallback = box;
        fallbackX = x;
        fallbackY = y;
      }
    }
    if (relax < 2 && entry.fontSize > minFs * 1.05) {
      const shrink = relax === 0 ? 0.84 : 0.88;
      entry.fontSize = Math.max(minFs, entry.fontSize * shrink);
      entry.width *= shrink;
      entry.height *= shrink;
      return placeWord(entry, relax + 1);
    }
    if (fallback) {
      entry.x = fallbackX;
      entry.y = fallbackY;
      placed.push(fallback);
    }
    return false;
  };
  for (const entry of others) placeWord(entry);

  const focusRolls = entries.map(
    () => (rng() < 0.5 ? -1 : 1) * (0.01 + rng() * 0.025),
  );
  const focusJitterX = entries.map(() => (rng() - 0.5) * 2);
  const focusJitterY = entries.map(() => (rng() - 0.5) * 2);
  const posterRoll = (rng() - 0.5) * 0.03;
  const posterPanX = (rng() - 0.5) * 16;
  const posterPanY = (rng() - 0.5) * 14;

  return {
    words: entries,
    focusRolls,
    focusJitterX,
    focusJitterY,
    posterRoll,
    posterPanX,
    posterPanY,
    seed: planSeed,
  };
}

// ---------------------------------------------------------------------------
// Globe grid + camera
// ---------------------------------------------------------------------------

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const CAM_DISTANCE = 9;
// Angular steps measured from the reference grid: cells sit around 250-300px
// on the equator, shrinking toward the visible pole near the top of frame.
const LON_STEP = 0.21;
const LAT_STEP = 0.21;
const GRID_LAT_MAX = 1.45;
const BASE_FOCAL = (10600 / 1080) * 1;

const easeOutCubic = (x: number) => 1 - (1 - clamp(x, 0, 1)) ** 3;
const easeInOutCubic = (x: number) => {
  const t = clamp(x, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
};

function spherePoint(lon: number, lat: number): [number, number, number] {
  const cl = Math.cos(lat);
  return [cl * Math.sin(lon), Math.sin(lat), cl * Math.cos(lon)];
}

interface Lens {
  w: number;
  h: number;
  cx: number;
  gy: number;
  f0: number;
  d: number;
}

function makeLens(w: number, h: number): Lens {
  return {
    w,
    h,
    cx: w / 2,
    gy: h * 0.5,
    f0: w * BASE_FOCAL,
    d: CAM_DISTANCE,
  };
}

interface Camera {
  yaw: number;
  pitch: number;
  roll: number;
  zoom: number;
  panX: number;
  panY: number;
}

interface Projector {
  cy: number;
  sy: number;
  cp: number;
  sp: number;
  cr: number;
  sr: number;
  cx: number;
  gy: number;
  f: number;
  d: number;
  invD: number;
}

function makeProjector(lens: Lens, cam: Camera): Projector {
  return {
    cy: Math.cos(cam.yaw),
    sy: Math.sin(cam.yaw),
    cp: Math.cos(cam.pitch),
    sp: Math.sin(cam.pitch),
    cr: Math.cos(cam.roll),
    sr: Math.sin(cam.roll),
    cx: lens.cx + cam.panX,
    gy: lens.gy + cam.panY,
    f: lens.f0 * cam.zoom,
    d: lens.d,
    invD: 1 / lens.d,
  };
}

function projectPoint(p: Projector, x: number, y: number, z: number): [number, number] | null {
  const x1 = x * p.cy - z * p.sy;
  const z1 = x * p.sy + z * p.cy;
  const y2 = y * p.cp - z1 * p.sp;
  const z2 = y * p.sp + z1 * p.cp;
  if (z2 <= p.invD + 0.004) return null;
  const x3 = x1 * p.cr - y2 * p.sr;
  const y3 = x1 * p.sr + y2 * p.cr;
  const den = p.d - z2;
  return [p.cx + (p.f * x3) / den, p.gy - (p.f * y3) / den];
}

function lerpCamera(a: Camera, b: Camera, t: number): Camera {
  return {
    yaw: a.yaw + (b.yaw - a.yaw) * t,
    pitch: a.pitch + (b.pitch - a.pitch) * t,
    roll: a.roll + (b.roll - a.roll) * t,
    zoom: Math.exp(Math.log(a.zoom) + (Math.log(b.zoom) - Math.log(a.zoom)) * t),
    panX: a.panX + (b.panX - a.panX) * t,
    panY: a.panY + (b.panY - a.panY) * t,
  };
}

// Screen position of a planar poster point under a camera.
function projectWord(cam: Camera, cx: number, cy: number, wx: number, wy: number): [number, number] {
  const dx = wx - cx;
  const dy = wy - cy;
  const c = Math.cos(cam.roll);
  const s = Math.sin(cam.roll);
  const rx = dx * c - dy * s;
  const ry = dx * s + dy * c;
  return [cx + cam.zoom * rx + cam.panX, cy + cam.zoom * ry + cam.panY];
}

// Slow breathing motion so held posters and blank grids never look frozen.
function withDrift(cam: Camera, timeMs: number): Camera {
  const t = timeMs / 1000;
  return {
    yaw: cam.yaw + 0.004 * Math.sin(t * 0.23 + 0.4),
    pitch: cam.pitch + 0.003 * Math.sin(t * 0.31 + 1.1),
    roll: cam.roll + 0.005 * Math.sin(t * 0.21 + 0.6),
    zoom: cam.zoom * (1 + 0.007 * Math.sin(t * 0.47 + 0.2)),
    panX: cam.panX + 5 * Math.sin(t * 0.29 + 0.2),
    panY: cam.panY + 4 * Math.cos(t * 0.23 + 0.9),
  };
}

interface OrbWordRuntime {
  plan: OrbWordPlan;
  base: HTMLCanvasElement;
  texW: number;
  texH: number;
  texScale: number;
}

interface OrbTransition {
  a: number;
  b: number;
  to: Camera;
}

interface OrbLineRuntime {
  key: string;
  plan: OrbLinePlan;
  words: OrbWordRuntime[];
  starts: number[];
  focusCams: Camera[];
  posterCam: Camera;
  transitions: OrbTransition[];
  order: number[];
  exitStart: number;
  exitDur: number;
  hideAt: number;
}

interface OrbSceneState {
  runtime: OrbLineRuntime | null;
  measureCanvas: HTMLCanvasElement | null;
}

const gridMeridians: number[] = [];
for (let k = -16; k <= 16; k++) gridMeridians.push(k * LON_STEP);
const gridParallels: number[] = [];
for (let k = -7; k <= 7; k++) gridParallels.push(k * LAT_STEP);

const MERIDIAN_SAMPLES = 57;
const PARALLEL_SAMPLES = 145;
const meridianCurves = gridMeridians.map((lon) => {
  const pts = new Float32Array(MERIDIAN_SAMPLES * 3);
  for (let i = 0; i < MERIDIAN_SAMPLES; i++) {
    const lat = -GRID_LAT_MAX + ((2 * GRID_LAT_MAX) / (MERIDIAN_SAMPLES - 1)) * i;
    const pt = spherePoint(lon, lat);
    pts[i * 3] = pt[0];
    pts[i * 3 + 1] = pt[1];
    pts[i * 3 + 2] = pt[2];
  }
  return pts;
});
const parallelCurves = gridParallels.map((lat) => {
  const pts = new Float32Array(PARALLEL_SAMPLES * 3);
  for (let i = 0; i < PARALLEL_SAMPLES; i++) {
    const lon = -Math.PI + (TAU * i) / (PARALLEL_SAMPLES - 1);
    const pt = spherePoint(lon, lat);
    pts[i * 3] = pt[0];
    pts[i * 3 + 1] = pt[1];
    pts[i * 3 + 2] = pt[2];
  }
  return pts;
});

function buildWordRuntime(
  plan: OrbLinePlan,
  measureCanvas: HTMLCanvasElement,
  focusZooms: number[],
): OrbWordRuntime[] {
  const out: OrbWordRuntime[] = [];
  const probe = measureCanvas.getContext('2d')!;
  for (const word of plan.words) {
    const maxZoom = clamp(focusZooms[word.index] ?? 1.5, 1.05, 3.6) * 1.06;
    const texScale = clamp(maxZoom, 2.1, 3.2);
    const fontPx = clamp(word.fontSize * texScale, 24, 780);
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
  const state: OrbSceneState = {
    runtime: null,
    measureCanvas: null,
  };

  function ensureLine(
    frame: NonNullable<ReturnType<typeof editorialFrame>>,
    w: number,
    h: number,
    seed: number,
    lines: LyricLine[],
  ): OrbLineRuntime {
    const key = `${frame.index}|${frame.line.text}|${frame.line.words.join('\u0001')}|${w}x${h}|${seed}`;
    if (state.runtime && state.runtime.key === key) return state.runtime;
    state.measureCanvas ??= document.createElement('canvas');
    const probe = state.measureCanvas.getContext('2d')!;
    const measure: OrbMeasure = (text, weight) => {
      probe.font = `${weight} 100px ${ORB_FONT_STACK}`;
      return probe.measureText(text).width;
    };
    const plan = planOrbLine(frame.line.words, frame.index, w, h, seed, measure);
    const unit = Math.min(w, h * 1.25);
    const n = plan.words.length;
    const lineStart = frame.line.startMs;
    const nextStart = lines[frame.index + 1]?.startMs ?? null;

    // Word timing: explicit stamps are honoured; otherwise stagger words on a
    // steady cadence that leaves room for the poster hold and blank grid.
    const explicit = frame.line.wordTimings.some(
      (timing) => typeof timing?.startMs === 'number',
    );
    let starts = frame.starts.slice();
    if (!explicit && n > 1) {
      const interval = nextStart != null ? nextStart - lineStart : 2200;
      const tail = n >= 5 ? 340 : 560;
      const span = Math.max((n - 1) * 180, interval - tail);
      const cadence = clamp(span / (n - 1), 185, 260);
      starts = plan.words.map((_, i) => lineStart + i * cadence);
    }
    if (n > 0) starts[0] = lineStart;

    const pivotX = w / 2;
    const pivotY = h * 0.52;
    const posterCam: Camera = {
      yaw: 0,
      pitch: 0,
      roll: plan.posterRoll,
      zoom: 1,
      panX: plan.posterPanX,
      panY: plan.posterPanY,
    };

    // Per-word focus cameras: zoom so the word fills the frame the way the
    // reference close-ups do, and pan its centre to the middle of the screen.
    const focusZooms: number[] = [];
    const focusCams: Camera[] = plan.words.map((word, i) => {
      const clean = cleanWord(word.text);
      const w100 =
        Math.max(1, measure(word.display, word.weight)) * WORD_XSCALE;
      const heightLimit =
        unit *
        (clean.length <= 1 ? 0.54 : clean.length <= 3 ? 0.47 : clean.length <= 5 ? 0.44 : 0.4);
      const widthLimit = (0.86 * w * 100) / w100;
      const focusFs = Math.min(widthLimit, heightLimit);
      const zoom = clamp(focusFs / Math.max(1, word.fontSize), 1.08, 3.6);
      focusZooms[i] = zoom;
      const roll = plan.focusRolls[i] ?? 0;
      const tx = w * (0.5 + (plan.focusJitterX[i] ?? 0) * 0.065);
      const ty = h * (0.5 + (plan.focusJitterY[i] ?? 0) * 0.042);
      const c = Math.cos(roll);
      const s = Math.sin(roll);
      const dx = (word.x - pivotX) * zoom;
      const dy = (word.y - pivotY) * zoom;
      const rx = dx * c - dy * s;
      const ry = dx * s + dy * c;
      return {
        yaw: 0,
        pitch: 0,
        roll,
        zoom,
        panX: tx - (pivotX + rx),
        panY: ty - (pivotY + ry),
      };
    });

    const words = buildWordRuntime(plan, state.measureCanvas, focusZooms);

    const last = Math.max(0, n - 1);
    const lastStart = starts[last] ?? lineStart;
    const horizon = nextStart ?? lastStart + 1500;
    const available = horizon - lastStart;
    let aPoster: number;
    let posterDur: number;
    let exitDur: number;
    let hideAt: number;
    if (available >= 700) {
      aPoster = lastStart + clamp(available * 0.2, 110, 170);
      posterDur = clamp(available * 0.24, 140, 210);
      const posterEnd = aPoster + posterDur;
      const hideLead = nextStart != null ? clamp(available * 0.28, 170, 280) : 420;
      hideAt = nextStart != null ? nextStart - hideLead : posterEnd + 520;
      hideAt = Math.min(hideAt, posterEnd + 560);
      exitDur = clamp(available * 0.2, 110, 190);
      exitDur = Math.min(exitDur, Math.max(70, hideAt - (posterEnd - 12)));
      hideAt = nextStart != null ? Math.min(nextStart - 40, hideAt) : hideAt;
    } else {
      aPoster = lastStart + available * 0.36;
      posterDur = clamp(available * 0.2, 60, 110);
      const posterEnd = aPoster + posterDur;
      exitDur = clamp(available * 0.24, 70, 130);
      hideAt = nextStart != null ? Math.min(nextStart - 30, posterEnd + exitDur - 10) : posterEnd + exitDur;
    }
    const exitStart = hideAt - exitDur;

    const transitions: OrbTransition[] = [];
    if (n > 1) {
      for (let i = 1; i < n; i++) {
        const gap = (starts[i] ?? 0) - (starts[i - 1] ?? 0);
        const dur = clamp(gap * 0.72, 120, 200);
        const a = (starts[i] ?? 0) - gap * 0.22;
        transitions.push({
          a,
          b: Math.min(a + dur, aPoster - 20),
          to: focusCams[i]!,
        });
      }
    }
    transitions.push({ a: aPoster, b: aPoster + posterDur, to: posterCam });

    const order = plan.words
      .map((_, i) => i)
      .sort((a, b) => {
        const rank = (i: number) =>
          plan.words[i]!.role === 'hero'
            ? 4
            : plan.words[i]!.role === 'costar'
              ? 3
              : plan.words[i]!.role === 'second'
                ? 2
                : 1;
        return rank(a) - rank(b) || a - b;
      });

    const runtime: OrbLineRuntime = {
      key,
      plan,
      words,
      starts,
      focusCams,
      posterCam,
      transitions,
      order,
      exitStart,
      exitDur,
      hideAt,
    };
    state.runtime = runtime;
    return runtime;
  }

  function cameraCore(rt: OrbLineRuntime, timeMs: number): Camera {
    if (rt.words.length === 0) return rt.posterCam;
    let cam = rt.focusCams[0] ?? rt.posterCam;
    for (const tr of rt.transitions) {
      if (timeMs <= tr.a) return cam;
      if (timeMs < tr.b) {
        return lerpCamera(cam, tr.to, easeInOutCubic((timeMs - tr.a) / (tr.b - tr.a)));
      }
      cam = tr.to;
    }
    return cam;
  }

  function wordCameraAt(rt: OrbLineRuntime, timeMs: number, reduced: boolean): Camera {
    if (reduced) return rt.posterCam;
    const base = withDrift(cameraCore(rt, timeMs), timeMs);
    const raw = clamp((timeMs - rt.exitStart) / Math.max(1, rt.exitDur), 0, 1);
    if (raw <= 0) return base;
    const move = raw * raw;
    return {
      ...base,
      zoom: base.zoom * (1 + 0.26 * move),
      roll: base.roll + 0.04 * move,
    };
  }

  function baseGridCamera(timeMs: number, reduced: boolean): Camera {
    if (reduced) {
      return { yaw: -0.031, pitch: 0.03, roll: -0.022, zoom: 1, panX: 0, panY: 0 };
    }
    const t = timeMs / 1000;
    return {
      yaw: -0.031 + 0.03 * Math.sin(t * 0.33 + 0.2),
      pitch: 0.03 + 0.02 * Math.sin(t * 0.29 + 1.0),
      roll: -0.022 + 0.035 * Math.sin(t * 0.37 + 0.7),
      zoom: 1 + 0.06 * Math.sin(t * 0.5 + 0.4),
      panX: 26 * Math.sin(t * 0.31 + 0.3),
      panY: 20 * Math.cos(t * 0.27 + 0.8),
    };
  }

  function gridCameraAt(rt: OrbLineRuntime, timeMs: number, reduced: boolean): Camera {
    const base = baseGridCamera(timeMs, reduced);
    if (reduced) return base;
    const cam = wordCameraAt(rt, timeMs, false);
    const relZoom = cam.zoom / rt.posterCam.zoom;
    const relRoll = cam.roll - rt.posterCam.roll;
    return {
      yaw: base.yaw,
      pitch: base.pitch,
      roll: base.roll + relRoll * 0.85,
      zoom: base.zoom * (1 + (relZoom - 1) * 0.42),
      panX: base.panX + (cam.panX - rt.posterCam.panX) * 0.8,
      panY: base.panY + (cam.panY - rt.posterCam.panY) * 0.8,
    };
  }

  function drawGrid(
    ctx: CanvasRenderingContext2D,
    lens: Lens,
    cam: Camera,
    blurPx: number,
  ) {
    const proj = makeProjector(lens, cam);
    const path = new Path2D();
    const trace = (points: Float32Array, count: number, closed: boolean) => {
      let drawing = false;
      let first: [number, number] | null = null;
      for (let i = 0; i < count; i++) {
        const projected = projectPoint(
          proj,
          points[i * 3]!,
          points[i * 3 + 1]!,
          points[i * 3 + 2]!,
        );
        if (!projected) {
          drawing = false;
          continue;
        }
        if (!drawing) {
          path.moveTo(projected[0], projected[1]);
          drawing = true;
          if (i === 0) first = projected;
        } else {
          path.lineTo(projected[0], projected[1]);
        }
      }
      if (closed && drawing && first) path.lineTo(first[0], first[1]);
    };
    for (let m = 0; m < meridianCurves.length; m++) {
      trace(meridianCurves[m]!, MERIDIAN_SAMPLES, false);
    }
    for (let pi = 0; pi < parallelCurves.length; pi++) {
      trace(parallelCurves[pi]!, PARALLEL_SAMPLES, true);
    }

    const scale = lens.w / 1080;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (blurPx > 0.4) ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
    ctx.strokeStyle = 'rgba(118, 104, 160, 0.55)';
    ctx.lineWidth = 4.6 * scale;
    ctx.stroke(path);
    ctx.strokeStyle = 'rgb(104, 92, 150)';
    ctx.lineWidth = 1.75 * scale;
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

  function paintWord(
    ctx: CanvasRenderingContext2D,
    tex: OrbWordRuntime,
    x: number,
    y: number,
    rotation: number,
    scale: number,
    alpha: number,
  ) {
    if (alpha <= 0.003) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.scale(scale, scale);
    ctx.drawImage(tex.base, -tex.texW / 2, -tex.texH / 2);
    ctx.restore();
  }

  function draw(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    lines: LyricLine[],
    timeMs: number,
    seed: number,
    reduced: boolean,
    showLyrics = true,
  ): string {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    paintBackground(ctx, w, h);
    ctx.restore();

    const lens = makeLens(w, h);
    const frame = showLyrics && lines.length ? editorialFrame(lines, timeMs, seed) : null;

    if (!frame) {
      drawGrid(ctx, lens, baseGridCamera(timeMs, reduced), 0);
      state.runtime = null;
      return '';
    }

    const rt = ensureLine(frame, w, h, seed, lines);
    const n = rt.plan.words.length;
    const firstStart = rt.starts[0] ?? frame.line.startMs;

    if (n === 0 || timeMs < firstStart || timeMs >= rt.hideAt) {
      drawGrid(ctx, lens, baseGridCamera(timeMs, reduced), 0);
      return frame.line.text;
    }

    const cam = wordCameraAt(rt, timeMs, reduced);
    const prevCam = reduced ? cam : wordCameraAt(rt, timeMs - 33, false);
    const gridCam = gridCameraAt(rt, timeMs, reduced);
    let gridBlur = 0;
    if (!reduced) {
      const prevGrid = gridCameraAt(rt, timeMs - 33, false);
      const delta =
        Math.hypot(gridCam.panX - prevGrid.panX, gridCam.panY - prevGrid.panY) +
        Math.abs(gridCam.zoom - prevGrid.zoom) * 1400 +
        Math.abs(gridCam.roll - prevGrid.roll) * 900;
      gridBlur = clamp((delta - 8) * 0.055, 0, 11);
    }
    drawGrid(ctx, lens, gridCam, gridBlur);
    if (!showLyrics) return frame.line.text;

    const exitRaw = reduced ? 0 : clamp((timeMs - rt.exitStart) / Math.max(1, rt.exitDur), 0, 1);
    const exitFade = easeInOutCubic(clamp((exitRaw - 0.3) / 0.7, 0, 1));
    const exitMove = exitRaw * exitRaw;
    const pivotX = w / 2;
    const pivotY = h * 0.52;

    for (const idx of rt.order) {
      const tex = rt.words[idx];
      if (!tex) continue;
      const word = tex.plan;
      const start = rt.starts[word.index] ?? 0;
      if (start > timeMs) continue;
      const age = timeMs - start;
      const spawnNow = reduced ? 1 : 0.55 + 0.45 * easeOutCubic(clamp(age / 170, 0, 1));
      const spawnPrev = reduced ? 1 : 0.55 + 0.45 * easeOutCubic(clamp((age - 33) / 170, 0, 1));
      const dir = word.index % 2 === 0 ? 1 : -1;
      const enterE = reduced ? 0 : 1 - easeOutCubic(clamp(age / 190, 0, 1));
      const alphaIn = reduced ? 1 : clamp(age / 28, 0, 1);
      const alpha = alphaIn * (1 - exitFade);
      if (alpha <= 0.004) continue;
      const rotNow = word.rotation + enterE * 0.055 * dir + exitMove * 0.05 * dir;
      const rotPrev =
        word.rotation +
        (reduced ? 0 : 1 - easeOutCubic(clamp((age - 33) / 190, 0, 1))) * 0.055 * dir +
        (reduced
          ? 0
          : clamp((timeMs - 33 - rt.exitStart) / Math.max(1, rt.exitDur), 0, 1) ** 2) *
          0.05 *
          dir;
      const pos = projectWord(cam, pivotX, pivotY, word.x, word.y);
      const posPrev = projectWord(prevCam, pivotX, pivotY, word.x, word.y);
      const scale = (cam.zoom * spawnNow) / tex.texScale;
      const scalePrev = (prevCam.zoom * spawnPrev) / tex.texScale;

      if (!reduced) {
        const dx = pos[0] - posPrev[0];
        const dy = pos[1] - posPrev[1];
        const moving = Math.hypot(dx, dy) > 2 || Math.abs(scalePrev - scale) > tex.texScale * 0.02;
        if (moving && exitMove < 0.98) {
          const samples = 9;
          for (let k = samples; k >= 1; k--) {
            const f = k / samples;
            const trailAlpha = alpha * 0.26 * (1 - 0.55 * f);
            const s = scale + (scalePrev - scale) * f;
            paintWord(
              ctx,
              tex,
              pos[0] - dx * f,
              pos[1] - dy * f,
              rotNow + (rotPrev - rotNow) * f,
              s,
              trailAlpha,
            );
          }
        }
      }
      paintWord(ctx, tex, pos[0], pos[1], rotNow, scale, alpha);
    }

    return frame.line.text;
  }

  return { draw };
}

// Radians are convenient when reasoning about the grid tilt.
export const ORB_GRID_TUNING = {
  lonStep: LON_STEP,
  latStep: LAT_STEP,
  latMax: GRID_LAT_MAX,
  baseFocal: BASE_FOCAL,
  degrees: DEG,
} as const;
