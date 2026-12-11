# Desktop rebuild
## Baseline
The development branch starts at 64ffe68 (2.1.1). Local main preserves the original checkout. Electron Forge packages a sandboxed React renderer, a narrow preload bridge, and a TypeScript main process. The existing manual player uses validated local media URLs and SQLite. The automatic player combines WinRT SMTC, a cached LRCLIB lookup and an LRC timeline. The previous fullscreen window tied audio capture and drawing to lyric availability. It had no desktop host and its three styles shared one constellation renderer.

## Replacement boundaries
The studio owns one loopback analyser. A compact audio frame is shared with the output renderer. Scene drawing accepts dimensions, elapsed time, audio analysis and appearance. The library uses the same draw functions for still previews. The native process owns output windows, monitor bounds, tray commands, startup behavior and display changes. Desktop output can start in silence or without a media session. Manual playback remains accessible for offline files. Local appearance and preset preferences are independent of the existing metadata settings and manual database.

Wallpaper uses a fail-closed Explorer host lookup. The output window stays hidden until attachment succeeds. Overlay uses a non-focusable, input-transparent Electron window. Both are disposable windows owned by AfterGlow. Explorer's wallpaper configuration stays under Windows control.

## Platform dependencies
Electron's display-media loopback follows the Windows playback endpoint. SMTC timing depends on the player. Explorer hosting depends on an undocumented desktop hierarchy that differs across Windows builds. [Desktop hierarchy discussion](https://github.com/lively-community/lively/issues/2074)

## Runtime paths

| Component | Responsibility |
| --- | --- |
| electron/main.ts | Studio and legacy fullscreen windows, tray, capture permissions, lifecycle |
| electron/desktop.ts and shared/studio.ts | Typed desktop commands, serialized preferences, native output creation and teardown |
| assets/desktop-host.ps1 | Resolve the Explorer icon layer, attach the application-owned window and position it in physical pixels |
| assets/output-watch.ps1 | Detect detached hosts and foreground fullscreen windows on the output monitor |
| src/auto/useLoopbackCapture.ts | Windows system loopback, FFT and band envelopes, adaptive level, onset and silence detection |
| src/studio/runtime.tsx | Capture ownership, media clock samples, settings updates and output transport |
| src/studio/scenes.ts and flux.ts | Scene model, validated appearance, Canvas drawing and the WebGL Flux mesh |
| src/studio/Stage.tsx | Frame pacing, resize, hidden-window suspension, LRC timeline lookup and text composition |
| electron/media and electron/lyrics | WinRT session polling, LRCLIB matching, local cache, network fallback |
| src/app and src/services/audio | Local-file playback and the offline fullscreen experience |

The studio stops the screen-video track immediately after acquiring the audio stream. A 2048-point FFT provides three broad bands and 56 logarithmic spectrum values. The capture service samples every 48 ms. The output receives analysis and playback samples over a same-origin BroadcastChannel. Lyric text is resent on change or when a new receiver joins. The window draws at the selected frame limit between samples. Changing the scene or preset updates the running output through local storage events.

Flux uploads a fixed mesh and changes shader uniforms each frame. Canvas provides its fallback and library stills. The other scenes draw through Canvas. The preview and output render at their own resolutions and share analysis. Closing the studio hides it when tray operation is enabled. While output is active, capture continues in the hidden studio and its preview stops advancing.

Desktop preferences are written to a temporary JSON file and renamed after each serialized update. Restore-on-launch records whether an output was active. Appearance and presets use Chromium local storage. The pre-existing media cache and manual SQLite database retain their formats. The Forge package copies the native scripts and tray icon to resources/assets.
