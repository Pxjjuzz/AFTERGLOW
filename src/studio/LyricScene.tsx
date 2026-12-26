import { useEffect,useRef,type RefObject } from 'react';
import { parseLrc } from '@/features/lyrics/lrcParser';
import { drawEditorial,lyricSeed } from './editorial';
import { createConstellationV2 } from './constellationV2';
import { drawDaisies } from './daisies';
import { createCutout } from './cutout';
import { createOrbScene } from './orb';
import type { Signal } from './Stage';
import type { Look } from './scenes';

export function LyricScene({signal,look,paused}:{signal:RefObject<Signal>;look:Look;paused:boolean}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const label=useRef<HTMLSpanElement>(null);
  const frozen=useRef<number|null>(null);
  useEffect(()=>{
    const el=canvas.current,ctx=el?.getContext('2d');
    if(!el||!ctx)return;
    let source='',lines:import('@/features/lyrics/lrcParser').LyricLine[]=[],seed=0,id=0,last=0,disposed=false;
    const reduced=look.reduced||matchMedia('(prefers-reduced-motion: reduce)').matches;
    const orb=look.lyricStyle==='orb'?createOrbScene():null;
    const cutout=look.lyricStyle==='cutout'?createCutout():null;
    const draw=cutout?cutout.draw:orb?orb.draw:look.lyricStyle==='starsV2'?createConstellationV2(look):look.lyricStyle==='daisies'?drawDaisies:drawEditorial;
    let renderedTime=NaN;
    let assetsReady=false;
    const schedule=()=>{
      if(!id && !disposed && assetsReady && !document.hidden)id=requestAnimationFrame(paint);
    };
    const paint=(now:number)=>{
      id=0;
      if(document.hidden)return;
      if(now-last<1000/look.fps-1){schedule();return;}
      last=now;
      const sample=signal.current;
      if(sample.lrc!==source){renderedTime=NaN;source=sample.lrc;const parsed=parseLrc(source);lines=parsed.ok?parsed.lyrics.lines:[];seed=lyricSeed(source);frozen.current=null;}
      const time=sample.time*1000+(sample.playing?Math.max(0,Date.now()-sample.at):0)-look.offset;
      if(!paused)frozen.current=null;else frozen.current??=time;
      // Keep polling the playback ref for seeks, but reuse unchanged pixels.
      if(!paused)schedule();
      const position=frozen.current??time;
      if(position===renderedTime)return;
      renderedTime=position;
      const text=draw(ctx,el.clientWidth,el.clientHeight,lines,position,seed,reduced,look.lyrics,sample.audio.level);
      if(look.lyricStyle==='starsV2' && !sample.playing)el.dataset.position=String(frozen.current??time);
      if(label.current&&label.current.textContent!==text)label.current.textContent=text;
    };
    const resize=()=>{const d=Math.min(devicePixelRatio,2);el.width=Math.max(1,Math.round(el.clientWidth*d));el.height=Math.max(1,Math.round(el.clientHeight*d));ctx.setTransform(d,0,0,d,0,0);renderedTime=NaN;schedule();};
    const observer=new ResizeObserver(resize);observer.observe(el);resize();
    document.addEventListener('visibilitychange',schedule);
    let watchedTime=signal.current.time;
    let watch=0;
    if(paused)watch=window.setInterval(()=>{
      if(disposed||document.hidden)return;
      const sample=signal.current;
      if(sample.lrc!==source){schedule();return;}
      // A paused preview should stay still while the track plays, but an external
      // seek while playback is stopped must release the frozen frame.
      if(!sample.playing&&sample.time!==watchedTime){frozen.current=null;schedule();}
      watchedTime=sample.time;
    },250);
    const ready=cutout?cutout.ready:Promise.all(['500','600','700','800'].map(weight=>document.fonts.load(weight+' 48px "SF Pro Display"'))).then(()=>Promise.all(['600','700','italic 300'].map(weight=>document.fonts.load(weight+' 48px "Cormorant Garamond"')))).then(()=>document.fonts.load('700 48px "Inter"'));
    void ready.finally(()=>{assetsReady=true;schedule();});
    return ()=>{disposed=true;document.removeEventListener('visibilitychange',schedule);observer.disconnect();cancelAnimationFrame(id);window.clearInterval(watch);};
  },[signal,look,paused]);
  return <><canvas className="studio-canvas" ref={canvas} data-testid={look.lyricStyle+'-lyrics'}/><span ref={label} className="sr-only" data-testid="active-lyric" aria-live="polite"/></>;
}
