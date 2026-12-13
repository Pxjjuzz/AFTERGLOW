# AfterGlow V2

AfterGlow turns the Windows system mix into a live wallpaper or a transparent, click-through overlay. Open **Experience**, choose an output, then select **Activate**. Music can come from any player using the default Windows playback device.

![Flux in the AfterGlow Experience window](docs/studio-preview.png)

## Run the Windows build

Run the Windows installer in `dist`, or start `out\AfterGlowV2-win32-x64\afterglowv2.exe` with its adjacent files. The system tray can open the studio, pause or resume output, switch modes, stop the experience, and exit. The default emergency stop is **Ctrl+Alt+F10**. Change it under Settings → General.

## Use the studio

- **Lyrics type** switches between Constellation words, Lines, Editorial and Daisies in one click, with a live preview and the lyric controls (typeface, size, position, timing) underneath. Previews show sample words until a track with lyrics is playing, so each type can be judged on sight; the actual wallpaper/overlay output never shows the sample words.
- **Scenes** lets you audition Flux, Constellation, Pulse, Bloom, Spectrum, Noir and Echo and apply one to the active output. Saved presets can also be applied there.
- **Customize** edits the current look in place, including the background scene. Save a named preset and reapply it from Customize → Presets or the Scenes tab. Use the Output section to position or scale a click-through overlay while the studio remains interactive.
- **Settings → Audio** controls capture and media-session detection. Use Windows Sound settings to change the monitored default playback endpoint.
- **Settings → Lyrics** controls LRCLIB lookup, timing, type and position. Import a local LRC against the current media session. Matched plain text can be read in Settings. The stage follows line timestamps or enhanced LRC word timestamps. For line-only lyrics, estimated word timing is kept inside the sung portion of each line so an instrumental gap before the next line cannot drag the previous line's words late.
- **Settings → Audio → Open local audio and LRC player** opens the offline fullscreen player. Space pauses, arrow keys seek, H reveals playback controls and Escape returns to setup.
- **Settings → Display** selects a monitor and controls fullscreen-app behavior. **Performance** configures frame rate, detail and reduced motion.

### Automatic Hindi romanization

Hindi lyrics written in Devanagari are automatically displayed in Romanized Hindi across lyric styles, imported files, online lyrics and the local player. For example, `तुमसे करता हूँ प्यार` becomes `tumse karta hoon pyaar`. Conversion runs offline using the bundled [gomanize engine](https://github.com/budhash/gomanize); it does not translate the words. Timestamps and original lyric files remain intact. English and already Romanized lyrics remain unchanged. Hindi pronunciation rules are used for Devanagari text; regional names and other languages using the same script can have different preferred spellings.

### Daisy paper-cut garden

Select **Lyrics type → Daisies — paper-cut garden** for animated white daisies, layered greenery and lyrics on torn-paper cards. This is a complete scene with its own background. English and Romanized Hindi cues for love, rain and night select warmer, cooler or moonlit palettes; phrase structure and a stable song seed vary the flower arrangement. Word arrivals gently accent the blooms. Seeking back recreates the same garden and word positions. Reduced motion removes swaying and card movement; Background hides the words while keeping the garden.

![Daisy paper-cut garden with Romanized Hindi lyrics](docs/daisies-preview.png)

The garden has three overlapping soil beds with fixed flower roots and attached leaves. Paper clouds drift overhead, butterflies visit warm scenes, and fireflies appear at night. Wind bends the plants while their bases stay planted; the paper-cut lyric treatment remains unchanged.

### Editorial lyrics

Choose **Lyrics type → Editorial — burgundy & mauve** for the reference-inspired kinetic typography. This mode owns its background, including when used as an overlay; other scenes are not rendered behind it. Background hides the words, while Lyrics and Both keep the complete typographic composition. Constellation words and Lines remain available.

Editorial combines tall serif emphasis, outlined words, stacked phrases, script accents, colour inversions and scalloped shapes. Phrase length, emphasis words and a stable song seed determine the sequence, so seeking produces the same composition. Enhanced LRC supplies exact word starts; ordinary LRC uses estimated word pacing. Selecting Editorial sets the frame limit to 60 fps; reduced motion remains respected. Fonts ship with the app. This is procedural choreography inspired by the reference, not a frame-for-frame reproduction of its authored animation.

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
| `npm run make` | Windows NSIS installer under dist |

Desktop tests open real windows, play the bundled sample, temporarily attach an output to Explorer, then exit. Each test creates its own temporary user profile. Audio is analysed in memory. Live lookups send track metadata to LRCLIB when enabled. Appearance, presets, the lyric cache, and the offline player's database stay local under the AfterGlowV2 user-data directory.

## Implementation and validation

[Architecture](ARCHITECTURE.md) · [Design system](DESIGN.md) · [Windows testing and performance](REPORT.md)

The desktop host targets one selected display at a time. Windows controls the default playback endpoint for the whole system. Metadata and seek accuracy depend on the player. Wallpaper hosting depends on the Explorer hierarchy and can vary between Windows builds. The report records the configurations exercised.

The local player also supports the Ink & Ember arrangement and a resizable window. Press F in the local experience to toggle fullscreen.
