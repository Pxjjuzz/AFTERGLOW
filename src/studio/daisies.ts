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

type LeafSprite = { canvas: HTMLCanvasElement; left: number; top: number; size: number };
type DaisySprite = { canvas: HTMLCanvasElement; center: number; radius: number };
const leafSprites = new Map<string, LeafSprite>();
const daisySprites = new Map<string, DaisySprite>();

function spriteResolution(needed: number): number {
  let size = 8;
  while (size < needed && size < 256) size *= 2;
  return size;
}

function rememberSprite<T>(cache: Map<string, T>, key: string, sprite: T): T {
  cache.set(key, sprite);
  while (cache.size > 32) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
  return sprite;
}

function leafSprite(color: string, size: number): LeafSprite | null {
  const key = `${color}|${size}`;
  const cached = leafSprites.get(key);
  if (cached) return cached;
  const pad = size * 0.12 + 2;
  const left = -pad, top = -size * 0.72 - pad;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(size + pad * 2);
  canvas.height = Math.ceil(size * 1.2 + pad * 2);
  const c = canvas.getContext('2d');
  if (!c) return null;
  c.translate(-left, -top);
  c.beginPath(); c.moveTo(0, 0);
  c.quadraticCurveTo(size * .1, -size * .64, size, -size * .08);
  c.quadraticCurveTo(size * .55, size * .44, 0, 0);
  c.fillStyle = color; c.fill();
  c.strokeStyle = '#f6f0d536'; c.lineWidth = Math.max(.5, size * .025);
  c.beginPath(); c.moveTo(0, 0); c.lineTo(size * .77, -size * .07); c.stroke();
  return rememberSprite(leafSprites, key, { canvas, left, top, size });
}

function leaf(c: CanvasRenderingContext2D, x: number, y: number, size: number, angle: number, color: string) {
  const resolution = spriteResolution(size * (Math.abs(c.getTransform().a) || 1));
  const sprite = leafSprite(color, resolution);
  if (!sprite) return;
  const ratio = size / sprite.size;
  c.save(); c.translate(x, y); c.rotate(angle);
  c.drawImage(
    sprite.canvas,
    sprite.left * ratio,
    sprite.top * ratio,
    sprite.canvas.width * ratio,
    sprite.canvas.height * ratio,
  );
  c.restore();
}

function daisySprite(center: string, radius: number): DaisySprite | null {
  const key = `${center}|${radius}`;
  const cached = daisySprites.get(key);
  if (cached) return cached;
  const pad = Math.ceil(radius * 0.3);
  const side = Math.ceil((radius + pad) * 2);
  const canvas = document.createElement('canvas');
  canvas.width = side; canvas.height = side;
  const c = canvas.getContext('2d');
  if (!c) return null;
  c.translate(side / 2, side / 2);
  const r = radius;
  // Offset silhouettes give the cut paper a shallow, directional shadow.
  for (let layer = 0; layer < 2; layer++) {
    c.save(); if (!layer) c.translate(r * .09, r * .13);
    for (let i = 0; i < 11; i++) {
      c.save(); c.rotate(i * tau / 11);
      c.beginPath(); c.moveTo(-r * .13, -r * .1); c.lineTo(-r * .24, -r * .62);
      c.quadraticCurveTo(-r * .21, -r * 1.02, r * .01, -r);
      c.lineTo(r * .16, -r * .91); c.quadraticCurveTo(r * .28, -r * .6, r * .12, -r * .1);
      c.closePath(); c.fillStyle = layer ? (i % 3 === 0 ? '#e9e5d5' : '#fff9e8') : '#182d2425'; c.fill();
      c.restore();
    }
    c.restore();
  }
  c.fillStyle = center; c.beginPath(); c.arc(0, 0, r * .28, 0, tau); c.fill();
  c.fillStyle = '#76592f55';
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, rr = Math.sqrt(i / 9) * r * .21;
    c.beginPath(); c.arc(Math.cos(a) * rr, Math.sin(a) * rr, r * .025, 0, tau); c.fill();
  }
  return rememberSprite(daisySprites, key, { canvas, center: side / 2, radius });
}

function daisy(c: CanvasRenderingContext2D, x: number, y: number, r: number, rotation: number, bloom: number, center: string) {
  if (bloom <= 0) return;
  // Petals, shadows, seed dots and paper grain are static shapes; render them
  // once per resolution/colour into a sprite instead of rebuilding dozens of
  // paths for every flower on each garden refresh.
  const resolution = spriteResolution(r * (Math.abs(c.getTransform().a) || 1));
  const sprite = daisySprite(center, resolution);
  if (!sprite) return;
  const ratio = r / sprite.radius;
  c.save(); c.translate(x, y); c.rotate(rotation); c.scale(bloom, bloom);
  c.drawImage(
    sprite.canvas,
    -sprite.center * ratio,
    -sprite.center * ratio,
    sprite.canvas.width * ratio,
    sprite.canvas.height * ratio,
  );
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

// Only the background uses this decorrelated sampler; lyric-card placement is unchanged.
const meadowNoise=(seed:number,i:number)=>{
  let n=Math.imul(seed^(i+1),0x45d9f3b);n=Math.imul(n^(n>>>16),0x45d9f3b);
  return ((n^(n>>>16))>>>0)/4294967296;
};

export function groundHeight(x:number,layer:number,arrangement:number) {
  return .82+layer*.065-Math.sin(x*5.5+arrangement*.9+layer)*.025;
}

export function gardenPlants(plan:GardenPlan,w:number,h:number,time:number,reduced:boolean) {
  const unit=Math.min(w,h*1.6),clock=reduced?0:time/1000;
  return Array.from({length:plan.flowers+12},(_,i)=>{
    const layer=i%3, n=meadowNoise(plan.seed,i), row=Math.floor(i/3);
    // Stratification avoids accidental piles of flowers while retaining song variation.
    const count=Math.ceil((plan.flowers+12-layer)/3);
    const x=w*(.035+.93*(row+.2+n*.6)/count);
    const rootY=h*(groundHeight(x/w,layer,plan.arrangement)+.008);
    const edge=Math.abs(x/w-.5)>.32;
    const height=h*((edge?.2:.10)+meadowNoise(plan.seed,i+60)*(edge?.19:.07))*(.7+layer*.15);
    const wind=reduced?0:Math.sin(clock*.85+x/w*4)*unit*.008+Math.sin(clock*1.3+i)*unit*.002;
    const lean=(meadowNoise(plan.seed,i+90)-.5)*height*.24;
    const tipX=x+lean+wind,tipY=rootY-height;
    return {layer,rootX:x,rootY,tipX,tipY,controlX:x+lean*.35+wind*.25,controlY:rootY-height*.58,
      radius:Math.min(unit*(.012+layer*.006+meadowNoise(plan.seed,i+120)*.006),height*.22),
      rotation:Math.atan2(tipX-x,height)*.5,index:i};
  });
}

function skyDetails(c:CanvasRenderingContext2D,w:number,h:number,plan:GardenPlan,clock:number,reduced:boolean) {
  const unit=Math.min(w,h*1.6);
  // Slow, overlapping paper clouds occupy the upper margin, away from the words.
  for(let i=0;i<3;i++) {
    const x=w*(.15+i*.31)+Math.sin(clock*.09+i)*w*.025,y=h*(.12+(i%2)*.08);
    c.save();c.translate(x,y);c.fillStyle=plan.mood==='night'?'#54726855':'#fff9e885';
    c.beginPath();c.moveTo(-unit*.075,0);
    c.bezierCurveTo(-unit*.095,-unit*.025,-unit*.035,-unit*.035,-unit*.026,-unit*.018);
    c.bezierCurveTo(-unit*.025,-unit*.06,unit*.039,-unit*.057,unit*.045,-unit*.023);
    c.bezierCurveTo(unit*.08,-unit*.034,unit*.1,-unit*.005,unit*.075,0);
    c.closePath();c.fill();c.restore();
  }
  if(plan.mood==='night') {
    for(let i=0;i<14;i++) {
      const x=w*meadowNoise(plan.seed,i+500),y=h*(.72+meadowNoise(plan.seed,i+520)*.19);
      c.save();c.globalAlpha*=reduced?.6:.5+.35*Math.sin(clock*1.4+i);
      c.fillStyle='#f8df94';c.beginPath();c.arc(x,y+(reduced?0:Math.sin(clock+i)*h*.01),unit*.002,0,tau);c.fill();
      c.restore();
    }
  }else if(plan.mood!=='rain') {
    for(let i=0;i<2;i++) {
      const x=w*(i?.86:.14)+Math.sin(clock*.3+i*2)*w*.035;
      const y=h*(.28+Math.sin(clock*.45+i)*.045);
      c.save();c.translate(x,y);c.rotate(Math.sin(clock*.4+i)*.2);
      const wing=reduced?.8:.25+.75*Math.abs(Math.sin(clock*3+i));
      c.fillStyle=i?'#ba815c':'#d5ac56';
      for(const side of [-1,1]){c.save();c.scale(side*wing,1);c.beginPath();c.moveTo(0,0);c.bezierCurveTo(unit*.018,-unit*.026,unit*.029,unit*.003,0,unit*.008);c.fill();c.restore();}
      c.strokeStyle=plan.palette.ink;c.lineWidth=1;c.beginPath();c.moveTo(0,-unit*.004);c.lineTo(0,unit*.01);c.stroke();c.restore();
    }
  }
}

function garden(c:CanvasRenderingContext2D,w:number,h:number,plan:GardenPlan,time:number,reduced:boolean,pulse:number) {
  const {palette,seed,arrangement}=plan;
  const unit=Math.min(w,h*1.6);
  const clock=reduced?0:time/1000;
  c.fillStyle=palette.paper;c.fillRect(0,0,w,h);
  c.fillStyle=plan.mood==='night'?'#f2e4b5':'#edcb7655';
  c.beginPath();c.arc(w*.82,h*.16,unit*.045,0,tau);c.fill();
  if(plan.mood==='night') {
    c.fillStyle=palette.paper;c.beginPath();c.arc(w*.835,h*.145,unit*.04,0,tau);c.fill();
  }
  skyDetails(c,w,h,plan,clock,reduced);
  const plants=gardenPlants(plan,w,h,time,reduced);
  for(let layer=0;layer<3;layer++) {
    const soil=layer===0?palette.hill:layer===1?palette.light:palette.leaf;
    c.beginPath();c.moveTo(0,h);
    for(let i=0;i<=48;i++)c.lineTo(w*i/48,h*groundHeight(i/48,layer,arrangement));
    c.lineTo(w,h);c.closePath();c.fillStyle=soil;c.fill();
    // Plants are painted between soil layers: nearer beds occlude distant roots.
    for(const p of plants.filter(plant=>plant.layer===layer)) {
      c.strokeStyle=layer===2?'#304a35':palette.leaf;c.lineWidth=Math.max(1.2,unit*(.0015+layer*.0004));
      c.beginPath();c.moveTo(p.rootX,p.rootY);c.quadraticCurveTo(p.controlX,p.controlY,p.tipX,p.tipY);c.stroke();
      for(let j=0;j<3;j++) {
        const t=.2+j*.19,inv=1-t;
        const x=inv*inv*p.rootX+2*inv*t*p.controlX+t*t*p.tipX;
        const y=inv*inv*p.rootY+2*inv*t*p.controlY+t*t*p.tipY;
        leaf(c,x,y,p.radius*(1.2-j*.13),(j%2?-.55:Math.PI+.5)+p.rotation,j%2?palette.light:palette.leaf);
      }
      const bloom=reduced?1:.97+.025*Math.sin(clock*.7+p.index)+pulse*.025;
      daisy(c,p.tipX,p.tipY,p.radius,p.rotation,bloom,palette.center);
      // Small anchored grass fans hide each stem's cut end inside the bed.
      for(let j=0;j<3;j++)leaf(c,p.rootX,p.rootY,unit*(.012+j*.003),-2.5+j*.7,layer===2?palette.light:palette.leaf);
    }
    // Clover and grass provide depth between the larger flower stems.
    for(let i=0;i<22;i++) {
      const x=w*(i+.5)/22, y=h*(groundHeight(x/w,layer,arrangement)+.018);
      const breeze=reduced?0:Math.sin(clock*.85+x/w*4)*.08;
      leaf(c,x,y,unit*(.009+meadowNoise(seed,i+layer*100)*.01),-1.9+breeze,layer===2?palette.light:palette.leaf);
    }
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

interface GardenSlot {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  time: number;
}
const gardenCaches = new WeakMap<CanvasRenderingContext2D, Map<string, GardenSlot>>();

/**
 * The paper garden (dozens of flowers, leaves and grain) changes slowly while
 * the lyric cards animate faster. Render it into at most two offscreen frames
 * per canvas and refresh those at ~10 fps; paused frames reuse the last one.
 */
function cachedGarden(
  target: CanvasRenderingContext2D,
  w: number,
  h: number,
  plan: GardenPlan,
  time: number,
  reduced: boolean,
  pulse: number,
  scale: number,
): HTMLCanvasElement | null {
  let cache = gardenCaches.get(target);
  if (!cache) {
    cache = new Map();
    gardenCaches.set(target, cache);
  }
  const key = `${plan.seed}|${plan.mood}|${plan.arrangement}|${plan.flowers}|${reduced ? 1 : 0}`;
  const pixelW = Math.max(1, Math.round(w * scale));
  const pixelH = Math.max(1, Math.round(h * scale));
  let slot = cache.get(key);
  if (!slot || slot.canvas.width !== pixelW || slot.canvas.height !== pixelH) {
    const canvas = document.createElement('canvas');
    canvas.width = pixelW;
    canvas.height = pixelH;
    const context = canvas.getContext('2d');
    if (!context) return null;
    slot = { canvas, context, time: Number.NaN };
  }
  cache.delete(key);
  cache.set(key, slot);
  while (cache.size > 2) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
  if (!(Math.abs(time - slot.time) < 100)) {
    const frame = slot.context;
    frame.save();
    frame.setTransform(1, 0, 0, 1, 0, 0);
    frame.clearRect(0, 0, pixelW, pixelH);
    frame.restore();
    frame.save();
    frame.setTransform(scale, 0, 0, scale, 0, 0);
    garden(frame, w, h, plan, time, reduced, pulse);
    frame.restore();
    slot.time = time;
  }
  return slot.canvas;
}

export function drawDaisies(c:CanvasRenderingContext2D,w:number,h:number,lines:LyricLine[],time:number,seed:number,reduced:boolean,showLyrics=true) {
  const frame=editorialFrame(lines,time,seed);
  const plan=gardenPlan(frame?.line.text??'',seed);
  const blend=frame&&!reduced?ease((time-frame.line.startMs)/650):1;
  let pulse=0;
  if(frame&&!reduced)for(const start of frame.starts)if(time>=start&&time<start+500)pulse=Math.max(pulse,1-(time-start)/500);
  c.clearRect(0,0,w,h);
  const scale=Math.abs(c.getTransform().a)||1;
  if(blend<1) {
    const previous=cachedGarden(c,w,h,gardenPlan(lines[(frame?.index??0)-1]?.text??'',seed),time,reduced,0,scale);
    if(previous)c.drawImage(previous,0,0,w,h);
  }
  const current=cachedGarden(c,w,h,plan,time,reduced,pulse,scale);
  if(current) {
    if(blend<1){c.save();c.globalAlpha=blend;c.drawImage(current,0,0,w,h);c.restore();}
    else c.drawImage(current,0,0,w,h);
  }
  if(frame&&showLyrics)lyricCards(c,w,h,frame,time,reduced,plan.seed);
  return frame&&showLyrics?frame.line.text:'';
}
