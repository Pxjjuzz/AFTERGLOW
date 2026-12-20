import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { CaptureStatus } from '@shared/ipc';
import { averageBand } from '@/lib/spectrum';
import { silence, type Frame } from '@/studio/scenes';

export interface LoopbackCapture {
  status: CaptureStatus;
  error: string | null;
  levelsRef: MutableRefObject<Frame>;
}

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Windows loopback could not start. Check the default playback device in Sound settings.';
}

/**
 * Chromium/Electron exposes WASAPI loopback through getDisplayMedia when the
 * main process answers with `audio: 'loopback'`. The video track is stopped
 * immediately; the audio track is analysed in memory and never recorded.
 */
export function useLoopbackCapture(enabled: boolean): LoopbackCapture {
  const levelsRef = useRef<Frame>({ ...silence });
  const [revision, setRevision] = useState(0);
  const loopbackSupported = window.afterglow.app.platform === 'win32';
  const [status, setStatus] = useState<CaptureStatus>(() =>
    loopbackSupported ? 'starting' : 'unavailable',
  );
  const [error, setError] = useState<string | null>(() =>
    loopbackSupported
      ? null
      : 'System audio capture requires Windows.',
  );

  useEffect(() => {
    if (!enabled) {
      levelsRef.current = { ...silence };
      window.afterglow.auto.reportCaptureState({ status: 'off', error: null });
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    let timer: number | null = null;

    if (window.afterglow.app.platform !== 'win32') {
      levelsRef.current = { ...silence };
      window.afterglow.auto.reportCaptureState({
        status: 'unavailable',
        error: 'Loopback levels are a Windows feature.',
      });
      return;
    }

    const report = (next: CaptureStatus, detail: string | null): void => {
      if (cancelled) return;
      setStatus(next);
      setError(detail);
      window.afterglow.auto.reportCaptureState({ status: next, error: detail });
    };

    void (async () => {
      report('starting', null);
      try {
        const media = await navigator.mediaDevices.getDisplayMedia({
          audio: true,
          video: true,
        });
        if (cancelled) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = media;
        media.getVideoTracks().forEach((track) => track.stop());
        const audioTrack = media.getAudioTracks()[0];
        if (!audioTrack) {
          throw new Error('Windows loopback did not provide an audio track.');
        }

        const audioContext = new AudioContext();
        context = audioContext;
        if (audioContext.state === 'suspended') await audioContext.resume();
        const source = audioContext.createMediaStreamSource(new MediaStream([audioTrack]));
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 2048;
        analyser.smoothingTimeConstant = 0.7;
        source.connect(analyser);
        const data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        const binHz = audioContext.sampleRate / 2 / data.length;
        const bin = (hz: number): number =>
          Math.max(0, Math.min(data.length - 1, Math.round(hz / binHz)));
        const bassRange = [bin(30), bin(160)] as const;
        const midRange = [bin(160), bin(2000)] as const;
        const trebleRange = [bin(2000), bin(8000)] as const;
        // Band boundaries depend only on the sample rate; resolve them once
        // instead of recomputing 112 powers on every 48 ms tick.
        const spectrumRanges = Array.from({ length: 56 }, (_, i) => {
          const start = bin(40 * 300 ** (i / 56));
          const end = bin(40 * 300 ** ((i + 1) / 56)) + 1;
          return [start, end] as const;
        });

        report('active', null);

        let peak = 0.25, previousBass = 0, envelope = 0;
        const bins = new Array<number>(spectrumRanges.length);
        timer = window.setInterval(() => {
          analyser.getByteFrequencyData(data);
          const bass = averageBand(data, bassRange[0], bassRange[1]);
          const mid = averageBand(data, midRange[0], midRange[1]);
          const treble = averageBand(data, trebleRange[0], trebleRange[1]);
          const level = Math.min(1, bass * 0.45 + mid * 0.4 + treble * 0.15);
          peak = Math.max(.25, level, peak*.995);
          const beat = bass-previousBass > Math.max(.035,envelope*.7) ? 1 : levelsRef.current.beat*.74;
          envelope = envelope*.94+Math.abs(bass-previousBass)*.06;
          previousBass = bass;
          for (let i = 0; i < spectrumRanges.length; i += 1) {
            const range = spectrumRanges[i]!;
            bins[i] = averageBand(data, range[0], range[1]);
          }
          levelsRef.current = level < .003 ? {...silence} : { level:level/peak, bass, mid, treble, beat, bins };
          window.afterglow.auto.reportAudioLevel(levelsRef.current);
        }, 48);

        audioTrack.addEventListener('ended', () => {
          if (!cancelled) setRevision(n => n+1);
        });
      } catch (captureError) {
        const detail = messageOf(captureError);
        report('unavailable', detail);
      }
    })();

    const reconnect = () => setRevision(n => n+1);
    navigator.mediaDevices.addEventListener('devicechange',reconnect);
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange',reconnect);
      cancelled = true;
      if (timer !== null) window.clearInterval(timer);
      timer = null;
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
      if (context) {
        void context.close().catch(() => undefined);
        context = null;
      }
      levelsRef.current = { ...silence };
      window.afterglow.auto.reportCaptureState({ status: 'off', error: null });
    };
  }, [enabled, revision]);

  return {
    status: enabled ? status : 'off',
    error: enabled ? error : null,
    levelsRef,
  };
}
