import { Children, cloneElement, isValidElement, useId, useEffect, useState, type ReactNode, type ReactElement, type HTMLAttributes } from "react";
import type { DesktopOptions } from "@shared/studio";
import { App } from "@/app/App";
import { Stage } from "./Stage";
import { initialLook, readLook, scenes, type Scene, type Look } from "./scenes";
import { loadLook, lookKey, useDesktop, useSignal } from "./runtime";
import "./studio.css";
import { changeScene } from './transition';
import {
  PROFILE_URL,
  RELEASES_URL,
  REPO_URL,
  type UpdateInfo,
} from "./update";
import { createUpdateChecker } from "./updateChecker";
import { romanizeHindi, setRomanizationEnabled } from '@/features/lyrics/romanizeHindi';
import { applyTheme, readTheme, type Theme } from "./theme";

const lyricTypes: Array<{
  value: Look["lyricStyle"];
  name: string;
  description: string;
}> = [
  {
    value: "stars",
    name: "Constellation words",
    description:
      "Words scattered as stars over the scene, lit one by one as they are sung.",
  },
  {
    value: "starsV2",
    name: "Constellation V2",
    description: "Gold stars trace each phrase across black glass as light moves around the edges.",
  },
  {
    value: "lines",
    name: "Lines",
    description: "One line at a time, centred over the background scene.",
  },
  {
    value: "editorial",
    name: "Editorial — burgundy & mauve",
    description: "Phrase-led kinetic typography with its own background.",
  },
  {
    value: "daisies",
    name: "Daisies — paper-cut garden",
    description:
      "Layered daisies, greenery and paper-cut words choreographed to each phrase.",
  },
  {
    value: "vision",
    name: "Vision — handwritten blooms",
    description:
      "Luminous handwriting over moving flower blooms and soft prism light.",
  },
  {
    value: "orb",
    name: "Orb - violet sphere",
    description:
      "Bold words wrap around a glowing violet wireframe sphere, arriving with the beat of each phrase.",
  },
  {
    value: "cutout",
    name: "Cutout — red paper collage",
    description: "Bold headlines, lyric-matched stickers and red and gold spirals.",
  },
];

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
  return (
    <label className="range">
      <span>
        {name}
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
        onChange={(e) => onChange(+e.target.value)}
      />
    </label>
  );
}
function Row({ name, children }: { name: string; children: ReactNode }) {
  const id=useId();
  return (
    <label className="setting-row">
      <span id={id}>{name}</span>
      {Children.map(children,child=>isValidElement(child)&&child.type==='select'?cloneElement(child as ReactElement<HTMLAttributes<HTMLSelectElement>>,{'aria-labelledby':id}):child)}
    </label>
  );
}
function Toggle({
  name,
  checked,
  change,
}: {
  name: string;
  checked: boolean;
  change: (v: boolean) => void;
}) {
  return (
    <Row name={name}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => change(e.target.checked)}
      />
    </Row>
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
export function Studio() {
  const [page, setPage] = useState<"Experience" | "Lyrics type" | "Scenes" | "Settings">(
    "Experience",
  );
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [look, setLook] = useState(loadLook),
    [candidate, select] = useState<Look>(look);
  const v2=look.lyricStyle==='starsV2';
  const lyricScene=v2||look.lyricStyle==='editorial'||look.lyricStyle==='daisies'||look.lyricStyle==='vision'||look.lyricStyle==='orb'||look.lyricStyle==='cutout';
  const lyricSceneName=look.lyricStyle==='cutout'?'Cutout':v2?'Constellation V2':look.lyricStyle==='daisies'?'Daisy paper-cut':look.lyricStyle==='vision'?'Vision':look.lyricStyle==='orb'?'Orb':'Editorial';
  const currentLyricType =
    lyricTypes.find((type) => type.value === look.lyricStyle) ?? lyricTypes[0]!;
  const [inspector, inspect] = useState(false),
    [manual, setManual] = useState(false);
  const [presets, setPresets] = useState(loadPresets),
    [name, setName] = useState("");
  const [group, setGroup] = useState("General"),
    [message, notify] = useState(""),
    [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(!document.hidden),
    [previewPaused, pausePreview] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const desktop = useDesktop(),
    o = desktop?.options;
  const studioVisible = desktop?.studioVisible ?? visible;
  const { status, signal, capture } = useSignal(
    !!desktop?.active && !desktop.paused,
    studioVisible && !manual && page !== "Settings",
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
      if (e.defaultPrevented || (e.target instanceof Element && e.target.closest('select'))) return;
      if (e.key === "Escape") inspect(false);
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
      ...(["editorial", "daisies", "vision", "orb", "cutout", "starsV2"].includes(lyricStyle) ? { fps: 60 } : {}),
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
  const auto = (
    p: Parameters<typeof window.afterglow.auto.updateSettings>[0],
  ) => void run(() => window.afterglow.auto.updateSettings(p));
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
  const go = (p: typeof page) => {
    setPage(p);
    setManual(false);
    notify("");
    if (p === "Scenes") select(look);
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
      {v2 && <>
        <Row name="Gold colour"><input type="color" value={look.v2Gold} onChange={e=>update({v2Gold:e.target.value})}/></Row>
        <Range name="Edge-light intensity" min={0} max={2} value={look.v2Intensity} onChange={v2Intensity=>update({v2Intensity})}/>
        <Range name="Edge-light speed" min={0} max={2} value={look.v2Speed} onChange={v2Speed=>update({v2Speed})}/>
        <Range name="Bloom strength" min={0} max={2} value={look.v2Bloom} onChange={v2Bloom=>update({v2Bloom})}/>
        <Range name="Constellation scale" min={0.7} max={1.2} value={look.v2Scale} onChange={v2Scale=>update({v2Scale})}/>
        <Range name="Active-word emphasis" min={1.5} max={3} value={look.v2Emphasis} onChange={v2Emphasis=>update({v2Emphasis})}/>
      </>}
      {!lyricScene && (
        <Toggle
          name="Edge lighting"
          checked={look.edgeLighting}
          change={(edgeLighting) => update({ edgeLighting })}
        />
      )}
      {look.lyrics && (
        <>
          {showStyle && <Row name="Lyrics style"><select aria-label="Lyrics style" value={look.lyricStyle} onChange={e=>setLyricStyle(e.target.value as Look['lyricStyle'])}><option value="stars">Constellation words</option><option value="starsV2">Constellation V2</option><option value="lines">Lines</option><option value="editorial">Editorial — burgundy & mauve</option><option value="daisies">Daisies — paper-cut garden</option><option value="vision">Vision — handwritten blooms</option><option value="orb">Orb - violet sphere</option><option value="cutout">Cutout — red paper collage</option></select></Row>}
          {lyricScene?<p className="style-note">{look.lyricStyle==='daisies'?'Layered daisies, greenery and paper-cut words. Lyric cues shape the garden palette and layout.':look.lyricStyle==='orb'?'Bold words bend around a luminous violet sphere, each one arriving with a sweep of motion blur.':'A complete typographic scene with its own background.'} Layouts repeat consistently for a song. Word pacing is estimated unless your lyrics include word timestamps.</p>:<>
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
          </>}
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
  return (
    <main className={"studio" + (look.reduced ? " reduced" : "")} data-theme={theme}>
      <header className="studio-header">
        <strong className="wordmark">
          <svg className="wordmark-mark" viewBox="0 0 512 512" width="27" height="27" aria-hidden="true">
            <g stroke="currentColor" strokeOpacity="0.45" strokeWidth="10" strokeLinecap="round">
              <path d="M112 358 L192 208 L262 298 L396 158 L406 378 Z" fill="none" />
            </g>
            <circle cx="112" cy="358" r="26" fill="currentColor" />
            <circle cx="192" cy="208" r="21" fill="currentColor" />
            <circle cx="396" cy="158" r="23" fill="currentColor" />
            <circle cx="406" cy="378" r="21" fill="currentColor" />
            <path d="M262 252 C268 278 278 288 304 298 C278 308 268 318 262 344 C256 318 246 308 220 298 C246 288 256 278 262 252 Z" fill="#E8622C" />
            <circle cx="262" cy="298" r="15" fill="#FFF6EC" />
          </svg>
          AfterGlow
        </strong>
        <nav aria-label="Main">
          {(["Experience", "Lyrics type", "Scenes", "Settings"] as const).map((p) => (
            <button
              key={p}
              aria-current={page === p ? "page" : undefined}
              disabled={p === "Scenes" && lyricScene}
              title={
                p === "Scenes" && lyricScene
                  ? `${lyricSceneName} includes its own background — scenes apply to Constellation words and Lines`
                  : undefined
              }
              onClick={() => go(p)}
            >
              {p}
            </button>
          ))}
        </nav>
        <button
          type="button"
          className="theme-toggle"
          data-testid="theme-toggle"
          role="switch"
          aria-checked={theme === "light"}
          aria-label="White theme"
          title={theme === "dark" ? "Switch to white theme" : "Switch to black theme"}
          onClick={() => setTheme((current) => (current === "dark" ? "light" : "dark"))}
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
      </header>
      {page === "Experience" && (
        <section className="experience-workspace">
          <div className="section-title">
            <div>
              <h1>Experience</h1>
              <p className="page-subtitle">Preview how it looks, then activate it as wallpaper or overlay.</p>
            </div>
            <div role="group" aria-label="Show content">
              {(['Background','Lyrics','Both'] as const).map(mode=><button key={mode} aria-pressed={mode==='Both'?look.background&&look.lyrics:mode==='Lyrics'?!look.background&&look.lyrics:look.background&&!look.lyrics} onClick={()=>{update({background:mode!=='Lyrics',lyrics:mode!=='Background'});if(mode!=='Background'&&!status?.settings.enabled)auto({enabled:true});}}>{mode}</button>)}
            </div>
            <button
              className="text-control"
              onClick={() => pausePreview(!previewPaused)}
            >
              {previewPaused ? "Resume preview" : "Pause preview"}
            </button>
          </div>
          <div className="stage-layout">
            {look.lyrics && !status?.currentLyrics && <div className="lyrics-help" role="status">
              <span>{!status?.settings.enabled?'Enable track detection to find lyrics.':!status?.currentTrack?'Play a track in a player that shares Windows media information.':status.lyricsMessage || 'Waiting for lyrics.'}</span>
              <button onClick={()=>{setPage('Settings');setGroup('Lyrics');}}>Lyrics settings</button>
              {status?.currentTrack && <button onClick={()=>void run(async()=>notify((await window.afterglow.auto.importLyrics()).message))}>Import LRC</button>}
            </div>}
            <div className="stage-wrap">
              <div className="preview-output" style={o?.mode==='overlay'?{width:o.scale*100+'%',height:o.scale*100+'%',left:(1-o.scale)*o.x*100+'%',top:(1-o.scale)*o.y*100+'%',opacity:o.opacity}:undefined}>
              <Stage
                look={look}
                signal={signal}
                paused={!studioVisible || previewPaused || desktop?.paused}
                transparent={o?.mode === "overlay"}
                sample
              /></div>
            </div>
            {inspector && (
              <aside className="inspector">
                <div className="inspector-head">
                  <h2>Customize</h2>
                  <button
                    aria-label="Close inspector"
                    title="Close inspector"
                    onClick={() => inspect(false)}
                  >
                    ×
                  </button>
                </div>
                <h3>Visuals</h3>
                {lyricScene?<p className="style-note">{lyricSceneName} controls its own background, typography and motion. Choose another lyrics style to use the scene controls.</p>:<>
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
                </>}
                <details>
                  <summary>Lyrics</summary>
                  {lyricControls()}
                </details>
                <details>
                  <summary>Output</summary>
                  {display}
                </details>
                <details>
                  <summary>Presets</summary>
                  <label>
                    Preset name
                    <input
                      type="text"
                      maxLength={48}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                  <button disabled={!name.trim()} onClick={savePreset}>
                    Save preset
                  </button>
                  {presets.length > 0 && (
                    <div className="preset-list">
                      {presets.map((p) => (
                        <button key={p.name} onClick={() => update(p.look)}>
                          {p.name}
                        </button>
                      ))}
                    </div>
                  )}
                </details>
                <button
                  onClick={() => update({ ...initialLook, scene: look.scene })}
                >
                  Reset appearance
                </button>
              </aside>
            )}
          </div>
          <div className="transport">
            <div className="scene-caption">
              <small>Current scene</small>
              <h2>{lyricScene?lyricSceneName:look.scene}</h2>
              <p>{v2||look.lyricStyle==='cutout'?currentLyricType.description:look.lyricStyle==='daisies'?'A living paper garden, choreographed to each phrase.':look.lyricStyle==='vision'?'Handwritten words over blooming flowers and soft prism light.':look.lyricStyle==='orb'?'Bold words orbit a luminous violet sphere with sweeping motion blur.':look.lyricStyle==='editorial'?'Burgundy, mauve and phrase-led kinetic typography.':scenes[look.scene]}</p>
            </div>
            <button
              aria-expanded={inspector}
              onClick={() => inspect(!inspector)}
            >
              Customize
            </button>
            <div className="activation">
              <label>
                Output
                <select
                  aria-label="Output"
                  value={o?.mode ?? "wallpaper"}
                  onChange={(e) =>
                    configure({
                      mode: e.target.value as DesktopOptions["mode"],
                    })
                  }
                >
                  <option value="wallpaper">Wallpaper</option>
                  <option value="overlay">Overlay</option>
                </select>
              </label>
              <button
                className="primary"
                disabled={
                  busy || !desktop || window.afterglow.app.platform !== "win32"
                }
                onClick={activate}
              >
                {busy
                  ? "Applying…"
                  : desktop?.active
                    ? "Stop experience"
                    : "Activate"}
              </button>
            </div>
          </div>
        </section>
      )}
      {page === "Lyrics type" && (
        <section className="library workspace-scroll">
          <div className="section-title">
            <div>
              <h1>Lyrics type</h1>
              <p className="page-subtitle">Pick how the words appear. Constellation V2 includes its own edge lighting.</p>
            </div>
            <span>{lyricTypes.length} types</span>
          </div>
          <div className="audition">
            <Stage look={look} signal={signal} paused={!studioVisible} sample />
            <div>
              <h2>{currentLyricType.name}</h2>
              <p>{currentLyricType.description}</p>
              <p className="style-note">
                Pick a type below and it applies straight away. Sample words
                are shown until a track with lyrics is playing. Layouts repeat
                consistently for a song. Word pacing is estimated unless your
                lyrics include word timestamps.
              </p>
            </div>
          </div>
          <div className="lyric-type-list" role="group" aria-label="Lyrics type">
            {lyricTypes.map((type) => (
              <button
                key={type.value}
                className="lyric-type-card"
                aria-label={type.name}
                aria-pressed={look.lyricStyle === type.value}
                onClick={() => setLyricStyle(type.value)}
              >
                <strong>{type.name}</strong>
                <p>{type.description}</p>
                {look.lyricStyle === type.value && (
                  <span className="lyric-type-current">Current</span>
                )}
              </button>
            ))}
          </div>
          <h2 className="lyrics-type-controls-title">Lyrics controls</h2>
          {lyricControls(false)}
        </section>
      )}
      {page === "Scenes" && !lyricScene && (
        <section className="library workspace-scroll">
          <div className="section-title">
            <div>
              <h1>Scenes</h1>
              <p className="page-subtitle">Background scenes, made for Constellation words and Lines.</p>
            </div>
            <span>{Object.keys(scenes).length} scenes</span>
          </div>
          <div className="audition">
            <Stage look={candidate} signal={signal} paused={!studioVisible} />
            <div>
              <h2>{candidate.scene}</h2>
              <p>{scenes[candidate.scene]}</p>
              <button
                className="primary"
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
            {(Object.keys(scenes) as Scene[]).map((scene) => (
              <button
                key={scene}
                aria-label={scene}
                aria-pressed={candidate.scene === scene}
                onClick={() =>
                  changeScene(look.reduced, () => select({ ...look, scene }))
                }
              >
                <Stage look={{ ...initialLook, scene }} signal={signal} still />
                <strong>{scene}</strong>
              </button>
            ))}
          </div>
          {presets.length > 0 && (
            <>
              <h2>Saved presets</h2>
              <div className="preset-list">
                {presets.map((p) => (
                  <button
                    key={p.name}
                    onClick={() => changeScene(look.reduced, () => select(p.look))}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      )}
      {page === "Settings" && (
        <section className="settings-pane workspace-scroll">
          <div className="section-title">
            <div>
              <h1>Settings</h1>
              <p className="page-subtitle">Audio, lyrics, display and performance — plus a little About at the end.</p>
            </div>
            {manual && (
              <button onClick={() => setManual(false)}>Back to settings</button>
            )}
          </div>
          {manual ? (
            <div className="manual-host">
              <App />
            </div>
          ) : (
            <div className="settings-grid">
              <nav aria-label="Settings sections">
                {["General", "Audio", "Lyrics", "Display", "Performance", "About"].map(
                  (g) => (
                    <button
                      key={g}
                      aria-current={group === g ? "page" : undefined}
                      onClick={() => setGroup(g)}
                    >
                      {g}
                    </button>
                  ),
                )}
              </nav>
              <div className="settings-rows">
                <h2>{group}</h2>
                {group === "General" && o && (
                  <>
                    <Toggle
                      name="Launch at sign-in"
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
                    <button onClick={() => window.afterglow.auto.quit()}>
                      Exit AfterGlow
                    </button>
                  </>
                )}
                {group === "Audio" && (
                  <>
                    <p>System mix · Windows default playback device</p>
                    {window.afterglow.app.platform==='win32' && <button onClick={()=>void run(()=>window.afterglow.app.openSoundSettings())}>Choose playback device in Windows</button>}
                    <Toggle
                      name="Capture system audio"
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
                    <button onClick={() => setManual(true)}>
                      Open local audio and LRC player
                    </button>
                  </>
                )}
                {group === "Lyrics" && (
                  <>
                    {lyricControls()}
                    <Toggle
                      name="Look up lyrics on LRCLIB"
                      checked={!!status?.settings.onlineLyrics}
                      change={(onlineLyrics) => auto({ onlineLyrics })}
                    />
                    <button
                      onClick={() =>
                        void run(async () =>
                          notify(
                            (await window.afterglow.auto.importLyrics())
                              .message,
                          ),
                        )
                      }
                    >
                      Import LRC for current track
                    </button>
                    <p>
                      {status?.currentLyrics
                        ? (/<\d+:\d+/.test(status.currentLyrics.lrc)
                            ? "Word-synchronized"
                            : "Line-synchronized") +
                          " · " +
                          status.currentLyrics.provider
                        : status?.lyricsMessage}
                    </p>
                    {status?.plainLyrics && (
                      <details>
                        <summary>Read unsynchronized lyrics</summary>
                        <pre>{romanizeHindi(status.plainLyrics)}</pre>
                      </details>
                    )}
                  </>
                )}
                {group === "Display" && (
                  <>
                    {display}
                    <Toggle
                      name="Pause during fullscreen apps"
                      checked={o?.pauseFullscreen ?? true}
                      change={(pauseFullscreen) =>
                        configure({ pauseFullscreen })
                      }
                    />
                  </>
                )}
                {group === "Performance" && (
                  <>
                    <Row name="Rendering quality">
                      <select
                        value={look.custom ? 'custom' : look.density}
                        onChange={(e) => update(e.target.value==='custom'?{custom:true}:{custom:false,density:+e.target.value})}
                      >
                        <option value={0.5}>Eco</option>
                        <option value={1}>Balanced</option>
                        <option value={1.5}>High</option><option value="custom">Custom</option>
                      </select>
                    </Row>
                    {look.custom && <Range name="Render detail" min={.5} max={1.5} value={look.density} onChange={density=>update({density})}/>}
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
                      checked={look.reduced}
                      change={(reduced) => update({ reduced })}
                    />
                  </>
                )}
                {group === "About" && (
                  <div className="about">
                    <p className="about-mark">✦ AfterGlow</p>
                    <h3>Heyyy!! I&apos;m Prajwal — the dev behind AfterGlow</h3>
                    <p>
                      I built AfterGlow for those songs that hit so hard, the
                      wallpaper should feel it too. It listens to whatever
                      you&apos;re playing, finds the words, and turns them
                      into constellations, lines, gardens — a whole little
                      universe, right on your desktop.
                    </p>
                    <p>
                      One song, one universe. Thanks for vibing with it —
                      bug reports, feature ideas and chaos are all welcome
                      on GitHub.
                    </p>
                    <dl className="settings-rows">
                      <div className="settings-row">
                        <dt>Version</dt>
                        <dd>{status?.version ?? "—"}</dd>
                      </div>
                      <div className="settings-row">
                        <dt>Made by</dt>
                        <dd>Prajwal (Pxjjuzz)</dd>
                      </div>
                      <div className="settings-row">
                        <dt>Lyrics</dt>
                        <dd>LRCLIB</dd>
                      </div>
                    </dl>
                    <div className="about-links">
                      <button
                        className="primary"
                        onClick={() => void window.afterglow.app.openExternal(RELEASES_URL)}
                      >
                        Download latest release
                      </button>
                      <button onClick={() => void window.afterglow.app.openExternal(REPO_URL)}>
                        Source code
                      </button>
                      <button onClick={() => void window.afterglow.app.openExternal(PROFILE_URL)}>
                        GitHub profile
                      </button>
                    </div>
                    <p className="settings-footnote">
                      Lyrics metadata from LRCLIB. Hindi romanization by
                      Gomanize; other Indic scripts transliterated
                      letter-by-letter. Fonts: system SF where available,
                      bundled SF Pro Display, Anton, Inter, WindSong and Cormorant
                      Garamond.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}
      <footer className="studio-status">
        <span className={"audio-state " + capture.status}>{captureLabel}</span>
        <span>
          {status?.currentTrack
            ? [status.currentTrack.artist, status.currentTrack.title]
                .filter(Boolean)
                .join(" / ")
            : ""}
        </span>
        <span role="status">
          {message ||
            desktop?.error ||
            (desktop?.active
              ? desktop.paused
                ? "Paused"
                : o?.mode === "overlay"
                  ? "Overlay active"
                  : "Wallpaper active"
              : "Output inactive")}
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
              className="update-popup-close"
              aria-label="Dismiss update notice"
              onClick={dismissUpdate}
            >
              ×
            </button>
            <p className="update-popup-eyebrow">AFTERGLOW {updateInfo.version} IS HERE</p>
            <h2 id="update-popup-title">New update has entered the chat!</h2>
            <p>
              Fresh features, fewer bugs, same unstoppable you. Grab it now —
              before this popup starts paying rent on your screen.
            </p>
            <div className="update-popup-actions">
              <button
                className="primary"
                onClick={() => {
                  void window.afterglow.app.openExternal(updateInfo.downloadUrl);
                  dismissUpdate();
                }}
              >
                Download update
              </button>
              <button onClick={dismissUpdate}>Later, bro</button>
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
