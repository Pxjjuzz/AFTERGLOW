import type { WordRevealMode } from '@shared/ipc';
import type { LyricLine, ParsedLyrics } from './lrcParser';

export interface TimedLine extends LyricLine {
  endMs: number;
  durationMs: number;
  /**
   * Estimated sung portion of the line. Equals durationMs unless the gap
   * before the next line is far longer than the text could take to sing,
   * in which case word windows are compressed into the sung portion
   * instead of being stretched late into the instrumental gap.
   */
  singDurationMs: number;
}

export interface TimedWord {
  index: number;
  text: string;
  /** 0..1 reveal value, smoothstep-eased. */
  reveal: number;
  active: boolean;
  completed: boolean;
}

export interface TimelineFrame {
  /** Audio time with the user offset applied. */
  queryTimeMs: number;
  lineIndex: number;
  previousLineIndex: number;
  line: TimedLine | null;
  previousLine: TimedLine | null;
  lineProgress: number;
  words: TimedWord[];
  nextLineStartMs: number | null;
  atEnd: boolean;
}

export interface TimelineOptions {
  durationMs?: number;
  offsetMs?: number;
  wordReveal?: WordRevealMode;
  /** Used when the audio duration is unknown or shorter than the final lyric. */
  fallbackTailMs?: number;
}

const MIN_WORD_WINDOW = 0.1;

function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

export function smoothstep(value: number): number {
  const x = clamp(value);
  return x * x * (3 - 2 * x);
}

export function findActiveLineIndex(lines: readonly { startMs: number }[], queryTimeMs: number): number {
  if (lines.length === 0) return -1;
  let low = 0;
  let high = lines.length - 1;
  let result = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const line = lines[middle];
    if (!line) break;
    if (line.startMs <= queryTimeMs) {
      result = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return result;
}

const SING_MS_PER_CHAR = 160;
const SING_MIN_MS = 2000;
const GAP_RATIO = 2.4;

/**
 * Estimated time a line is actually sung, given the interval until the
 * next line. Line-only lyrics have no word timings, so word windows are
 * normally spread across the whole interval — but when that interval is
 * an instrumental gap, spreading makes the line's late words land
 * seconds late. The sung portion is therefore capped near how long the
 * text plausibly takes to sing, calibrated from this song's own median
 * singing rate (chars/sec across its line intervals) when there are
 * enough lines to judge by, and falling back to a fixed content rate
 * for very short lyric sets. Normally paced lines — including slow
 * ballads, whose intervals match the calibrated rate — are untouched.
 */
export function estimatedSingDurationMs(
  lines: readonly LyricLine[],
  index: number,
  intervalMs: number,
): number {
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) return intervalMs;
  const line = lines[index];
  if (!line) return intervalMs;
  const chars = Math.max(1, line.text.trim().length);

  const rates: number[] = [];
  for (let i = 0; i < lines.length - 1; i += 1) {
    const a = lines[i]!;
    const span = lines[i + 1]!.startMs - a.startMs;
    if (span > 0) rates.push(Math.max(1, a.text.trim().length) / (span / 1000));
  }
  if (rates.length >= 3) {
    rates.sort((a, b) => a - b);
    const mid = Math.floor(rates.length / 2);
    const typical =
      rates.length % 2 === 1 ? rates[mid]! : (rates[mid - 1]! + rates[mid]!) / 2;
    if (typical > 0) {
      const expectedMs = (chars / typical) * 1000;
      if (intervalMs > expectedMs * 1.6) {
        return Math.min(intervalMs, Math.max(SING_MIN_MS, expectedMs * 1.25));
      }
      return intervalMs;
    }
  }

  const byContent = Math.max(SING_MIN_MS, chars * SING_MS_PER_CHAR);
  if (intervalMs > GAP_RATIO * byContent) {
    return Math.min(intervalMs, byContent * 1.15);
  }
  return intervalMs;
}

export function buildTimedLines(
  lyrics: ParsedLyrics,
  durationMs: number,
  fallbackTailMs = 6000,
): TimedLine[] {
  const source = lyrics.lines;
  return source.map((line, index) => {
    const next = source[index + 1];
    const hasKnownSongEnd = !next && Number.isFinite(durationMs) && durationMs > line.startMs;
    const naturalEnd = next ? next.startMs : line.startMs + fallbackTailMs;
    // The fallback and minimum window must not extend a final line past the audio.
    const endMs = hasKnownSongEnd ? durationMs : Math.max(line.startMs + 260, naturalEnd);
    const durationMsForLine = endMs - line.startMs;
    return {
      ...line,
      endMs,
      durationMs: durationMsForLine,
      singDurationMs: estimatedSingDurationMs(source, index, durationMsForLine),
    };
  });
}

export class LyricTimeline {
  readonly lines: TimedLine[];
  readonly durationMs: number;
  readonly offsetMs: number;
  readonly wordReveal: WordRevealMode;

  constructor(lyrics: ParsedLyrics, options: TimelineOptions = {}) {
    this.offsetMs = options.offsetMs ?? 0;
    this.wordReveal = options.wordReveal ?? 'sequential';
    this.durationMs =
      Number.isFinite(options.durationMs) && (options.durationMs ?? 0) > 0
        ? (options.durationMs as number)
        : 0;
    this.lines = buildTimedLines(lyrics, this.durationMs, options.fallbackTailMs);
  }

  get queryDurationMs(): number {
    const last = this.lines[this.lines.length - 1];
    return Math.max(this.durationMs, last ? last.endMs : 0);
  }

  getFrame(audioTimeSeconds: number): TimelineFrame {
    const audioMs = Number.isFinite(audioTimeSeconds) ? audioTimeSeconds * 1000 : 0;
    const queryTimeMs = audioMs - this.offsetMs;
    const lineIndex = findActiveLineIndex(this.lines, queryTimeMs);
    const line = lineIndex >= 0 ? this.lines[lineIndex] ?? null : null;
    const previousLineIndex = lineIndex - 1;
    const previousLine = previousLineIndex >= 0 ? this.lines[previousLineIndex] ?? null : null;
    const nextLine = lineIndex + 1 < this.lines.length ? this.lines[lineIndex + 1] : null;

    if (!line) {
      return {
        queryTimeMs,
        lineIndex: -1,
        previousLineIndex: -1,
        line: null,
        previousLine: null,
        lineProgress: 0,
        words: [],
        nextLineStartMs: this.lines[0]?.startMs ?? null,
        atEnd: false,
      };
    }

    const lineProgress = clamp((queryTimeMs - line.startMs) / Math.max(1, line.durationMs));
    const words = this.getWordStates(line, lineProgress);

    return {
      queryTimeMs,
      lineIndex,
      previousLineIndex,
      line,
      previousLine,
      lineProgress,
      words,
      nextLineStartMs: nextLine?.startMs ?? null,
      atEnd: this.durationMs > 0 && audioMs >= this.durationMs - 30,
    };
  }

  private getWordStates(line: TimedLine, progress: number): TimedWord[] {
    if (line.words.length === 0) return [];

    if (
      line.wordTimings.length === line.words.length &&
      line.wordTimings.every((timing) => Number.isFinite(timing.startMs))
    ) {
      const activeIndex = this.activeIndexFromStarts(
        line.wordTimings.map((timing) => timing.startMs - line.startMs),
        progress,
        line.durationMs,
      );
      return line.words.map((text, index) => {
        const timing = line.wordTimings[index];
        const nextTiming = line.wordTimings[index + 1];
        const start = (timing?.startMs ?? line.startMs) - line.startMs;
        const nextStart =
          nextTiming !== undefined
            ? nextTiming.startMs - line.startMs
            : Math.max(start + 200, line.durationMs);
        const reveal = smoothstep((progress * line.durationMs - start) / Math.max(80, nextStart - start));
        return {
          index,
          text,
          reveal,
          active: index === activeIndex,
          completed: index < activeIndex,
        };
      });
    }

    const weights = line.words.map((word) =>
      this.wordReveal === 'sequential' ? Math.max(2, word.length) : 1,
    );
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0) || 1;
    // Windows are laid out over the estimated sung portion, not the whole
    // interval to the next line, so a trailing instrumental gap cannot
    // drag this line's words late. progress is over durationMs, hence
    // elapsed time in ms is progress * durationMs.
    const singMs = line.singDurationMs ?? line.durationMs;
    const elapsedMs = progress * line.durationMs;
    let walked = 0;
    const windows = weights.map((weight) => {
      const startMs = (walked / totalWeight) * 0.78 * singMs;
      walked += weight;
      const widthMs = Math.max(
        MIN_WORD_WINDOW * singMs,
        (weight / totalWeight) * 0.62 * singMs,
      );
      return { startMs, widthMs };
    });
    const activeIndex = windows.reduce(
      (last, window, index) => (elapsedMs >= window.startMs ? index : last),
      0,
    );

    return line.words.map((text, index) => {
      const window = windows[index] ?? { startMs: 0, widthMs: singMs };
      const reveal = smoothstep((elapsedMs - window.startMs) / Math.max(80, window.widthMs));
      return {
        index,
        text,
        reveal,
        active: index === activeIndex,
        completed: index < activeIndex,
      };
    });
  }

  private activeIndexFromStarts(starts: number[], progress: number, durationMs: number): number {
    const timeInLine = progress * durationMs;
    let active = -1;
    for (let index = 0; index < starts.length; index += 1) {
      if ((starts[index] ?? 0) <= timeInLine + 1) active = index;
    }
    return active;
  }
}

export function lineProgress(line: TimedLine, queryTimeMs: number): number {
  return clamp((queryTimeMs - line.startMs) / Math.max(1, line.durationMs));
}
