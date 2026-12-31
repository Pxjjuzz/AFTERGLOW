# AfterGlow Android

Native live wallpaper that re-themes itself from whatever is playing.
Lives beside the Windows Electron app and shares nothing with its build.

## Why this is a separate implementation

The Windows app draws its scenes in a Chromium renderer via Canvas/WebGL.
A live wallpaper on Android cannot host a WebView — `WallpaperService` hands
you a `Surface` and nothing else — so every scene is ported to
`android.graphics.Canvas` in `render/SceneRenderer.kt`, and the data flow
becomes an in-process singleton (`state/SharedState.kt`) instead of a
`BroadcastChannel`.

## How it reacts to the song

Two tiers, in order of reliability:

1. **Metadata tier (always on).** `NotificationListenerService` +
   `MediaSessionManager` read title/artist/duration/position/album art from
   any standard `MediaSession`. Album art is quantised to a three-swatch
   palette, so the wallpaper re-themes on every track change. Lyrics are
   looked up on LRCLIB and timed with the same sung-portion logic the
   Windows build uses.
2. **Audio tier (optional).** `AudioPlaybackCapture` via `MediaProjection`
   adds live level/bass/mid/treble/beat. Consent dies on reboot and some
   apps opt out of capture, so this is strictly additive — the wallpaper
   never depends on it.

## Build

```powershell
# once: install JDK 17, Android SDK and Gradle
./scripts/bootstrap-android.ps1

# then: build the debug APK
./android/gradlew.bat -p android assembleDebug
```

The APK lands in `android/app/build/outputs/apk/debug/app-debug.apk`.

## Install and set up

1. `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`
2. Open **AfterGlow** → *Grant notification access*.
3. *Open live wallpaper picker* → choose AfterGlow.
4. Optional: *Enable beat-reactive mode* and accept the capture prompt.

## Permissions

| Permission | Why | Survives reboot |
| --- | --- | --- |
| Notification access | read the media session | yes |
| `POST_NOTIFICATIONS` | capture service notification | yes |
| MediaProjection consent | audio capture | no |

`MEDIA_CONTENT_CONTROL` is signature-only on Android and is not requested.

## Battery

`AfterGlowWallpaperService` is adaptive: 60 fps while a track plays, ~30 fps
for idle animation, 4 fps when nothing is happening, and no drawing at all
when the engine is not visible. `Look.reduced` caps the rate at 15 fps.

## Layout

```
state/      SharedState, AudioFrame/Look/Palette/TrackInfo contracts
lyrics/     LRC parser, sung-portion timeline, LRCLIB client
media/      NotificationListenerService, capture service, palette extractor
render/     SceneRenderer (7 scenes), LyricRenderer, WallpaperService, PreviewView
MainActivity.kt   permissions, scene picker, live preview
```
