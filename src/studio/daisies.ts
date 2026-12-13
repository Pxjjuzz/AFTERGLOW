import type { LyricLine } from '@/features/lyrics/lrcParser';
import { editorialFrame, lyricSeed } from './editorial';

export type GardenMood = 'sunny' | 'tender' | 'rain' | 'night';
const palettes = {
  sunny: { paper:'#eee8ce', hill:'#d4dcb6', leaf:'#48643b', light:'#789253', ink:'#30452c', center:'#dba53c' },
  tender: { paper:'#f0ded5', hill:'#d5d9bb', leaf:'#526d47', light:'#82996b', ink:'#3c5035', center:'#dca85c' },
  rain: { paper:'#dce5dc', hill:'#becfc1', leaf:'#375e53', light:'#708b70', ink:'#24473d', center:'#c8a35b' },
  night: { paper:'#283f39', hill:'#345249', leaf:'#66876a', light:'#8ea581', ink:'#314839', center:'#d6b76f' },
};
const tau = Math.PI * 2;
const ease = (n:number) => 1-Math.pow(1-Math.max(0,Math.min(1,n)),3);
const noise = (seed:number, index:number) => (lyricSeed(`${seed}:${index}`)%10000)/10000;

export function gardenPlan(text:string, songSeed:number) {
  const words = new Set(text.toLowerCase().match(/[\p{L}]+/gu) ?? []);
  const has = (list:string) => list.split(' ').some(word=>words.has(word));
  const mood:GardenMood = has('rain tears cry crying storm baarish barish aansu rona') ? 'rain'
    : has('night dark moon lonely alone lost raat andhera tanha akela') ? 'night'
    : has('love heart kiss hold together pyaar pyar dil ishq mohabbat saath') ? 'tender' : 'sunny';
  const seed = lyricSeed(text) ^ songSeed;
  return { mood, seed, arrangement: Math.abs(seed)%3, flowers: 12+Math.min(12,words.size), palette:palettes[mood] };
}

type GardenPlan = ReturnType<typeof gardenPlan>;

function leaf(c:CanvasRenderingContext2D,x:number,y:number,size:number,angle:number,color:string) {
  c.save(); c.translate(x,y); c.rotate(angle);
  c.beginPath(); c.moveTo(0,0);
  c.quadraticCurveTo(size*.1,-size*.64,size,-size*.08);
  c.quadraticCurveTo(size*.55,size*.44,0,0);
  c.fillStyle=color; c.fill();
  c.strokeStyle='#f6f0d536'; c.lineWidth=Math.max(.5,size*.025);
  c.beginPath(); c.moveTo(0,0); c.lineTo(size*.77,-size*.07); c.stroke(); c.restore();
}

function daisy(c:CanvasRenderingContext2D,x:number,y:number,r:number,rotation:number,bloom:number,center:string) {
  if(bloom<=0)return;
  c.save(); c.translate(x,y); c.rotate(rotation); c.scale(bloom,bloom);
  // Offset silhouettes give the cut paper a shallow, directional shadow.
  for(let layer=0;layer<2;layer++) {
    c.save(); if(!layer)c.translate(r*.09,r*.13);
    for(let i=0;i<11;i++) {
      c.save(); c.rotate(i*tau/11);
      c.beginPath(); c.moveTo(-r*.13,-r*.1); c.lineTo(-r*.24,-r*.62);
      c.quadraticCurveTo(-r*.21,-r*1.02,r*.01,-r);
      c.lineTo(r*.16,-r*.91); c.quadraticCurveTo(r*.28,-r*.6,r*.12,-r*.1);
      c.closePath(); c.fillStyle=layer?(i%3===0?'#e9e5d5':'#fff9e8'):'#182d2425'; c.fill();
      c.restore();
    }
    c.restore();
  }
  c.fillStyle=center; c.beginPath(); c.arc(0,0,r*.28,0,tau); c.fill();
  c.fillStyle='#76592f55';
  for(let i=0;i<9;i++){const a=i*2.4, rr=Math.sqrt(i/9)*r*.21;c.beginPath();c.arc(Math.cos(a)*rr,Math.sin(a)*rr,r*.025,0,tau);c.fill();}
  c.restore();
}

const textures = new WeakMap<CanvasRenderingContext2D, CanvasPattern>();
function paperGrain(c:CanvasRenderingContext2D,w:number,h:number) {
  let pattern=textures.get(c);
  if(!pattern) {
    const tile=document.createElement('canvas'); tile.width=180; tile.height=180;
    const p=tile.getContext('2d')!;
    for(let i=0;i<700;i++) {
      p.fillStyle=i%2?'#ffffff18':'#384a3010';
      p.fillRect(noise(27,i)*180,noise(39,i)*180,1,noise(65,i)*2+.5);
    }
    pattern=c.createPattern(tile,'repeat')!; textures.set(c,pattern);
  }
  c.fillStyle=pattern;c.fillRect(0,0,w,h);
}

function garden(c:CanvasRenderingContext2D,w:number,h:number,plan:GardenPlan,time:number,reduced:boolean,pulse:number) {
  const {palette,seed,arrangement}=plan;
  const unit=Math.min(w,h*1.6);
  const clock=reduced?0:time/1000;
  c.fillStyle=palette.paper;c.fillRect(0,0,w,h);
  // Overlapping, uneven paper hills leave a quiet centre for the lyric cards.
  for(let layer=0;layer<3;layer++) {
    c.beginPath();c.moveTo(0,h);
    for(let i=0;i<=12;i++) {
      const x=w*i/12,y=h*(.9+layer*.035)-Math.sin(i*.65+layer)*h*.025;
      c.lineTo(x,y);
    }
    c.lineTo(w,h);c.closePath();c.fillStyle=layer===0?palette.hill:layer===1?palette.light:palette.leaf;c.fill();
  }
  c.fillStyle=plan.mood==='night'?'#f2e4b5':'#edcb7655';
  c.beginPath();c.arc(w*.82,h*.16,unit*.045,0,tau);c.fill();
  if(plan.mood==='night') {
    c.fillStyle=palette.paper;c.beginPath();c.arc(w*.835,h*.145,unit*.04,0,tau);c.fill();
  }
  for(let i=0;i<plan.flowers;i++) {
    const n=noise(seed,i), side=i%2===0?-1:1;
    let x=w*(.025+n*.95), y=h*(.79+noise(seed,i+80)*.18);
    if(arrangement===1 || i<8) { x=w*(side===-1?.035+noise(seed,i+30)*.13:.835+noise(seed,i+30)*.13); y=h*(.18+noise(seed,i+60)*.75); }
    if(arrangement===2 && i>=8) x=w*(.15+n*.7);
    const r=unit*(.021+noise(seed,i+100)*.024);
    const sway=Math.sin(clock*.7+i*1.9)*unit*.007;
    const tipX=x+sway,tipY=y;
    const stemLength=h*(.12+noise(seed,i+40)*.19);
    c.strokeStyle=palette.leaf;c.lineWidth=Math.max(2,unit*.003);
    c.beginPath();c.moveTo(x,h>y+stemLength?y+stemLength:h*1.04);
    c.quadraticCurveTo(x-side*r*.8,y+r*2,tipX,tipY);c.stroke();
    for(let j=0;j<3;j++) leaf(c,x+(j%2?sway*.5:0),y+r*(1.3+j*.9),r*(1.1+j*.1),j%2?-.55:Math.PI+.4,j%2?palette.light:palette.leaf);
    const bloom=reduced?1:.92+.08*Math.sin(clock*.55+i)+pulse*.04;
    daisy(c,tipX,tipY,r,(n-.5)*.7+Math.sin(clock*.45+i)*.07,bloom,palette.center);
  }
  if(plan.mood==='rain') {
    c.strokeStyle='#577c6a35';c.lineWidth=2;
    for(let i=0;i<18;i++) {
      const x=w*noise(seed,i+200);if(x>w*.2&&x<w*.8)continue;
      const y=((noise(seed,i+240)+(reduced?0:clock*.055))%1)*h;
      c.beginPath();c.moveTo(x,y);c.lineTo(x-3,y+9);c.stroke();
    }
  }
  paperGrain(c,w,h);
}

function lyricCards(c:CanvasRenderingContext2D,w:number,h:number,frame:NonNullable<ReturnType<typeof editorialFrame>>,time:number,reduced:boolean,seed:number) {
  const {line,starts,emphasis}=frame;
  let size=Math.min(w*.065,h*.12);
  const maxWidth=w*.67, gap=Math.max(5,w*.009);
  let rows:{index:number;width:number}[][]=[];
  for(let attempt=0;attempt<12;attempt++) {
    c.font=`700 ${size}px "Cormorant Garamond",Georgia,serif`;
    rows=[[]];let width=0;
    line.words.forEach((word,index)=>{
      const cardWidth=Math.min(maxWidth,c.measureText(word).width+size*.55);
      if(width+cardWidth>maxWidth && rows[rows.length-1]!.length){rows.push([]);width=0;}
      rows[rows.length-1]!.push({index,width:cardWidth});width+=cardWidth+gap;
    });
    if(rows.length*size*1.55<h*.55)break;
    size*=.82;
  }
  rows.forEach((row,rowIndex)=>{
    const width=row.reduce((sum,word)=>sum+word.width,0)+(row.length-1)*gap;
    let x=(w-width)/2;
    const y=h*.47+(rowIndex-(rows.length-1)/2)*size*1.55;
    for(const word of row) {
      const a=reduced?Number(time>=starts[word.index]!):ease((time-starts[word.index]!)/420);
      if(a>0) {
        c.save();c.translate(x+word.width/2,y+(1-a)*size*.8);
        c.rotate((noise(seed,word.index)-.5)*.075+(reduced?0:(1-a)*.12));c.globalAlpha=a;
        const cardH=size*1.22, left=-word.width/2;
        for(let layer=0;layer<2;layer++) {
          c.save();if(!layer)c.translate(size*.045,size*.07);
          c.beginPath();c.moveTo(left,-cardH/2);
          for(let j=1;j<=8;j++)c.lineTo(left+word.width*j/8,-cardH/2+noise(seed,word.index*11+j)*size*.045);
          c.lineTo(word.width/2,cardH/2);
          for(let j=7;j>=0;j--)c.lineTo(left+word.width*j/8,cardH/2-noise(seed,word.index*17+j)*size*.05);
          c.closePath();c.fillStyle=layer?(word.index===emphasis?'#f4d894':'#fff8e5'):'#1b382b30';c.fill();c.restore();
        }
        c.fillStyle='#30452c';c.font=`700 ${size}px "Cormorant Garamond",Georgia,serif`;
        c.textAlign='center';c.textBaseline='middle';
        c.fillText(line.words[word.index]!,0,-size*.035,word.width-size*.3);
        c.restore();
      }
      x+=word.width+gap;
    }
  });
}

export function drawDaisies(c:CanvasRenderingContext2D,w:number,h:number,lines:LyricLine[],time:number,seed:number,reduced:boolean,showLyrics=true) {
  const frame=editorialFrame(lines,time,seed);
  const plan=gardenPlan(frame?.line.text??'',seed);
  const blend=frame&&!reduced?ease((time-frame.line.startMs)/650):1;
  let pulse=0;
  if(frame&&!reduced)for(const start of frame.starts)if(time>=start&&time<start+500)pulse=Math.max(pulse,1-(time-start)/500);
  c.clearRect(0,0,w,h);
  if(blend<1)garden(c,w,h,gardenPlan(lines[(frame?.index??0)-1]?.text??'',seed),time,reduced,0);
  c.save();c.globalAlpha=blend;garden(c,w,h,plan,time,reduced,pulse);c.restore();
  if(frame&&showLyrics)lyricCards(c,w,h,frame,time,reduced,plan.seed);
  return frame&&showLyrics?frame.line.text:'';
}
