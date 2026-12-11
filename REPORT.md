# Windows rebuild verification

Test host: Windows build 26300, AMD Ryzen 7 7435HS and NVIDIA GeForce RTX 3050 Laptop GPU. The primary display reported 1536 × 864 logical pixels. The build was exercised with isolated user-data folders.

## Functional checks

- TypeScript and ESLint completed successfully.
- Vitest passed 104 tests across 14 files, including the Windows media helper, matching, cache, timestamp parsing, timeline, manual audio service, validation, settings and automatic-mode lifecycle.
- Real loopback reached active. Playback of the bundled WAV produced a measured nonzero analysis level through system capture.
- All seven scenes were auditioned. Applying a scene, reloading preferences and restoring a named preset were exercised through the studio.
- Overlay activation created a non-focusable output. Hiding the studio left the output visible. Pause and stop updated the studio status.
- Wallpaper attachment checks the native parent returned by Windows. The automated test compared the resulting window bounds with the display bounds. Both were 1536 × 864 at (0,0). The test stopped output before teardown.
- At the 860 × 600 minimum window size, keyboard interaction changed intensity, lyric alignment and output scale. The inspector closed with Escape. Close-to-tray kept the output active and a fresh launch restored the chosen scale and active overlay.
- The packaged executable loaded the native helper from resources/assets, activated wallpaper, restored local files and completed fullscreen audio playback.
- Deterministic media-session fixtures exercised short-sound filtering, track changes, pause, resume and dismissal. The integration suite also started the real WinRT helper. Third-party streaming-player seek accuracy was not measured.

## Performance

Balanced Flux, 30 FPS cap, one overlay on the primary monitor, sample WAV playing at 15% element volume. The test checked that output remained visible. Each CPU sample spans approximately five seconds after starting or hiding the preview. Working set sums Electron subprocesses and can double-count shared pages. It excludes the external PowerShell helpers. GPU utilization is the highest matching Windows 3D engine counter across three one-second samples.

| State | Aggregate Electron CPU | Summed working set |
| --- | ---: | ---: |
| Live preview and overlay | 2.74% | 806 MiB |
| Studio hidden, overlay running | 1.68% | 807 MiB |

The hidden-studio GPU counter peaked at 7.96%. An earlier Canvas-only Flux run measured 8.02% aggregate Electron CPU with preview and output visible. Profiling led to a fixed WebGL mesh and uniform updates each frame. The earlier output surface was 1536 × 812, so these samples are directional and are not a controlled speedup ratio.

These short local measurements characterize this configuration. They do not establish battery life, sustained frame rate, private memory, or long-session leak behavior. To repeat the measurements, run the studio Playwright test after packaging. Its output includes per-process samples and window visibility.

## Compatibility and limits

- The desktop host has been exercised on one Windows build and one physical display. Mixed-DPI hardware, display hot-unplug, actual Explorer restart, sleep/resume, and protected fullscreen applications still require physical validation.
- One selected monitor runs an output at a time. Loopback follows the default Windows endpoint. Changing it in Sound settings affects other applications that follow that endpoint.
- SMTC depends on the media player exposing a track and timeline. Plain lyrics appear in Settings for reading. LRCLIB availability depends on the network and its catalog.
- Preview and output share capture data and settings, and render separately at their target resolutions. Desktop shutdown destroys the application-owned window and leaves the saved Windows wallpaper configuration intact.
- The NSIS installer is unsigned. Verification launches the unpacked executable, without installing over an existing user profile or exercising upgrade and uninstall flows.
