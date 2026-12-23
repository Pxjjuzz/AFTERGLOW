# AfterGlow V2

AfterGlow turns the Windows system mix into a live wallpaper or a transparent, click-through overlay. Open **Experience**, choose an output, then select **Activate**. Music can come from any player using the default Windows playback device.

![Flux in the AfterGlow Experience window](docs/studio-preview.png)

## Run the Windows build

Run the Windows installer in `dist`, or start `out\AfterGlowV2-win32-x64\afterglowv2.exe` with its adjacent files. The system tray can open the studio, pause or resume output, switch modes, stop the experience, and exit. The default emergency stop is **Ctrl+Alt+F10**. Change it under Settings → General.

## Use the studio

- **Lyrics type** switches between Constellation words, Constellation V2, Lines, Editorial, Daisies and Vision in one click, with a live preview and the lyric controls (typeface, size, position, timing, romanization, edge lighting) underneath. Constellation V2 draws a gold star map on black with its own edge lighting, plus controls for gold colour, edge-light intensity and speed, bloom strength, constellation scale and active-word emphasis; the original Constellation words remains the default. Both Constellation styles render in the bundled SF Pro Display faces. Previews show sample words until a track with lyrics is playing, so each type can be judged on sight; the actual wallpaper/overlay output never shows the sample words. Background scenes and edge lighting apply to Constellation words and Lines only — Constellation V2, Editorial, Daisies and Vision bring their own background. Backgrounds start off for new looks and can be turned on from Experience (Background/Both) or Customize.
- **Vision** sets thin handwritten script on a single line at one consistent size, word by word, soft-blended into dark smoky bokeh, with photographic blooms that open as the words arrive and change with each line, in the style of lyricsvision videos.
- **Scenes** lets you audition Flux, Constellation, Pulse, Bloom, Spectrum, Noir and Echo and apply one to the active output. Saved presets can also be applied there. The tab is unavailable while Constellation V2, Editorial, Daisies or Vision is active, since those types include their own background.
- **Customize** edits the current look in place, including the background scene. Save a named preset and reapply it from Customize → Presets or the Scenes tab. Use the Output section to position or scale a click-through overlay while the studio remains interactive.
- **Updates** are checked against GitHub releases quietly in the background (at launch and when the window regains focus, successful checks throttled to every 30 minutes). When a newer version exists, a one-popup-per-version notice offers the download; dismissing it remembers that version.
- **Settings → About** introduces Prajwal, the developer, with version info and links to this repo and its releases.
- **Settings → Audio** controls capture and media-session detection. Use Windows Sound settings to change the monitored default playback endpoint.
- **Settings → Lyrics** controls LRCLIB lookup, timing, type and position. Import a local LRC against the current media session. Matched plain text can be read in Settings. The stage follows line timestamps or enhanced LRC word timestamps. For line-only lyrics, estimated word timing is kept inside the sung portion of each line so an instrumental gap before the next line cannot drag the previous line's words late. LRCLIB search also retries with YouTube-cleaned titles (dropping "(Official Music Video)", "- YouTube", 4K/VEVO/Topic junk) and free-text queries when the raw title finds nothing.
- **Settings → Audio → Open local audio and LRC player** opens the offline fullscreen player. Space pauses, arrow keys seek, H reveals playback controls and Escape returns to setup.
- **Settings → Display** selects a monitor and controls fullscreen-app behavior. **Performance** configures frame rate, detail and reduced motion.

### Automatic romanization

Lyrics in Indic scripts are displayed in English letters by default across lyric styles, imported files, online lyrics and the local player — Hindi in Devanagari through the bundled [gomanize engine](https://github.com/budhash/gomanize) (for example, `तुमसे करता हूँ प्यार` becomes `tumse karta hoon pyaar`), and Bengali, Punjabi (Gurmukhi), Gujarati, Odia, Tamil, Telugu, Kannada and Malayalam through a built-in letter-by-letter transliteration with long vowels written double. Conversion runs offline and does not translate the words; timestamps and original lyric files remain intact, and English or already-romanized lyrics are unchanged. Turn **Romanize lyrics** off under Settings → Lyrics (or Customize → Lyrics) to read the original script instead. Scripts outside this set (Urdu/Arabic, CJK, Cyrillic and others) are shown as written.

### Daisy paper-cut garden

Select **Lyrics type → Daisies — paper-cut garden** for animated white daisies, layered greenery and lyrics on torn-paper cards. This is a complete scene with its own background. English and Romanized Hindi cues for love, rain and night select warmer, cooler or moonlit palettes; phrase structure and a stable song seed vary the flower arrangement. Word arrivals gently accent the blooms. Seeking back recreates the same garden and word positions. Reduced motion removes swaying and card movement; Background hides the words while keeping the garden.

![Daisy paper-cut garden with Romanized Hindi lyrics](docs/daisies-preview.png)

The garden has three overlapping soil beds with fixed flower roots and attached leaves. Paper clouds drift overhead, butterflies visit warm scenes, and fireflies appear at night. Wind bends the plants while their bases stay planted; the paper-cut lyric treatment remains unchanged.

### Editorial lyrics

Choose **Lyrics type → Editorial — burgundy & mauve** for the reference-inspired kinetic typography. This mode owns its background, including when used as an overlay; other scenes are not rendered behind it. Background hides the words, while Lyrics and Both keep the complete typographic composition. Constellation words and Lines remain available.

Editorial combines tall serif emphasis, outlined words, stacked phrases, script accents, colour inversions and scalloped shapes. Phrase length, emphasis words and a stable song seed determine the sequence, so seeking produces the same composition. Enhanced LRC supplies exact word starts; ordinary LRC uses estimated word pacing. Selecting Editorial sets the frame limit to 60 fps; reduced motion remains respected. Fonts ship with the app. This is procedural choreography inspired by the reference, not a frame-for-frame reproduction of its authored animation.

### Performance

Idle and hidden work scales back. System-audio loopback capture starts only while an active output or lyric experience needs it, and stops when the output is hidden or paused. Paused and hidden previews stop repainting until lyrics or settings change, and Constellation previews render once while honoring the preview frame-rate limit. Constellation, Vision and Daisies reuse cached glow, garden and prism layers, Lines reuses one cached edge-glow sprite, and Daisies refreshes its flower and leaf sprites at about 10 fps while the lyric cards keep animating. Studio skips unchanged automatic-status broadcasts and re-renders only when displayed track, lyric, setting or session fields change. The hidden automatic overlay is released after 30 seconds of inactivity and recreated when needed. Frame rate, detail and reduced motion remain under Settings → Performance.

## Development

Use Windows x64 and a Node.js version supported by the locked Electron Forge and Vite toolchain (Node 22.12+ or current Node 24 LTS). PowerShell and Explorer provide the Windows bridges. Dependencies install from the repository lockfile.

```powershell
npm ci
npm run dev
```

| Command | Result |
| --- | --- |
| `npm run lint` | TypeScript and ESLint |
| `npm test` | Unit and integration suite |
| `npm run test:e2e` | Package the application and run real Windows window, playback and desktop-output tests |
| `npm run package` | Unpacked application under out |
| `npm run make:zip` | Portable distribution |
| `npm run make` | Windows NSIS installer under dist (portable ZIP on other platforms) |
| `npm run make:installer` | Windows NSIS installer under dist; never publishes automatically |

Desktop tests open real windows, play the bundled sample, temporarily attach an output to Explorer, then exit. Each test creates its own temporary user profile. Audio is analysed in memory. Live lookups send track metadata to LRCLIB when enabled. Appearance, presets, the lyric cache, and the offline player's database stay local under the AfterGlowV2 user-data directory.

## Publishing a Windows release

On your Windows laptop, pull the latest `main`, then run:

```powershell
git pull --ff-only origin main
npm ci
npm test
npm run lint
npm run make:installer
```

The installer is written to `dist/AfterGlowV2-<version>-Setup.exe`, using the version in `package.json`. Both installer build commands only build files; they do not publish a GitHub release. After testing the installer, create a GitHub release with the matching `v<version>` tag and attach that EXE. Publish it as a stable release to make it available to the app's update check.

Pushing commits or changing `package.json` alone does not trigger the popup. Installed version 2.6.1 and later check on launch and when the app regains focus. Starting with 2.6.4, only successful checks start the 30-minute cooldown; failed checks retry the next time the app regains focus or becomes visible. Dismissed versions stay hidden. Builds before 2.6.1 require a manual upgrade because their release checks were blocked.

## Implementation and validation

[Architecture](ARCHITECTURE.md) · [Design system](DESIGN.md) · [Windows testing and performance](REPORT.md)

The desktop host targets one selected display at a time. Windows controls the default playback endpoint for the whole system. Metadata and seek accuracy depend on the player. Wallpaper hosting depends on the Explorer hierarchy and can vary between Windows builds. The report records the configurations exercised.

The local player also supports the Ink & Ember arrangement and a resizable window. Press F in the local experience to toggle fullscreen.
