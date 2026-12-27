import { useEffect, useRef, type RefObject } from "react";
import { parseLrc, type LyricLine } from "@/features/lyrics/lrcParser";
import { fluxSurface } from "./flux";
import { StarLyrics } from './StarLyrics';
import { LyricScene } from './LyricScene';
import { VisionScene } from './VisionScene';
import { drawScene, silence, type Frame, type Look } from "./scenes";

export interface Signal {
  audio: Frame;
  lrc: string;
  time: number;
  at: number;
  playing: boolean;
}
export const idle: Signal = {
  audio: silence,
  lrc: "",
  time: 0,
  at: 0,
  playing: false,
};

/**
 * Stand-in words for studio previews only. When a preview stage is given
 * `sample` and no track has supplied lyrics yet, the preview plays these
 * lines on a loop so each lyrics type can be judged on sight. The actual
 * wallpaper/overlay output never receives `sample`, so it stays wordless
 * until real lyrics arrive.
 */
export const SAMPLE_LRC = [
  "[00:00.00]<00:00.00>Every <00:00.80>song <00:01.60>creates <00:02.40>its <00:03.20>own <00:04.00>universe",
  "[00:05.00]<00:05.00>Words <00:05.80>become <00:06.60>constellations <00:07.80>in <00:08.60>the <00:09.40>dark",
  "[00:10.00]<00:10.00>Light <00:10.70>learns <00:11.40>the <00:12.10>shape <00:12.80>of <00:13.50>the <00:14.20>night",
  "[00:15.00]<00:15.00>And <00:15.70>the <00:16.40>music <00:17.10>begins <00:17.90>again",
].join("\n");
export const SAMPLE_LOOP_MS = 20000;

function lineAt(lines: LyricLine[], ms: number) {
  let low = 0,
    high = lines.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (lines[mid]!.startMs <= ms) low = mid + 1;
    else high = mid;
  }
  return lines[low - 1];
}

export function Stage(props: {look:Look;signal:RefObject<Signal>;still?:boolean;paused?:boolean;transparent?:boolean;sample?:boolean}) {
  const wantSample = Boolean(props.sample) && !props.still;
  const paused = props.paused ?? false;
  const samplePosition = useRef(0);
  const resumeSample = props.look.lyricStyle==='starsV2' || props.look.lyricStyle==='orb' || props.look.lyricStyle==='cutout';
  const effective = useRef<Signal>({...idle});
  useEffect(() => {
    if (!wantSample) return;
    const realSignal = props.signal;
    const startAt = Date.now() - (resumeSample ? samplePosition.current : 0);
    const sync = () => {
      const real = realSignal.current;
      if (real.lrc) {
        effective.current = real;
        return;
      }
      const at = Date.now();
      if (!resumeSample || !paused) samplePosition.current = (at - startAt) % SAMPLE_LOOP_MS;
      effective.current = {
        audio: real.audio,
        lrc: SAMPLE_LRC,
        time: samplePosition.current / 1000,
        at,
        playing: !paused,
      };
    };
    sync();
    const timer = setInterval(sync, 100);
    return () => clearInterval(timer);
  }, [props.signal, wantSample, paused, resumeSample]);
  const signal = wantSample ? effective : props.signal;
  // With no scene background, SceneStage only painted an opaque plate behind
  // the Constellation canvas. Let CSS hold that plate and render the words
  // once instead of running a second animation loop underneath them.
  if (props.look.lyricStyle === 'stars' && !props.still && !props.look.background) {
    return (
      <div
        className="scene-surface"
        role="img"
        aria-label="Constellation words"
        style={props.transparent ? undefined : { backgroundColor: '#101010' }}
      >
        {props.look.lyrics && <StarLyrics signal={signal} look={props.look} paused={paused} />}
      </div>
    );
  }
  if (props.look.lyricStyle==='starsV2' && !props.still) return <div className="scene-surface" role="img" aria-label="Constellation V2"><LyricScene signal={signal} look={props.look} paused={paused}/></div>;
  if (props.look.lyricStyle==='vision' && !props.still) return <div className="scene-surface" role="img" aria-label="Vision handwritten lyric animation"><VisionScene signal={signal} look={props.look} paused={paused}/></div>;
  if ((props.look.lyricStyle==='editorial'||props.look.lyricStyle==='daisies'||props.look.lyricStyle==='orb'||props.look.lyricStyle==='cutout') && !props.still) return <div className="scene-surface" role="img" aria-label={props.look.lyricStyle==='cutout'?'Cutout lyric animation':props.look.lyricStyle==='daisies'?'Daisy paper-cut lyric animation':props.look.lyricStyle==='orb'?'Orb violet sphere lyric animation':'Editorial lyric animation'}><LyricScene signal={signal} look={props.look} paused={paused}/></div>;
  return <SceneStage {...props} signal={signal}/>;
}

let edgeGlow: HTMLCanvasElement | null = null;
function edgeGlowSprite(): HTMLCanvasElement | null {
  if (edgeGlow) return edgeGlow;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const c = canvas.getContext('2d');
  if (!c) return null;
  const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(232,98,44,1)');
  g.addColorStop(0.5, 'rgba(232,98,44,0.45)');
  g.addColorStop(1, 'rgba(232,98,44,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  edgeGlow = canvas;
  return edgeGlow;
}

function SceneStage({
  look,
  signal,
  still = false,
  paused = false,
  transparent = false,
}: {
  look: Look;
  signal: RefObject<Signal>;
  still?: boolean;
  paused?: boolean;
  transparent?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  const clock = useRef(0);
  useEffect(() => {
    const el = canvas.current,
      ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    let id = 0,
      last = 0,
      text = "",
      lines: LyricLine[] = [];
    let w = 0,
      h = 0;
    const layer = surface.current;
    let gpu = layer ? fluxSurface(layer, look.density) : null;
    const lost = (e: Event) => {
      e.preventDefault();
      gpu = null;
    };
    const restored = () => {
      if (layer) gpu = fluxSurface(layer, look.density);
    };
    layer?.addEventListener("webglcontextlost", lost);
    layer?.addEventListener("webglcontextrestored", restored);
    function paint(now: number, force = false) {
      if (!el || !ctx) return;
      if (!force && (document.hidden || now - last < 1000 / look.fps - 1))
        return;
      if (!paused && !look.reduced)
        clock.current +=
          Math.min(0.15, (now - (last || now)) / 1000) * look.speed;
      last = now;
      const s = signal.current;
      if (!look.background && !still) {
        ctx.clearRect(0,0,w,h);
        if (!transparent) { ctx.fillStyle='#101010'; ctx.fillRect(0,0,w,h); }
      } else if (gpu) {
        gpu.draw(clock.current, look, s.audio, transparent);
        ctx.clearRect(0, 0, w, h);
      } else
        drawScene(
          ctx,
          w,
          h,
          still ? 1.5 : clock.current,
          look,
          s.audio,
          transparent,
        );
      // Edge lighting for the Lines type: soft ember bars along the top
      // and bottom edges, breathing with the live spectrum. The
      // Constellation words type gets the same treatment from its own
      // renderer overlay instead.
      if (look.edgeLighting && !still && look.lyricStyle==='lines' && w>0 && h>0) {
        const t = clock.current;
        const bands = [s.audio.treble, s.audio.mid, s.audio.bass];
        const glow = (cx:number, cy:number, rx:number, ry:number, alpha:number) => {
          if (alpha<=0.004 || rx<=1 || ry<=0.5) return;
          const sprite = edgeGlowSprite();
          if (!sprite) return;
          ctx.save();
          ctx.translate(cx,cy);
          ctx.scale(1, ry/rx);
          ctx.globalAlpha = alpha;
          ctx.drawImage(sprite, -rx, -rx, rx * 2, rx * 2);
          ctx.restore();
        };
        const strength = Math.min(1.4, Math.max(0.35, look.intensity));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ([0.22,0.5,0.78] as const).forEach((center,i) => {
          const drift = Math.sin(t*0.7+i*2.1)*w*0.02;
          const breathe = 0.75+0.25*Math.sin(t*0.9+i*1.7);
          const topBand = (i===1 ? bands[1] : bands[0]) ?? 0;
          const botBand = (i===1 ? bands[1] : bands[2]) ?? 0;
          glow(w*center+drift, -h*0.02, w*0.17, h*0.09+topBand*h*0.05, Math.min(0.5,(0.1+topBand*0.35)*breathe*strength));
          glow(w*center-drift, h*1.02, w*0.17, h*0.09+botBand*h*0.05, Math.min(0.5,(0.1+botBand*0.35)*breathe*strength));
        });
        ctx.restore();
      }
      if (!look.lyrics || still || look.lyricStyle==='stars') return;
      if (s.lrc !== text) {
        text = s.lrc;
        const parsed = parseLrc(text);
        lines = parsed.ok ? parsed.lyrics.lines : [];
      }
      const ms =
        s.time * 1000 +
        (s.playing ? Math.max(0, Date.now() - s.at) : 0) -
        look.offset;
      const line = lineAt(lines, ms);
      if (!line) return;
      const size =
        Math.max(12, Math.min(w * 0.07, (h * look.size) / 100)) *
        (look.scene === "Echo" ? 1.45 : 1);
      ctx.save();
      ctx.font = "500 " + size + 'px "' + look.font + '"';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "#000";
      ctx.shadowBlur = 6;
      ctx.fillStyle = "#f8f5ef";
      const y = h * look.position;
      const width = ctx.measureText(line.text).width;
      const scale = Math.min(1, (w * 0.89) / Math.max(1, width));
      const x =
        look.alignment === "left"
          ? w * 0.055 + (width * scale) / 2
          : look.alignment === "right"
            ? w * 0.945 - (width * scale) / 2
            : w / 2;
      if (look.context) {
        ctx.save();
        ctx.globalAlpha = 0.54;
        ctx.font = size * 0.55 + 'px "' + look.font + '"';
        ctx.textAlign = look.alignment;
        const ax =
          look.alignment === "left"
            ? w * 0.055
            : look.alignment === "right"
              ? w * 0.945
              : w / 2;
        ctx.fillText(
          lines[line.index - 1]?.text ?? "",
          ax,
          y - size * 1.1,
          w * 0.89,
        );
        ctx.fillText(
          lines[line.index + 1]?.text ?? "",
          ax,
          y + size * 1.1,
          w * 0.89,
        );
        ctx.restore();
      }
      ctx.translate(x, y);
      ctx.scale(scale, 1);
      if (line.wordTimings.length) {
        const parts = line.wordTimings.map((word) => ({
          word,
          w: ctx.measureText(word.text + " ").width,
        }));
        let x = -parts.reduce((n, p) => n + p.w, 0) / 2;
        ctx.textAlign = "left";
        for (const p of parts) {
          ctx.fillStyle = p.word.startMs <= ms ? "#fff6e8" : "#aba8a4";
          ctx.fillText(p.word.text, x, 0);
          x += p.w;
        }
      } else {
        ctx.globalAlpha =
          look.reduced || look.transition === "cut"
            ? 1
            : Math.min(1, 0.4 + Math.max(0, ms - line.startMs) / 250);
        ctx.fillText(line.text, 0, 0);
      }
      ctx.restore();
    }
    const loop = (now: number) => {
      paint(now);
      id = requestAnimationFrame(loop);
    };
    const resume = () => {
      cancelAnimationFrame(id);
      if (!document.hidden && !still && !paused)
        id = requestAnimationFrame(loop);
    };
    const resize = () => {
      w = el.clientWidth;
      h = el.clientHeight;
      const d = Math.min(devicePixelRatio, look.density * 1.5);
      el.width = Math.max(1, Math.round(w * d));
      el.height = Math.max(1, Math.round(h * d));
      if (layer) {
        layer.width = el.width;
        layer.height = el.height;
      }
      ctx.setTransform(d, 0, 0, d, 0, 0);
      paint(performance.now(), true);
    };
    const obs = new ResizeObserver(resize);
    obs.observe(el);
    resize();
    resume();
    document.addEventListener("visibilitychange", resume);
    return () => {
      obs.disconnect();
      cancelAnimationFrame(id);
      document.removeEventListener("visibilitychange", resume);
      layer?.removeEventListener("webglcontextlost", lost);
      layer?.removeEventListener("webglcontextrestored", restored);
      gpu?.dispose();
    };
  }, [look, signal, still, paused, transparent]);
  return (
    <div
      className="scene-surface"
      role="img"
      aria-label={look.scene + " scene"}
    >
      {look.scene === "Flux" && look.background && !still && (
        <canvas ref={surface} className="studio-canvas" />
      )}
      <canvas ref={canvas} className="studio-canvas" />
      {look.lyrics && !still && look.lyricStyle==='stars' && <StarLyrics signal={signal} look={look} paused={paused}/>}
    </div>
  );
}
