import { useEffect, useRef, type RefObject } from "react";
import { parseLrc, type LyricLine } from "@/features/lyrics/lrcParser";
import { fluxSurface } from "./flux";
import { StarLyrics } from './StarLyrics';
import { LyricScene } from './LyricScene';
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

export function Stage(props: {look:Look;signal:RefObject<Signal>;still?:boolean;paused?:boolean;transparent?:boolean}) {
  if ((props.look.lyricStyle==='editorial'||props.look.lyricStyle==='daisies') && !props.still) return <div className="scene-surface" role="img" aria-label={props.look.lyricStyle==='daisies'?'Daisy paper-cut lyric animation':'Editorial lyric animation'}><LyricScene signal={props.signal} look={props.look} paused={props.paused??false}/></div>;
  return <SceneStage {...props}/>;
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
