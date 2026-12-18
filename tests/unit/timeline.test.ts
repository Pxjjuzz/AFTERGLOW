import { describe, expect, it } from 'vitest';
import { parseLrc } from '@/features/lyrics/lrcParser';
import {
  LyricTimeline,
  buildTimedLines,
  estimatedSingDurationMs,
  findActiveLineIndex,
  smoothstep,
} from '@/features/lyrics/timeline';

function lyricsFrom(source: string) {
  const result = parseLrc(source);
  if (!result.ok) throw new Error(result.error.message);
  return result.lyrics;
}

const LYRICS = lyricsFrom(
  ['[00:00.00]First line', '[00:05.00]Second line', '[00:10.00]Third line'].join('\n'),
);

describe('LyricTimeline', () => {
  it('follows the audio clock through lines', () => {
    const timeline = new LyricTimeline(LYRICS, { durationMs: 20_000 });
    expect(timeline.getFrame(0).line?.text).toBe('First line');
    expect(timeline.getFrame(4.99).line?.text).toBe('First line');
    expect(timeline.getFrame(5).line?.text).toBe('Second line');
    expect(timeline.getFrame(9.999).lineIndex).toBe(1);
    expect(timeline.getFrame(10).lineIndex).toBe(2);
    expect(timeline.getFrame(10).previousLine?.text).toBe('Second line');
    expect(timeline.getFrame(20).atEnd).toBe(true);
    expect(timeline.getFrame(2).atEnd).toBe(false);
  });

  it('delays and advances lyrics with a positive or negative offset', () => {
    const delayed = new LyricTimeline(LYRICS, { durationMs: 20_000, offsetMs: 2000 });
    expect(delayed.getFrame(1).line).toBeNull();
    expect(delayed.getFrame(7).line?.text).toBe('Second line');
    expect(delayed.getFrame(7).queryTimeMs).toBe(5000);

    const advanced = new LyricTimeline(LYRICS, { durationMs: 20_000, offsetMs: -1000 });
    expect(advanced.getFrame(4).line?.text).toBe('Second line');
    expect(advanced.getFrame(4).queryTimeMs).toBe(5000);
  });

  it('handles seeking backwards and forwards deterministically', () => {
    const timeline = new LyricTimeline(LYRICS, { durationMs: 20_000 });
    const forward = timeline.getFrame(12);
    const backward = timeline.getFrame(0.5);
    const again = timeline.getFrame(12);
    expect(forward.lineIndex).toBe(2);
    expect(backward.lineIndex).toBe(0);
    expect(again.lineIndex).toBe(forward.lineIndex);
    expect(again.lineProgress).toBeCloseTo(forward.lineProgress, 8);
  });

  it('marks words active, completed, and upcoming', () => {
    const wordLyrics = lyricsFrom('[00:00.00]one two three four');
    const timeline = new LyricTimeline(wordLyrics, { durationMs: 8000 });
    const frame = timeline.getFrame(2.2);
    expect(frame.words).toHaveLength(4);
    expect(frame.words.some((word) => word.active)).toBe(true);
    expect(frame.words[0]?.completed || frame.words[0]?.active).toBe(true);
    expect(frame.words[3]?.reveal).toBeGreaterThanOrEqual(0);
    expect(frame.words[3]?.reveal).toBeLessThan(1);
  });

  it('uses enhanced word timings when they match every word', () => {
    const wordLyrics = lyricsFrom(
      '[00:00.00]<00:00.00>Hello <00:02.00>bright <00:04.00>world',
    );
    const timeline = new LyricTimeline(wordLyrics, { durationMs: 8000 });
    const frame = timeline.getFrame(2.1);
    expect(frame.words[0]?.completed).toBe(true);
    expect(frame.words[1]?.active).toBe(true);
    expect(frame.words[2]?.completed).toBe(false);
  });

  it('keeps enhanced words upcoming until the first word timestamp', () => {
    const timeline = new LyricTimeline(
      lyricsFrom('[00:01.00]<00:03.00>Hello <00:04.00>world'),
      { durationMs: 8000 },
    );
    for (const time of [1, 2, 2.99]) {
      const frame = timeline.getFrame(time);
      expect(frame.line?.text).toBe('Hello world');
      expect(frame.words.every((word) => !word.active && !word.completed && word.reveal === 0)).toBe(true);
    }
    expect(timeline.getFrame(3).words[0]?.active).toBe(true);
    expect(timeline.getFrame(4).words[1]?.active).toBe(true);
    expect(timeline.getFrame(2).words.some((word) => word.active)).toBe(false);
  });

  it('repeats a merged lyric at its own timestamp', () => {
    const repeated = lyricsFrom('[00:01.00][00:06.00]Echo');
    const timeline = new LyricTimeline(repeated, { durationMs: 12_000 });
    expect(timeline.getFrame(2).line?.text).toBe('Echo');
    expect(timeline.getFrame(7).line?.text).toBe('Echo');
    expect(timeline.getFrame(2).lineIndex).toBe(0);
    expect(timeline.getFrame(7).lineIndex).toBe(1);
  });

  it('extends the final line to the audio duration or fallback tail', () => {
    const timed = buildTimedLines(LYRICS, 31_000);
    expect(timed[2]?.endMs).toBe(31_000);
    const fallback = buildTimedLines(LYRICS, 0, 4000);
    expect(fallback[2]?.endMs).toBe(14_000);
    expect(fallback[0]?.endMs).toBe(5000);
    expect(fallback[0]?.durationMs).toBe(5000);
  });

  it('finishes the final lyric at the known song end, even inside the fallback tail', () => {
    const timeline = new LyricTimeline(LYRICS, { durationMs: 12_000 });
    expect(timeline.lines[2]?.endMs).toBe(12_000);
    expect(timeline.queryDurationMs).toBe(12_000);
    expect(timeline.getFrame(12).lineProgress).toBe(1);
    expect(timeline.getFrame(12).words.every((word) => word.reveal === 1)).toBe(true);
  });

  it('honors a known end less than the minimum line window after the final lyric', () => {
    const timed = buildTimedLines(LYRICS, 10_100);
    expect(timed[2]?.endMs).toBe(10_100);
    expect(timed[2]?.durationMs).toBe(100);
    expect(timed[1]?.endMs).toBe(10_000);
  });

  it.each([0, 9000, 10_000, Number.NaN, Number.POSITIVE_INFINITY])(
    'uses the fallback when duration %s cannot end the final lyric', (durationMs) => {
      const timed = buildTimedLines(LYRICS, durationMs, 4000);
      expect(timed[2]?.endMs).toBe(14_000);
    },
  );

  it('returns an empty frame before the first lyric', () => {
    const late = lyricsFrom('[00:05.00]Late');
    const timeline = new LyricTimeline(late, { durationMs: 10_000 });
    const frame = timeline.getFrame(1);
    expect(frame.line).toBeNull();
    expect(frame.lineIndex).toBe(-1);
    expect(frame.nextLineStartMs).toBe(5000);
    expect(frame.words).toEqual([]);
  });

  it('does not stretch a line across the instrumental gap after it', () => {
    const gapped = lyricsFrom(
      ['[00:00.00]alpha beta gamma delta', '[00:30.00]next line here', '[00:35.00]last line ok'].join(
        '\n',
      ),
    );
    const timed = buildTimedLines(gapped, 40_000);
    expect(timed[0]?.durationMs).toBe(30_000);
    // 23 chars cannot plausibly take 30s to sing, so the sung portion is
    // capped near the content estimate instead of filling the whole gap.
    expect(timed[0]?.singDurationMs).toBeLessThan(6_000);
    expect(timed[0]?.singDurationMs).toBeGreaterThan(3_000);

    const timeline = new LyricTimeline(gapped, { durationMs: 40_000 });
    const early = timeline.getFrame(1);
    expect(early.words[1]?.active).toBe(true);
    expect(early.words[3]?.reveal).toBe(0);

    // By 6s the line is long since sung: last word revealed, not dragged
    // seconds late into the gap as the old full-interval spread did.
    const late = timeline.getFrame(6);
    expect(late.lineIndex).toBe(0);
    expect(late.words[3]?.active).toBe(true);
    expect(late.words[3]?.reveal).toBe(1);
    expect(late.words[0]?.completed).toBe(true);
  });

  it('keeps normally paced lines spread over their full interval', () => {
    const even = lyricsFrom(
      [
        '[00:00.00]alpha beta gamma delta epsilon zeta',
        '[00:06.00]next line here now',
        '[00:12.00]final line here ok',
      ].join('\n'),
    );
    const timed = buildTimedLines(even, 20_000);
    expect(timed[0]?.singDurationMs).toBe(timed[0]?.durationMs);
    expect(estimatedSingDurationMs(even.lines, 0, 6000)).toBe(6000);
  });

  it('calibrates the sung estimate from the song median singing rate', () => {
    const song = lyricsFrom(
      [
        '[00:00.00]one two three four five six',
        '[00:05.00]one two three four five six',
        '[00:10.00]one two three four five six',
        '[00:15.00]alpha beta gamma delta epsilon zeta eta theta',
        '[00:45.00]final line is here now ok',
      ].join('\n'),
    );
    const timed = buildTimedLines(song, 60_000);
    // Normally paced lines keep their full interval.
    expect(timed[0]?.singDurationMs).toBe(timed[0]?.durationMs);
    // The 49-char line before the 30s gap is capped near this song's pace
    // (27 chars per 5s line), not stretched across the whole gap.
    expect(timed[3]?.durationMs).toBe(30_000);
    expect(timed[3]?.singDurationMs).toBeGreaterThan(8_000);
    expect(timed[3]?.singDurationMs).toBeLessThan(15_000);

    const timeline = new LyricTimeline(song, { durationMs: 60_000 });
    const frame = timeline.getFrame(27);
    expect(frame.lineIndex).toBe(3);
    expect(frame.words.at(-1)?.reveal).toBe(1);
  });

  it('floors the sung estimate for very short lines before a gap', () => {
    const short = lyricsFrom('[00:00.00]Yeah\n[00:30.00]next line here');
    expect(estimatedSingDurationMs(short.lines, 0, 30_000)).toBe(2300);
  });

  it('binary search and smoothstep behave at boundaries', () => {
    const lines = [{ startMs: 0 }, { startMs: 1000 }, { startMs: 2000 }];
    expect(findActiveLineIndex(lines, -1)).toBe(-1);
    expect(findActiveLineIndex(lines, 0)).toBe(0);
    expect(findActiveLineIndex(lines, 1500)).toBe(1);
    expect(findActiveLineIndex(lines, 9999)).toBe(2);
    expect(findActiveLineIndex([], 100)).toBe(-1);
    expect(smoothstep(0)).toBe(0);
    expect(smoothstep(0.5)).toBe(0.5);
    expect(smoothstep(1)).toBe(1);
    expect(smoothstep(2)).toBe(1);
  });
});
