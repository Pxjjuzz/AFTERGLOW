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
export function useSignal(active: boolean, visible: boolean) {
  const [status, set] = useState<AutoStatus | null>(null);
  const signal = useRef<Signal>({ ...idle });
  const capture = useLoopbackCapture(
    Boolean(status?.settings.captureAudio && (active || visible || status.overlayVisible)),
  );
  useEffect(() => {
    const receive = (s: AutoStatus) => {
      set(s);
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
    const bus = new BroadcastChannel("afterglow.signal");
    let sentLyrics: string | undefined;
    const sync = () => {
      signal.current.audio = capture.levelsRef.current;
      if (active) {
        const { lrc, ...frame } = signal.current;
        bus.postMessage(lrc === sentLyrics ? frame : { ...frame, lrc });
        sentLyrics = lrc;
      }
    };
    const timer = active || visible ? window.setInterval(sync, 50) : undefined;
    bus.onmessage = (e) => {
      if (e.data === "ready") { sentLyrics = undefined; sync(); }
    };
    return () => {
      clearInterval(timer);
      bus.close();
    };
  }, [active, visible, capture.levelsRef]);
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
