import { describe, expect, it } from 'vitest';
import { parseLrc } from '@/features/lyrics/lrcParser';
import { editorialFrame, lyricSeed } from '@/studio/editorial';
import { readLook } from '@/studio/scenes';
import { layoutVisionWords } from '@/studio/vision';

function lines(source:string) {
  const parsed=parseLrc(source);
  if(!parsed.ok)throw Error('Invalid fixture');
  return parsed.lyrics.lines;
}
describe('editorial choreography',()=>{
  it('preserves word timestamps and reproduces the same frame after seeking',()=>{
    const source=lines('[00:01.00]<00:01.00>Please <00:02.20>stay\n[00:04.00]With me');
    const first=editorialFrame(source,2500,42);
    editorialFrame(source,5000,42);
    expect(editorialFrame(source,2500,42)).toEqual(first);
    expect(first?.starts).toEqual([1000,2200]);
    expect(first?.emphasis).toBe(1);
  });
  it('does not show future lyrics or leave the final phrase indefinitely',()=>{
    const source=lines('[00:02.00]One phrase');
    expect(editorialFrame(source,1999,1)).toBeNull();
    expect(editorialFrame(source,8000,1)).toBeNull();
  });
  it('infers ordered pacing within the line and varies song choreography',()=>{
    const source=lines('[00:00.00]A quieter little moment\n[00:04.00]Another phrase');
    const frame=editorialFrame(source,1000,1)!;
    expect(frame.starts[0]).toBe(0);
    expect(frame.starts.every((t,i)=>t<4000&&(i===0||t>frame.starts[i-1]!))).toBe(true);
    expect(new Set([1,2,3,4].map(seed=>editorialFrame(source,1000,seed)?.variant)).size).toBe(4);
    expect(lyricSeed('song one')).not.toBe(lyricSeed('song two'));
    expect(readLook({lyricStyle:'editorial'}).lyricStyle).toBe('editorial');
  });
  it('accepts the vision type and defaults backgrounds off',()=>{
    expect(readLook({lyricStyle:'vision'}).lyricStyle).toBe('vision');
    expect(readLook({}).background).toBe(false);
    expect(readLook({}).romanize).toBe(true);
    expect(readLook({}).edgeLighting).toBe(true);
    expect(readLook({background:true,romanize:false,edgeLighting:false})).toMatchObject({background:true,romanize:false,edgeLighting:false});
  });
  it('fits vision phrases on one line by shrinking the font',()=>{
    const short=layoutVisionWords(['Stay'],[80],60,400);
    expect(short.fontSize).toBe(60);
    expect(short.words[0]?.x).toBe(0);
    const wide=layoutVisionWords(['Every','song','creates','its','own','universe'],[140,120,190,80,110,230],60,400);
    expect(wide.words.every((_,i)=>i===0||wide.words[i-1]!.x<wide.words[i]!.x)).toBe(true);
    expect(wide.width).toBeCloseTo(400, 5);
    expect(wide.fontSize).toBeLessThan(60);
    expect(wide.gap).toBeCloseTo(wide.fontSize*0.22, 5);
  });
});
