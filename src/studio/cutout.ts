import type { LyricLine } from '@/features/lyrics/lrcParser';
import { mulberry32 } from '@/features/constellation/layout';
import { editorialFrame } from './editorial';
import sheet from './assets/cutout/stickers.png';

// Pixel bounds in the original transparent atlas, preserving each silhouette.
const bounds={
  left:[5,82,312,162], right:[318,83,306,153], flower:[630,8,310,301], heart:[946,31,304,277],
  car:[2,411,312,127], plane:[319,375,305,173], cloud:[625,343,321,261], warning:[949,333,299,274],
  rose:[2,634,311,303], broken:[315,647,311,285], tear:[684,633,196,305], time:[996,634,204,304],
  moon:[11,946,287,308], star:[319,948,305,304], record:[629,944,308,310], bolt:[1006,945,202,309],
} as const;
type Sticker=keyof typeof bounds;
const themes:ReadonlyArray<[RegExp,Sticker[]]>=[
  [/broken|breakup|heartbreak|goodbye|lost|alone|miss|hurt|cry|tears|dard|tanha|toota|judai|दर्द|आँसू|अकेला/,['broken','tear','cloud']],
  [/rain|storm|thunder|lightning|baarish|barish|badal|बारिश|बादल/,['cloud','bolt','tear']],
  [/night|moon|stars?|dreams?|sky|raat|chaand|chand|sapna|रात|चाँद|सपना/,['moon','star','cloud']],
  [/time|forever|clock|wait|yesterday|waqt|pal|kal|समय|वक्त|कल/,['time','moon','star']],
  [/music|beat|dance|song|sing|sound|rhythm|gaana|geet|naach|गाना|गीत|नाच/,['record','bolt','star']],
  [/drive|road|travel|fly|flight|ride|away|safar|raasta|सफर|रास्ता/,['plane','car','cloud']],
  [/love|heart|kiss|rose|darling|pyaar|pyar|ishq|dil|mohabbat|प्यार|दिल|इश्क/,['rose','heart','flower']],
];

export function cutoutTheme(text:string){
  const tokens=text.toLowerCase().match(/[\p{L}\p{M}]+/gu)??[];
  return themes.find(([pattern])=>tokens.some(token=>token.match(pattern)?.[0]===token))?.[1];
}

const gold='#f5bd09';
type Context=CanvasRenderingContext2D;
const clamp=(v:number)=>Math.min(1,Math.max(0,v));
function ease(v:number){
  const t=clamp(v);
  return t*t*(3-2*t);
}

function paper(){
  const tile=document.createElement('canvas');
  tile.width=tile.height=384;
  const c=tile.getContext('2d')!;
  const rand=mulberry32(3129);
  const data=c.createImageData(384,384);
  for(let i=0;i<data.data.length;i+=4){
    const tone=rand()>.55?255:0;
    data.data.set([tone,tone,tone,rand()*16],i);
  }
  c.putImageData(data,0,0);
  c.fillStyle='#17010b20';
  for(let y=0;y<384;y+=3)for(let x=y%2*3;x<384;x+=6){
    c.beginPath();c.arc(x,y,1.1,0,Math.PI*2);c.fill();
  }
  return tile;
}

function spiral(c:Context,phase:number,radius:number){
  c.save();
  c.translate(470,475+phase*290);
  c.rotate(-.16+phase*.24);
  // Uneven nested paper bands expand from the same off-centre point.
  for(let i=0;i<20;i++){
    const r=radius*Math.pow(.828,i)*(1+phase*.38);
    if(r<radius*.091)break;
    c.fillStyle=i%2===0?'#edb808':i%4===1?'#cc0f2d':'#e41740';
    c.beginPath();
    for(let j=0;j<16;j++){
      const a=Math.PI*2*j/16;
      const bend=(n:number)=>Math.sign(n)*Math.pow(Math.abs(n),.59);
      const wobble=1+.045*Math.sin(a*3+i*.26)+.03*Math.cos(a*5);
      c.lineTo(bend(Math.cos(a))*r*wobble,bend(Math.sin(a))*r*wobble*.86);
    }
    c.closePath();c.fill();
    c.rotate(.039);
  }
  c.restore();
}

export function createCutout(){
  const tile=paper();
  const atlas=new Image();
  atlas.src=sheet;
  const ready=Promise.allSettled([
    document.fonts.load('400 90px Anton'),document.fonts.load('700 44px Inter'),atlas.decode(),
  ]);

  function draw(c:Context,w:number,h:number,lines:LyricLine[],time:number,seed:number,reduced:boolean,lyrics:boolean){
    if(!w||!h)return '';
    const frame=editorialFrame(lines,time,seed);
    const index=frame?.index??0;
    const start=frame?.line.startMs??0;
    const end=lines[index+1]?.startMs??start+6000;
    const p=reduced ? .58 :clamp((time-start)/Math.max(1,end-start));
    const scene=index%4;
    const unit=Math.min(w,h)/1000;
    const W=w/unit,H=h/unit;
    const outside=(W-1000)/2;
    const phase=reduced?0:time/1000;
    const remaining=end-(frame?.starts.at(-1)??start);
    const exitMs=Math.max(1,Math.min(650,(end-start)*.16,remaining*.46));
    const exit=reduced||!frame?0:ease(1-(end-time)/exitMs);
    const ink=c.createLinearGradient(0,0,0,h);
    ink.addColorStop(0,'#e50d39');ink.addColorStop(.48,'#911127');ink.addColorStop(1,'#211016');
    c.fillStyle=ink;c.fillRect(0,0,w,h);
    c.save();
    c.translate(w/2,h/2);c.scale(unit,unit);c.translate(-500,-500);
    const theme=cutoutTheme(frame?.line.text??'');
    const motif=(i:number,fallback:Sticker)=>theme?.[i%3]??fallback;
    function sticker(key:Sticker,x:number,y:number,width:number,angle=0){
      if(!atlas.naturalWidth||width<=0)return;
      const [sx,sy,sw,sh]=bounds[key];
      const height=width*sh/sw;
      c.save();c.translate(x,y);c.rotate(angle);
      c.shadowColor='#2003109c';c.shadowOffsetX=width*.037*unit;c.shadowOffsetY=width*.095*unit;
      c.drawImage(atlas,sx,sy,sw,sh,-width/2,-height/2,width,height);
      c.restore();
    }
    const words=frame?.line.words??[];
    // Set each row from its final measured width. Later cues never push the
    // earlier letters sideways, even on lines with mixed word lengths.
    function row(from:number,to:number,x:number,y:number,size:number,max:number,small=false){
      if(!lyrics||!frame||to<=from)return;
      const parts=words.slice(from,to).map(s=>small?s:s.toUpperCase());
      c.save();
      c.font=small?'700 100px Inter':'400 100px Anton, sans-serif';
      const widths=parts.map(s=>c.measureText(s).width);
      const gap=small?25:16;
      const total=widths.reduce((sum,a)=>sum+a,0)+gap*(parts.length-1);
      const sx=Math.min(size*(small?1:.72)/100,max/total);
      c.translate(x,y);c.scale(sx,Math.min(size/100,sx*1.95));
      c.textBaseline='middle';
      let cursor=-total/2;
      parts.forEach((part,i)=>{
        const cue=frame.starts[from+i]!;
        const next=frame.starts[from+i+1]??end;
        const duration=Math.min(195,Math.max(40,(next-cue)*.65));
        const reveal=reduced?Number(time>=cue):ease((time-cue)/duration);
        if(reveal>0){
          c.save();c.globalAlpha*=reveal;
          c.translate(cursor+(1-reveal)*40,0);
          if(reveal<1)c.filter='blur('+((1-reveal)*unit*9)+'px)';
          c.fillText(part,0,0);c.restore();
        }
        cursor+=widths[i]!+gap;
      });
      c.restore();
    }
    const n=words.length;
    const split=n>2?Math.ceil(n*.48):1;
    const lead=n>=4?Math.min(3,Math.floor(n/3)):0;
    c.save();
    c.fillStyle=gold;
    if(scene===0){
      const reach=reduced?1:ease(p/.33);
      const zoom=1+.14*p;
      c.translate(500-exit*W*.68,500-exit*80);
      c.rotate(-exit*Math.PI/2);
      c.scale(zoom,zoom);c.translate(-500,-500);
      const handScale=Math.min(1.7,1+outside/740);
      const slide=(1-reach)*500*handScale;
      sticker('left',-outside+193*handScale-slide,403,404*handScale);
      sticker('right',1000+outside-214*handScale+slide,494,445*handScale);
      sticker(motif(0,'flower'),738+(1-reach)*480,209,164,theme?.[0]==='record'?phase*.85:.18*Math.sin(phase*2));
      row(0,lead,290,224,60,330);
      const middle=lead+Math.ceil((n-lead)*.5);
      row(lead,middle,490,n===1?445:365,197,785);
      row(middle,n,485,558,207,775);
    }else if(scene===1){
      const travel=reduced?1:ease(p/.22);
      c.translate((1-travel)*W*.62-exit*W*.65,0);
      const drift=(p-.5)*210;
      for(let i=0;i<7;i++){
        sticker(motif(i,'heart'),60+i*163-drift, i%2?825:325+Math.sin(i*4)*70,65,.16*Math.sin(phase+i));
      }
      c.font='400 320px Anton';c.textAlign='center';
      for(let i=0;i<6;i++){
        c.save();c.translate(215+(i%3)*275-drift, i<3?390:865);
        const scale=(i%3===1?1:.55)*(reduced?1:ease((p-i*.025)*6));
        c.scale(scale*.74,scale);c.fillText('?',0,0);c.restore();
      }
      c.textAlign='left';
      row(0,n,500,500,56,875,true);
      if(lyrics&&n)c.fillRect(62,532,876,3);
      sticker('plane',-outside-200+p*(W+420),470-p*645,253,-.08);
      sticker('car',-outside-122+p*(W+260),568+3*Math.sin(phase*9),212);
    }else if(scene===2){
      const pan=reduced?1:ease(p/.22);
      c.translate((1-pan)*W*.52,0);
      sticker(motif(0,'cloud'),785,162,139);
      for(let i=0;i<7;i++){
        sticker(motif(i+1,i%2?'heart':'warning'),82+i*143,115+((i*307)%735),60,Math.sin(i+phase)*.16);
      }
      row(0,1,310,n===1?450:242,181,515);
      row(1,split,492,435,184,930);
      row(split,n,413,630,176,680);
      if(lyrics&&n>1){
        c.font='400 115px Anton';
        c.fillText('!'.repeat(Math.floor(20*(reduced?1:ease((p-.55)*4)))),160,822);
      }
      sticker(motif(1,'warning'),865,774,197*(reduced?1:ease((p-.34)*3)),.09);
      if(exit>0)spiral(c,0,Math.hypot(W,H)*1.23*exit);
    }else{
      spiral(c,p,Math.hypot(W,H)*1.23);
      c.translate(500,500+exit*H);
      c.rotate(.03+.025*Math.sin(phase));
      const z=1.04-.13*p;
      c.scale(z,z);c.translate(-500,-500);
      sticker(motif(0,'star'),224,167,172,.14*Math.sin(phase));
      sticker('star',375,123,113,-.22);
      sticker(motif(1,'star'),348,234,61,.22);
      sticker(motif(2,'flower'),883,255,116,.18*Math.sin(phase));
      c.fillStyle='#fffdf0';
      row(0,split,430,n===1?465:380,184,790);
      row(split,n,510,572,193,950);
      if(lyrics&&index>0){
        const prior=lines[index-1]!.text.toUpperCase();
        c.globalAlpha=.9;c.font='400 68px Anton';c.textAlign='center';
        c.fillText(prior,500,1050-ease(p)*205,810);
      }
    }
    c.restore();
    const paperPattern=c.createPattern(tile,'repeat');
    if(paperPattern){
      c.fillStyle=paperPattern;
      c.fillRect(500-W/2,500-H/2,W,H);
    }
    c.restore();
    return lyrics&&frame?frame.line.text:'';
  }
  return {draw,ready};
}
