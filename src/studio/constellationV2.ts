import { mulberry32 } from '@/features/constellation/layout';
import type { LyricLine } from '@/features/lyrics/lrcParser';
import { editorialFrame } from './editorial';
import type { Look } from './scenes';

type Context = CanvasRenderingContext2D;
const clamp = (x:number) => Math.min(1,Math.max(0,x));
const ease = (x:number) => 1-(1-clamp(x))**3;

// Two copies of one periodic strip let each side sample across the seam.
// The depth profile combines a fine core, a tight halo and a long diffuse tail.
function rimTexture(look:Look) {
  const strip=document.createElement('canvas');
  strip.width=4096;
  strip.height=96;
  const ctx=strip.getContext('2d')!;
  const pixels=ctx.createImageData(2048,96);
  const gold=parseInt(look.v2Gold.slice(1),16);
  for(let x=0;x<2048;x++){
    const wave=(center:number,width:number)=>{
      const d=Math.abs(x/2048-center);
      return Math.exp(-((Math.min(d,1-d)/width)**2));
    };
    const light=wave(.13,.132)+.82*wave(.34,.079)+.65*wave(.94,.049);
    const peak=wave(.15,.027)+wave(.36,.036)+wave(.93,.018);
    for(let y=0;y<96;y++){
      const depth=y/(1.18+peak*1.3);
      const halo=.76*Math.exp(-depth/7)+.25*Math.exp(-depth/26);
      const power=look.v2Intensity*light*(.9*Math.exp(-y/2.3)+look.v2Bloom*halo);
      const i=(y*2048+x)*4;
      pixels.data[i]=gold>>16;
      pixels.data[i+1]=(gold>>8)&255;
      pixels.data[i+2]=gold&255;
      pixels.data[i+3]=255*clamp(power)*(1-y/96)**2;
    }
  }
  ctx.putImageData(pixels,0,0);
  ctx.putImageData(pixels,2048,0);
  return strip;
}

function drawRim(c:Context,strip:HTMLCanvasElement,w:number,h:number,phase:number){
  const perimeter=2*(w+h);
  const depth=Math.min(w,h)*.105;
  let distance=0;
  c.save();
  c.globalCompositeOperation='lighten';
  for(const length of [w,h,w,h]){
    const offset=(distance/perimeter+phase)%1;
    c.drawImage(strip,offset*2048,0,length/perimeter*2048,96,0,0,length,depth);
    c.translate(length,0);
    c.rotate(Math.PI/2);
    distance+=length;
  }
  c.restore();
}

interface NodeBox { x:number; y:number; half:number; top:number; bottom:number; side:number }
function arrange(c:Context,words:string[],seed:number,w:number,h:number,look:Look){
  const random=mulberry32(seed);
  const areaW=Math.min(w,h*1.95)*look.v2Scale;
  const areaH=Math.min(h,w*1.2)*look.v2Scale;
  let size=Math.min(w/52,h/31)*look.v2Scale;
  // Reserve each word's largest footprint, including the halo. Retry at a
  // smaller size for dense phrases or unusually long words.
  for(let retry=0;retry<60;retry++,size*=.91){
    const nodes:NodeBox[]=[];
    const active=size*look.v2Emphasis;
    c.font='700 '+active+'px "SF Pro Display", Inter, sans-serif';
    for(const word of words){
      const half=Math.max(size,c.measureText(word).width/2+size*.3);
      const reach=areaW*.39-half;
      if(reach<0)break;
      const previous=nodes.at(-1);
      const drift=nodes.reduce((sum,n)=>sum+n.x-w*.5,0);
      let best:NodeBox|undefined;
      let score=-Infinity;
      for(let attempt=0;attempt<100;attempt++){
        const x=w*.5+(random()*2-1)*reach*(previous?1:.2);
        const y=h*.54+(random()*2-1)*areaH*(previous ? .19 : .05);
        const side=attempt%3===0?-1:1;
        const top=y-(side===1?size:active*1.48+size);
        const bottom=y+(side===1?active*1.48+size:size);
        if(top<h*.075 || bottom>h*.925) continue;
        if(nodes.some(n=>Math.abs(n.x-x)<n.half+half && top<n.bottom && bottom>n.top))continue;
        const dx=previous?Math.abs(x-previous.x)/areaW:0;
        const dy=previous?Math.abs(y-previous.y)/areaH:0;
        const imbalance=Math.abs(drift+x-w*.5)/areaW;
        const quality=random()*.16-Math.abs(dx-.21)-Math.abs(dy-.16)-.55*imbalance;
        if(quality>score){best={x,y,half,side,top,bottom};score=quality;}
      }
      if(!best)break;
      nodes.push(best);
    }
    if(nodes.length===words.length)return {nodes,size};
  }
  return {nodes:[],size};
}

function star(c:Context,x:number,y:number,r:number){
  c.save();
  c.translate(x,y);
  c.beginPath();
  c.moveTo(0,-r);
  for(let i=0;i<4;i++){
    c.quadraticCurveTo(r*.19,-r*.19,r,0);
    c.rotate(Math.PI/2);
  }
  c.fill();
  c.restore();
}

export function createConstellationV2(look:Look){
  const strip=rimTexture(look);
  let key='',layout:ReturnType<typeof arrange>|undefined;
  let level=0,lastTime=-Infinity;
  return (c:Context,w:number,h:number,lines:LyricLine[],time:number,seed:number,reduced:boolean,lyrics:boolean,audio=0)=>{
    if(w<=0||h<=0)return '';
    c.fillStyle='#000';
    c.fillRect(0,0,w,h);
    const elapsed=time-lastTime;
    if(elapsed<0 || elapsed>250 || reduced)level=0;
    else level+=(clamp(audio)-level)*(1-Math.exp(-elapsed/300));
    lastTime=time;
    c.save();
    c.globalAlpha=.94+.06*level;
    drawRim(c,strip,w,h,reduced?0:((time*look.v2Speed/6200)%1+1)%1);
    c.restore();
    const frame=lyrics && editorialFrame(lines,time,seed);
    if(!frame)return '';
    const {line,starts,index,emphasis}=frame;
    const active=starts.reduce((last,start,i)=>time>=start?i:last,-1);
    if(active<0)return '';
    // Divide long lines evenly so a single word never gets stranded at the end.
    const count=Math.ceil(starts.length/Math.ceil(starts.length/12));
    const first=Math.floor(active/count)*count;
    const words=line.words.slice(first,first+count);
    const end=starts[first+count]??lines[index+1]?.startMs??line.startMs+6000;
    const fade=Math.min(190,Math.max(1,(end-starts[first+words.length-1]!)*.45));
    const opacity=reduced?1:clamp((end-time)/fade);
    const nextKey=[seed,index,first,w,h].join('/');
    if(!layout||key!==nextKey){
      key=nextKey;
      layout=arrange(c,words,seed^Math.imul(index+1,2654435761)^first,w,h,look);
    }
    const {nodes,size}=layout;
    const visible=nodes.slice(0,active-first+1);
    const enter=(i:number)=>reduced?1:ease((time-starts[first+i]!)/115);
    c.save();
    c.lineWidth=Math.max(.65,size*.052);
    c.strokeStyle=look.v2Gold;
    c.globalAlpha=.48*opacity;
    visible.forEach((node,i)=>{
      const prev=visible[i-1];
      if(!prev)return;
      const t=enter(i);
      c.beginPath();
      c.moveTo(prev.x,prev.y);
      c.lineTo(prev.x+(node.x-prev.x)*t,prev.y+(node.y-prev.y)*t);
      c.stroke();
    });
    c.textAlign='center';
    c.textBaseline='middle';
    visible.forEach(({x,y,side},i)=>{
      const current=first+i===active;
      const age=time-starts[first+i]!;
      const t=enter(i);
      const hold=first+i===emphasis ? .36 : 0;
      const focus=current?1:hold+(1-hold)*(reduced?0:1-ease((time-starts[first+i+1]!)/165));
      const font=size*(1+(look.v2Emphasis-1)*focus);
      const labelY=y+side*(size*.62+font*.78);
      c.font=(focus>.15?'700 ':'500 ')+font+'px "SF Pro Display", Inter, sans-serif';
      const width=c.measureText(words[i]!).width+size*.44;
      // Knock out only the line directly underneath each label.
      c.globalAlpha=1;
      c.fillStyle='#000';
      c.fillRect(x-width/2,labelY-font*.58,width,font*1.16);
      c.globalAlpha=opacity*t;
      c.fillStyle=look.v2Gold;
      if(current&&!reduced){
        const halo=clamp(age/530);
        c.globalAlpha*=.55*(1-halo);
        c.beginPath();
        c.arc(x,y,size*(.65+.47*ease(halo)),0,Math.PI*2);
        c.stroke();
      }
      c.globalAlpha=opacity*t*(.8+.2*focus);
      const pulse=current&&!reduced?Math.exp(-(((age-105)/72)**2)):0;
      star(c,x,y,size*(.42+.32*focus+.14*pulse)*t);
      c.globalAlpha=opacity*t*(.67+.33*focus);
      c.shadowColor=look.v2Gold;
      c.shadowBlur=font*.065*focus*look.v2Bloom;
      c.fillText(words[i]!,x,labelY);
      c.shadowBlur=0;
    });
    c.restore();
    return line.text;
  };
}
