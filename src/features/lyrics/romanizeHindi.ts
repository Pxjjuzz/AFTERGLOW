import type { Gomanize } from '@budhash/gomanize';

let engine: Gomanize | undefined;
const cache = new Map<string, string>();
// Familiar lyric spellings where the engine's phonetic spelling is less natural.
const spellings: Record<string, string> = {
  'हूँ': 'hoon', 'हूं': 'hoon',
  'ज़िंदगी': 'zindagi', 'ज़िन्दगी': 'zindagi',
  'जिंदगी': 'zindagi', 'जिन्दगी': 'zindagi',
};

export function setHindiRomanizer(romanizer: Gomanize) {
  engine = romanizer;
  cache.clear();
}

/** Display-only conversion: original LRC files, metadata and timestamps stay intact. */
export function romanizeHindi(text: string): string {
  if (!engine || !/[\u0900-\u097f]/u.test(text)) return text;
  return text.replace(/[\u0900-\u0963\u0971-\u097f\u200c\u200d]+/gu, word => {
    const normalized = word.normalize('NFC').replace(/[\u200c\u200d]/gu, '');
    const known = cache.get(normalized);
    if (known !== undefined) return known;
    const result = spellings[normalized] ?? engine!.translit(normalized);
    if (cache.size >= 2048) cache.clear();
    cache.set(normalized, result);
    return result;
  });
}
