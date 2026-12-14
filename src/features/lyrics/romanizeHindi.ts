import type { Gomanize } from '@budhash/gomanize';
import { INDIC_SCRIPTS, type IndicScriptDef } from './indicTables';

let engine: Gomanize | undefined;
let enabled = true;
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

/** Master switch: when off, lyrics stay in their original script. */
export function setRomanizationEnabled(value: boolean) {
  enabled = value;
  cache.clear();
}

export function isRomanizationEnabled(): boolean {
  return enabled;
}

function romanizeDevanagariRun(word: string): string {
  if (!engine) return word;
  const normalized = word.normalize('NFC').replace(/[\u200c\u200d]/gu, '');
  const known = cache.get(normalized);
  if (known !== undefined) return known;
  const result = spellings[normalized] ?? engine.translit(normalized);
  if (cache.size >= 2048) cache.clear();
  cache.set(normalized, result);
  return result;
}

/**
 * ISO-style transliteration for the other Brahmi-derived scripts, which
 * share the ISCII layout: a consonant carries an inherent 'a' unless a
 * virama or a vowel sign follows it, and chillu letters never carry one.
 * Predictable letter-by-letter output rather than guessed pronunciation.
 */
function transliterateRun(chars: string[], script: IndicScriptDef): string {
  const { consonants, vowels, vowelSigns, signs, chillu } = script;
  const offsetOf = (ch: string): number => ch.codePointAt(0)! - script.base;
  let out = '';
  let geminate = false;
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i]!;
    const off = offsetOf(ch);
    const chilluBase = chillu[off];
    if (chilluBase !== undefined) {
      out += chilluBase;
      geminate = false;
      continue;
    }
    const cons = consonants[off];
    if (cons !== undefined) {
      const doubled = geminate ? cons + cons : cons;
      geminate = false;
      const next = chars[i + 1];
      if (next !== undefined && signs[offsetOf(next)] === 'virama') {
        out += doubled;
      } else if (next !== undefined && vowelSigns[offsetOf(next)] !== undefined) {
        out += doubled + vowelSigns[offsetOf(next)];
        i += 1;
      } else {
        out += doubled + 'a';
      }
      continue;
    }
    const vowel = vowels[off];
    if (vowel !== undefined) {
      out += vowel;
      continue;
    }
    const vowelSign = vowelSigns[off];
    if (vowelSign !== undefined) {
      out += vowelSign;
      continue;
    }
    const sign = signs[off];
    if (sign === 'addak') {
      geminate = true;
      continue;
    }
    if (sign !== undefined && sign !== 'virama') out += sign;
  }
  return out;
}

/**
 * Display-only conversion: original LRC files, metadata and timestamps
 * stay intact. Devanagari (Hindi) goes through the phonetic engine;
 * Bengali, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada and
 * Malayalam use the generic transliterator. Everything else — Latin,
 * Arabic/Urdu, CJK, digits, danda punctuation — passes through.
 */
export function romanizeHindi(text: string): string {
  if (!enabled || !text) return text;
  let out = '';
  let runChars: string[] = [];
  let runScript: IndicScriptDef | null = null;
  let runDevanagari = false;
  const flush = (): void => {
    if (runChars.length === 0) return;
    if (runDevanagari) {
      out += romanizeDevanagariRun(runChars.join(''));
    } else if (runScript) {
      const word = runChars.join('').normalize('NFC');
      const known = cache.get(word);
      if (known !== undefined) {
        out += known;
      } else {
        const result = transliterateRun([...word], runScript);
        if (cache.size >= 2048) cache.clear();
        cache.set(word, result);
        out += result;
      }
    } else {
      out += runChars.join('');
    }
    runChars = [];
    runScript = null;
    runDevanagari = false;
  };

  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp === 0x200c || cp === 0x200d) {
      if (runChars.length === 0) out += ch;
      continue;
    }
    if (cp === 0x0964 || cp === 0x0965) {
      flush();
      out += ch;
      continue;
    }
    const isDevanagari =
      cp >= 0x0900 && cp <= 0x097f && !(cp >= 0x0966 && cp <= 0x096f);
    if (isDevanagari) {
      if (runScript) flush();
      runDevanagari = true;
      runChars.push(ch);
      continue;
    }
    const script =
      INDIC_SCRIPTS.find(
        (candidate) =>
          cp >= candidate.base &&
          cp < candidate.base + 0x80 &&
          !(cp - candidate.base >= 0x66 && cp - candidate.base <= 0x6f),
      ) ?? null;
    if (script) {
      if (runDevanagari) flush();
      if (runScript && runScript !== script) flush();
      runScript = script;
      runChars.push(ch);
      continue;
    }
    flush();
    out += ch;
  }
  flush();
  return out;
}
