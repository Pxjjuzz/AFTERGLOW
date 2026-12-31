package dev.afterglow.wallpaper.state

/**
 * One analysis frame, mirroring `Frame` in src/studio/scenes.ts.
 *
 * The Windows build samples every 48 ms and broadcasts this over a
 * BroadcastChannel. On Android the wallpaper runs in our own process, so
 * the producers (media listener, optional capture service) write these
 * fields directly into [SharedState] and the wallpaper engine reads them
 * on each draw. No serialisation, no IPC.
 */
data class AudioFrame(
    val level: Float = 0f,
    val bass: Float = 0f,
    val mid: Float = 0f,
    val treble: Float = 0f,
    /** 0..1 onset pulse that decays, as `beat` does on Windows. */
    val beat: Float = 0f,
    /** 56 logarithmic spectrum values, 0..1. */
    val bins: FloatArray = EMPTY,
) {
    companion object {
        val EMPTY = FloatArray(0)
        val SILENT = AudioFrame()
    }
}

/**
 * The look, mirroring `Look` in src/studio/scenes.ts. Only the fields the
 * native renderers consume are carried; the Windows-only ones (fonts,
 * presets, output placement) stay in the studio UI.
 */
data class Look(
    val scene: Scene = Scene.FLUX,
    val intensity: Float = 1f,
    val speed: Float = 1f,
    val sensitivity: Float = 1f,
    val hue: Float = 0f,
    val density: Float = 1f,
    val palette: Palette = Palette.DEFAULT,
    val lyrics: Boolean = true,
    val lyricStyle: String = "stars",
    val reduced: Boolean = false,
    val fps: Int = 30,
)

enum class Scene {
    FLUX,
    CONSTELLATION,
    PULSE,
    BLOOM,
    SPECTRUM,
    NOIR,
    ECHO;

    companion object {
        /** Same seven names the Windows Scenes tab offers. */
        fun fromName(value: String?): Scene =
            entries.firstOrNull { it.name.equals(value, ignoreCase = true) } ?: FLUX
    }
}

/** Colours pulled from the current track's album art. */
data class Palette(
    val primary: Int = 0xFFE8A85C.toInt(),
    val secondary: Int = 0xFFF2D9A0.toInt(),
    val accent: Int = 0xFFFFF3D6.toInt(),
    /** HSL hue of the dominant swatch, 0..360. Feeds the existing `hue` knob. */
    val hueShift: Float = 0f,
) {
    companion object {
        /** Matches the Windows default: warm ember on near-black. */
        val DEFAULT = Palette()
    }
}

/** Narrow view of the media session, mirroring what SMTC gives Windows. */
data class TrackInfo(
    val title: String = "",
    val artist: String = "",
    val album: String = "",
    val isPlaying: Boolean = false,
    val positionMs: Long = 0L,
    val durationMs: Long = 0L,
    /** Identity used to decide when the wallpaper should re-theme. */
    val identity: String = "",
)
