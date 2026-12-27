import { describe, expect, it } from 'vitest';
import { readLook } from '@/studio/scenes';
import {
  ORB_GRID_TUNING,
  ORB_PALETTE,
  orbCaseText,
  orbCamera,
  planOrbLine,
  type OrbWordPlan,
} from '@/studio/orb';

// Rough SF Pro Display proportions: enough for layout decisions in Node.
const measure = (text: string, weight: number) =>
  Array.from(text).length * (weight >= 800 ? 58 : 54);

function plan(words: string[], lineIndex = 0, seed = 7, w = 1080, h = 1920) {
  return planOrbLine(words, lineIndex, w, h, seed, measure);
}

function inFrame(word: OrbWordPlan, w: number, h: number) {
  return (
    word.x + word.width / 2 > 0 &&
    word.x - word.width / 2 < w &&
    word.y + word.height / 2 > 0 &&
    word.y - word.height / 2 < h
  );
}

describe('orb lyric planning', () => {
  it('tracks word cues, pulls back, and replays the same camera on a seek', () => {
    const line = plan(['Light','in','motion']);
    const camera = (t:number,reduced=false) =>
      orbCamera(line,[0,500,920],2000,t,1080,1920,reduced);
    const close = camera(690);
    expect(Math.abs(close.x-line.words[1]!.x)*close.zoom).toBeLessThan(55);
    expect(close.zoom).toBeGreaterThan(camera(1680).zoom);
    expect(camera(1960).x).toBeLessThan(camera(1680).x);
    expect(camera(690)).toEqual(close);
    expect(camera(690,true)).toEqual(camera(1960,true));
  });

  it('is deterministic for the same line and seed', () => {
    const words = ['I', 'Was', 'at', 'There', 'On', 'The', 'ROaD'];
    expect(plan(words)).toEqual(plan(words));
    expect(plan(words, 1)).not.toEqual(plan(words, 0));
    expect(plan(words, 0, 8)).not.toEqual(plan(words, 0, 7));
  });

  it('always crowns the last word as a burgundy hero and keeps I in ink', () => {
    for (const seed of [1, 2, 3, 4, 5, 11, 23]) {
      const line = plan(['and', 'I', 'KNOW', 'That', 'is', 'not', 'FaIR'], 4, seed);
      const hero = line.words[line.words.length - 1]!;
      expect(hero.text).toBe('FaIR');
      expect(hero.role).toBe('hero');
      expect(hero.colorKind).toBe('maroon');
      expect(line.words[1]!.text).toBe('I');
      expect(line.words[1]!.colorKind).toBe('ink');
      for (const word of line.words) {
        expect(ORB_PALETTE[word.colorKind]).toContain(word.color);
        expect(word.fontSize).toBeGreaterThan(0);
        expect(word.display.length).toBeGreaterThan(0);
        expect(Number.isFinite(word.rotation)).toBe(true);
      }
    }
  });

  it('uses all three palette inks across lines and keeps short words teal sometimes', () => {
    const lines = [
      ['Life', 'out', 'of', 'CONTROL'],
      ['She', 'BeCaME', 'a', 'VICTIM'],
      ['That', 'that', "don't", 'MEaN', 'I', 'aN', 'CaRe'],
      ['to', 'my', 'BUSY', 'Schedule'],
    ];
    const kinds = new Set(
      lines.flatMap((words, index) =>
        plan(words, index).words.map((word) => word.colorKind),
      ),
    );
    expect(kinds).toEqual(new Set(['maroon', 'ink', 'teal']));
  });

  it('keeps every supporting word of a normal line in the poster frame', () => {
    const w = 1080;
    const h = 1920;
    const line = plan(['That', 'that', "don't", 'MEaN', 'I', 'aN', 'CaRe'], 5);
    const hero = line.words[line.words.length - 1]!;
    expect(inFrame(hero, w, h)).toBe(true);
    for (const word of line.words) expect(inFrame(word, w, h)).toBe(true);
    const visibleSupport = line.words.filter(
      (word) => word.role !== 'hero' && inFrame(word, w, h),
    );
    expect(visibleSupport.length).toBe(6);
  });

  it('supports one-word lines and short lines without a co-star', () => {
    const solo = plan(['Stay']);
    expect(solo.words).toHaveLength(1);
    expect(solo.words[0]!.role).toBe('hero');
    expect(solo.focusWidth).toHaveLength(1);
    const pair = plan(['Hello', 'world']);
    expect(pair.words[0]!.role).toBe('costar');
    expect(pair.words[1]!.role).toBe('hero');
  });

  it('exposes close-up widths and focus offsets in safe ranges', () => {
    const line = plan(['She', 'BeCaME', 'a', 'VICTIM'], 2);
    expect(line.focusWidth).toHaveLength(4);
    for (const width of line.focusWidth) {
      expect(width).toBeGreaterThanOrEqual(0.4);
      expect(width).toBeLessThanOrEqual(1);
    }
    for (const value of [...line.focusJitterX, ...line.focusJitterY, ...line.focusRolls]) {
      expect(Number.isFinite(value)).toBe(true);
      expect(Math.abs(value)).toBeLessThanOrEqual(1.01);
    }
  });

  it('shapes mixed case into short runs and uppercases the pronoun I', () => {
    expect(orbCaseText('Road', 'upper', () => 0.5)).toBe('ROAD');
    expect(orbCaseText('Road', 'lower', () => 0.5)).toBe('road');
    expect(orbCaseText('Road', 'title', () => 0.5)).toBe('Road');
    expect(orbCaseText('i', 'lower', () => 0.5)).toBe('I');
    expect(orbCaseText("i'm", 'mixed', () => 0.9)).toBe("I'm");
    for (let n = 0; n < 12; n++) {
      const out = orbCaseText('became', 'mixed', () => (n * 0.173) % 1);
      expect(out).not.toBe(out.toUpperCase());
      expect(out).not.toBe(out.toLowerCase());
      expect(out.toLowerCase()).toBe('became');
    }
  });

  it('never lets poster words overlap, even on crowded lines', () => {
    const lines = [
      ['I', 'Was', 'at', 'There', 'On', 'The', 'ROaD'],
      ['LIFE', 'out', 'of', 'CONTROL'],
      ['and', 'I', 'KNOW', 'That', 'is', 'not', 'FaIR'],
      ["That", "that", "don't", 'MEaN', 'I', 'aN', 'CaRe'],
      ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'],
    ];
    for (const [index, words] of lines.entries()) {
      for (const seed of [1, 7, 23, 91]) {
        const line = plan(words, index, seed);
        for (let i = 0; i < line.words.length; i++) {
          for (let j = i + 1; j < line.words.length; j++) {
            const a = line.words[i]!;
            const b = line.words[j]!;
            const ox = a.width / 2 + b.width / 2 - Math.abs(a.x - b.x);
            const oy = a.height / 2 + b.height / 2 - Math.abs(a.y - b.y);
            expect(ox <= 0 || oy <= 0).toBe(true);
          }
        }
      }
    }
  });

  it('keeps poster placement in lyric order along one ordered path', () => {
    const h = 1920;
    const line = plan(['I', 'Was', 'at', 'There', 'On', 'The', 'ROaD'], 0);
    const opening = line.words.slice(0, 3);
    // The line opens in the crown, left to right, not scattered.
    expect(opening[0]!.y / h).toBeLessThan(0.16);
    expect(opening[0]!.x).toBeLessThan(opening[1]!.x);
    expect(opening[1]!.x).toBeLessThan(opening[2]!.x);
    for (const word of opening) expect(word.rotation).toBe(0);
  });

  it('registers the orb style and exposes the spherical grid tuning', () => {
    expect(readLook({ lyricStyle: 'orb' }).lyricStyle).toBe('orb');
    expect(ORB_GRID_TUNING.globeLimit).toBeGreaterThan(1);
    expect(ORB_GRID_TUNING.baseCellFrac).toBeCloseTo(0.112, 5);
  });
});
