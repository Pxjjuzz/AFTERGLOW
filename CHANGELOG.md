# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.12.1] - 2026-12-30

### Changed

- Replaced the app icon with the new Ember Lens mark: a graphite ring enclosing an ember spark and lyric waveform. Updated the Windows installer icon, window/taskbar icon, tray icon and favicon.
- Added the Ember Lens logo to the app header, Manual Player & Setup screen and About card, replacing the old constellation line mark.

## [2.12.0] - 2026-12-29

### Added

- Redesigned the app with the Liquid Apple interface: floating frosted-glass navigation, seven dedicated pages (Stage, Lyrics type, Scenes, Customize, Automatic, Manual, Settings), pearl-white surfaces, pill controls and editorial typography in both light and dark themes.
- Added the Lyrics Type Library with visual previews for all eight lyric styles, plus a live Scenes audition card, media-session dashboard and dedicated Customize inspector.
- Restyled the Manual Player and Setup screen, update popup, fullscreen temporary controls and the About section while preserving all existing playback, wallpaper, overlay and preset behaviour.

## [2.11.0] - 2026-12-28

### Added

- Added a white and black theme toggler in the settings header. The chosen theme follows the app across launches, restyles the manual player and setup screens, and syncs the Windows title bar controls.

## [2.10.1] - 2026-12-27

### Performance

- Editorial, Daisies, Orb, Cutout and Constellation V2 reuse the last rendered frame when playback stops and suspend animation callbacks while hidden. Seeking, resizing and changing lyrics still refresh the canvas.

### Release

- Package version 2.10.1 and its Windows installer are ready for the GitHub release.

## [2.10.0] - 2026-12-27

### Added

- Cutout uses 16 original generated stickers. English, Hindi and romanized Hindi keywords select artwork for love, heartbreak, storms, night, time, music and travel.

### Fixed

- Reduced motion keeps the travel and warning compositions in view.

## [2.9.0] - 2026-12-27

### Added

- Cutout pairs timed headlines with paper cutouts, moving punctuation and a red and gold spiral. Choose it in Lyrics type or Customize. Reduced motion keeps the compositions still.

## [2.8.10] - 2026-12-27

### Fixed

- Orb follows the sung words across a curved violet grid, pulls back to reveal the phrase and sweeps into the next line. Reduced motion keeps the still layout.

## [2.8.9] - 2026-12-25

### Fixed

- Orb poster words can no longer overlap. Words are placed in lyric order and each one searches the whole slot path for a free spot with a clearance margin; when a poster is genuinely packed the type steps down until the word fits cleanly instead of landing on a neighbour.

### Added

- A unit test pins non-overlap across six real lines and four layout seeds.

## [2.8.8] - 2026-12-25

### Changed

- Orb lyric style is now a still frame: the camera is fixed on one poster composition per line and never pans, zooms, hops between words or pulls back at the end of a line.
- The wireframe globe is frozen at a single zoom, position and ink value for the whole piece instead of being keyed over the timeline.
- Removed the per-word close-up machinery: focus stops, camera transitions, motion blur and trail ghosting are gone, so words only fade in where they sit.
- Words still enter in lyric order along one continuous poster path, so the reading order is preserved on the static frame.

### Removed

- `planOrbFocusStops` and its tests, along with the keyed grid zoom, pose and ink tables.

## [2.8.7] - 2026-12-25

### Fixed

- Orb poster words now follow lyric order along one continuous path (top row, then the next row back, then the shoulders), so the first words of a line are no longer skipped or scattered.
- Camera now stops on every word in the line, including openers and short connectors, instead of only the hero, co-star and second word.
- Camera moves are capped at roughly a tenth of a frame per word, so close-ups push in where the word already sits rather than racing across the page. Short connectors get a gentler push-in than long content words.
- Two tests now pin ordered placement and the bounded per-word camera walk.

## [2.8.6] - 2026-12-25

### Changed

- Orb camera is translation plus zoom only everywhere: no roll, yaw, pitch, bank, drift, pop or exit spin, including between lines.
- All lyric words stay upright in the poster, so nothing tilts or rotates on its own.
- Camera now stops only on key words (hero, costar, second); connector words ride along in the poster, cutting the number of hops per line.
- Every word in a normal line now sits in the poster crown instead of being parked off frame, so moves stay over visible type and never cross empty space.
- Motion blur and trail echoes apply only to the focused close-up word; background words stay crisp during a move.

## [2.8.5] - 2026-12-25

### Changed

- Orb camera now only translates on X/Y with zoom, with no roll, yaw, pitch or bank.
- Globe is huge and nearly flat: weaker radial barrel, much larger cells, fixed curvature.
- Lyrics are now mapped through the same radial globe projection as the wireframe, so glyphs curve and foreshorten exactly with the grid beneath them.

## [2.8.4] - 2026-12-25

### Fixed

- Orb lyrics and wireframe now share one camera like a null-parented layer: grid pan, roll and zoom are driven directly by the word camera, so text and background travel together instead of sliding over each other.
- Grid curvature stays fixed while a line is on screen, removing independent background warping during camera moves.

## [2.8.3] - 2026-12-25

### Changed

- Orb close-ups now travel across the frame: focus shots alternate left and right, word beats are spaced wider, and hops run longer with a mid-flight pull-back and bank.
- Orb depth: the sphere grid now yaws, pitches and rolls with the camera path, and words foreshorten slightly as the camera swings past, with a denser curved ghost trail behind fast moves.

## [2.8.2] - 2026-12-25

### Fixed

- Orb lyric background now fills the whole window on scaled Windows displays (125% and 150%), where it previously painted only the top-left corner and let the desktop show through.

## [2.8.1] - 2026-12-25

### Changed

- Orb lyric style tuned against the reference clip: keyframed spherical grid poses and zoom pulses, stronger wireframe ink, tighter type, corrected connector and two-letter word casing and palette, cleaner poster crown with edge bleed, and smoother ghost trails.

## [2.8.0] - 2026-12-25

### Added

- New Orb lyric style: bold burgundy, ink and teal words orbit a luminous violet sphere grid, with close-up focus hops, motion blur, ghost trails and a full-phrase poster hold. Select "Orb - violet sphere" under Lyrics style in the Studio.

## [2.7.3] - 2026-12-21

### Changed

- Idle status updates are no longer rebroadcast when nothing changed, and the Studio window only re-renders when visible track, lyrics, settings or session fields change instead of every second during playback.
- Daisies renders its flowers and leaves from reusable sprites and refreshes the paper garden at ~10 fps, cutting background CPU while lyric cards keep animating.
- Lines edge lighting reuses one cached glow sprite instead of rebuilding radial gradients on every frame.

## [2.7.2] - 2026-12-20

### Changed

- Reduced idle and active resource use: system-audio loopback capture now starts only while a saved output or lyric experience actually needs it, and stops when hidden or paused.
- Constellation previews render once instead of twice, honor the preview frame-rate limit, and reuse cached glow sprites; Vision and Daisies cache their static garden, glow and prism layers while lyrics animate.
- Paused Vision and Lyric scene previews stop repainting until the lyrics change, and Vision loads only the current and next clip.
- The hidden automatic overlay is released after 30 seconds of inactivity and recreated when needed; quick reopens still reuse the warm window.

## [2.7.1] - 2026-12-20

### Changed

- Constellation and Constellation V2 lyrics now render in the bundled SF Pro
  Display faces (Medium, Semibold, Bold and Heavy) instead of falling back to
  Inter on Windows.

## [2.7.0] - 2026-12-19

### Added

- Constellation V2 builds a gold star map word by word on black, with a moving rim and controls for colour, intensity, speed, bloom, scale and emphasis. The original Constellation words remains the default.

## [2.6.7] - 2026-12-19

### Changed

- Vision's handwritten script now keeps one consistent smaller size on every
  line: short phrases no longer grow, and only an extreme line longer than
  the stage shrinks gently to fit.

### Fixed

- Vision words now fade in at their fixed positions instead of sliding,
  dropping or re-centring as each word arrives, so the line no longer shakes
  while it is being written.

## [2.6.6] - 2026-12-19

### Changed

- Vision lyrics now write on a single line: the handwritten script scales
  down to fit the left stage instead of wrapping into stacked rows.
- Vision text blends into the scene as soft warm light and the left ghost
  echo is clipped to the margin beside the line, so it no longer reads as a
  double exposure over the words.

### Fixed

- Vision line exits fade and lift gently instead of squashing the script
  into a blurry strip.

## [2.6.5] - 2026-12-19

### Fixed

- Enhanced LRC lyrics now keep all words upcoming until the first word timestamp, preventing premature highlighting when a line starts before its vocals.
- The final lyric line now ends at the known song duration instead of extending its animation beyond playback with the fallback tail. Unknown or invalid durations still use the fallback.
- Update detection now offers the stable release to users running a beta or release candidate of the same version, with correct prerelease ordering and build metadata handling.
- Failed update checks now retry when returning to the app instead of starting a 30-minute cooldown while offline or after a temporary GitHub error.
- Update checks keep working when local storage is unavailable, ignore invalid or future saved timestamps, and avoid duplicate requests from overlapping focus and visibility events.
- Local Windows installer commands now explicitly disable automatic publishing, so building under CI does not fail for a missing GitHub token.

## [2.6.1] - 2026-12-15

### Fixed

- Vision now plays six silent flower-bloom clips cropped from the supplied reference instead of scaling static PNGs. Deterministic, phrase-seeded edits vary flowers between songs and follow playback, seeking, pause and reduced-motion settings.
- Replaced Allura with bundled WindSong Regular, a closer thin signature-style substitute. Lyrics grow word by word in centered rows with soft focus entrances, luminous exits, a faint left-hand echo and fine star flares.
- Added drifting blue-violet edge light and defocused prism reflections. Other lyric styles are unchanged.
- The update popup now actually appears: the packaged app's content
  security policy blocked its GitHub release check, and the check now also
  re-runs when the window regains focus instead of once a day at launch.

## [2.5.0] - 2026-12-14

### Added

- **Lyrics type** tab: switch Constellation words, Lines, Editorial and
  Daisies in one click, with a live preview (sample words are shown until a
  track with lyrics is playing) and all lyric controls in one place.
- Scenes tab alongside Lyrics type for auditioning background scenes
  (Flux, Constellation, Pulse, Bloom, Spectrum, Noir, Echo) and presets.
- Continuous light flow in Constellation words: the light travels from word
  to word over exactly each word's duration, arriving as the next word
  activates.
- Edge lighting toggle for Constellation words and Lines.
- Romanize lyrics toggle (on by default). Hindi keeps its phonetic engine;
  Bengali, Punjabi, Gujarati, Odia, Tamil, Telugu, Kannada and Malayalam
  are transliterated letter by letter.
- Update notice: at most once a day the app checks GitHub releases and, when
  a newer version exists, offers the download in a one-per-version popup.
- **About** section under Settings introducing the developer, with version,
  credits and project links.
- Better LRCLIB matching for YouTube titles: junk such as "(Official Music
  Video)", "- YouTube" and 4K/VEVO/Topic is cleaned before retrying, with
  free-text and base-title search fallbacks.

### Changed

- Estimated word timing for line-only lyrics is kept inside the sung
  portion of each line, so an instrumental gap no longer drags the previous
  line's words late.
- Backgrounds start off for new looks; scenes and edge lighting apply to
  Constellation words and Lines only, since Editorial and Daisies include
  their own background.
- New ember-constellation app icon replacing the purple mark, and an
  SF-first font stack for the app and Constellation lyrics (real SF Pro on
  macOS, bundled Inter on Windows).

## [2.6.0] - 2026-12-15

### Added

- **Vision** lyrics type: thin handwritten script appearing word by word
  over dark bokeh and photographic blooms that open with the words and
  change per line, with a gentle camera pan and ghosted line exits.

### Changed

- Constellation word lighting attacks faster and line crossfades are
  brisker, so short words and first words after gaps land on their beat.

### Fixed

- YouTube lyrics no longer disappear at the start of a song: browser
  metadata settling (duration/artist arriving late, "- YouTube" suffixes)
  no longer looks like a new track, and missed lookups retry automatically.
- Estimated word timing around instrumental gaps is now calibrated from
  each song's own median singing rate, so fast lines before a gap are no
  longer stretched late into the silence.

## [Unreleased]

### Added

- Update notice: the app checks GitHub releases at most once a day and, when a
  newer version exists, shows a one-per-version popup with a download link.
- **About** section under Settings, introducing the developer with version,
  credits and project links.
- Edge lighting toggle for Constellation words and Lines (on by default).
- Romanize lyrics toggle (on by default): Hindi keeps its phonetic engine,
  and Bengali, Punjabi, Gujarati, Odia, Tamil, Telugu, Kannada and Malayalam
  are now transliterated letter by letter.
- Better LRCLIB matching for YouTube titles: junk suffixes such as
  "(Official Music Video)", "- YouTube" and 4K/VEVO/Topic are cleaned before
  retrying, with free-text and base-title search fallbacks.
- **Ember** arrangement: centred editorial lyric type set in Cormorant
  Garamond, lit word by word in burnt orange, with no constellation web. It sits
  beside the existing **Constellation** arrangement in Experience options.
- Presentation control: enter in fullscreen or in a freely resizable window, and
  press `F` (or use the control-bar button) to toggle at any time.

### Changed

- Backgrounds now start off for new looks; scenes and edge lighting apply to
  Constellation words and Lines only, since Editorial and Daisies include
  their own background. The Scenes tab is disabled while those types are
  active.
- New ember-constellation app icon, replacing the purple mark.
- Replaced the violet identity with **Ink & ember**: warm near-black surfaces,
  bone typography, a single burnt-orange accent, hairline rules, flat panels, and
  no gradient wordmarks, glass cards, or coloured glow.
- Lyrics now fill much more of the canvas: wider composition boxes, larger type,
  a wider star scatter, and tighter safe margins on every arrangement.
- The constellation palette is now bone and ember instead of violet, while
  legacy `starfield` and `kinetic` profiles still load and map to Constellation.

### Planned

- Optional global toggle shortcut, kept off by default.
- Multi-device and device-switch coverage for loopback capture.
- Code signing so SmartScreen stops warning on first launch.

## [2.2.0] - 2026-12-11

- Added seven live scenes, a contextual inspector, saved presets, wallpaper and click-through overlay output.
- Added a welcome page that requests foreground focus when the interactive Windows installer opens.

## [2.1.1] - 2026-12-09

### Changed

- Windows builds now ship a real NSIS installer instead of the Squirrel
  launcher: a setup wizard, per-user install under Local AppData, Start Menu and
  desktop shortcuts, an Installed apps entry with publisher and version, and a
  dedicated uninstaller.
- Running a newer setup executable upgrades the existing install in place and
  keeps settings and lyrics cache.
- The installer removes a previous Squirrel-based AfterGlowV2 install first, so
  only one copy stays listed.

## [2.1.0] - 2026-12-09

### Added

- Cross-platform packaging (ZIP on macOS and Linux) and platform-aware window
  chrome.
- Readable CJK lyric layout: unspaced Chinese, Japanese and Korean lines are
  chunked into constellation-sized words.
- In-app notice explaining that automatic mode requires Windows.

### Changed

- Automatic mode now degrades gracefully off Windows instead of spawning a
  helper that cannot exist; SMTC, loopback capture, display-media permissions,
  the app id and the tray icon are all platform-guarded.
- Refreshed setup, settings and overlay design: layered violet backgrounds,
  gradient wordmarks, glass cards, rounded controls, an animated switch, and a
  richer fullscreen vignette.
- Lyric typography: weighted font stack with CJK fallbacks, optical tracking,
  800-weight measurement for stable word bounds, a higher type floor, and
  size-aware padding between words.
- Renderer stability: drawing stops while the window is hidden, redundant
  paused redraws are skipped, and adaptive quality recovers after a temporary
  hitch instead of staying degraded for the session.
- Settings scrolling: stable gutter and themed scrollbar so the layout no
  longer shifts as content grows.

## [2.0.0] - 2026-11-04

### Added

- Automatic Windows media-session (SMTC) detection through an embedded
  PowerShell/WinRT helper.
- LRCLIB lookup with title, artist, album, and duration matching; version-flag
  penalties; LRC validation; caching; retries; timeouts; and rate limiting.
- Tray-resident lifecycle with Start/Stop, Preview, player selection, Settings,
  and Exit.
- Borderless, pure-black fullscreen overlay that reuses the existing
  constellation renderer, LRC parser, timeline, and keyboard handling.
- Configurable entry delay, exit grace period, pause delay, and pause behavior.
- Manual `.lrc` import for the current automatic track.
- In-memory WASAPI loopback levels with a graceful metadata-only fallback.
- Unit, integration, and Playwright coverage for the new modules.

### Changed

- Application identity is now `AfterGlowV2`, with its own executable, app id,
  user-data folder, settings, and lyric cache.
- The original manual audio + `.lrc` experience is preserved as the Manual tab.

### Preserved

- The v1.0.1 source remains available at tag `v1.0.1`.
