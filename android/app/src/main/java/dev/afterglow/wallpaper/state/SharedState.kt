package dev.afterglow.wallpaper.state

import android.os.SystemClock
import dev.afterglow.wallpaper.lyrics.LyricTimeline
import java.util.concurrent.atomic.AtomicReference

/**
 * Process-wide bridge between the media listener, the optional capture
 * service and every live wallpaper engine instance.
 *
 * The wallpaper engine runs in our process, so this is a plain singleton
 * rather than a BroadcastChannel. Fields are volatile because writers live
 * on binder and audio threads while the reader is the render thread.
 * Everything read here is safe to see one frame stale.
 */
object SharedState {

    @Volatile
    var audio: AudioFrame = AudioFrame.SILENT
        private set

    @Volatile
    var track: TrackInfo = TrackInfo()
        private set

    @Volatile
    var look: Look = Look()
        private set

    private val timelineRef = AtomicReference<LyricTimeline?>(null)

    /**
     * Media sessions report position only on change. Between updates the
     * wallpaper extrapolates from the last reported value so lyrics stay in
     * step, and re-anchors whenever the listener reports a seek or pause.
     */
    @Volatile
    private var anchorPositionMs: Long = 0L

    @Volatile
    private var anchorRealtimeMs: Long = 0L

    @Volatile
    private var anchorPlaying: Boolean = false

    private val listeners = mutableSetOf<() -> Unit>()

    @Volatile
    var hasVisibleEngine: Boolean = false
        private set

    fun setAudio(frame: AudioFrame) {
        audio = frame
    }

    fun setTrack(next: TrackInfo) {
        val changed = next.identity != track.identity
        if (changed) {
            // A new track starts a new lyric set; drop the old one so the
            // previous song's line never flashes over the new track.
            timelineRef.set(null)
        }
        // Re-anchor on every report: it may be a seek within the same track.
        anchorPositionMs = next.positionMs
        anchorRealtimeMs = SystemClock.elapsedRealtime()
        anchorPlaying = next.isPlaying
        track = next
        if (changed) notifyListeners()
    }

    fun setTimeline(timeline: LyricTimeline?) {
        timelineRef.set(timeline)
        notifyListeners()
    }

    fun timeline(): LyricTimeline? = timelineRef.get()

    /** Current playback position, extrapolated between session reports. */
    fun positionMs(): Long {
        val base = anchorPositionMs
        if (!anchorPlaying) return base
        val elapsed = SystemClock.elapsedRealtime() - anchorRealtimeMs
        val duration = track.durationMs
        val projected = base + elapsed
        return if (duration > 0) projected.coerceAtMost(duration) else projected
    }

    fun setLook(next: Look) {
        val changed = next != look
        look = next
        if (changed) notifyListeners()
    }

    fun setEngineVisible(visible: Boolean) {
        hasVisibleEngine = visible
    }

    fun addListener(listener: () -> Unit) {
        synchronized(listeners) { listeners.add(listener) }
    }

    fun removeListener(listener: () -> Unit) {
        synchronized(listeners) { listeners.remove(listener) }
    }

    private fun notifyListeners() {
        val snapshot: List<() -> Unit>
        synchronized(listeners) { snapshot = listeners.toList() }
        for (listener in snapshot) listener()
    }

    /**
     * Audio is only meaningful while something is playing. When playback
     * stops the analyser stops too, so decay to silence rather than
     * freezing the last frame mid-beat.
     */
    fun decayAudio(factor: Float = 0.82f) {
        val current = audio
        audio = current.copy(
            level = current.level * factor,
            bass = current.bass * factor,
            mid = current.mid * factor,
            treble = current.treble * factor,
            beat = current.beat * factor,
        )
    }
}
