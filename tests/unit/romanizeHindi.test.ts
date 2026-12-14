import { beforeAll, describe, expect, it } from 'vitest';
import { load } from '@budhash/gomanize';
import {
  romanizeHindi,
  setHindiRomanizer,
  setRomanizationEnabled,
} from '@/features/lyrics/romanizeHindi';
import { parseLrc } from '@/features/lyrics/lrcParser';

beforeAll(async () => setHindiRomanizer(await load()));

describe('automatic Romanized Hindi lyrics', () => {
  it('romanizes Hindi pronunciation without translating it', () => {
    expect(romanizeHindi('तुमसे करता हूँ प्यार')).toBe('tumse karta hoon pyaar');
    expect(romanizeHindi('मेरे दिल में तुम हो')).toBe('mere dil mein tum ho');
    expect(romanizeHindi('ज़िंदगी ख़्वाब नहीं')).toBe('zindagi khwaab nahin');
  });

  it('preserves English, existing Romanized Hindi, other scripts and punctuation', () => {
    const original = 'Tumse karta hu pyaar — Hello 世界 مرحبا';
    expect(romanizeHindi(original)).toBe(original);
    expect(romanizeHindi('Hello, तुम!\nतुमसे प्यार ❤️')).toBe('Hello, tum!\ntumse pyaar ❤️');
    expect(romanizeHindi('प्यार। १२३')).toBe('pyaar। १२३');
    expect(romanizeHindi(romanizeHindi('तुमसे प्यार'))).toBe('tumse pyaar');
  });

  it('handles decomposed nukta and joiners without leaving script fragments', () => {
    expect(romanizeHindi('ज़िंदगी')).toBe(romanizeHindi('ज़िंदगी'));
    expect(romanizeHindi('प्\u200dयार')).toBe('pyaar');
  });

  it('romanizes the other Indic scripts letter by letter', () => {
    // ISO-style output: long vowels stay written double (aa/ii/uu).
    expect(romanizeHindi('তুমি আমার ভালোবাসা')).toBe('tumi aamaara bhaalobaasaa');
    expect(romanizeHindi('ਤੁਸੀਂ ਮੇਰੇ ਪਿਆਰੇ')).toBe('tusiin meeree piaaree');
    expect(romanizeHindi('તમે મારા પ્રેમ')).toBe('tame maaraa prema');
    expect(romanizeHindi('ତୁମେ ମୋ ଭଲପାଇବା')).toBe('tume mo bhalapaaibaa');
    expect(romanizeHindi('நீ என் அன்பு')).toBe('nii en anpu');
    expect(romanizeHindi('నువ్వు నా ప్రేమ')).toBe('nuvvu naa preema');
    expect(romanizeHindi('ನೀನು ನನ್ನ ಪ್ರೀತಿ')).toBe('niinu nanna priiti');
    expect(romanizeHindi('നീ എന്റെ പ്രണയം')).toBe('nii enre pranayan');
    // Mixed lines keep their Latin, punctuation and digits untouched.
    expect(romanizeHindi('Baby, তুমি আমার! 123')).toBe('Baby, tumi aamaara! 123');
  });

  it('turning romanization off keeps the original script', () => {
    setRomanizationEnabled(false);
    try {
      expect(romanizeHindi('तुमसे प्यार')).toBe('तुमसे प्यार');
      expect(romanizeHindi('তুমি আমার')).toBe('তুমি আমার');
    } finally {
      setRomanizationEnabled(true);
    }
    expect(romanizeHindi('তুমি আমার')).toBe('tumi aamaara');
  });

  it('preserves every enhanced LRC timestamp, offset and source metadata', () => {
    const source = '[ti:प्यार]\n[offset:250]\n[00:10.00]<00:10.00>तुमसे <00:11.00>करता <00:12.00>हूँ <00:13.00>प्यार';
    const result = parseLrc(source);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lyrics.metadata.title).toBe('प्यार');
    const line = result.lyrics.lines[0]!;
    expect(line.text).toBe('tumse karta hoon pyaar');
    expect(line.words).toEqual(['tumse', 'karta', 'hoon', 'pyaar']);
    expect(line.startMs).toBe(10250);
    expect(line.wordTimings).toEqual([
      { text: 'tumse', startMs: 10250 }, { text: 'karta', startMs: 11250 },
      { text: 'hoon', startMs: 12250 }, { text: 'pyaar', startMs: 13250 },
    ]);
    expect(source).toContain('<00:13.00>प्यार');
  });
});
