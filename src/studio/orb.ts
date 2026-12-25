import { mulberry32 } from '@/features/constellation/layout';
import type { LyricLine } from '@/features/lyrics/lrcParser';
import { editorialFrame, lyricSeed } from './editorial';

export type OrbColorKind = 'maroon' | 'ink' | 'teal';
export type OrbCaseMode = 'lower' | 'upper' | 'title' | 'mixed';
export type OrbRole = 'hero' | 'costar' | 'second' | 'support';

export const ORB_FONT_STACK = '"SF Pro Display", "Inter", sans-serif';

// Glyph widths track the reference closely: a slightly condensed heavy face
// gives the tall, tight letterforms seen in the reference frames.
const WORD_XSCALE = 0.9;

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

// Poster slots in normalized frame coordinates. Supporting words gather in a
// loose crown in the upper half around the hero (top band, upper shoulders,
// side slots that let a few words bleed off the edges); the lower half of the
// frame stays quiet, as in the reference posters.
const TOP_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [0.14, 0.09],
  [0.28, 0.075],
  [0.42, 0.095],
  [0.56, 0.075],
  [0.7, 0.09],
  [0.84, 0.11],
  [0.2, 0.17],
  [0.34, 0.155],
  [0.48, 0.175],
  [0.62, 0.16],
  [0.76, 0.175],
];
const FLANK_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [0.08, 0.25],
  [0.18, 0.27],
  [0.29, 0.3],
  [0.71, 0.29],
  [0.82, 0.26],
  [0.92, 0.24],
  [0.07, 0.36],
  [0.16, 0.39],
  [0.84, 0.38],
  [0.94, 0.35],
];
const EDGE_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [0.04, 0.14],
  [0.96, 0.16],
  [0.03, 0.31],
  [0.97, 0.32],
  [0.05, 0.42],
  [0.95, 0.42],
];
const BOTTOM_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [0.18, 0.82],
  [0.82, 0.82],
  [0.32, 0.93],
  [0.68, 0.93],
  [0.1, 0.93],
  [0.9, 0.93],
];
// Larger co-stars anchor the left side beside the hero's shoulder (their tops
// often bleed past the left edge); the second word can sit either shoulder.
const COSTAR_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [0.2, 0.14],
  [0.14, 0.23],
  [0.11, 0.32],
  [0.18, 0.39],
  [0.27, 0.29],
  [0.07, 0.3],
  [0.25, 0.35],
  [0.31, 0.17],
  [0.04, 0.34],
  [0.36, 0.3],
];
const SECOND_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [0.2, 0.2],
  [0.34, 0.14],
  [0.66, 0.14],
  [0.8, 0.2],
  [0.24, 0.31],
  [0.78, 0.31],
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

  const others = entries
    .filter((entry) => entry.role !== 'hero')
    .sort((a, b) => {
      const rank = (role: OrbRole) => (role === 'costar' ? 4 : role === 'second' ? 3 : 1);
      const roleDelta = rank(b.role) - rank(a.role);
      if (roleDelta !== 0) return roleDelta;
      const duplicate = (entry: OrbWordPlan) =>
        inputWords.some(
          (other, j) =>
            j < entry.index &&
            cleanWord(other).toLowerCase() === cleanWord(entry.text).toLowerCase(),
        );
      if (a.role === 'support' && b.role === 'support') {
        // Keep short, load-bearing words (the pronoun I, non-repeated
        // connectors, then two-letter content words) on the poster and park
        // the longest supporting words first.
        const key = (entry: OrbWordPlan): [number, number] => {
          const clean = cleanWord(entry.text);
          const kind = isPronounI(entry.text)
            ? 0
            : isConnector(entry.text)
              ? duplicate(entry)
                ? 3
                : 1
              : clean.length <= 2
                ? 2
                : 4;
          return [kind, clean.length];
        };
        const ka = key(a);
        const kb = key(b);
        return ka[0] - kb[0] || ka[1] - kb[1] || a.index - b.index;
      }
      return b.fontSize - a.fontSize || a.index - b.index;
    });

  const heroBox = placed[0] ?? null;
  // Only one supporting word at a time bleeds past a side edge; the rest stay
  // on the poster face.
  let edgePlaced = false;
  const placeWord = (entry: OrbWordPlan, relax = 0): boolean => {
    const isLead = entry.role === 'costar' || entry.role === 'second';
    const canBleed = isLead || entry.fontSize >= unit * 0.15;
    const pool =
      entry.role === 'costar'
        ? [
            ...shuffled(COSTAR_SLOTS, rng),
            ...shuffled(TOP_SLOTS, rng),
            ...shuffled(FLANK_SLOTS, rng),
          ]
        : entry.role === 'second'
          ? [
              ...shuffled(SECOND_SLOTS, rng),
              ...shuffled(TOP_SLOTS, rng),
              ...shuffled(FLANK_SLOTS, rng),
            ]
          : [
              ...shuffled(TOP_SLOTS, rng),
              ...(canBleed && !edgePlaced ? shuffled(EDGE_SLOTS, rng) : []),
              ...shuffled(FLANK_SLOTS, rng),
              ...shuffled(BOTTOM_SLOTS, rng),
            ];
    const gap = unit * 0.006;
    let best: Box | null = null;
    let bestX = 0;
    let bestY = 0;
    let bestRot = 0;
    let bestScore = -Infinity;
    let fallback: Box | null = null;
    let fallbackX = 0;
    let fallbackY = 0;
    let fallbackRot = 0;
    let fallbackOverlap = Infinity;
    const baseTilt = entry.role === 'support' ? 0.155 : 0.18;
    for (let slotIndex = 0; slotIndex < pool.length; slotIndex++) {
      const [sx, sy] = pool[slotIndex]!;
      const x = sx * w + (rng() - 0.5) * w * 0.03;
      const y = sy * h + (rng() - 0.5) * h * 0.018;
      const side = sx < 0.5 ? -1 : 1;
      // Words near the middle stay nearly level; flank words fan outward.
      const pull = clamp(1 - Math.abs(sx - 0.5) * 1.15, 0.5, 1);
      const mag = baseTilt * pull * (0.7 + rng() * 0.8) * (rng() < 0.9 ? 1 : -0.5);
      const rot = side * mag;
      const box = rotatedBox(x, y, entry.width, entry.height, rot);
      const edge = sx < 0.085 || sx > 0.915 || sy < 0.065 || sy > 0.945;
      if (edge && edgePlaced) continue;
      if (!fitsPoster(box, w, h, edge)) continue;
      if (heroBox && overlaps(box, heroBox, gap * 2)) continue;
      const overlap = placed.reduce(
        (sum, other) => sum + (overlaps(box, other, gap) ? 1 : 0),
        0,
      );
      if (overlap === 0 || (edge && overlap <= 1)) {
        // Spread words across the crown instead of stacking them in a corner;
        // bottom slots are a last resort.
        let clearance = 0.6;
        for (const other of placed) {
          const dx = (x - other.x) / w;
          const dy = ((y - other.y) / h) * 1.35;
          clearance = Math.min(clearance, Math.hypot(dx, dy));
        }
        const score = isLead
          ? clearance * 0.3 - overlap * 0.25 - slotIndex * 0.04 - (sy > 0.6 ? 0.6 : 0)
          : clearance - overlap * 0.25 - slotIndex * 0.002 - (sy > 0.6 ? 0.6 : 0);
        if (score > bestScore) {
          bestScore = score;
          best = box;
          bestX = x;
          bestY = y;
          bestRot = rot;
        }
        continue;
      }
      if (overlap < fallbackOverlap) {
        fallbackOverlap = overlap;
        fallback = box;
        fallbackX = x;
        fallbackY = y;
        fallbackRot = rot;
      }
    }
    if (best) {
      entry.x = bestX;
      entry.y = bestY;
      entry.rotation = bestRot;
      placed.push(best);
      if (best.x - best.hw < 0 || best.x + best.hw > w || best.y - best.hh < 0) {
        edgePlaced = true;
      }
      return true;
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
      if (
        fallback.x - fallback.hw < 0 ||
        fallback.x + fallback.hw > w ||
        fallback.y - fallback.hh < 0
      ) {
        edgePlaced = true;
      }
    }
    return false;
  };
  // Posters stay airy: at most five supporting words share the frame with the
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
  const focusWidth = entries.map((entry) => {
    const letters = cleanWord(entry.text).length;
    if (entry.role === 'hero') {
      return clamp(heroWidthFrac * (0.94 + rng() * 0.12), 0.56, 0.95);
    }
    return letters <= 2 ? 0.4 + rng() * 0.2 : 0.62 + rng() * 0.22;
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

const TAU = Math.PI * 2;
const LON_STEP = 0.062;
const LAT_STEP = 0.062;
const GRID_LAT_MAX = 1.48;
// The wireframe reads as a close-up sphere: angular grid directions are bent
// through a barrel map whose screen radius saturates at GLOBE_LIMIT times the
// half-diagonal. Lines compress hard toward the frame edges (as on a globe)
// while the mapped surface still covers the whole frame at any zoom.
// The wireframe is a huge, nearly flat sphere: the radial barrel saturates only
// far past the frame corners so grid lines bow just slightly and text printed
// on the surface curves by the same small amount.
const GLOBE_LIMIT = 4.5;
const GLOBE_CURVE = GLOBE_LIMIT;
// On-screen cell width at zoom 1, as a fraction of frame width (1080p: 121px).
const BASE_CELL_FRAC = 0.112;

// Global grid zoom over the piece's timeline, in seconds. The wireframe pumps
// in for close-ups (large cells under the words) and pulls back for posters.
const GRID_ZOOM_KEYS: ReadonlyArray<readonly [number, number]> = [
  [0.0, 2.5],
  [0.25, 2.5],
  [0.5, 2.6],
  [0.75, 2.65],
  [1.0, 2.9],
  [1.25, 2.8],
  [1.5, 2.7],
  [1.65, 2.0],
  [1.8, 1.3],
  [2.2, 1.25],
  [2.9, 1.3],
  [3.3, 1.35],
  [3.6, 0.94],
  [3.95, 0.94],
  [4.25, 2.6],
  [4.55, 1.9],
  [4.75, 1.55],
  [4.95, 2.7],
  [5.1, 2.9],
  [5.25, 2.2],
  [5.4, 1.38],
  [5.75, 1.38],
  [6.2, 1.55],
  [6.55, 2.3],
  [6.7, 2.95],
  [6.95, 2.5],
  [7.25, 1.36],
  [7.6, 1.36],
  [8.0, 1.9],
  [8.25, 2.3],
  [8.5, 2.6],
  [8.75, 2.95],
  [9.0, 2.8],
  [9.25, 2.65],
  [9.5, 2.45],
  [10.0, 2.25],
  [10.25, 2.3],
  [10.5, 2.95],
  [10.75, 2.75],
  [11.0, 2.4],
  [11.25, 2.3],
  [11.6, 2.35],
  [12.5, 2.35],
];

// Where the grid's flat point sits on screen (frame fractions) and the grid's
// roll, keyed over the piece. The barrel bows outward from this point, so its
// placement reproduces the off-centre domes of the reference frames.
const GRID_POSE_KEYS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.0, 0.54, 0.62, -0.07],
  [0.25, 0.54, 0.6, -0.07],
  [0.4, 0.54, 0.59, -0.06],
  [0.75, 0.54, 0.57, -0.04],
  [1.0, 0.52, 0.55, -0.02],
  [1.5, 0.5, 0.52, 0.0],
  [2.2, 0.55, 0.46, 0.0],
  [3.0, 0.56, 0.42, 0.0],
  [3.7, 0.55, 0.41, 0.0],
  [4.2, 0.5, 0.5, 0.01],
  [4.75, 0.48, 0.52, 0.0],
  [5.0, 0.5, 0.52, 0.0],
  [5.4, 0.63, 0.56, -0.02],
  [5.75, 0.6, 0.57, 0.0],
  [6.3, 0.52, 0.55, 0.0],
  [6.7, 0.5, 0.54, 0.0],
  [7.3, 0.6, 0.62, 0.01],
  [7.8, 0.58, 0.58, 0.0],
  [8.25, 0.54, 0.56, -0.01],
  [8.8, 0.5, 0.52, 0.0],
  [9.25, 0.5, 0.56, 0.0],
  [9.6, 0.5, 0.54, 0.0],
  [10.25, 0.52, 0.55, 0.0],
  [10.75, 0.52, 0.55, 0.0],
  [11.0, 0.52, 0.54, 0.0],
  [11.3, 0.55, 0.53, 0.0],
  [12.5, 0.55, 0.53, 0.0],
];

// Barrel strength over the piece: the screen radius at which the grid's
// compression saturates, as a multiple of the half-diagonal. Lower values wrap
// the wireframe tighter around the frame (close-up domes, P2/P3 posters);
// higher values keep the globe broad with gentler bowing (P4/P6 posters).
const GRID_CURVE_KEYS: ReadonlyArray<readonly [number, number]> = [
  [0.0, 1.3],
  [0.5, 1.25],
  [1.0, 1.18],
  [1.5, 1.2],
  [1.75, 1.15],
  [2.9, 1.12],
  [3.6, 1.22],
  [4.25, 1.2],
  [4.75, 1.22],
  [5.0, 1.15],
  [5.4, 1.15],
  [5.75, 1.15],
  [6.4, 1.2],
  [6.7, 1.15],
  [7.1, 1.35],
  [7.6, 1.4],
  [8.25, 1.25],
  [8.75, 1.15],
  [9.25, 1.2],
  [10.25, 1.35],
  [10.5, 1.2],
  [11.0, 1.5],
  [11.25, 1.75],
  [12.5, 1.75],
];

// Grid line strength over the piece: the wireframe nearly dissolves during the
// soft-focus posters and returns dark and crisp around P4 and P6.
const GRID_INK_KEYS: ReadonlyArray<readonly [number, number]> = [
  [0.0, 0.95],
  [0.25, 0.8],
  [0.5, 0.6],
  [1.0, 0.6],
  [1.75, 0.6],
  [3.0, 0.6],
  [3.5, 0.5],
  [3.95, 0.5],
  [4.25, 0.55],
  [4.75, 0.5],
  [5.0, 0.45],
  [5.4, 0.55],
  [5.75, 0.5],
  [6.2, 0.6],
  [6.7, 0.45],
  [7.1, 0.95],
  [7.6, 0.95],
  [8.25, 0.45],
  [8.75, 0.5],
  [9.25, 0.6],
  [10.25, 0.5],
  [10.5, 0.55],
  [11.0, 0.7],
  [11.25, 0.95],
  [12.5, 0.95],
];

function keyedAt(keys: ReadonlyArray<readonly [number, number]>, timeMs: number): number {
  const t = timeMs / 1000;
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

function gridPoseAt(timeMs: number): [number, number, number] {
  const t = timeMs / 1000;
  const keys = GRID_POSE_KEYS;
  if (t <= keys[0]![0]) return [keys[0]![1], keys[0]![2], keys[0]![3]];
  for (let i = 1; i < keys.length; i++) {
    const prev = keys[i - 1]!;
    const next = keys[i]!;
    if (t <= next[0]) {
      const raw = (t - prev[0]) / Math.max(1e-4, next[0] - prev[0]);
      const s = raw * raw * (3 - 2 * raw);
      return [
        prev[1] + (next[1] - prev[1]) * s,
        prev[2] + (next[2] - prev[2]) * s,
        prev[3] + (next[3] - prev[3]) * s,
      ];
    }
  }
  const last = keys[keys.length - 1]!;
  return [last[1], last[2], last[3]];
}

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
    gy: h * 0.53,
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

// Slow breathing motion so held posters and blank grids never look frozen.
function withDrift(cam: Camera, timeMs: number): Camera {
  const t = timeMs / 1000;
  return {
    yaw: 0,
    pitch: 0,
    roll: 0,
    zoom: cam.zoom * (1 + 0.006 * Math.sin(t * 0.47 + 0.2)),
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
      const interval = nextStart != null ? nextStart - lineStart : 2400;
      // Cadence follows the line's density: shorter lines breathe with wide
      // beats so the camera has real time to travel between words; crowded
      // lines tighten, and the last word gets extra air.
      const cadence = clamp((interval * 0.78) / Math.max(1, n - 0.7), 230, 400);
      const tail = n >= 5 ? 1.16 : 1.12;
      const first = clamp(cadence * 0.16, 50, 80);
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
      if (i === 0) return lineStart - 20;
      const arrival = arrivals[i] ?? lineStart;
      const gap = Math.max(80, arrival - (arrivals[i - 1] ?? lineStart));
      return arrival - gap * 0.86;
    });

    const pivotX = w / 2;
    const pivotY = h * 0.53;
    const posterCam: Camera = {
      yaw: 0,
      pitch: 0,
      roll: 0,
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
      const widthLimit = ((plan.focusWidth[i] ?? 0.7) * w * 100) / w100;
      const focusFs = Math.min(widthLimit, heightLimit);
      const rawZoom = focusFs / Math.max(1, word.fontSize);
      // Close-ups follow the poster scale for the hero so the pull-back to
      // the poster is a short breath rather than a second reveal.
      const zoom =
        word.role === 'hero'
          ? clamp(rawZoom, 1, 1.12)
          : clamp(rawZoom, 1, 6.6);
      focusZooms[i] = zoom;
      const roll = 0;
      // Focus targets hop across the frame (left, right, left...) instead of
      // all parking at centre, so every word change makes the camera travel.
      // Wide words are clamped back so they stay in frame.
      const halfWFrac = Math.min(0.48, (word.width * zoom) / w / 2 + 0.025);
      const halfHFrac = Math.min(0.42, (word.height * zoom) / h / 2 + 0.02);
      const jx = plan.focusJitterX[i] ?? 0;
      const jy = plan.focusJitterY[i] ?? 0;
      const side = i % 2 === 0 ? -1 : 1;
      const wantTx = 0.5 + side * (0.13 + 0.17 * Math.abs(jx)) + jx * 0.05;
      const wantTy = 0.49 + jy * 0.17;
      const tx = w * clamp(wantTx, Math.min(0.5, halfWFrac), Math.max(0.5, 1 - halfWFrac));
      const ty = h * clamp(wantTy, Math.min(0.5, halfHFrac), Math.max(0.5, 1 - halfHFrac));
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
      aPoster = lastArrival + clamp(gapAvail * 0.08, 50, 90);
      posterDur = clamp(gapAvail * 0.2, 170, 260);
      hideAt = aPoster + posterDur + clamp(gapAvail * 0.48, 520, 1400);
      exitDur = clamp(gapAvail * 0.15, 80, 150);
    } else if (gapAvail < 260) {
      // Tight line: no room to pull back to the poster; fade straight out.
      aPoster = naturalEnd + 80;
      posterDur = 10;
      exitDur = clamp(gapAvail * 0.7, 50, 120);
    } else {
      aPoster = lastArrival + clamp(gapAvail * 0.1, 35, 85);
      posterDur = clamp(gapAvail * 0.32, 140, 260);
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
        // The camera holds on the previous word, then travels toward the next
        // and settles just before its arrival beat so it lands crisp.
        const a = arrival - gap * 0.9;
        transitions.push({
          a,
          b: Math.min(arrival - gap * 0.22, aPoster - 12),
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
        const raw = (timeMs - tr.a) / (tr.b - tr.a);
        const next = lerpCamera(cam, tr.to, easeInOutCubic(raw));
        // Translation only: a shallow pull-back mid-hop keeps the slide from
        // feeling mechanical without rotating the camera.
        const arc = Math.sin(Math.PI * clamp(raw, 0, 1));
        next.zoom *= 1 - 0.05 * arc;
        return next;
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
    };
  }

  function baseGridCamera(timeMs: number, reduced: boolean, w: number, h: number): Camera {
    const zoom = reduced ? 1.5 : gridZoomAt(timeMs);
    const [fx, fy, roll] = gridPoseAt(reduced ? 0 : timeMs);
    return {
      yaw: 0,
      pitch: 0,
      roll,
      zoom,
      panX: (fx - 0.5) * w,
      panY: (fy - 0.53) * h,
    };
  }

  function gridCameraAt(
    rt: OrbLineRuntime,
    timeMs: number,
    reduced: boolean,
    w: number,
    h: number,
  ): Camera {
    const base = baseGridCamera(timeMs, reduced, w, h);
    if (reduced) return base;
    // The wireframe is parented to the same camera as the words: pan, roll and
    // zoom all come straight from the word camera, so text and globe travel as
    // one plate. The power curve maps word zoom into cell zoom (cells grow
    // slower than glyphs, as on a sphere behind the text).
    const cam = wordCameraAt(rt, timeMs, false);
    return {
      yaw: 0,
      pitch: 0,
      roll: 0,
      zoom: 2.05 * Math.pow(clamp(cam.zoom, 0.05, 9), 0.3),
      panX: cam.panX,
      panY: cam.panY,
    };
  }

  function drawGrid(
    ctx: CanvasRenderingContext2D,
    lens: Lens,
    cam: Camera,
    blurPx: number,
    curve = GLOBE_LIMIT,
    ink = 1,
  ) {
    // Keep the mapped surface covering every corner of the frame: the saturating
    // barrel radius must stay past the farthest corner from the flat point.
    const flatX = lens.cx + cam.panX;
    const flatY = lens.gy + cam.panY;
    const far = Math.max(
      Math.hypot(flatX, flatY),
      Math.hypot(lens.w - flatX, flatY),
      Math.hypot(flatX, lens.h - flatY),
      Math.hypot(lens.w - flatX, lens.h - flatY),
    );
    const minCurve = (far * 1.04) / lens.radius;
    const proj = makeProjector(
      { ...lens, limit: lens.radius * Math.max(curve, minCurve) },
      cam,
    );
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
    const inkK = clamp(ink, 0.05, 1.2);
    ctx.filter = `blur(${(2.2 * scale + blurPx * 0.5).toFixed(2)}px)`;
    ctx.strokeStyle = `rgba(118, 110, 158, ${(0.34 * inkK).toFixed(3)})`;
    ctx.lineWidth = 5.6 * scale;
    ctx.stroke(path);
    ctx.filter = `blur(${(0.28 * scale + blurPx * 0.65).toFixed(2)}px)`;
    ctx.strokeStyle = `rgba(64, 70, 108, ${(0.94 * inkK).toFixed(3)})`;
    ctx.lineWidth = 2.7 * scale;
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
    cam: Camera,
    pivotX: number,
    pivotY: number,
    wx: number,
    wy: number,
    rotation: number,
    spawnScale: number,
    alpha: number,
    blurPx: number,
    L: number,
    maxStrips: number,
  ) {
    if (alpha <= 0.003) return;
    const flatX = pivotX + cam.panX;
    const flatY = pivotY + cam.panY;
    const scale = (cam.zoom * spawnScale) / tex.texScale;
    const cosR = Math.cos(rotation);
    const sinR = Math.sin(rotation);
    const baseFx = cam.zoom * (wx - pivotX);
    const baseFy = cam.zoom * (wy - pivotY);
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
    if (blurPx > 0.35) ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
    for (let s = 0; s < strips; s++) {
      const sx = s * stripW;
      const sw = Math.min(tex.texW - sx, stripW + 1);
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
    // Keep the device-pixel transform installed by the canvas host so the
    // background fills the whole backing store on scaled displays (125%,
    // 150% Windows scaling), not just the top-left CSS-sized corner.
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';
    paintBackground(ctx, w, h);
    ctx.restore();

    const lens = makeLens(w, h);
    const frame = showLyrics && lines.length ? editorialFrame(lines, timeMs, seed) : null;

    if (!frame) {
      drawGrid(
        ctx,
        lens,
        baseGridCamera(timeMs, reduced, w, h),
        0,
        reduced ? GLOBE_LIMIT : keyedAt(GRID_CURVE_KEYS, timeMs),
        reduced ? 1 : keyedAt(GRID_INK_KEYS, timeMs),
      );
      state.runtime = null;
      return '';
    }

    const rt = ensureLine(frame, w, h, seed, lines);
    const n = rt.plan.words.length;
    const firstVisible = rt.spawns[0] ?? frame.line.startMs;

    if (n === 0 || timeMs < firstVisible || timeMs >= rt.hideAt) {
      drawGrid(
        ctx,
        lens,
        baseGridCamera(timeMs, reduced, w, h),
        0,
        reduced ? GLOBE_LIMIT : keyedAt(GRID_CURVE_KEYS, timeMs),
        reduced ? 1 : keyedAt(GRID_INK_KEYS, timeMs),
      );
      return frame.line.text;
    }

    const cam = wordCameraAt(rt, timeMs, reduced);
    const BLUR_MS = 30;
    const TRAIL_MS = 42;
    const prevCam = reduced ? cam : wordCameraAt(rt, timeMs - BLUR_MS, false);
    const trailCam = reduced ? cam : wordCameraAt(rt, timeMs - TRAIL_MS, false);
    const gridCam = gridCameraAt(rt, timeMs, reduced, w, h);
    const camSpeed = (a: Camera, b: Camera) =>
      Math.hypot(a.panX - b.panX, a.panY - b.panY) +
      Math.abs(Math.log(Math.max(0.01, a.zoom) / Math.max(0.01, b.zoom))) * 760 +
      Math.abs(a.roll - b.roll) * 520;
    let gridBlur = 0;
    let motionBlur = 0;
    let trailStrength = 0;
    if (!reduced) {
      const prevGrid = gridCameraAt(rt, timeMs - BLUR_MS, false, w, h);
      gridBlur = clamp((camSpeed(gridCam, prevGrid) - 16) * 0.04, 0, 7);
      motionBlur = clamp((camSpeed(cam, prevCam) - 20) * 0.028, 0, 6.5);
      trailStrength = clamp((camSpeed(cam, trailCam) - 24) / 190, 0, 1);
    }
    drawGrid(
      ctx,
      lens,
      gridCam,
      gridBlur,
      reduced ? GLOBE_LIMIT : GLOBE_CURVE,
      reduced ? 1 : keyedAt(GRID_INK_KEYS, timeMs),
    );
    if (!showLyrics) return frame.line.text;

    const exitRaw = reduced ? 0 : clamp((timeMs - rt.exitStart) / Math.max(1, rt.exitDur), 0, 1);
    const exitFade = easeInOutCubic(clamp((exitRaw - 0.35) / 0.65, 0, 1));
    const exitMove = exitRaw * exitRaw;
    const pivotX = w / 2;
    const pivotY = h * 0.53;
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

      const globeL = lens.limit;

      // Saturated ghost copies smeared back along the camera path. Sampling
      // the real camera at several past instants gives a curved, continuous
      // tail; a light blur melts the copies into a single motion streak.
      if (!reduced && trailStrength > 0.05 && exitMove < 0.98) {
        const samples = 4;
        const dt = 6;
        const ghostBlur = 2 + motionBlur * 0.5;
        for (let k = samples; k >= 1; k--) {
          const gAge = age - k * dt;
          if (gAge <= 0) continue;
          const gcam = wordCameraAt(rt, timeMs - k * dt, false);
          const gscale = (gcam.zoom * spawnAt(age)) / tex.texScale;
          const f = k / samples;
          const gAlpha =
            alpha * trailStrength * clamp(gAge / 60, 0, 1) * (0.11 - 0.05 * f);
          if (tex.texW * gscale < 48) continue;
          paintWordOnGlobe(
            ctx,
            tex,
            gcam,
            pivotX,
            pivotY,
            word.x,
            word.y,
            rotNow,
            spawnAt(age),
            gAlpha,
            ghostBlur,
            globeL,
            5,
          );
        }
      }
      paintWordOnGlobe(
        ctx,
        tex,
        cam,
        pivotX,
        pivotY,
        word.x,
        word.y,
        rotNow,
        spawnAt(age),
        alpha,
        motionBlur,
        globeL,
        18,
      );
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
