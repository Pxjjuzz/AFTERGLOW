import { useEffect, useRef, useState, type RefObject } from 'react';
import { ConstellationRenderer } from '@/features/constellation/ConstellationRenderer';
import { parseLrc } from '@/features/lyrics/lrcParser';
import { LyricTimeline } from '@/features/lyrics/timeline';
import type { Signal } from './Stage';
import type { Look } from './scenes';

export function StarLyrics({signal,look,paused}:{signal:RefObject<Signal>;look:Look;paused:boolean}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const [lrc,setLrc]=useState(signal.current.lrc);
  const [line,setLine]=useState('');
  useEffect(()=>{
    const timer=setInterval(()=>setLrc(prev=>{
      const next=signal.current.lrc;
      return next===prev?prev:next;
    }),100);
    return ()=>clearInterval(timer);
  },[signal]);
  useEffect(()=>{
    const parsed=parseLrc(lrc);
    if(!canvas.current || !parsed.ok)return;
    const renderer=new ConstellationRenderer({
      canvas:canvas.current,
      timeline:new LyricTimeline(parsed.lyrics,{durationMs:0,offsetMs:look.offset,wordReveal:'sequential'}),
      style:'constellation',intensity:look.intensity,reducedMotion:look.reduced,fps:look.fps,
      transparent:true,lyricsOnly:true,edgeLighting:look.edgeLighting,
      sample:()=>({time:signal.current.time+(signal.current.playing?Math.max(0,Date.now()-signal.current.at)/1000:0),playing:signal.current.playing&&!paused,ended:false}),
      levels:()=>signal.current.audio,
      onLineChange:(_,line)=>setLine(line?.text??''),
    });
    renderer.start();
    if(paused)renderer.stop();
    return ()=>renderer.destroy();
  },[lrc,look.offset,look.intensity,look.reduced,look.fps,look.romanize,look.edgeLighting,paused,signal]);
  return <><canvas ref={canvas} className="studio-canvas" data-testid="star-lyrics"/><span className="sr-only" data-testid="active-lyric" aria-live="polite">{line}</span></>;
}
