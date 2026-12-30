import {
  Children,
  cloneElement,
  isValidElement,
  useId,
  useEffect,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";
import type { DesktopOptions } from "@shared/studio";
import { App } from "@/app/App";
import { EmberLensMark } from "@/components/brand/EmberLensMark";
import { Stage } from "./Stage";
import { initialLook, readLook, scenes, type Scene, type Look } from "./scenes";
import { loadLook, lookKey, useDesktop, useSignal } from "./runtime";
import "./studio.css";
import { changeScene } from "./transition";
import {
  PROFILE_URL,
  RELEASES_URL,
  REPO_URL,
  type UpdateInfo,
} from "./update";
import { createUpdateChecker } from "./updateChecker";
import { romanizeHindi, setRomanizationEnabled } from "@/features/lyrics/romanizeHindi";
import { applyTheme, readTheme, type Theme } from "./theme";
import { formatTime } from "@/lib/format";

type Page = "Experience" | "Lyrics" | "Scenes" | "Customize" | "Auto" | "Manual" | "Settings";
type AutoView = "live" | "loading" | "empty" | "error";

const lyricTypes: Array<{
  value: Look["lyricStyle"];
  name: string;
  shortName: string;
  description: string;
}> = [
  {
    value: "stars",
    name: "Constellation words",
    shortName: "Constellation",
    description:
      "Words scattered as stars over the scene, lit one by one as they are sung.",
  },
  {
    value: "starsV2",
    name: "Constellation V2",
    shortName: "Constellation V2",
    description: "Fluid word-level drift with gold stars tracing each phrase.",
  },
  {
    value: "lines",
    name: "Lines",
    shortName: "Lines",
    description: "Clean stacked cadence, one line at a time over the scene.",
  },
  {
    value: "editorial",
    name: "Editorial — burgundy & mauve",
    shortName: "Editorial",
    description: "Expressive serif poise with its own burgundy and mauve stage.",
  },
  {
    value: "daisies",
    name: "Daisies — paper-cut garden",
    shortName: "Daisies",
    description: "Organic radial bloom of layered paper-cut daisies and words.",
  },
  {
    value: "vision",
    name: "Vision — handwritten blooms",
    shortName: "Vision",
    description: "Floating frosted depth with handwritten words and prism light.",
  },
  {
    value: "orb",
    name: "Orb - violet sphere",
    shortName: "Orb",
    description: "A spherical ember halo with bold words bending around it.",
  },
  {
    value: "cutout",
    name: "Cutout — red paper collage",
    shortName: "Cutout",
    description: "Masked caustic stencil, bold headlines and lyric-matched stickers.",
  },
];

const navItems: Array<{ page: Page; label: string; ariaLabel?: string }> = [
  { page: "Experience", label: "Stage", ariaLabel: "Experience" },
  { page: "Lyrics", label: "Lyrics", ariaLabel: "Lyrics type" },
  { page: "Scenes", label: "Scenes" },
  { page: "Customize", label: "Customize" },
  { page: "Auto", label: "Auto" },
  { page: "Manual", label: "Manual" },
  { page: "Settings", label: "Settings" },
];

const settingsSections = ["General", "Audio", "Lyrics", "Display", "Performance", "About"] as const;

function Range({
  name,
  value,
  min,
  max,
  step = 0.05,
  onChange,
  unit = "",
}: {
  name: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  unit?: string;
}) {
  const fill = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  return (
    <label className="range">
      <span className="range-head">
        <span>{name}</span>
        <output>
          {Number(value.toFixed(2))}
          {unit}
        </output>
      </span>
      <input
        type="range"
        aria-label={name}
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ "--range-fill": `${fill}%` } as CSSProperties}
        onChange={(e) => onChange(+e.target.value)}
      />
    </label>
  );
}

function Row({ name, children }: { name: string; children: ReactNode }) {
  const id = useId();
  return (
    <label className="setting-row">
      <span id={id} className="setting-row-label">
        {name}
      </span>
      {Children.map(children, (child) =>
        isValidElement(child) && child.type === "select"
          ? cloneElement(child as ReactElement<HTMLAttributes<HTMLSelectElement>>, {
              "aria-labelledby": id,
            })
          : child,
      )}
    </label>
  );
}

function Toggle({
  name,
  description,
  checked,
  change,
}: {
  name: string;
  description?: string;
  checked: boolean;
  change: (v: boolean) => void;
}) {
  return (
    <label className={"setting-row toggle-row"}>
      <span className="setting-copy">
        <span className="setting-row-label">{name}</span>
        {description && <span className="setting-description">{description}</span>}
      </span>
      <input
        type="checkbox"
        aria-label={name}
        checked={checked}
        onChange={(e) => change(e.target.checked)}
      />
    </label>
  );
}

function Wordmark() {
  return (
    <svg
      className="wordmark-svg"
      width="118"
      height="22"
      viewBox="0 0 118 22"
      fill="none"
      aria-hidden="true"
    >
      <text
        x="0"
        y="16"
        fontFamily="Inter, sans-serif"
        fontSize="15.5"
        fontWeight="600"
        letterSpacing="-0.035em"
        fill="currentColor"
      >
        AfterGl
      </text>
      <circle
        className="wordmark-o-outer"
        cx="58.5"
        cy="11.2"
        r="4.3"
        stroke="currentColor"
        strokeWidth="1.65"
        opacity="0.92"
      />
      <circle cx="58.5" cy="11.2" r="6.8" stroke="#E85D3F" strokeWidth="0.7" opacity="0.38" />
      <text
        x="65"
        y="16"
        fontFamily="Inter, sans-serif"
        fontSize="15.5"
        fontWeight="600"
        letterSpacing="-0.035em"
        fill="currentColor"
      >
        w
      </text>
    </svg>
  );
}

function Glyph({ name, size = 16 }: { name: string; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 20 20",
    fill: "none",
    "aria-hidden": true as const,
  };
  if (name === "palette")
    return (
      <svg {...common}>
        <path
          d="M10 2.6a7.4 7.4 0 1 0 0 14.8c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.4-1.2-.2-.3-.4-.7-.4-1 0-.8.6-1.4 1.4-1.4h1.5a3.5 3.5 0 0 0 3.5-3.5C17.4 5.2 14.1 2.6 10 2.6Z"
          stroke="currentColor"
          strokeWidth="1.35"
        />
        <circle cx="6.3" cy="8.2" r="1" fill="currentColor" />
        <circle cx="9.2" cy="5.8" r="1" fill="currentColor" />
        <circle cx="12.8" cy="6.8" r="1" fill="currentColor" />
        <circle cx="5.8" cy="11.6" r="1" fill="currentColor" />
      </svg>
    );
  if (name === "wallpaper")
    return (
      <svg {...common}>
        <rect x="2.8" y="4" width="14.4" height="12" rx="2.4" stroke="currentColor" strokeWidth="1.35" />
        <circle cx="7" cy="8" r="1.2" fill="currentColor" />
        <path d="M5.2 13.2 8.4 10l2.2 2 2-1.6 2.2 2.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  if (name === "monitor")
    return (
      <svg {...common}>
        <rect x="2.8" y="3.6" width="14.4" height="9.8" rx="1.9" stroke="currentColor" strokeWidth="1.3" />
        <path d="M7.2 16.4h5.6M10 13.4v3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    );
  if (name === "pause")
    return (
      <svg {...common}>
        <rect x="5.6" y="4.4" width="3" height="11.2" rx="1" fill="currentColor" />
        <rect x="11.4" y="4.4" width="3" height="11.2" rx="1" fill="currentColor" />
      </svg>
    );
  if (name === "play")
    return (
      <svg {...common}>
        <path d="M7 4.8 14.6 10 7 15.2V4.8Z" fill="currentColor" />
      </svg>
    );
  if (name === "prev")
    return (
      <svg {...common}>
        <path d="M5.2 5v10M14.4 5.2 7.7 10l6.7 4.8V5.2Z" fill="currentColor" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" />
      </svg>
    );
  if (name === "next")
    return (
      <svg {...common}>
        <path d="M14.8 5v10M5.6 5.2 12.3 10l-6.7 4.8V5.2Z" fill="currentColor" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" />
      </svg>
    );
  if (name === "close")
    return (
      <svg {...common}>
        <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  if (name === "check")
    return (
      <svg {...common}>
        <path d="m4.4 10.4 3.4 3.4 7.8-8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  if (name === "audio")
    return (
      <svg {...common}>
        <path d="M3 10h1.4M6 7.2v5.6M8.8 4.4v11.2M11.6 7.8v4.4M14.4 5.8v8.4M17 9v2" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      </svg>
    );
  if (name === "lyrics")
    return (
      <svg {...common}>
        <path d="M4 5.5h12M4 10h9M4 14.5h6.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      </svg>
    );
  if (name === "music")
    return (
      <svg {...common}>
        <path d="M8 14.2V5.4l7-1.5v8.7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="6.3" cy="14.4" r="1.8" stroke="currentColor" strokeWidth="1.3" />
        <circle cx="13.3" cy="12.8" r="1.8" stroke="currentColor" strokeWidth="1.3" />
      </svg>
    );
  if (name === "graphic")
    return (
      <svg {...common}>
        <path d="M3 11v-2M6.5 14V6M10 16V4M13.5 14V6M17 11V9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  if (name === "headphones")
    return (
      <svg {...common}>
        <path d="M4 12V9.4a6 6 0 0 1 12 0V12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <rect x="3" y="11.4" width="3.2" height="5" rx="1.4" stroke="currentColor" strokeWidth="1.3" />
        <rect x="13.8" y="11.4" width="3.2" height="5" rx="1.4" stroke="currentColor" strokeWidth="1.3" />
      </svg>
    );
  if (name === "mic-off")
    return (
      <svg {...common}>
        <path d="M7.6 6.6V5.2a2.4 2.4 0 0 1 4.8 0v4.1M6.2 8.8v.9a3.8 3.8 0 0 0 5.8 3.2M4 4l12 12" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
        <path d="M10 14v2.8M7 16.8h6" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      </svg>
    );
  if (name === "spinner")
    return (
      <svg {...common} className="spin-icon">
        <circle cx="10" cy="10" r="6.4" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.8" />
        <path d="M10 3.6a6.4 6.4 0 0 1 6.4 6.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  if (name === "play-circle")
    return (
      <svg {...common}>
        <circle cx="10" cy="10" r="7.2" stroke="currentColor" strokeWidth="1.4" />
        <path d="M8.1 6.8 13 10l-4.9 3.2V6.8Z" fill="currentColor" />
      </svg>
    );
  if (name === "stop-circle")
    return (
      <svg {...common}>
        <circle cx="10" cy="10" r="7.2" stroke="currentColor" strokeWidth="1.4" />
        <rect x="7.2" y="7.2" width="5.6" height="5.6" rx="1.2" fill="currentColor" />
      </svg>
    );
  if (name === "lyrics")
    return (
      <svg {...common}>
        <path d="M4 5.5h12M4 10h9M4 14.5h6.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      </svg>
    );
  return (
    <svg {...common}>
      <circle cx="10" cy="10" r="6.5" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

type Preset = { name: string; look: Look };
function loadPresets(): Preset[] {
  try {
    const data = JSON.parse(localStorage.getItem("studio.presets") ?? "[]");
    return Array.isArray(data)
      ? data
          .filter((p) => p && typeof p.name === "string")
          .map((p) => ({ name: p.name, look: readLook(p.look) }))
      : [];
  } catch {
    return [];
  }
}

function TypePreview({ value }: { value: Look["lyricStyle"] }) {
  if (value === "stars")
    return (
      <div className="type-art type-art-stars" aria-hidden="true">
        <svg viewBox="0 0 220 90" preserveAspectRatio="none">
          <path d="M38 34 138 48 190 30" stroke="currentColor" strokeOpacity=".35" strokeWidth="1" fill="none" />
          <circle cx="38" cy="34" r="2.4" fill="currentColor" fillOpacity=".55" />
          <circle cx="190" cy="30" r="2.2" fill="currentColor" fillOpacity=".55" />
        </svg>
        <span>Quiet stars <em>align</em></span>
      </div>
    );
  if (value === "starsV2")
    return (
      <div className="type-art type-art-v2" aria-hidden="true">
        <span className="v2-small">Morning</span>
        <span className="v2-main">light <em>pours</em> through</span>
        <span className="v2-small">the glass</span>
      </div>
    );
  if (value === "lines")
    return (
      <div className="type-art type-art-lines" aria-hidden="true">
        <span>Silver dust settles</span>
        <strong>Holding every quiet note</strong>
        <span>Until the room glows</span>
      </div>
    );
  if (value === "editorial")
    return (
      <div className="type-art type-art-editorial" aria-hidden="true">
        <span>“Softly into dawn”</span>
      </div>
    );
  if (value === "daisies")
    return (
      <div className="type-art type-art-daisies" aria-hidden="true">
        <span className="daisy-ring" />
        <span className="daisy-label">Petal arc</span>
      </div>
    );
  if (value === "vision")
    return (
      <div className="type-art type-art-vision" aria-hidden="true">
        <span className="vision-pill">Spatial glass plane</span>
      </div>
    );
  if (value === "orb")
    return (
      <div className="type-art type-art-orb" aria-hidden="true">
        <span className="orb-ring">Pulse</span>
      </div>
    );
  return (
    <div className="type-art type-art-cutout" aria-hidden="true">
      <span>AFTERGLOW</span>
    </div>
  );
}

export function Studio() {
  const [page, setPage] = useState<Page>("Experience");
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [look, setLook] = useState(loadLook);
  const [candidate, select] = useState<Look>(look);
  const v2 = look.lyricStyle === "starsV2";
  const lyricScene =
    v2 ||
    look.lyricStyle === "editorial" ||
    look.lyricStyle === "daisies" ||
    look.lyricStyle === "vision" ||
    look.lyricStyle === "orb" ||
    look.lyricStyle === "cutout";
  const lyricSceneName =
    look.lyricStyle === "cutout"
      ? "Cutout"
      : v2
        ? "Constellation V2"
        : look.lyricStyle === "daisies"
          ? "Daisy paper-cut"
          : look.lyricStyle === "vision"
            ? "Vision"
            : look.lyricStyle === "orb"
              ? "Orb"
              : "Editorial";
  const currentLyricType =
    lyricTypes.find((type) => type.value === look.lyricStyle) ?? lyricTypes[0]!;
  const [presets, setPresets] = useState(loadPresets);
  const [name, setName] = useState("");
  const [group, setGroup] = useState("General");
  const [message, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(!document.hidden);
  const [previewPaused, pausePreview] = useState(false);
  const [sceneFilter, setSceneFilter] = useState("All Scenes");
  const [autoView, setAutoView] = useState<AutoView>("live");
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const desktop = useDesktop();
  const o = desktop?.options;
  const studioVisible = desktop?.studioVisible ?? visible;
  const signalVisible = studioVisible && page !== "Settings" && page !== "Manual";
  const { status, signal, capture } = useSignal(
    !!desktop?.active && !desktop.paused,
    signalVisible,
  );

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    const change = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
  }, []);

  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.defaultPrevented || (e.target instanceof Element && e.target.closest("select"))) return;
      if (e.key === "Escape") {
        setPage((current) => (current === "Customize" ? "Experience" : current));
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);

  // Quietly check GitHub for a newer release on launch, and again when
  // the window regains focus (successful checks throttled to once per 30 minutes).
  // Dismissing a version remembers it, so the popup shows at most once
  // per release no matter how often the check runs.
  useEffect(() => {
    let cancelled = false;
    const checkForUpdate = createUpdateChecker(() => window.afterglow.app.getVersion());
    const check = async () => {
      const info = await checkForUpdate();
      if (info && !cancelled) setUpdateInfo(info);
    };
    void check();
    const onFocus = () => void check();
    const onVisibility = () => {
      if (!document.hidden) void check();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const dismissUpdate = () => {
    if (updateInfo) {
      try {
        localStorage.setItem("afterglow.update.dismissedVersion", updateInfo.version);
      } catch {}
    }
    setUpdateInfo(null);
  };

  const update = (patch: Partial<Look>) => {
    const next = readLook({ ...look, ...patch });
    setRomanizationEnabled(next.romanize);
    setLook(next);
    try {
      localStorage.setItem(lookKey, JSON.stringify(next));
    } catch {
      notify("Preferences could not be saved.");
    }
  };

  const setLyricStyle = (lyricStyle: Look["lyricStyle"]) =>
    update({
      lyricStyle,
      lyrics: true,
      ...(["editorial", "daisies", "vision", "orb", "cutout", "starsV2"].includes(lyricStyle)
        ? { fps: 60 }
        : {}),
    });

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    notify("");
    try {
      await fn();
    } catch (e) {
      notify(e instanceof Error ? e.message : "The operation failed.");
    } finally {
      setBusy(false);
    }
  };

  const configure = (p: Partial<DesktopOptions>) =>
    void run(() => window.afterglow.desktop.configure(p));

  const auto = (p: Parameters<typeof window.afterglow.auto.updateSettings>[0]) =>
    void run(() => window.afterglow.auto.updateSettings(p));

  const activate = () =>
    void run(() =>
      window.afterglow.desktop.command(desktop?.active ? "stop" : "start"),
    );

  const savePreset = () => {
    const title = name.trim();
    if (!title) return;
    const list = [
      ...presets.filter((p) => p.name !== title),
      { name: title, look },
    ];
    try {
      localStorage.setItem("studio.presets", JSON.stringify(list));
      setPresets(list);
      setName("");
      notify("Saved " + title + ".");
    } catch {
      notify("Preset could not be saved.");
    }
  };

  const go = (p: Page) => {
    setPage(p);
    notify("");
    if (p === "Scenes") select(look);
  };

  const jumpToSettings = (section: string) => {
    setGroup(section);
    setPage("Settings");
    requestAnimationFrame(() => {
      document.getElementById(`settings-section-${section}`)?.scrollIntoView({
        block: "start",
        behavior: "smooth",
      });
    });
  };

  const monitor = (
    <Row name="Monitor">
      <select
        value={o?.monitor ?? 0}
        onChange={(e) => configure({ monitor: +e.target.value })}
      >
        <option value={0}>Primary display</option>
        {desktop?.monitors.map((d) => (
          <option key={d.id} value={d.id}>
            {d.label}
          </option>
        ))}
      </select>
    </Row>
  );

  const display = (
    <>
      {monitor}
      {o?.mode === "overlay" && (
        <>
          <Toggle
            name="Always on top"
            checked={o.top}
            change={(top) => configure({ top })}
          />
          <Range
            name="Opacity"
            min={0.1}
            max={1}
            value={o.opacity}
            onChange={(opacity) => configure({ opacity })}
          />
          <Range
            name="Scale"
            min={0.1}
            max={1}
            value={o.scale}
            onChange={(scale) => configure({ scale })}
          />
          {o.scale < 1 && (
            <>
              <Range
                name="Horizontal position"
                min={0}
                max={1}
                value={o.x}
                onChange={(x) => configure({ x })}
              />
              <Range
                name="Vertical position"
                min={0}
                max={1}
                value={o.y}
                onChange={(y) => configure({ y })}
              />
            </>
          )}
        </>
      )}
    </>
  );

  const lyricControls = (showStyle = true) => (
    <>
      <Toggle
        name="Show lyrics"
        checked={look.lyrics}
        change={(lyrics) => update({ lyrics })}
      />
      <Toggle
        name="Romanize lyrics"
        checked={look.romanize}
        change={(romanize) => update({ romanize })}
      />
      {v2 && (
        <>
          <Row name="Gold colour">
            <input
              type="color"
              value={look.v2Gold}
              onChange={(e) => update({ v2Gold: e.target.value })}
            />
          </Row>
          <Range
            name="Edge-light intensity"
            min={0}
            max={2}
            value={look.v2Intensity}
            onChange={(v2Intensity) => update({ v2Intensity })}
          />
          <Range
            name="Edge-light speed"
            min={0}
            max={2}
            value={look.v2Speed}
            onChange={(v2Speed) => update({ v2Speed })}
          />
          <Range
            name="Bloom strength"
            min={0}
            max={2}
            value={look.v2Bloom}
            onChange={(v2Bloom) => update({ v2Bloom })}
          />
          <Range
            name="Constellation scale"
            min={0.7}
            max={1.2}
            value={look.v2Scale}
            onChange={(v2Scale) => update({ v2Scale })}
          />
          <Range
            name="Active-word emphasis"
            min={1.5}
            max={3}
            value={look.v2Emphasis}
            onChange={(v2Emphasis) => update({ v2Emphasis })}
          />
        </>
      )}
      {!lyricScene && (
        <Toggle
          name="Edge lighting"
          checked={look.edgeLighting}
          change={(edgeLighting) => update({ edgeLighting })}
        />
      )}
      {look.lyrics && (
        <>
          {showStyle && (
            <Row name="Lyrics style">
              <select
                aria-label="Lyrics style"
                value={look.lyricStyle}
                onChange={(e) => setLyricStyle(e.target.value as Look["lyricStyle"])}
              >
                <option value="stars">Constellation words</option>
                <option value="starsV2">Constellation V2</option>
                <option value="lines">Lines</option>
                <option value="editorial">Editorial — burgundy & mauve</option>
                <option value="daisies">Daisies — paper-cut garden</option>
                <option value="vision">Vision — handwritten blooms</option>
                <option value="orb">Orb - violet sphere</option>
                <option value="cutout">Cutout — red paper collage</option>
              </select>
            </Row>
          )}
          {lyricScene ? (
            <p className="style-note">
              {look.lyricStyle === "daisies"
                ? "Layered daisies, greenery and paper-cut words. Lyric cues shape the garden palette and layout."
                : look.lyricStyle === "orb"
                  ? "Bold words bend around a luminous violet sphere, each one arriving with a sweep of motion blur."
                  : "A complete typographic scene with its own background."}{" "}
              Layouts repeat consistently for a song. Word pacing is estimated unless your lyrics
              include word timestamps.
            </p>
          ) : (
            <>
              <Row name="Typeface">
                <select
                  value={look.font}
                  onChange={(e) => update({ font: e.target.value })}
                >
                  <option>Georgia</option>
                  <option>Segoe UI</option>
                </select>
              </Row>
              <Row name="Alignment">
                <select
                  value={look.alignment}
                  onChange={(e) =>
                    update({ alignment: e.target.value as Look["alignment"] })
                  }
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </Row>
              <Row name="Line transition">
                <select
                  value={look.transition}
                  onChange={(e) =>
                    update({ transition: e.target.value as Look["transition"] })
                  }
                >
                  <option value="fade">Fade</option>
                  <option value="cut">Cut</option>
                </select>
              </Row>
              <Toggle
                name="Surrounding lines"
                checked={look.context}
                change={(context) => update({ context })}
              />
              <Range
                name="Type size"
                min={2}
                max={10}
                step={0.5}
                value={look.size}
                onChange={(size) => update({ size })}
              />
              <Range
                name="Vertical position"
                min={0.1}
                max={0.9}
                value={look.position}
                onChange={(position) => update({ position })}
              />
            </>
          )}
          <Range
            name="Timing offset"
            min={-5000}
            max={5000}
            step={50}
            unit=" ms"
            value={look.offset}
            onChange={(offset) => update({ offset })}
          />
        </>
      )}
    </>
  );

  const captureLabel =
    capture.status === "active"
      ? "System audio connected"
      : capture.status === "starting"
        ? "Connecting to system audio"
        : capture.status === "off"
          ? "System audio off"
          : "System audio unavailable";

  const currentSceneTitle = lyricScene ? lyricSceneName : look.scene;
  const currentStyleLabel = lyricScene ? currentLyricType.shortName : currentLyricType.name;
  const monitorLabel =
    desktop?.monitors.find((m) => m.id === (o?.monitor ?? 0))?.label ??
    (o?.monitor ? `Display ${o.monitor}` : "Primary display · 1440 × 900");
  const track = status?.currentTrack;
  const progress = track && track.duration > 0 ? Math.min(1, track.position / track.duration) : 0;
  const headerStatus = track
    ? `${track.sourceApp?.replace(/\.exe$/i, "") || "Media"} · ${track.playing ? "Live" : "Paused"}`
    : capture.status === "active"
      ? "System audio · Live"
      : status?.settings.enabled
        ? "Monitoring · Live"
        : "Studio · Ready";
  const statusLive = Boolean(track?.playing) || capture.status === "active" || !!desktop?.active;
  const lyricFilteredScenes = (Object.keys(scenes) as Scene[]).filter((scene) => {
    if (sceneFilter === "Caustics") return scene === "Flux" || scene === "Pulse" || scene === "Echo" || scene === "Constellation";
    if (sceneFilter === "Minimal") return scene === "Bloom" || scene === "Spectrum" || scene === "Noir";
    return true;
  });
  const currentMode = o?.mode ?? "wallpaper";
  const lyricsState =
    status?.currentLyrics
      ? (/<\d+:\d+/.test(status.currentLyrics.lrc) ? "Word-synced" : "Line-synced")
      : status?.lyricsMessage || "Waiting for lyrics";
  const settingsMessage =
    message ||
    desktop?.error ||
    (desktop?.active
      ? desktop.paused
        ? "Paused"
        : currentMode === "overlay"
          ? "Overlay active"
          : "Wallpaper active"
      : "Output inactive");

  return (
    <main className={"studio" + (look.reduced ? " reduced" : "")} data-theme={theme}>
      <header className="studio-header liquid-glass">
        <button
          type="button"
          className="brand"
          aria-label="AfterGlow V2 home"
          onClick={() => go("Experience")}
        >
          <EmberLensMark className="brand-mark" />
          <Wordmark />
          <span className="brand-version">V2</span>
        </button>
        <nav className="studio-nav" aria-label="Main">
          {navItems.map((item) => {
            const sceneLocked = item.page === "Scenes" && lyricScene;
            return (
              <button
                key={item.page}
                type="button"
                aria-label={item.ariaLabel}
                aria-current={page === item.page ? "page" : undefined}
                disabled={sceneLocked}
                title={
                  sceneLocked
                    ? `${lyricSceneName} includes its own background — scenes apply to Constellation words and Lines`
                    : undefined
                }
                onClick={() => go(item.page)}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="header-tools">
          <span className={"header-status" + (statusLive ? " live" : "")}>
            <span className="status-dot" aria-hidden="true" />
            <span>{headerStatus}</span>
          </span>
          <span className="version-chip" title="Current version">
            {status?.version ? `v${status.version}` : "v2"}
          </span>
          <button
            type="button"
            className="icon-button palette-button"
            aria-label="Open appearance settings"
            title="Open appearance settings"
            onClick={() => go("Customize")}
          >
            <Glyph name="palette" size={17} />
          </button>
          <button
            type="button"
            className="theme-toggle"
            data-testid="theme-toggle"
            role="switch"
            aria-checked={theme === "light"}
            aria-label="White theme"
            title={theme === "dark" ? "Switch to white theme" : "Switch to black theme"}
            onClick={() =>
              setTheme((current) => (current === "dark" ? "light" : "dark"))
            }
          >
            <span className="theme-toggle-thumb" aria-hidden="true" />
            <span className="theme-toggle-icon" data-icon="moon" aria-hidden="true">
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                <path
                  d="M13.2 9.7A5.8 5.8 0 0 1 6.3 2.8 5.8 5.8 0 1 0 13.2 9.7Z"
                  fill="currentColor"
                />
              </svg>
            </span>
            <span className="theme-toggle-icon" data-icon="sun" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                <circle cx="8" cy="8" r="3" fill="currentColor" />
                <path
                  d="M8 1.2v1.6M8 13.2v1.6M1.2 8h1.6M13.2 8h1.6M3.2 3.2l1.1 1.1M11.7 11.7l1.1 1.1M12.8 3.2l-1.1 1.1M4.3 11.7l-1.1 1.1"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </button>
        </div>
      </header>

      <div className="studio-content">
        {page === "Experience" && (
          <section className="experience-workspace page-stage">
            <div className="stage-top">
              <div className="stage-heading">
                <h1 className="stage-eyebrow-heading">Experience</h1>
                <div className="stage-title-row">
                  <h2 className="stage-title">{currentSceneTitle}</h2>
                  <span className="pill-tag">{currentStyleLabel}</span>
                </div>
                <p className="page-subtitle">
                  Live preview stage · {monitorLabel}
                </p>
              </div>
              <div className="stage-actions">
                <div role="group" aria-label="Show content" className="segmented">
                  {(["Background", "Lyrics", "Both"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={
                        mode === "Both"
                          ? look.background && look.lyrics
                          : mode === "Lyrics"
                            ? !look.background && look.lyrics
                            : look.background && !look.lyrics
                      }
                      onClick={() => {
                        update({
                          background: mode !== "Lyrics",
                          lyrics: mode !== "Background",
                        });
                        if (mode !== "Background" && !status?.settings.enabled) auto({ enabled: true });
                      }}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                <div className="output-mode-switch">
                  <div className="segmented output-segmented" aria-hidden="true">
                    <span className={currentMode === "wallpaper" ? "active" : ""}>Wallpaper</span>
                    <span className={currentMode === "overlay" ? "active" : ""}>Overlay</span>
                  </div>
                  <select
                    className="output-mode-select"
                    aria-label="Output"
                    value={currentMode}
                    onChange={(e) =>
                      configure({ mode: e.target.value as DesktopOptions["mode"] })
                    }
                  >
                    <option value="wallpaper">Wallpaper</option>
                    <option value="overlay">Overlay</option>
                  </select>
                </div>
                <button
                  type="button"
                  className="icon-button preview-toggle"
                  aria-label={previewPaused ? "Resume preview" : "Pause preview"}
                  title={previewPaused ? "Resume preview" : "Pause preview"}
                  onClick={() => pausePreview(!previewPaused)}
                >
                  <Glyph name={previewPaused ? "play" : "pause"} size={15} />
                </button>
                <button
                  type="button"
                  className="btn-primary activate-btn"
                  aria-label={
                    busy ? undefined : desktop?.active ? "Stop experience" : "Activate"
                  }
                  disabled={busy || !desktop || window.afterglow.app.platform !== "win32"}
                  onClick={activate}
                >
                  <Glyph name={desktop?.active ? "stop-circle" : "wallpaper"} size={16} />
                  <span>
                    {busy
                      ? "Applying…"
                      : desktop?.active
                        ? "Stop experience"
                        : currentMode === "overlay"
                          ? "Activate Overlay"
                          : "Activate Wallpaper"}
                  </span>
                </button>
              </div>
            </div>

            <div className="stage-layout">
              <div className="stage-card">
                <div
                  className="preview-output"
                  style={
                    o?.mode === "overlay"
                      ? {
                          width: o.scale * 100 + "%",
                          height: o.scale * 100 + "%",
                          left: (1 - o.scale) * o.x * 100 + "%",
                          top: (1 - o.scale) * o.y * 100 + "%",
                          opacity: o.opacity,
                        }
                      : undefined
                  }
                >
                  <Stage
                    look={look}
                    signal={signal}
                    paused={!studioVisible || previewPaused || desktop?.paused}
                    transparent={o?.mode === "overlay"}
                    sample
                  />
                </div>
                <span className="stage-chip stage-chip-left">
                  <span className="live-spark" aria-hidden="true" />
                  Audio Reactive · {look.fps} fps
                </span>
                <span className="stage-chip stage-chip-right">
                  <Glyph name="monitor" size={14} />
                  {monitorLabel.split(" · ")[0]} · {Math.round((o?.scale ?? 1) * 100)}%
                </span>
                {look.lyrics && !status?.currentLyrics && (
                  <div className="lyrics-help" role="status">
                    <span>
                      {!status?.settings.enabled
                        ? "Enable track detection to find lyrics."
                        : !status?.currentTrack
                          ? "Play a track in a player that shares Windows media information."
                          : status.lyricsMessage || "Waiting for lyrics."}
                    </span>
                    <button type="button" onClick={() => jumpToSettings("Lyrics")}>
                      Lyrics settings
                    </button>
                    {status?.currentTrack && (
                      <button
                        type="button"
                        onClick={() =>
                          void run(async () =>
                            notify((await window.afterglow.auto.importLyrics()).message),
                          )
                        }
                      >
                        Import LRC
                      </button>
                    )}
                  </div>
                )}
                <div className="stage-playback liquid-glass">
                  <div className="playback-cover" aria-hidden="true">
                    <span />
                  </div>
                  <div className="playback-meta">
                    <strong>{track?.title ?? "Sample preview"}</strong>
                    <span>
                      {track
                        ? [track.artist, track.album].filter(Boolean).join(" · ")
                        : "AfterGlow studio"}
                    </span>
                  </div>
                  <div className="playback-controls" aria-hidden="true">
                    <span className="transport-glyph">
                      <Glyph name="prev" size={15} />
                    </span>
                    <button
                      type="button"
                      className="playback-main"
                      aria-label={previewPaused ? "Resume preview" : "Pause preview"}
                      onClick={() => pausePreview(!previewPaused)}
                    >
                      <Glyph name={previewPaused ? "play" : "pause"} size={14} />
                    </button>
                    <span className="transport-glyph">
                      <Glyph name="next" size={15} />
                    </span>
                  </div>
                  <div className="playback-progress" aria-hidden="true">
                    <span>
                      <i style={{ width: `${progress * 100}%` }} />
                    </span>
                    <time>
                      {formatTime(track?.position ?? 0)} / {formatTime(track?.duration ?? 0)}
                    </time>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {page === "Lyrics" && (
          <section className="library-page workspace-scroll">
            <div className="page-heading">
              <div>
                <h1>Lyrics Type Library</h1>
                <p className="page-subtitle">
                  Eight expressive typographic engines for synced `.lrc` and word-level playback.
                </p>
              </div>
              <span className="pill-count">{lyricTypes.length} styles available</span>
            </div>
            <div className="lyric-type-list" role="group" aria-label="Lyrics type">
              {lyricTypes.map((type) => {
                const active = look.lyricStyle === type.value;
                return (
                  <button
                    key={type.value}
                    type="button"
                    className="lyric-type-card"
                    aria-label={type.name}
                    aria-pressed={active}
                    onClick={() => setLyricStyle(type.value)}
                  >
                    <div className={"lyric-type-preview" + (active ? " active" : "")}>
                      {active ? (
                        <Stage look={look} signal={signal} paused={!studioVisible} sample />
                      ) : (
                        <TypePreview value={type.value} />
                      )}
                    </div>
                    <div className="lyric-type-meta">
                      <div>
                        <strong>{type.shortName}</strong>
                        <p>{type.description}</p>
                      </div>
                      <span className={active ? "pill-active" : "pill-soft"}>
                        {active ? "Active" : "Select"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {page === "Scenes" && !lyricScene && (
          <section className="library-page workspace-scroll">
            <div className="page-heading">
              <div>
                <h1>Scenes Library</h1>
                <p className="page-subtitle">
                  Audio-reactive shaders and luminous glass environments designed for calm desktop focus.
                </p>
              </div>
              <div className="segmented filter-segmented" role="group" aria-label="Filter scenes">
                {["All Scenes", "Caustics", "Minimal"].map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    aria-pressed={sceneFilter === filter}
                    onClick={() => setSceneFilter(filter)}
                  >
                    {filter}
                  </button>
                ))}
              </div>
            </div>
            <div className="audition glass-card">
              <div className="audition-stage">
                <Stage look={candidate} signal={signal} paused={!studioVisible} sample />
              </div>
              <div className="audition-copy">
                <span className="eyebrow">Selected scene</span>
                <h2>{candidate.scene}</h2>
                <p>{scenes[candidate.scene]}</p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    update(candidate);
                    go("Experience");
                  }}
                >
                  Apply scene
                </button>
              </div>
            </div>
            <div className="scene-list">
              {lyricFilteredScenes.map((scene) => (
                <button
                  key={scene}
                  type="button"
                  aria-label={scene}
                  aria-pressed={candidate.scene === scene}
                  onClick={() =>
                    changeScene(look.reduced, () => select({ ...look, scene }))
                  }
                >
                  <span className="scene-thumb">
                    <Stage look={{ ...initialLook, scene }} signal={signal} still />
                    {candidate.scene === scene && <span className="scene-active-tag">Active</span>}
                  </span>
                  <span className="scene-card-copy">
                    <strong>{scene}</strong>
                    <p>{scenes[scene]}</p>
                  </span>
                  <span className="scene-card-foot">
                    <small>30 / 60 fps · Audio reactive</small>
                    <span className={candidate.scene === scene ? "pill-active" : "pill-soft"}>
                      {candidate.scene === scene ? "Applied" : "Apply"}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            {presets.length > 0 && (
              <div className="saved-presets">
                <h2>Saved presets</h2>
                <div className="preset-list">
                  {presets.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => changeScene(look.reduced, () => select(p.look))}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {page === "Customize" && (
          <section className="customize-page workspace-scroll">
            <div className="customize-preview">
              <Stage
                look={look}
                signal={signal}
                paused={!studioVisible || desktop?.paused}
                sample
              />
              <span className="stage-chip stage-chip-left">Live Inspector Preview</span>
              <span className="stage-chip stage-chip-right">{look.fps} fps</span>
              <h2 className="preview-scene-name">{currentSceneTitle}</h2>
              <span className="preview-live-note">Changes apply in real time</span>
            </div>
            <aside className="inspector customize-panel glass-card">
              <div className="inspector-head">
                <div>
                  <span className="eyebrow">Inspector</span>
                  <h2>Customize</h2>
                </div>
                <div className="inspector-actions">
                  <button
                    type="button"
                    className="btn-primary btn-small"
                    disabled={!name.trim()}
                    onClick={savePreset}
                  >
                    Save Preset
                  </button>
                  <button
                    type="button"
                    className="icon-button close-inspector"
                    aria-label="Close inspector"
                    title="Close inspector"
                    onClick={() => go("Experience")}
                  >
                    <Glyph name="close" size={15} />
                  </button>
                </div>
              </div>

              <details className="control-group" open>
                <summary>Visuals</summary>
                {lyricScene ? (
                  <p className="style-note">
                    {lyricSceneName} controls its own background, typography and motion. Choose
                    another lyrics style to use the scene controls.
                  </p>
                ) : (
                  <>
                    <Row name="Scene">
                      <select
                        aria-label="Scene"
                        value={look.scene}
                        onChange={(e) => update({ scene: e.target.value as Scene })}
                      >
                        {(Object.keys(scenes) as Scene[]).map((scene) => (
                          <option key={scene} value={scene}>
                            {scene}
                          </option>
                        ))}
                      </select>
                    </Row>
                    <Range
                      name="Intensity"
                      value={look.intensity}
                      min={0.1}
                      max={2}
                      onChange={(intensity) => update({ intensity })}
                    />
                    <Range
                      name="Motion speed"
                      value={look.speed}
                      min={0}
                      max={2}
                      onChange={(speed) => update({ speed })}
                    />
                    <Range
                      name="Sensitivity"
                      value={look.sensitivity}
                      min={0.2}
                      max={3}
                      onChange={(sensitivity) => update({ sensitivity })}
                    />
                    {look.scene !== "Noir" && (
                      <Range
                        name="Palette rotation"
                        value={look.hue}
                        min={0}
                        max={360}
                        step={1}
                        unit="°"
                        onChange={(hue) => update({ hue })}
                      />
                    )}
                  </>
                )}
              </details>
              <details className="control-group">
                <summary>Lyrics</summary>
                {lyricControls()}
              </details>
              <details className="control-group">
                <summary>Output</summary>
                {display}
              </details>
              <details className="control-group">
                <summary>Presets</summary>
                <label className="text-field">
                  <span>Preset name</span>
                  <input
                    type="text"
                    maxLength={48}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                {presets.length > 0 && (
                  <div className="preset-rows">
                    {presets.map((p) => (
                      <div className="preset-row" key={p.name}>
                        <span>{p.name}</span>
                        <button type="button" onClick={() => update(p.look)}>
                          Load
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </details>
              <button
                type="button"
                className="ghost-button reset-button"
                onClick={() => update({ ...initialLook, scene: look.scene })}
              >
                Reset appearance
              </button>
            </aside>
          </section>
        )}

        {page === "Auto" && (
          <section className="auto-page workspace-scroll">
            <div className="page-heading auto-heading">
              <div>
                <h1>Automatic Mode</h1>
                <p className="page-subtitle">
                  Monitors Windows Media Sessions and system audio to trigger live experiences automatically.
                </p>
              </div>
              <div className="auto-heading-actions">
                <div className="segmented state-tabs" role="tablist" aria-label="Dashboard state">
                  {(
                    [
                      ["live", "Live"],
                      ["loading", "Syncing"],
                      ["empty", "Idle"],
                      ["error", "Error"],
                    ] as const
                  ).map(([view, label]) => (
                    <button
                      key={view}
                      type="button"
                      role="tab"
                      aria-selected={autoView === view}
                      aria-pressed={autoView === view}
                      onClick={() => setAutoView(view)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={busy || !status}
                  onClick={() =>
                    void run(() =>
                      status?.monitoring
                        ? window.afterglow.auto.stop()
                        : window.afterglow.auto.start(),
                    )
                  }
                >
                  <Glyph name="stop-circle" size={16} />
                  <span>
                    {status?.monitoring ? "Stop Monitoring" : "Start Monitoring"}
                  </span>
                </button>
              </div>
            </div>

            {autoView === "live" && (
              <div className="auto-layout">
                <section className="auto-card now-playing-card">
                  <div className="card-head">
                    <span className="monitor-state">
                      <span
                        className={
                          "status-dot" + (status?.monitoring || status?.enabled ? " live" : "")
                        }
                      />
                      {status?.monitoring
                        ? "Monitoring Active · WASAPI Loopback"
                        : status?.enabled
                          ? "Monitoring Enabled · Waiting"
                          : "Monitoring Paused"}
                    </span>
                    <span className="pill-success">
                      {status?.lyricsStatus === "ready" || status?.currentLyrics
                        ? `Synced · ${Math.round((status.currentLyrics?.score ?? 0.98) * 100)}%`
                        : lyricsState}
                    </span>
                  </div>
                  <div className="now-playing-body">
                    <div className="now-cover" aria-hidden="true">
                      <span />
                    </div>
                    <div className="now-meta">
                      <span className="eyebrow ember">Now Playing</span>
                      <h2>{track?.title ?? "Waiting for Music"}</h2>
                      <p>
                        {track
                          ? [track.artist, track.album].filter(Boolean).join(" · ")
                          : "No active media session detected"}
                      </p>
                      <div className="now-progress">
                        <span>
                          <i style={{ width: `${progress * 100}%` }} />
                        </span>
                        <time>
                          {formatTime(track?.position ?? 0)} / {formatTime(track?.duration ?? 0)}
                        </time>
                      </div>
                    </div>
                  </div>
                  <div className="lyrics-status-row">
                    <span className="lyrics-status-copy">
                      <Glyph name="lyrics" size={16} />
                      {status?.currentLyrics
                        ? `${lyricsState} .lrc loaded from ${status.currentLyrics.provider.toUpperCase()}`
                        : lyricsState}
                    </span>
                    <span className="mono-muted">Offset +0.00s</span>
                  </div>
                </section>

                <section className="auto-card sessions-card">
                  <div className="card-head">
                    <h2>Detected Media Sessions</h2>
                    <span className="mono-muted">{status?.sessions.length ?? 0} sources</span>
                  </div>
                  <div className="session-list">
                    {(status?.sessions ?? []).length === 0 ? (
                      <p className="empty-note">
                        Play something in Spotify, Apple Music, or a browser to see sessions here.
                      </p>
                    ) : (
                      status?.sessions.map((session) => {
                        const active = session.status === "playing";
                        const prioritized = status.settings.monitoredPlayer === session.id;
                        return (
                          <div
                            key={session.id}
                            className={"session-row" + (active ? " active" : "")}
                          >
                            <div className="session-copy">
                              <span className="session-icon">
                                <Glyph name={active ? "graphic" : "music"} size={18} />
                              </span>
                              <div>
                                <strong>{session.app}</strong>
                                <p>
                                  {active ? "Playing" : session.status === "paused" ? "Paused" : "Idle"}
                                  {session.title ? ` · ${session.title}` : " · No active stream"}
                                </p>
                              </div>
                            </div>
                            {active ? (
                              <span className="pill-active">Active</span>
                            ) : prioritized ? (
                              <span className="pill-soft">Prioritized</span>
                            ) : (
                              <button
                                type="button"
                                className="pill-button"
                                onClick={() => auto({ monitoredPlayer: session.id })}
                              >
                                Prioritize
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              </div>
            )}

            {autoView === "loading" && (
              <div className="state-panel glass-card">
                <Glyph name="spinner" size={42} />
                <h2>Matching Synced Lyrics…</h2>
                <p>
                  Querying LRCLIB and local cache for “{track?.title ?? "your current track"}”
                  {track?.artist ? ` by ${track.artist}` : ""}.
                </p>
              </div>
            )}

            {autoView === "empty" && (
              <div className="state-panel glass-card">
                <span className="state-icon">
                  <Glyph name="headphones" size={28} />
                </span>
                <h2>Waiting for Music</h2>
                <p>
                  No active audio session detected. Start playback in Spotify, Apple Music, or
                  Tidal, or load a track in Manual mode.
                </p>
                <button type="button" className="ghost-button" onClick={() => go("Manual")}>
                  Open Manual Player
                </button>
              </div>
            )}

            {autoView === "error" && (
              <div className="state-panel glass-card error-panel">
                <span className="state-icon error">
                  <Glyph name="mic-off" size={28} />
                </span>
                <h2>Audio Loopback Unavailable</h2>
                <p>
                  {capture.error || status?.captureError || status?.mediaError || status?.lastError ||
                    "Reconnect your output device or switch source in Settings."}
                </p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => jumpToSettings("Audio")}
                >
                  Open Audio Settings
                </button>
              </div>
            )}
          </section>
        )}

        {page === "Manual" && (
          <section className="manual-page workspace-scroll">
            <div className="manual-host">
              <App />
            </div>
          </section>
        )}

        {page === "Settings" && (
          <section className="settings-pane workspace-scroll">
            <div className="settings-wrap">
              <div className="page-heading settings-heading">
                <div>
                  <h1>Settings</h1>
                  <p className="page-subtitle">
                    System integration, audio capture, lyric providers, and GPU performance.
                  </p>
                </div>
              </div>
              <nav className="segmented settings-nav" aria-label="Settings sections">
                {settingsSections.map((section) => (
                  <button
                    key={section}
                    type="button"
                    aria-current={group === section ? "page" : undefined}
                    onClick={() => {
                      setGroup(section);
                      document
                        .getElementById(`settings-section-${section}`)
                        ?.scrollIntoView({ block: "start", behavior: "smooth" });
                    }}
                  >
                    {section}
                  </button>
                ))}
              </nav>

              <div className="settings-stack">
                <section
                  className="settings-card glass-card"
                  id="settings-section-General"
                >
                  <h2>General</h2>
                  {o ? (
                    <>
                      <Toggle
                        name="Launch at sign-in"
                        description="Launch on Windows startup and start quietly in the system tray."
                        checked={o.startup}
                        change={(startup) => configure({ startup })}
                      />
                      <Toggle
                        name="Start minimized"
                        checked={o.minimized}
                        change={(minimized) => configure({ minimized })}
                      />
                      <Toggle
                        name="Restore active output at launch"
                        description="Reopen the wallpaper or overlay that was running last."
                        checked={o.restore}
                        change={(restore) => configure({ restore })}
                      />
                      <Toggle
                        name="Close to system tray"
                        checked={o.closeToTray}
                        change={(closeToTray) => configure({ closeToTray })}
                      />
                      <Toggle
                        name="Open fullscreen when synced lyrics are found"
                        checked={o.automatic}
                        change={(automatic) => configure({ automatic })}
                      />
                      <Row name="Stop output shortcut">
                        <select
                          value={o.shortcut}
                          onChange={(e) =>
                            configure({ shortcut: e.target.value })
                          }
                        >
                          {Array.from({ length: 12 }, (_, i) => (
                            <option key={i}>Control+Alt+F{i + 1}</option>
                          ))}
                        </select>
                      </Row>
                      <div className="settings-row-actions">
                        <button
                          type="button"
                          className="ghost-button danger-subtle"
                          onClick={() => window.afterglow.auto.quit()}
                        >
                          Exit AfterGlow
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="empty-note">Loading system preferences…</p>
                  )}
                </section>

                <div className="settings-two-col">
                  <section
                    className="settings-card glass-card"
                    id="settings-section-Audio"
                  >
                    <h2>Audio</h2>
                    <p className="card-subtitle">
                      System mix · Windows default playback device
                    </p>
                    {window.afterglow.app.platform === "win32" && (
                      <button
                        type="button"
                        className="ghost-button"
                        onClick={() =>
                          void run(() => window.afterglow.app.openSoundSettings())
                        }
                      >
                        Choose playback device in Windows
                      </button>
                    )}
                    <Toggle
                      name="Capture system audio"
                      description="Use WASAPI loopback so scenes react to the live mix."
                      checked={!!status?.settings.captureAudio}
                      change={(captureAudio) => auto({ captureAudio })}
                    />
                    <Toggle
                      name="Detect playing tracks"
                      checked={!!status?.settings.enabled}
                      change={(enabled) => auto({ enabled })}
                    />
                    <Row name="Media player">
                      <select
                        value={status?.settings.monitoredPlayer ?? ""}
                        onChange={(e) =>
                          auto({ monitoredPlayer: e.target.value })
                        }
                      >
                        <option value="">All players</option>
                        {status?.sessions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.app}
                          </option>
                        ))}
                      </select>
                    </Row>
                    <button
                      type="button"
                      className="btn-primary btn-wide"
                      onClick={() => go("Manual")}
                    >
                      Open local audio and LRC player
                    </button>
                  </section>

                  <section
                    className="settings-card glass-card"
                    id="settings-section-Lyrics"
                  >
                    <h2>Lyrics</h2>
                    <Toggle
                      name="Look up lyrics on LRCLIB"
                      checked={!!status?.settings.onlineLyrics}
                      change={(onlineLyrics) => auto({ onlineLyrics })}
                    />
                    <button
                      type="button"
                      className="ghost-button"
                      onClick={() =>
                        void run(async () =>
                          notify(
                            (await window.afterglow.auto.importLyrics()).message,
                          ),
                        )
                      }
                    >
                      Import LRC for current track
                    </button>
                    <p className="card-subtitle">
                      {status?.currentLyrics
                        ? (/<\d+:\d+/.test(status.currentLyrics.lrc)
                            ? "Word-synchronized"
                            : "Line-synchronized") +
                          " · " +
                          status.currentLyrics.provider
                        : status?.lyricsMessage}
                    </p>
                    <details className="control-group settings-details">
                      <summary>Lyric appearance</summary>
                      {lyricControls()}
                    </details>
                    {status?.plainLyrics && (
                      <details className="control-group settings-details">
                        <summary>Read unsynchronized lyrics</summary>
                        <pre>{romanizeHindi(status.plainLyrics)}</pre>
                      </details>
                    )}
                  </section>
                </div>

                <section
                  className="settings-card glass-card"
                  id="settings-section-Display"
                >
                  <h2>Display &amp; Performance</h2>
                  <div className="settings-two-col settings-inner-grid">
                    <div
                      className="settings-subsection"
                      id="settings-section-DisplayOutput"
                    >
                      <h3>Display output</h3>
                      {display}
                      <Toggle
                        name="Pause during fullscreen apps"
                        description="Zero GPU overhead while gaming."
                        checked={o?.pauseFullscreen ?? true}
                        change={(pauseFullscreen) =>
                          configure({ pauseFullscreen })
                        }
                      />
                    </div>
                    <div className="settings-subsection" id="settings-section-Performance">
                      <h3>Performance</h3>
                      <Row name="Rendering quality">
                        <select
                          value={look.custom ? "custom" : look.density}
                          onChange={(e) =>
                            update(
                              e.target.value === "custom"
                                ? { custom: true }
                                : { custom: false, density: +e.target.value },
                            )
                          }
                        >
                          <option value={0.5}>Eco</option>
                          <option value={1}>Balanced</option>
                          <option value={1.5}>High</option>
                          <option value="custom">Custom</option>
                        </select>
                      </Row>
                      {look.custom && (
                        <Range
                          name="Render detail"
                          min={0.5}
                          max={1.5}
                          value={look.density}
                          onChange={(density) => update({ density })}
                        />
                      )}
                      <Row name="Frame rate limit">
                        <select
                          value={look.fps}
                          onChange={(e) => update({ fps: +e.target.value })}
                        >
                          <option value={30}>30 FPS</option>
                          <option value={60}>60 FPS</option>
                        </select>
                      </Row>
                      <Toggle
                        name="Reduce motion"
                        description="Replace spring overshoots with calm cross-fades."
                        checked={look.reduced}
                        change={(reduced) => update({ reduced })}
                      />
                    </div>
                  </div>
                </section>

                <section
                  className="settings-card glass-card about-panel"
                  id="settings-section-About"
                >
                  <div className="about-head">
                    <EmberLensMark className="about-monogram" />
                    <div className="about-title">
                      <h2>AfterGlow V2</h2>
                      <p>
                        Version {status?.version ?? "—"} · Windows{" "}
                        {window.afterglow.app.platform === "win32" ? "x64" : "desktop"}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="ghost-button about-update"
                      onClick={() => void window.afterglow.app.openExternal(RELEASES_URL)}
                    >
                      Check for Updates
                    </button>
                  </div>
                  <div className="about-copy">
                    <p>
                      <strong>Heyyy!! I&apos;m Prajwal — the dev behind AfterGlow.</strong> I built
                      AfterGlow for those songs that hit so hard, the wallpaper should feel it too.
                      It listens to whatever you&apos;re playing, finds the words, and turns them
                      into constellations, lines, gardens — a whole little universe, right on your
                      desktop.
                    </p>
                    <p>
                      One song, one universe. Thanks for vibing with it — bug reports, feature ideas
                      and chaos are all welcome on GitHub.
                    </p>
                  </div>
                  <dl className="about-facts">
                    <div>
                      <dt>Version</dt>
                      <dd>{status?.version ?? "—"}</dd>
                    </div>
                    <div>
                      <dt>Made by</dt>
                      <dd>Prajwal (Pxjjuzz)</dd>
                    </div>
                    <div>
                      <dt>Lyrics</dt>
                      <dd>LRCLIB</dd>
                    </div>
                  </dl>
                  <div className="about-links">
                    <button
                      type="button"
                      className="btn-primary btn-small"
                      onClick={() => void window.afterglow.app.openExternal(RELEASES_URL)}
                    >
                      Download latest release
                    </button>
                    <button
                      type="button"
                      className="ghost-button"
                      onClick={() => void window.afterglow.app.openExternal(REPO_URL)}
                    >
                      Source code
                    </button>
                    <button
                      type="button"
                      className="ghost-button"
                      onClick={() => void window.afterglow.app.openExternal(PROFILE_URL)}
                    >
                      GitHub profile
                    </button>
                  </div>
                  <p className="settings-footnote">
                    Lyrics metadata from LRCLIB. Hindi romanization by Gomanize; other Indic scripts
                    transliterated letter-by-letter. Fonts: system SF where available, bundled SF Pro
                    Display, Anton, Inter, Playfair Display, Spline Sans Mono, WindSong and Cormorant
                    Garamond.
                  </p>
                </section>
              </div>
            </div>
          </section>
        )}
      </div>

      <footer className="studio-status liquid-glass">
        <span className={"audio-state " + capture.status}>
          <span className="status-dot" aria-hidden="true" />
          {captureLabel}
        </span>
        <span className="footer-track">
          {status?.currentTrack
            ? [status.currentTrack.artist, status.currentTrack.title]
                .filter(Boolean)
                .join(" / ")
            : "Lyrics synced"}
        </span>
        <span className="footer-state" role="status">
          {settingsMessage}
        </span>
      </footer>

      {updateInfo && (
        <div className="update-popup-backdrop">
          <div
            className="update-popup"
            role="dialog"
            aria-modal="true"
            aria-labelledby="update-popup-title"
          >
            <button
              type="button"
              className="update-popup-close"
              aria-label="Dismiss update notice"
              onClick={dismissUpdate}
            >
              <Glyph name="close" size={16} />
            </button>
            <span className="update-popup-eyebrow">
              AFTERGLOW {updateInfo.version} IS HERE
            </span>
            <h2 id="update-popup-title">New update has entered the chat!</h2>
            <p>
              Fresh features, fewer bugs, same unstoppable you. Grab it now — before this popup
              starts paying rent on your screen.
            </p>
            <div className="update-popup-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  void window.afterglow.app.openExternal(updateInfo.downloadUrl);
                  dismissUpdate();
                }}
              >
                Download update
              </button>
              <button type="button" className="ghost-button" onClick={dismissUpdate}>
                Later, bro
              </button>
            </div>
            <p className="update-popup-foot">
              One popup per version, checked quietly in the background. No spam, promise.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
