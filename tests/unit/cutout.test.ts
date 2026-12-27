import { expect, it } from 'vitest';
import { cutoutTheme } from '@/studio/cutout';

it('selects whole-word imagery across scripts and prefers heartbreak to love',()=>{
  expect(cutoutTheme('tumse karta hoon pyaar')).toContain('rose');
  expect(cutoutTheme('दिल में दर्द')).toContain('broken');
  expect(cutoutTheme('A broken heart')).toContain('tear');
  expect(cutoutTheme('The moon!')).toContain('star');
  expect(cutoutTheme('DREAMS')).toContain('moon');
  expect(cutoutTheme('training on a highway')).toBeUndefined();
});
