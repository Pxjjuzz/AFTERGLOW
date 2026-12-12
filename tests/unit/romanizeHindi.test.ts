import { beforeAll, describe, expect, it } from 'vitest';
import { load } from '@budhash/gomanize';
import { romanizeHindi, setHindiRomanizer } from '@/features/lyrics/romanizeHindi';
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
