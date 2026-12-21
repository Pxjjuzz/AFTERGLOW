import { useEffect, useRef, useState } from "react";
import type { AutoStatus } from "@shared/ipc";
import type { DesktopState } from "@shared/studio";
import { useLoopbackCapture } from "@/auto/useLoopbackCapture";
import { idle, Stage, type Signal } from "./Stage";
import { readLook } from "./scenes";
import { changeScene } from './transition';
import { setRomanizationEnabled } from '@/features/lyrics/romanizeHindi';
export const lookKey = "afterglow.studio.look.v1";
export function loadLook() {
  let look;
  try {
    look = readLook(JSON.parse(localStorage.getItem(lookKey) ?? "{}"));
  } catch {
    look = readLook({});
  }
  // Romanization happens at parse time, so the display preference must
  // be applied before any lyrics are parsed in this window.
  setRomanizationEnabled(look.romanize);
  return look;
}
export function useDesktop() {
  const [state, set] = useState<DesktopState | null>(null);
  useEffect(() => {
    const off = window.afterglow.desktop.subscribe(set);
    void window.afterglow.desktop.get().then(set);
    return off;
  }, []);
  return state;
}

/** Fields the manual studio actually renders. Playback position, audio
 * meters and capture state reach the canvas through `signal` and
 * `useLoopbackCapture`; they should not force a whole Studio re-render every
 * second while nothing visible changed. */
function studioStatusView(status: AutoStatus): string {
  const track = status.currentTrack;
  return JSON.stringify([
    status.enabled,
    status.monitoring,
    status.overlayVisible,
    status.lyricsStatus,
    status.lyricsMessage,
    status.plainLyrics,
    status.currentLyrics,
    status.version,
    status.mediaAvailable,
    status.mediaError,
    status.lastError,
    status.settings,
    status.sessions.map((session) => [session.id, session.app]),
    track && [
      track.key,
      track.title,
      track.artist,
      track.album,
      track.duration,
      track.sourceApp,
      track.playing,
    ],
  ]);
}

export function useSignal(active: boolean, visible: boolean) {
  const [status, set] = useState<AutoStatus | null>(null);
  const statusView = useRef<string | null>(null);
  const signal = useRef<Signal>({ ...idle });
  // System loopback is expensive: Chromium keeps its capture utility
  // processes alive once started. Only listen while an output is running or
  // while a visible preview is following a track that is actually playing.
  const trackPlaying = Boolean(status?.currentTrack?.playing);
  const captureEnabled = Boolean(
    status?.settings.captureAudio &&
      (active ||
        (trackPlaying && (visible || Boolean(status?.overlayVisible)))),
  );
  const capture = useLoopbackCapture(captureEnabled);
  useEffect(() => {
    const receive = (s: AutoStatus) => {
      const view = studioStatusView(s);
      if (view !== statusView.current) {
        statusView.current = view;
        set(s);
      }
      signal.current = {
        ...signal.current,
        lrc: s.currentLyrics?.lrc ?? "",
        time: s.currentTrack?.position ?? 0,
        at: Date.now(),
        playing: s.currentTrack?.playing ?? false,
      };
    };
    const off = window.afterglow.auto.onStatus(receive);
    void window.afterglow.auto.getStatus().then(receive);
    return off;
  }, []);
  useEffect(() => {
    if (!active) return;
    const bus = new BroadcastChannel("afterglow.signal");
    let sentLyrics: string | undefined;
    const sync = () => {
      signal.current.audio = capture.levelsRef.current;
      const { lrc, ...frame } = signal.current;
      bus.postMessage(lrc === sentLyrics ? frame : { ...frame, lrc });
      sentLyrics = lrc;
    };
    const timer = window.setInterval(sync, 50);
    bus.onmessage = (e) => {
      if (e.data === "ready") { sentLyrics = undefined; sync(); }
    };
    return () => {
      clearInterval(timer);
      bus.close();
    };
  }, [active, capture.levelsRef]);
  return { status, signal, capture };
}
export function Output() {
  const [look, setLook] = useState(loadLook);
  const state = useDesktop();
  const signal = useRef<Signal>({ ...idle });
  useEffect(() => {
    document.documentElement.classList.add("output-document");
    const bus = new BroadcastChannel("afterglow.signal");
    bus.onmessage = (e) => {
      if (e.data?.audio) signal.current = {...signal.current,...e.data};
    };
    bus.postMessage("ready");
    let currentScene=loadLook().scene;
    const update = (event:StorageEvent) => { if(event.key!==lookKey)return; const next=loadLook(); if(next.scene!==currentScene)changeScene(next.reduced,()=>setLook(next));else setLook(next);currentScene=next.scene; };
    window.addEventListener("storage", update);
    return () => {
      bus.close();
      window.removeEventListener("storage", update);
      document.documentElement.classList.remove("output-document");
    };
  }, []);
  return (
    <Stage
      look={look}
      signal={signal}
      paused={state?.paused}
      transparent={state?.options.mode === "overlay"}
    />
  );
}
