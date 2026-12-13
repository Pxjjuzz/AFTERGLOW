import { describe, expect, it } from 'vitest';
import { gardenPlan } from '@/studio/daisies';
import { readLook } from '@/studio/scenes';

describe('lyric-driven paper garden',()=>{
  it('responds to English and Romanized Hindi lyric imagery',()=>{
    expect(gardenPlan('rain is falling',1).mood).toBe('rain');
    expect(gardenPlan('raat mein tanha',1).mood).toBe('night');
    expect(gardenPlan('tumse karta hoon pyaar',1).mood).toBe('tender');
    expect(gardenPlan('the morning shines',1).mood).toBe('sunny');
    expect(gardenPlan('train of thought',1).mood).toBe('sunny');
  });
  it('reproduces a garden on replay and varies it between songs and phrases',()=>{
    const first=gardenPlan('we bloom together',42);
    expect(gardenPlan('we bloom together',42)).toEqual(first);
    expect(gardenPlan('we bloom together',43).seed).not.toBe(first.seed);
    expect(gardenPlan('we dance together',42).seed).not.toBe(first.seed);
    expect(gardenPlan('word '.repeat(1000),42).flowers).toBeLessThanOrEqual(24);
    expect(readLook({lyricStyle:'daisies'}).lyricStyle).toBe('daisies');
  });
});
