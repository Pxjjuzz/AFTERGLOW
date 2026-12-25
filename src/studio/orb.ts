import { mulberry32 } from '@/features/constellation/layout';
import type { LyricLine } from '@/features/lyrics/lrcParser';
import { editorialFrame, lyricSeed } from './editorial';

export type OrbColorKind = 'maroon' | 'ink' | 'teal';
export type OrbCaseMode = 'lower' | 'upper' | 'title' | 'mixed';
export type OrbRole = 'hero' | 'costar' | 'second' | 'support';

export const ORB_FONT_STACK = '"SF Pro Display", "Inter", sans-serif';

// Glyph widths track the reference closely: an almost neutral horizontal
// scale with SF Pro Display at heavy weights.
const WORD_XSCALE = 0.95;

// Sampled from the reference frames: very dark burgundy, midnight ink with an
// indigo lean, and a saturated blue-green accent.
export const ORB_PALETTE: Record<OrbColorKind, readonly string[]> = {
  maroon: ['#320a0d', '#360b0e', '#2c080b', '#3a0c10'],
  ink: ['#0b0622', '#0a0816', '#08080f', '#12060f'],
  teal: ['#0d3f5c', '#0b3953', '#10466a', '#0a334b'],
};

const CONNECTOR =
  /^(a|an|the|and|or|but|if|then|to|of|in|on|with|without|at|as|is|not|that|this|than|for|from|by|up|down|so|no|dont|doesnt|didnt|isnt|arent|wasnt|werent|cant|couldnt|wont|wouldnt|shouldnt|aint|havent|hasnt|hadnt)$/i;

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
  // Alternate short upper/lower runs so mixed-case words read like
  // "CaRe", "BeCaME" or "ROaD" rather than random noise.
  for (let attempt = 0; attempt < 10; attempt++) {
    let upper = rng() < 0.82;
    let run = 1 + Math.floor(rng() * (upper ? 2 : 1));
    let upperCount = 0;
    let lowerCount = 0;
    const out = chars
      .map((char) => {
        if (!/\p{L}/u.test(char)) return char;
        const next = upper ? char.toUpperCase() : char.toLowerCase();
        if (upper) upperCount++;
        else lowerCount++;
        run--;
        if (run <= 0) {
          upper = !upper;
          run = 1 + Math.floor(rng() * 2);
        }
        return next;
      })
      .join('');
    if (upperCount > 0 && lowerCount > 0 && upperCount <= Math.ceil(letters * 0.6)) {
      return out;
    }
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

// Poster slots in normalized frame coordinates. Most words hang in a loose
// crown above the hero (top band, upper flanks, mid flanks); edge slots let a
// few bleed off the sides, and bottom slots are only used when a long line
// runs out of room.
const TOP_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [0.2, 0.11],
  [0.35, 0.085],
  [0.5, 0.1],
  [0.65, 0.085],
  [0.8, 0.11],
  [0.27, 0.165],
  [0.43, 0.175],
  [0.58, 0.175],
  [0.73, 0.165],
];
const FLANK_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [0.13, 0.25],
  [0.27, 0.27],
  [0.73, 0.27],
  [0.87, 0.25],
  [0.1, 0.36],
  [0.9, 0.36],
  [0.22, 0.37],
  [0.78, 0.37],
  [0.38, 0.33],
  [0.62, 0.34],
];
const EDGE_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [0.075, 0.24],
  [0.925, 0.25],
  [0.065, 0.4],
  [0.935, 0.41],
  [0.085, 0.55],
  [0.915, 0.56],
];
const BOTTOM_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [0.2, 0.84],
  [0.42, 0.9],
  [0.68, 0.9],
  [0.82, 0.8],
  [0.26, 0.72],
  [0.74, 0.72],
  [0.1, 0.92],
  [0.9, 0.92],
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

// Supporting words may hang well past the frame edges (that bleed is part of
// the composition), but enough of the word has to remain on screen to read.
function fitsPoster(box: Box, w: number, h: number, edge: boolean) {
  const visW = Math.min(w, box.x + box.hw) - Math.max(0, box.x - box.hw);
  const visH = Math.min(h, box.y + box.hh) - Math.max(0, box.y - box.hh);
  if (visW <= w * 0.04 || visH <= h * 0.02) return false;
  const needW = box.hw * 2 * (edge ? 0.55 : 0.97);
  const needH = box.hh * 2 * (edge ? 0.8 : 1);
  if (visW < needW || visH < needH) return false;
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
    let caseMode: OrbCaseMode;
    if (isPronounI(text)) caseMode = 'upper';
    else if (role === 'hero') {
      caseMode = pick < 0.54 ? 'mixed' : pick < 0.78 ? 'upper' : pick < 0.94 ? 'title' : 'lower';
    } else if (connector) {
      caseMode = pick < 0.72 ? 'lower' : pick < 0.9 ? 'title' : pick < 0.97 ? 'upper' : 'mixed';
    } else {
      caseMode = pick < 0.3 ? 'title' : pick < 0.52 ? 'upper' : pick < 0.86 ? 'mixed' : 'lower';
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
  // short function words lean teal (about two in five); longer content words
  // are burgundy a bit over a third of the time and ink otherwise.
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
    const short = connector || clean.length <= 2;
    const roll = rng();
    if (short) {
      entry.colorKind = roll < 0.28 ? 'teal' : roll < 0.92 ? 'ink' : 'maroon';
    } else {
      const maroonChance = entry.role === 'costar' ? 0.46 : 0.36;
      entry.colorKind =
        roll < maroonChance ? 'maroon' : roll < maroonChance + 0.02 ? 'teal' : 'ink';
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
      else if (heroModeRoll < 0.14) {
        targetW = (0.62 + rng() * 0.12) * w;
      } else {
        targetW = clamp(0.83 + (rng() - 0.5) * 0.12, 0.66, 0.94) * w;
      }
      fs = clamp((targetW * 100) / w100, unit * 0.21, unit * 0.56);
    } else if (entry.role === 'costar') {
      fs = unit * (rng() < 0.24 ? 0.29 + rng() * 0.07 : 0.16 + rng() * 0.12);
    } else if (entry.role === 'second') {
      fs = unit * (0.14 + rng() * 0.11);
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
      const maxW = (entry.role === 'costar' ? 0.4 : 0.32) * w;
      fs = Math.min(fs, (maxW * 100) / w100);
    }
    entry.fontSize = Math.max(minFs * 0.9, fs);
    entry.width = (w100 * entry.fontSize) / 100;
    entry.height = entry.fontSize * (hasDescender(entry.display) ? 0.86 : 0.74);
    const heroRoll = rng();
    entry.rotation =
      entry.role === 'hero'
        ? heroRoll < 0.18
          ? (rng() < 0.5 ? -1 : 1) * (0.06 + rng() * 0.07)
          : (rng() - 0.5) * 0.07
        : 0;
  }

  const placed: Box[] = [];
  const hero = entries[heroIndex]!;
  if (hero) {
    hero.x = w * (0.5 + (rng() - 0.5) * 0.045);
    const heroHigh = n >= 4 && rng() < 0.18;
    hero.y =
      h *
      (n === 1
        ? 0.505
        : 0.512 + (heroHigh ? -0.055 : 0) + (rng() - 0.5) * 0.03);
    const box = rotatedBox(hero.x, hero.y, hero.width, hero.height, hero.rotation);
    const minX = box.hw - w * 0.025;
    const maxX = w - box.hw + w * 0.025;
    if (minX <= maxX) hero.x = clamp(hero.x, minX, maxX);
    placed.push(rotatedBox(hero.x, hero.y, hero.width, hero.height, hero.rotation));
  }

  const others = entries
    .filter((entry) => entry.role !== 'hero')
    .sort((a, b) => {
      const rank = (role: OrbRole) => (role === 'costar' ? 3 : role === 'second' ? 2 : 1);
      return rank(b.role) - rank(a.role) || b.fontSize - a.fontSize || a.index - b.index;
    });

  const heroBox = placed[0] ?? null;
  const placeWord = (entry: OrbWordPlan, relax = 0): boolean => {
    const pool =
      entry.role === 'costar' || entry.role === 'second'
        ? [
            ...shuffled(FLANK_SLOTS, rng),
            ...shuffled(TOP_SLOTS, rng),
            ...shuffled(EDGE_SLOTS, rng),
            ...shuffled(BOTTOM_SLOTS, rng),
          ]
        : [
            ...shuffled(TOP_SLOTS, rng),
            ...shuffled(FLANK_SLOTS, rng),
            ...shuffled(BOTTOM_SLOTS, rng),
            ...shuffled(EDGE_SLOTS, rng),
          ];
    const gap = unit * 0.006;
    let fallback: Box | null = null;
    let fallbackX = 0;
    let fallbackY = 0;
    let fallbackRot = 0;
    let fallbackOverlap = Infinity;
    const baseTilt = entry.role === 'support' ? 0.105 : 0.125;
    for (const [sx, sy] of pool) {
      const x = sx * w + (rng() - 0.5) * w * 0.035;
      const y = sy * h + (rng() - 0.5) * h * 0.02;
      const side = sx < 0.5 ? -1 : 1;
      // Words near the middle stay nearly level; flank words fan outward.
      const pull = clamp(1 - Math.abs(sx - 0.5) * 1.8, 0.12, 1);
      const mag = baseTilt * pull * (0.7 + rng() * 0.8) * (rng() < 0.9 ? 1 : -0.5);
      const rot = side * mag;
      const box = rotatedBox(x, y, entry.width, entry.height, rot);
      const edge = sx < 0.08 || sx > 0.92 || sy < 0.07 || sy > 0.945;
      if (!fitsPoster(box, w, h, edge)) continue;
      if (heroBox && overlaps(box, heroBox, gap * 2)) continue;
      const overlap = placed.reduce(
        (sum, other) => sum + (overlaps(box, other, gap) ? 1 : 0),
        0,
      );
      if (overlap === 0 || (edge && overlap <= 1)) {
        entry.x = x;
        entry.y = y;
        entry.rotation = rot;
        placed.push(box);
        return true;
      }
      if (overlap < fallbackOverlap) {
        fallbackOverlap = overlap;
        fallback = box;
        fallbackX = x;
        fallbackY = y;
        fallbackRot = rot;
      }
    }
    if (relax < 1 && entry.fontSize > minFs * 1.12) {
      entry.fontSize *= 0.84;
      entry.width *= 0.84;
      entry.height *= 0.84;
      return placeWord(entry, relax + 1);
    }
    if (fallback) {
      entry.x = fallbackX;
      entry.y = fallbackY;
      entry.rotation = fallbackRot;
      placed.push(fallback);
    }
    return false;
  };
  // Posters stay airy: at most four supporting words share the frame with the
  // hero. Any extra words are parked just outside the poster frame so they
  // still exist for the close-up hops without crowding the wide shot.
  const POSTER_SUPPORT_LIMIT = 4;
  others.forEach((entry, rank) => {
    if (rank < POSTER_SUPPORT_LIMIT) {
      placeWord(entry);
      return;
    }
    const slot = (rank - POSTER_SUPPORT_LIMIT) % 4;
    const park: ReadonlyArray<readonly [number, number]> = [
      [1.24, 0.26],
      [-0.24, 0.34],
      [0.5, 1.21],
      [0.5, -0.17],
    ];
    const [px, py] = park[slot]!;
    entry.x = px * w;
    entry.y = py * h;
    entry.rotation = 0.22;
  });

  const focusRolls = entries.map(
    () => (rng() < 0.5 ? -1 : 1) * (0.02 + rng() * 0.075),
  );
  const focusJitterX = entries.map(() => (rng() - 0.5) * 2);
  const focusJitterY = entries.map(() => (rng() - 0.5) * 2);
  const heroWidthFrac = hero ? hero.width / w : 0.7;
  const focusWidth = entries.map((entry) =>
    entry.role === 'hero'
      ? clamp(heroWidthFrac * (0.88 + rng() * 0.2), 0.52, 0.92)
      : 0.48 + rng() * 0.4,
  );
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

const TAU = Math.PI * 2;
const LON_STEP = 0.062;
const LAT_STEP = 0.062;
const GRID_LAT_MAX = 1.48;
// The wireframe reads as a close-up sphere: angular grid directions are bent
// through a barrel map whose screen radius saturates at GLOBE_LIMIT times the
// half-diagonal. Lines compress hard toward the frame edges (as on a globe)
// while the mapped surface still covers the whole frame at any zoom.
const GLOBE_LIMIT = 1.2;
// On-screen cell width at zoom 1, as a fraction of frame width (1080p: 106px).
const BASE_CELL_FRAC = 0.098;

// Global grid zoom over the piece's timeline, in seconds. Zoom 1 puts grid
// cells at roughly 95px on a 1080px-wide frame; panels zoom in for posters and
// push/pull through close-ups.
const GRID_ZOOM_KEYS: ReadonlyArray<readonly [number, number]> = [
  [0.0, 2.85],
  [0.25, 2.8],
  [0.9, 2.5],
  [1.0, 2.4],
  [1.3, 2.2],
  [1.75, 2.1],
  [2.2, 1.8],
  [2.9, 1.15],
  [3.4, 1.0],
  [3.95, 1.0],
  [4.25, 1.25],
  [4.6, 1.35],
  [4.95, 1.9],
  [5.15, 1.85],
  [5.4, 1.45],
  [5.75, 1.35],
  [6.4, 1.15],
  [7.1, 1.05],
  [7.6, 1.05],
  [8.0, 1.15],
  [8.25, 1.35],
  [8.6, 1.5],
  [8.9, 1.65],
  [9.25, 1.6],
  [9.7, 1.6],
  [10.1, 1.9],
  [10.25, 2.2],
  [10.5, 2.5],
  [10.75, 2.9],
  [10.95, 2.5],
  [11.1, 2.35],
  [11.35, 2.3],
  [11.6, 2.3],
  [12.5, 2.3],
];

function gridZoomAt(timeMs: number) {
  const t = timeMs / 1000;
  const keys = GRID_ZOOM_KEYS;
  if (t <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const prev = keys[i - 1]!;
    const next = keys[i]!;
    if (t <= next[0]) {
      const raw = (t - prev[0]) / Math.max(1e-4, next[0] - prev[0]);
      const s = raw * raw * (3 - 2 * raw);
      return prev[1] + (next[1] - prev[1]) * s;
    }
  }
  return keys[keys.length - 1]![1];
}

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
  radius: number;
  limit: number;
  baseCell: number;
}

function makeLens(w: number, h: number): Lens {
  const radius = Math.hypot(w / 2, h / 2);
  return {
    w,
    h,
    cx: w / 2,
    gy: h * 0.5,
    radius,
    limit: radius * GLOBE_LIMIT,
    baseCell: w * BASE_CELL_FRAC,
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
  limit: number;
  lambda: number;
}

const MAX_VIEW_ANGLE = 1.48;

function makeProjector(lens: Lens, cam: Camera): Projector {
  const zoom = Math.max(0.01, cam.zoom);
  return {
    cy: Math.cos(cam.yaw),
    sy: Math.sin(cam.yaw),
    cp: Math.cos(cam.pitch),
    sp: Math.sin(cam.pitch),
    cr: Math.cos(cam.roll),
    sr: Math.sin(cam.roll),
    cx: lens.cx + cam.panX,
    gy: lens.gy + cam.panY,
    limit: lens.limit,
    lambda: (lens.limit * LON_STEP) / (lens.baseCell * zoom),
  };
}

function projectPoint(p: Projector, x: number, y: number, z: number): [number, number] | null {
  const x1 = x * p.cy - z * p.sy;
  const z1 = x * p.sy + z * p.cy;
  const y2 = y * p.cp - z1 * p.sp;
  const z2 = y * p.sp + z1 * p.cp;
  const theta = Math.acos(clamp(z2, -1, 1));
  if (theta > MAX_VIEW_ANGLE) return null;
  const x3 = x1 * p.cr - y2 * p.sr;
  const y3 = x1 * p.sr + y2 * p.cr;
  const sin = Math.hypot(x3, y3);
  const r = p.limit * (1 - Math.exp(-theta / p.lambda));
  const k = sin > 1e-6 ? r / sin : 0;
  return [p.cx + x3 * k, p.gy - y3 * k];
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
  arrivals: number[];
  spawns: number[];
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
for (let k = -50; k <= 50; k++) gridMeridians.push(k * LON_STEP);
const gridParallels: number[] = [];
for (let k = -23; k <= 23; k++) gridParallels.push(k * LAT_STEP);

const MERIDIAN_SAMPLES = 81;
const PARALLEL_SAMPLES = 161;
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
    const maxZoom = clamp(focusZooms[word.index] ?? 1.5, 1.05, 5.8) * 1.05;
    const texScale = clamp(maxZoom, 2.1, 5.6);
    const fontPx = clamp(word.fontSize * texScale, 24, 920);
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

    // Word timing: explicit stamps are honoured; otherwise each word gets a
    // roughly quarter-second beat, stretched slightly for longer lines and
    // compressed when the line has many words or little room.
    const explicit = frame.line.wordTimings.some(
      (timing) => typeof timing?.startMs === 'number',
    );
    let arrivals = frame.starts.slice();
    if (!explicit && n > 1) {
      const interval = nextStart != null ? nextStart - lineStart : 2300;
      // Cadence follows the line's density: about four fifths of an even
      // split, with the final (usually emphasized) word given extra room.
      const cadence = clamp((interval * 0.82) / n, 160, 360);
      const tail = n >= 6 ? 1.25 : 1.15;
      const first = clamp(cadence * 0.18, 38, 70);
      arrivals = [lineStart + first];
      for (let i = 1; i < n; i++) {
        const gap = i === n - 1 ? cadence * tail : cadence;
        arrivals.push(arrivals[i - 1]! + gap);
      }
      if (nextStart != null) {
        const latest = nextStart - 200;
        const last = arrivals[arrivals.length - 1]!;
        if (last > latest) {
          const k = (latest - lineStart - first) / Math.max(1, last - lineStart - first);
          arrivals = arrivals.map((ms) => lineStart + first + (ms - lineStart - first) * k);
        }
      }
    }
    if (n === 1) {
      arrivals[0] = lineStart;
    } else if (n > 1) {
      arrivals[0] = clamp(arrivals[0] ?? lineStart, lineStart, lineStart + 160);
    }
    // A word fades in shortly after the camera starts travelling toward it so
    // it is already visible through the hop and crisp when it arrives.
    const spawns = plan.words.map((_, i) => {
      if (i === 0) return lineStart - 220;
      const arrival = arrivals[i] ?? lineStart;
      const gap = Math.max(80, arrival - (arrivals[i - 1] ?? lineStart));
      return arrival - gap * 0.68;
    });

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

    // Per-word focus cameras: zoom so the word lands large the way the
    // reference close-ups do, and pan its centre near the middle of the screen.
    const focusZooms: number[] = [];
    const focusCams: Camera[] = plan.words.map((word, i) => {
      const clean = cleanWord(word.text);
      const w100 =
        Math.max(1, measure(word.display, word.weight)) * WORD_XSCALE;
      const heightLimit =
        unit *
        (clean.length <= 1
          ? 0.5
          : clean.length <= 2
            ? 0.46
            : clean.length <= 4
              ? 0.42
              : clean.length <= 6
                ? 0.38
                : 0.36);
      const widthLimit = ((plan.focusWidth[i] ?? 0.74) * w * 100) / w100;
      const focusFs = Math.min(widthLimit, heightLimit);
      const zoom = clamp(focusFs / Math.max(1, word.fontSize), 1, 5.6);
      focusZooms[i] = zoom;
      const roll = plan.focusRolls[i] ?? 0;
      const tx = w * (0.5 + (plan.focusJitterX[i] ?? 0) * 0.085);
      const ty = h * (0.52 + (plan.focusJitterY[i] ?? 0) * 0.045);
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
    const lastArrival = n > 0 ? (arrivals[last] ?? lineStart) : lineStart;
    const naturalEnd = nextStart != null ? nextStart - 80 : lastArrival + 2300;
    const gapAvail = Math.max(40, naturalEnd - lastArrival);

    // Poster hold: swing the camera back to the full composition shortly
    // after the hero lands, hold it, then fade the line out.
    let aPoster: number;
    let posterDur: number;
    let exitDur: number;
    let hideAt = naturalEnd;
    if (nextStart == null) {
      // Final line: rest on the poster, then clear gently.
      aPoster = lastArrival + clamp(gapAvail * 0.14, 70, 140);
      posterDur = clamp(gapAvail * 0.2, 170, 260);
      hideAt = aPoster + posterDur + clamp(gapAvail * 0.48, 520, 900);
      exitDur = clamp(gapAvail * 0.15, 80, 150);
    } else if (gapAvail < 260) {
      // Tight line: no room to pull back to the poster; fade straight out.
      aPoster = naturalEnd + 80;
      posterDur = 10;
      exitDur = clamp(gapAvail * 0.7, 50, 120);
    } else {
      aPoster = lastArrival + clamp(gapAvail * 0.14, 55, 120);
      posterDur = clamp(gapAvail * 0.3, 130, 260);
      exitDur = clamp(gapAvail * 0.2, 80, 170);
      const latestPoster = hideAt - exitDur - 30;
      if (aPoster + posterDur > latestPoster) {
        posterDur = Math.max(60, latestPoster - aPoster);
      }
    }
    const posterEnd = aPoster + posterDur;
    const exitStart = hideAt - exitDur;

    const transitions: OrbTransition[] = [];
    if (n > 1) {
      for (let i = 1; i < n; i++) {
        const arrival = arrivals[i] ?? 0;
        const gap = Math.max(80, arrival - (arrivals[i - 1] ?? arrival));
        // Camera is already travelling toward the next word before it appears
        // and settles exactly as the word lands.
        const a = arrival - gap * 0.9;
        transitions.push({
          a,
          // The camera settles just before the word's arrival beat so the
          // incoming word is crisp while the departing one is still ghosting.
          b: Math.min(arrival - gap * 0.14, aPoster - 10),
          to: focusCams[i]!,
        });
      }
    }
    transitions.push({ a: aPoster, b: Math.max(aPoster + 1, posterEnd), to: posterCam });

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
      arrivals,
      spawns,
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
      zoom: base.zoom * (1 + 0.34 * move),
      roll: base.roll + 0.05 * move,
    };
  }

  function baseGridCamera(timeMs: number, reduced: boolean): Camera {
    const zoom = gridZoomAt(timeMs);
    if (reduced) {
      return { yaw: 0.05, pitch: 0.1, roll: 0.02, zoom, panX: 0, panY: 0 };
    }
    const t = timeMs / 1000;
    return {
      yaw: 0.2 * Math.sin(t * 0.13 + 0.5) + 0.03 * Math.sin(t * 0.31 + 1.7),
      pitch: 0.11 + 0.045 * Math.sin(t * 0.19 + 1.0),
      roll: 0.085 * Math.sin(t * 0.17 + 0.4),
      zoom,
      panX: 14 * Math.sin(t * 0.19 + 0.2),
      panY: 10 * Math.cos(t * 0.16 + 0.7),
    };
  }

  function gridCameraAt(rt: OrbLineRuntime, timeMs: number, reduced: boolean): Camera {
    const base = baseGridCamera(timeMs, reduced);
    if (reduced) return base;
    const cam = wordCameraAt(rt, timeMs, false);
    const relZoom = clamp(cam.zoom / rt.posterCam.zoom, 0.7, 4.2);
    const raw = clamp((timeMs - rt.exitStart) / Math.max(1, rt.exitDur), 0, 1);
    const exitKick = 1 + 0.1 * raw * raw;
    return {
      yaw: base.yaw,
      pitch: base.pitch,
      roll: base.roll + (cam.roll - rt.posterCam.roll) * 0.25,
      zoom: base.zoom * (0.88 + 0.12 * relZoom) * exitKick,
      panX: base.panX + clamp(cam.panX - rt.posterCam.panX, -260, 260) * 0.26,
      panY: base.panY + clamp(cam.panY - rt.posterCam.panY, -220, 220) * 0.24,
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
      const lon = gridMeridians[m]!;
      if (Math.abs(Math.atan2(Math.sin(lon - cam.yaw), Math.cos(lon - cam.yaw))) > 1.58) {
        continue;
      }
      trace(meridianCurves[m]!, MERIDIAN_SAMPLES, false);
    }
    for (let pi = 0; pi < parallelCurves.length; pi++) {
      const lat = gridParallels[pi]!;
      if (Math.abs(lat - cam.pitch) > 1.72) continue;
      trace(parallelCurves[pi]!, PARALLEL_SAMPLES, true);
    }

    const scale = lens.w / 1080;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Soft violet halo plus a fine slate-indigo core; multiply keeps the
    // wireframe tinted by the lavender glow instead of painted over it.
    ctx.filter = `blur(${(2.4 * scale + blurPx * 0.5).toFixed(2)}px)`;
    ctx.strokeStyle = 'rgba(128, 118, 180, 0.18)';
    ctx.lineWidth = 5.6 * scale;
    ctx.stroke(path);
    ctx.filter = `blur(${(0.35 * scale + blurPx * 0.65).toFixed(2)}px)`;
    ctx.strokeStyle = 'rgba(112, 104, 164, 0.44)';
    ctx.lineWidth = 2.15 * scale;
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
    blurPx = 0,
  ) {
    if (alpha <= 0.003) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.scale(scale, scale);
    if (blurPx > 0.35) ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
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
    const firstVisible = rt.spawns[0] ?? frame.line.startMs;

    if (n === 0 || timeMs < firstVisible || timeMs >= rt.hideAt) {
      drawGrid(ctx, lens, baseGridCamera(timeMs, reduced), 0);
      return frame.line.text;
    }

    const cam = wordCameraAt(rt, timeMs, reduced);
    const BLUR_MS = 30;
    const TRAIL_MS = 50;
    const prevCam = reduced ? cam : wordCameraAt(rt, timeMs - BLUR_MS, false);
    const trailCam = reduced ? cam : wordCameraAt(rt, timeMs - TRAIL_MS, false);
    const gridCam = gridCameraAt(rt, timeMs, reduced);
    const camSpeed = (a: Camera, b: Camera) =>
      Math.hypot(a.panX - b.panX, a.panY - b.panY) +
      Math.abs(Math.log(Math.max(0.01, a.zoom) / Math.max(0.01, b.zoom))) * 760 +
      Math.abs(a.roll - b.roll) * 520;
    let gridBlur = 0;
    let motionBlur = 0;
    let trailStrength = 0;
    if (!reduced) {
      const prevGrid = gridCameraAt(rt, timeMs - BLUR_MS, false);
      gridBlur = clamp((camSpeed(gridCam, prevGrid) - 16) * 0.04, 0, 7);
      motionBlur = clamp((camSpeed(cam, prevCam) - 20) * 0.03, 0, 7.5);
      trailStrength = clamp((camSpeed(cam, trailCam) - 24) / 210, 0, 1);
    }
    drawGrid(ctx, lens, gridCam, gridBlur);
    if (!showLyrics) return frame.line.text;

    const exitRaw = reduced ? 0 : clamp((timeMs - rt.exitStart) / Math.max(1, rt.exitDur), 0, 1);
    const exitFade = easeInOutCubic(clamp((exitRaw - 0.35) / 0.65, 0, 1));
    const exitMove = exitRaw * exitRaw;
    const pivotX = w / 2;
    const pivotY = h * 0.52;
    const exitRotRaw = (ms: number) =>
      clamp((ms - rt.exitStart) / Math.max(1, rt.exitDur), 0, 1) ** 2;

    for (const idx of rt.order) {
      const tex = rt.words[idx];
      if (!tex) continue;
      const word = tex.plan;
      const spawn = rt.spawns[word.index] ?? 0;
      if (timeMs < spawn) continue;
      const age = timeMs - spawn;
      const spawnAt = (ms: number) =>
        reduced ? 1 : 0.9 + 0.1 * easeOutCubic(clamp(ms / 150, 0, 1));
      const rotAt = (ms: number, dir: number) =>
        word.rotation +
        (reduced ? 0 : (1 - easeOutCubic(clamp(ms / 170, 0, 1))) * 0.035 * dir) +
        exitRotRaw(ms + spawn) * 0.055 * dir;
      const dir = word.index % 2 === 0 ? 1 : -1;
      const rotNow = rotAt(age, dir);
      const alphaIn = reduced ? 1 : clamp(age / 55, 0, 1);
      const alpha = alphaIn * (1 - exitFade);
      if (alpha <= 0.004) continue;

      const pos = projectWord(cam, pivotX, pivotY, word.x, word.y);
      const scale = (cam.zoom * spawnAt(age)) / tex.texScale;

      // Saturated ghost copies smeared back along the camera path. Sampling
      // the real camera at several past instants gives a curved, continuous
      // tail; a light blur melts the copies into a single motion streak.
      if (!reduced && trailStrength > 0.03 && exitMove < 0.98) {
        const samples = 4;
        const dt = 7;
        for (let k = samples; k >= 1; k--) {
          const gAge = age - k * dt;
          if (gAge <= 0) continue;
          const gcam = wordCameraAt(rt, timeMs - k * dt, false);
          const gpos = projectWord(gcam, pivotX, pivotY, word.x, word.y);
          const gscale = (gcam.zoom * spawnAt(gAge)) / tex.texScale;
          const f = k / samples;
          const gAlpha =
            alpha * trailStrength * clamp(gAge / 45, 0, 1) * (0.24 - 0.13 * f);
          if (tex.texW * gscale < 48) continue;
          paintWord(ctx, tex, gpos[0], gpos[1], rotAt(gAge, dir), gscale, gAlpha, 0.4);
        }
      }
      paintWord(ctx, tex, pos[0], pos[1], rotNow, scale, alpha, motionBlur);
    }

    return frame.line.text;
  }

  return { draw };
}

// Grid shape constants exposed for tests and tuning.
export const ORB_GRID_TUNING = {
  lonStep: LON_STEP,
  latStep: LAT_STEP,
  latMax: GRID_LAT_MAX,
  globeLimit: GLOBE_LIMIT,
  baseCellFrac: BASE_CELL_FRAC,
} as const;
