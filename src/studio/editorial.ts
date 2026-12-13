import type { LyricLine } from '@/features/lyrics/lrcParser';
import { estimatedSingDurationMs, findActiveLineIndex } from '@/features/lyrics/timeline';

export function lyricSeed(text:string) {
  let seed=2166136261;
  for(const char of text) seed=Math.imul(seed^char.codePointAt(0)!,16777619);
  return seed>>>0;
}
const ease=(n:number)=>1-Math.pow(1-Math.max(0,Math.min(1,n)),3);
const connector=/^(a|an|the|and|or|but|if|then|to|of|in|on|with|without|i|i'll|you|it|is|be)$/i;
const expressive=/^(love|leave|stay|alone|lonely|hold|fall|fly|dream|lost|heart|cry|never|forever|away|trace|light|dark|home)$/i;
const wordScore=(word:string)=>{const clean=word.replace(/[^\p{L}'’]/gu,'');return connector.test(clean)?0:clean.length+(expressive.test(clean)?20:0);};

export function editorialFrame(lines:LyricLine[],time:number,seed:number) {
  const index=findActiveLineIndex(lines,time);
  const line=lines[index];
  if(!line || !line.words.length || (index===lines.length-1 && time>=line.startMs+6000))return null;
  const end=lines[index+1]?.startMs??line.startMs+6000;
  const duration=Math.max(400,end-line.startMs);
  // Keep estimated word starts inside the sung portion so an instrumental
  // gap before the next line cannot drag this line's words late.
  const singDuration=estimatedSingDurationMs(lines,index,duration);
  const weights=line.words.map(word=>Math.max(2,word.length));
  const total=weights.reduce((a,b)=>a+b,0);
  let consumed=0;
  const starts=line.words.map((_,i)=>{
    const timing=line.wordTimings[i];
    const start=timing?.startMs??line.startMs+singDuration*.82*consumed/total;
    consumed+=weights[i]!;
    return start;
  });
  const emphasis=line.words.reduce((best,word,i)=>{
    return wordScore(word)>wordScore(line.words[best]!)?i:best;
  },0);
  const variant=line.words.length===1?0:expressive.test(line.words[emphasis]!.replace(/[^\p{L}]/gu,''))?2:(seed+lyricSeed(line.text)+index)%4;
  return {line,index,starts,emphasis,variant,progress:Math.min(1,(time-line.startMs)/duration)};
}

export function drawEditorial(c:CanvasRenderingContext2D,w:number,h:number,lines:LyricLine[],time:number,seed:number,reduced:boolean,showLyrics=true) {
  const frame=editorialFrame(lines,time,seed);
  const dark='#210004',pink='#b194a3';
  const inverse=!!frame && (frame.variant===1 || frame.variant===2 && time>=frame.starts[frame.emphasis]!);
  const bg=inverse?pink:dark,ink=inverse?dark:pink;
  c.clearRect(0,0,w,h);c.fillStyle=bg;c.fillRect(0,0,w,h);
  if(!frame)return '';
  const {line,starts,variant,emphasis}=frame;
  const reveal=(i:number)=>reduced?Number(time>=starts[i]!):ease((time-starts[i]!)/160);
  const base=Math.min(w,h*1.78);
  const draw=(text:string,x:number,y:number,size:number,font:string,alpha=1,tall=1,outline=false,color=ink)=>{
    if(!showLyrics)return;
    c.save();c.globalAlpha=alpha;c.fillStyle=color;c.strokeStyle=color;
    c.font=font+' '+size+'px "Cormorant Garamond",Georgia,serif';
    if(font==='sans')c.font='700 '+size+'px "Inter",sans-serif';
    c.textAlign='center';c.textBaseline='middle';
    const fit=Math.min(1,w*.88/Math.max(1,c.measureText(text).width));
    c.translate(x,y);c.scale(fit,tall);
    if(outline){c.lineWidth=Math.max(.6,base/1300);c.strokeText(text,0,0);}else c.fillText(text,0,0);
    c.restore();
  };
  if(variant===0 || line.words.length===1){
    let wordIndex=0;
    for(let i=0;i<starts.length;i++)if(starts[i]!<=time)wordIndex=i;
    const a=reveal(wordIndex);
    draw(line.words[wordIndex]!.toUpperCase(),w/2,h/2+(1-a)*h*.04,base*.23,'600',a,1.45,(seed+wordIndex)%3===0);
  }else if(variant===1){
    const groups: string[][]=[];
    for(let i=0;i<line.words.length;i+=4)groups.push(line.words.slice(i,i+4));
    const size=Math.min(base*.13,h*.62/Math.max(1,groups.length));
    groups.forEach((words,row)=>{
      const text=words.filter((_,i)=>time>=starts[row*4+i]!).join(' ');
      const active=Math.max(row*4,row*4+text.split(' ').length-1);
      const a=reveal(active);
      draw(text,w/2,h/2+(row-(groups.length-1)/2)*size*.95+(1-a)*size*.08,size,'700');
    });
  }else if(variant===2){
    const before=line.words.slice(0,emphasis).filter((_,i)=>time>=starts[i]!).join(' ');
    const after=line.words.slice(emphasis+1).filter((_,i)=>time>=starts[emphasis+1+i]!).join(' ');
    draw(before,w/2,h*.18,base*.075,'sans');
    const a=reveal(emphasis);
    const script=/\b(trace|dream|love|heart)\b/i.test(line.words[emphasis]!);
    draw(line.words[emphasis]!.toUpperCase(),w/2,h*.49+(1-a)*h*.06,base*.23,'600',a*(script?.18:1),1.35);
    draw(after,w/2,h*.82,base*.075,'sans');
    if(script){
      draw(line.words[emphasis]!,w/2,h*.51,base*.15,'italic 300',a,1,false,ink);
    }
  }else{
    const a=reduced?1:ease((time-line.startMs)/300);
    c.fillStyle=ink;
    for(let i=0;i<9;i++){c.beginPath();c.arc(w*i/8,-h*.12+(a*h*.12),w/11,0,Math.PI*2);c.fill();}
    c.save();c.translate(w*.88,h*.28);c.rotate(a*.3);c.beginPath();
    for(let i=0;i<24;i++){const angle=i*Math.PI/12,r=base*(i%2?.018:.035);const x=Math.cos(angle)*r,y=Math.sin(angle)*r;if(i)c.lineTo(x,y);else c.moveTo(x,y);}c.closePath();c.fill();c.restore();
    const split=Math.max(1,Math.floor(line.words.length/2));
    draw(line.words.slice(0,split).filter((_,i)=>time>=starts[i]!).join(' '),w/2,h*.48,base*.11,'sans');
    const second=line.words.slice(split).filter((_,i)=>time>=starts[split+i]!).join(' ');
    if(second){const slide=reduced?1:ease((time-starts[split]!)/240);c.fillStyle=pink;c.fillRect(0,h*(1-.28*slide),w,h*.28);draw(second,w/2,h*(1-.15*slide),base*.105,'700',slide,1,false,dark);}
  }
  return showLyrics?line.text:'';
}
