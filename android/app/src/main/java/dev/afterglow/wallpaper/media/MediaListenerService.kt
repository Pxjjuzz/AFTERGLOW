package dev.afterglow.wallpaper.media

import android.service.notification.NotificationListenerService
import android.util.Log
import dev.afterglow.wallpaper.lyrics.LyricTimeline
import dev.afterglow.wallpaper.lyrics.LrcRepository
import dev.afterglow.wallpaper.state.PaletteExtractor
import dev.afterglow.wallpaper.state.SharedState
import dev.afterglow.wallpaper.state.TrackInfo
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Reads the active media session and feeds SharedState.
 *
 * This is the reliable half of the Android build: any player that publishes
 * a standard MediaSession (Spotify, YouTube Music, Poweramp, Apple Music,
 * local players) exposes title, artist, duration, position and album art.
 *
 * Notification access is a special permission the user grants once in
 * Settings; it survives reboots, so the wallpaper keeps working after a
 * restart. That is exactly why the wallpaper is built on this rather than
 * on audio capture, whose consent is lost on every reboot.
 */
class MediaListenerService : NotificationListenerService() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private var pollJob: Job? = null
    private var lyricsJob: Job? = null
    private var lastIdentity = ""

    override fun onListenerConnected() {
        super.onListenerConnected()
        startPolling()
    }

    override fun onListenerDisconnected() {
        stopPolling()
        super.onListenerDisconnected()
    }

    override fun onNotificationPosted(sbn: android.service.notification.StatusBarNotification?) {
        // Playback state changes arrive as notification updates; re-read now
        // instead of waiting for the next poll tick.
        readSession()
    }

    override fun onNotificationRemoved(sbn: android.service.notification.StatusBarNotification?) {
        readSession()
    }

    override fun onDestroy() {
        stopPolling()
        scope.cancel()
        super.onDestroy()
    }

    private fun startPolling() {
        if (pollJob?.isActive == true) return
        pollJob = scope.launch {
            while (true) {
                readSession()
                // Position advances continuously while playing, so the poll
                // exists mainly to track seeks and end-of-track transitions.
                delay(POLL_MS)
            }
        }
    }

    private fun stopPolling() {
        pollJob?.cancel()
        pollJob = null
    }

    private fun readSession() {
        val session = try {
            activeController()
        } catch (error: SecurityException) {
            // Notification access was revoked while the service was alive.
            Log.w(TAG, "notification access revoked", error)
            null
        } catch (error: Exception) {
            Log.w(TAG, "could not read media sessions", error)
            null
        }

        if (session == null) {
            if (SharedState.track.identity.isNotEmpty()) {
                SharedState.setTrack(TrackInfo())
            }
            return
        }

        val metadata = session.metadata
        val title = metadata?.getString(android.media.MediaMetadata.METADATA_KEY_TITLE).orEmpty()
        val artist = metadata?.getString(android.media.MediaMetadata.METADATA_KEY_ARTIST).orEmpty()
        val album = metadata?.getString(android.media.MediaMetadata.METADATA_KEY_ALBUM).orEmpty()
        val duration = metadata?.getLong(android.media.MediaMetadata.METADATA_KEY_DURATION) ?: 0L

        val identity = if (title.isEmpty()) "" else "$title\u0000$artist"

        val info = TrackInfo(
            title = title,
            artist = artist,
            album = album,
            isPlaying = session.playbackState?.state ==
                android.media.session.PlaybackState.STATE_PLAYING,
            positionMs = session.playbackState?.position ?: 0L,
            durationMs = duration,
            identity = identity,
        )

        val trackChanged = identity != lastIdentity
        if (trackChanged) lastIdentity = identity
        SharedState.setTrack(info)

        if (trackChanged && title.isNotEmpty()) {
            applyAlbumArt(metadata)
            fetchLyrics(title, artist, duration)
        }
    }

    /**
     * Pulls colours from cover art. This is what makes the wallpaper respond
     * to the song without needing any audio capture permission at all.
     */
    private fun applyAlbumArt(metadata: android.media.MediaMetadata?) {
        val art = try {
            metadata?.getBitmap(android.media.MediaMetadata.METADATA_KEY_ALBUM_ART)
                ?: metadata?.getBitmap(android.media.MediaMetadata.METADATA_KEY_DISPLAY_ICON)
        } catch (error: Exception) {
            null
        }
        val palette = PaletteExtractor.extract(art)
        SharedState.setLook(SharedState.look.copy(palette = palette))
    }

    private fun fetchLyrics(title: String, artist: String, durationMs: Long) {
        lyricsJob?.cancel()
        lyricsJob = scope.launch {
            val parsed = LrcRepository.lookup(title, artist, durationMs) ?: run {
                SharedState.setTimeline(null)
                return@launch
            }
            SharedState.setTimeline(LyricTimeline(parsed, durationMs = durationMs))
        }
    }

    private fun activeController(): android.media.session.MediaController? {
        val manager = getSystemService(android.media.session.MediaSessionManager::class.java)
            ?: return null
        val list = manager.getActiveSessions(
            android.content.ComponentName(this, MediaListenerService::class.java),
        )
        // Prefer whatever is actually playing; fall back to the first session.
        return list.firstOrNull {
            it.playbackState?.state == android.media.session.PlaybackState.STATE_PLAYING
        } ?: list.firstOrNull()
    }

    companion object {
        private const val TAG = "AfterGlowMedia"
        private const val POLL_MS = 1000L
    }
}
