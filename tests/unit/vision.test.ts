import { describe, expect, it } from 'vitest';
import { parseLrc } from '@/features/lyrics/lrcParser';
import { visionShotAt } from '@/studio/vision';

const parsed = parseLrc('[00:00.00]Love in your heart\n[00:08.00]Rain in the night');
if (!parsed.ok) throw new Error('Invalid fixture');
const lines = parsed.lyrics.lines;

describe('Vision footage timeline', () => {
  it('replays exactly after backward seeks and varies between songs', () => {
    const first = visionShotAt(lines, 3500, 42);
    visionShotAt(lines, 12000, 42);
    expect(visionShotAt(lines, 3500, 42)).toEqual(first);
    expect(visionShotAt(lines, 3500, 84)).not.toEqual(first);
  });
  it('cuts between real clips without adjacent repeats inside a phrase', () => {
    const first = visionShotAt(lines, 0, 42);
    const sequence = Array.from({ length: 4 }, (_, i) => visionShotAt(lines, i * first.span, 42));
    expect(new Set(sequence.map(shot => shot.clip)).size).toBe(4);
    expect(sequence.every(shot => shot.progress === 0)).toBe(true);
    expect(visionShotAt(lines, first.span - 1, 42).progress).toBeGreaterThan(0.99);
  });
  it('holds the same flower frame throughout a reduced-motion phrase', () => {
    expect(visionShotAt(lines, 500, 42, true)).toEqual(visionShotAt(lines, 7500, 42, true));
    expect(visionShotAt(lines, 0, 42).clip).toBeOneOf([0, 1, 5]);
    expect(visionShotAt(lines, 8000, 42).clip).toBeOneOf([2, 3, 4]);
  });
  it('keeps instrumental and pre-roll positions in the valid media range', () => {
    for (const time of [-5000, 0, 10000, 600000]) {
      const shot = visionShotAt([], time, 123);
      expect(shot.clip).toBeGreaterThanOrEqual(0);
      expect(shot.clip).toBeLessThan(6);
      expect(shot.progress).toBeGreaterThanOrEqual(0);
      expect(shot.progress).toBeLessThan(1);
    }
  });
});
