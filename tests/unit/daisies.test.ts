import { describe, expect, it } from 'vitest';
import { gardenPlan, gardenPlants, groundHeight } from '@/studio/daisies';
import { readLook } from '@/studio/scenes';

describe('lyric-driven paper garden',()=>{
  it('keeps every root in its soil bed while the flower heads sway',()=>{
    for(const [w,h] of [[1280,720],[720,1280],[860,400]]) {
      const plan=gardenPlan('love in the meadow',42);
      const a=gardenPlants(plan,w!,h!,0,false),b=gardenPlants(plan,w!,h!,2300,false);
      a.forEach((plant,i)=>{
        expect(plant.rootY).toBeGreaterThan(h!*groundHeight(plant.rootX/w!,plant.layer,plan.arrangement));
        expect(plant.rootY).toBeLessThan(h!);
        expect(plant.tipY-plant.radius).toBeGreaterThan(0);
        expect(plant.tipY).toBeLessThan(plant.rootY);
        expect([b[i]!.rootX,b[i]!.rootY]).toEqual([plant.rootX,plant.rootY]);
      });
      expect(a.map(p=>p.tipX)).not.toEqual(b.map(p=>p.tipX));
      expect(gardenPlants(plan,w!,h!,0,true)).toEqual(gardenPlants(plan,w!,h!,2300,true));
    }
  });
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
