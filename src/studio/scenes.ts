import type { SpectrumLevels } from "@/lib/spectrum";

export const scenes = {
  Flux: "Folded ribbons of light, shaped by the system mix.",
  Constellation: "A drifting star map joined by the upper frequencies.",
  Pulse: "Concentric contours expand with each bass onset.",
  Bloom: "Translucent petals unfold around a luminous core.",
  Spectrum: "A mirrored frequency field drawn from the live spectrum.",
  Noir: "Monochrome interference lines bend with the midrange.",
  Echo: "A quiet field of type and fading acoustic wavefronts.",
};
export type Scene = keyof typeof scenes;
export interface Look {
  scene: Scene;
  intensity: number;
  speed: number;
  sensitivity: number;
  hue: number;
  lyrics: boolean;
  lyricStyle: 'stars'|'lines'|'editorial'|'daisies'|'vision'|'starsV2'|'orb'|'cutout';
  v2Gold: string;
  v2Intensity: number;
  v2Speed: number;
  v2Bloom: number;
  v2Scale: number;
  v2Emphasis: number;
  /** Romanize non-Latin lyrics to English letters for display. */
  romanize: boolean;
  /** Edge lighting bars (Constellation words and Lines only). */
  edgeLighting: boolean;
  background: boolean;
  size: number;
  offset: number;
  position: number;
  font: string;
  fps: number;
  density: number;
  reduced: boolean;
  custom: boolean;
  alignment: "left" | "center" | "right";
  transition: "fade" | "cut";
  context: boolean;
}
export const initialLook: Look = {
  scene: "Flux",
  intensity: 1,
  speed: 1,
  sensitivity: 1,
  hue: 0,
  lyrics: true,
  lyricStyle: 'stars',
  v2Gold: '#e8d89e',
  v2Intensity: 1,
  v2Speed: 1,
  v2Bloom: 1,
  v2Scale: 1,
  v2Emphasis: 2.25,
  romanize: true,
  edgeLighting: true,
  // Backgrounds start off; they can be turned on for the first two lyrics
  // types (Constellation words and Lines). Editorial and Daisies bring
  // their own background and never use a scene background.
  background: false,
  size: 5,
  offset: 0,
  position: 0.68,
  font: "Georgia",
  fps: 30,
  density: 1,
  reduced: false,
  custom: false,
  alignment: "center",
  transition: "fade",
  context: false,
};
export function readLook(raw: unknown): Look {
  const out = { ...initialLook };
  if (!raw || typeof raw !== "object") return out;
  const o = raw as Partial<Look>;
  if (o.scene && Object.hasOwn(scenes, o.scene)) out.scene = o.scene;
  for (const [key, min, max] of [
    ["v2Intensity", 0, 2],
    ["v2Speed", 0, 2],
    ["v2Bloom", 0, 2],
    ["v2Scale", 0.7, 1.2],
    ["v2Emphasis", 1.5, 3],
    ["intensity", 0.1, 2],
    ["speed", 0, 2],
    ["sensitivity", 0.2, 3],
    ["hue", 0, 360],
    ["size", 2, 10],
    ["offset", -5000, 5000],
    ["position", 0.1, 0.9],
    ["density", 0.5, 1.5],
  ] as const) {
    const n = o[key];
    if (typeof n === "number" && Number.isFinite(n))
      out[key] = Math.min(max, Math.max(min, n));
  }
  if (o.alignment === "left" || o.alignment === "right")
    out.alignment = o.alignment;
  if (o.transition === "cut") out.transition = "cut";
  if (o.context === true) out.context = true;
  if (o.custom === true) out.custom = true;
  if (o.fps === 60) out.fps = 60;
  if (o.font === "Segoe UI") out.font = o.font;
  if (typeof o.lyrics === "boolean") out.lyrics = o.lyrics;
  if (typeof o.romanize === "boolean") out.romanize = o.romanize;
  if (typeof o.edgeLighting === "boolean") out.edgeLighting = o.edgeLighting;
  if (typeof o.v2Gold==='string' && /^#[a-f0-9]{6}$/i.test(o.v2Gold)) out.v2Gold=o.v2Gold;
  if (o.lyricStyle==='starsV2'||o.lyricStyle==='lines'||o.lyricStyle==='editorial'||o.lyricStyle==='daisies'||o.lyricStyle==='vision'||o.lyricStyle==='orb'||o.lyricStyle==='cutout')out.lyricStyle=o.lyricStyle;
  if (typeof o.background === "boolean") out.background = o.background;
  if (typeof o.reduced === "boolean") out.reduced = o.reduced;
  return out;
}
export interface Frame extends SpectrumLevels {
  bins: number[];
  beat: number;
}
export const silence: Frame = {
  level: 0,
  bass: 0,
  mid: 0,
  treble: 0,
  beat: 0,
  bins: [],
};
const tau = Math.PI * 2;
const hash = (i: number) => {
  const x = Math.sin(i * 91.71 + 38.4) * 43374.17;
  return x - Math.floor(x);
};

export function drawScene(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  look: Look,
  f: Frame,
  transparent = false,
) {
  c.clearRect(0, 0, w, h);
  const { scene, hue, density } = look;
  const bass = Math.min(1.5, f.bass * look.sensitivity),
    mid = f.mid * look.sensitivity,
    bright = look.intensity;
  const color = (angle: number, light: number, alpha = 1, sat = 76) =>
    "hsla(" +
    ((angle + hue) % 360) +
    "," +
    sat +
    "%," +
    Math.min(95, light * bright) +
    "%," +
    alpha +
    ")";
  if (!transparent) {
    c.fillStyle = scene === "Flux" ? "#100b09" : "#090b0d";
    c.fillRect(0, 0, w, h);
  }
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  if (scene === "Flux") {
    const glow = c.createRadialGradient(
      w * 0.56,
      h * 0.51,
      0,
      w * 0.56,
      h * 0.51,
      w * 0.64,
    );
    glow.addColorStop(0, color(20, 25, 0.27));
    glow.addColorStop(1, color(7, 10, 0));
    c.fillStyle = glow;
    c.fillRect(0, 0, w, h);
    for (let layer = 0; layer < 3; layer++) {
      const count = Math.round((layer === 1 ? 68 : 42) * density);
      for (let j = 0; j < count; j++) {
        const v = j / count,
          phase = t * 0.17 + layer * 0.82;
        c.beginPath();
        for (let k = 0; k <= 88; k++) {
          const u = k / 88;
          const twist = u * 6.6 + phase + v * 2.9;
          const envelope = 0.12 + 0.2 * Math.sin(u * 2.8 + 0.3) ** 2;
          const center =
            0.49 +
            0.18 * Math.sin(u * 6.3 + phase + layer * 0.5) -
            0.13 * Math.cos(u * 3.1 - phase * 0.3);
          const y =
            center +
            (v - 0.5) * envelope * Math.cos(twist) * 2.8 +
            (0.07 + bass * 0.09) * Math.sin(twist * 1.7 + mid * 0.5);
          const x = (u * 1.16 - 0.08) * w;
          if (!k) c.moveTo(x, y * h);
          else c.lineTo(x, y * h);
        }
        const sheen = Math.sin(v * Math.PI) ** 3;
        c.strokeStyle = color(
          12 + v * 25 + layer * 4,
          26 + sheen * 48 + layer * 3,
          0.24 + sheen * 0.43,
        );
        c.lineWidth = Math.max(0.55, h / 660) * (layer === 1 ? 1.35 : 0.8);
        c.stroke();
      }
    }
  } else if (scene === "Constellation") {
    const stars = Array.from({ length: Math.round(78 * density) }, (_, i) => ({
      x: ((hash(i) + t * 0.002 * (1 + hash(i + 1))) % 1) * w,
      y: (hash(i + 200) * 0.96 + 0.02) * h,
    }));
    for (const [i, p] of stars.entries()) {
      for (const q of stars.slice(i + 1)) {
        const d = Math.hypot(p.x - q.x, p.y - q.y) / Math.min(w, h);
        if (d > 0.19) continue;
        c.strokeStyle = color(
          182,
          74,
          (1 - d / 0.19) * (0.4 + f.treble * 0.55),
        );
        c.beginPath();
        c.moveTo(p.x, p.y);
        c.lineTo(q.x, q.y);
        c.stroke();
      }
      c.fillStyle = color(178, 84, 0.85);
      c.beginPath();
      c.arc(p.x, p.y, 1 + hash(i + 44) * 1.4 + f.treble, 0, tau);
      c.fill();
    }
  } else if (scene === "Bloom") {
    c.translate(w / 2, h / 2);
    c.scale(h * 0.36, h * 0.36);
    for (let i = 0; i < 19; i++) {
      c.rotate(2.39996);
      const r = 0.66 + i * 0.018 + bass * 0.23;
      const g = c.createRadialGradient(
        0,
        -r * 0.55,
        0.01,
        0,
        -r * 0.55,
        r * 0.56,
      );
      g.addColorStop(0, color(334 + i, 60, 0.24));
      g.addColorStop(0.75, color(15 + i, 56, 0.12));
      g.addColorStop(1, color(322, 36, 0));
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(
        0,
        -r * 0.48,
        r * 0.32,
        r * 0.58,
        Math.sin(t * 0.18 + i) * 0.26,
        0,
        tau,
      );
      c.fill();
    }
  } else if (scene === "Pulse" || scene === "Echo") {
    for (let i = 0; i < 16; i++) {
      const u = (i / 16 + t * 0.028) % 1,
        r = h * (0.03 + u * 0.6 + f.beat * 0.04);
      c.strokeStyle = color(scene === "Pulse" ? 42 : 214, 65, (1 - u) * 0.82);
      c.lineWidth = scene === "Pulse" ? 2 + bass * 4 : 1;
      c.beginPath();
      if (scene === "Pulse") {
        for (let j = 0; j <= 6; j++) {
          const a = (j * tau) / 6 + t * 0.035 + u * 0.8;
          const x = w / 2 + r * Math.cos(a),
            y = h / 2 + r * Math.sin(a);
          if (j) c.lineTo(x, y);
          else c.moveTo(x, y);
        }
      } else c.ellipse(w / 2, h * 0.52, r * 1.8, r * 0.5, -0.16, 0, tau);
      c.stroke();
    }
  } else if (scene === "Spectrum") {
    const n = 56;
    for (let i = 0; i < n; i++) {
      const v = f.bins[i] ?? 0;
      const height = h * (0.004 + Math.min(0.45, v * 0.42 * look.sensitivity));
      const x = w * (0.08 + (0.84 * i) / n);
      c.fillStyle = color(163 + i * 0.8, 48 + v * 25);
      c.fillRect(x, h / 2 - height, (w * 0.6) / n, height * 2);
    }
  } else {
    for (let i = 0; i < 54 * density; i++) {
      const v = i / (54 * density);
      c.beginPath();
      for (let j = 0; j <= 80; j++) {
        const x = j / 80;
        const y =
          0.17 +
          v * 0.66 +
          Math.sin(x * 8 + v * 7 + t * 0.28) *
            (0.1 + mid * 0.09) *
            Math.sin(x * Math.PI);
        if (j) c.lineTo(x * w, y * h);
        else c.moveTo(x * w, y * h);
      }
      c.strokeStyle = color(0, 62, 0.66, 0);
      c.stroke();
    }
  }
  c.restore();
}
