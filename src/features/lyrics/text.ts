/**
 * Shared text measurements for lyrics. CJK scripts are written without spaces,
 * so a raw line would otherwise become a single enormous "word" on the stage.
 */

const CJK_CLASS =
  '\\u3000-\\u303f\\u3040-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff\\uac00-\\ud7af\\uff01-\\uff65';
const CJK_CHAR = new RegExp(`[${CJK_CLASS}]`);
const CJK_RUN = new RegExp(`[${CJK_CLASS}]+`);
const TEXT_RUN = new RegExp(`[${CJK_CLASS}]+|[^${CJK_CLASS}]+`, 'g');
const CJK_PUNCT = /[\u3000-\u303f\uff01-\uff20\uff3b-\uff40\uff5b-\uff65\u2014\u2026\u00b7]/;

export function isCjkText(text: string): boolean {
  return CJK_CHAR.test(text);
}

/**
 * Character count weighted for optical size. CJK glyphs carry roughly twice
 * the visual mass of a Latin letter, so two characters already fill the space
 * of a short English word.
 */
export function visualLength(text: string): number {
  let length = 0;
  for (const char of text) {
    length += CJK_CHAR.test(char) ? 1.75 : 1;
  }
  return length;
}

/**
 * Split a long CJK run into readable chunks (pairs by default). Trailing
 * punctuation stays with the word it belongs to instead of becoming a star of
 * its own.
 */
export function chunkCjkRun(run: string, size = 2): string[] {
  const chars = [...run];
  if (chars.length <= size) return [run];
  const chunks: string[] = [];
  let current = '';
  for (const char of chars) {
    current += char;
    if (current.length >= size || CJK_PUNCT.test(char)) {
      chunks.push(current);
      current = '';
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/** Split a mixed token into its CJK and non-CJK runs. */
export function splitTextRuns(text: string): string[] {
  return text.match(TEXT_RUN) ?? [];
}

export function containsCjkRun(text: string): boolean {
  return CJK_RUN.test(text);
}
