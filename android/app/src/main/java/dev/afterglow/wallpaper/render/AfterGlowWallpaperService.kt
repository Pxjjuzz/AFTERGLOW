package dev.afterglow.wallpaper.render

import android.graphics.Canvas
import android.graphics.Point
import android.graphics.PorterDuff
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.service.wallpaper.WallpaperService
import android.view.SurfaceHolder
import dev.afterglow.wallpaper.state.SharedState

/**
 * Hosts the scenes as a live wallpaper.
 *
 * A WallpaperService validates no View hierarchy — it hands over a Surface
 * and nothing else — so the scenes are drawn with android.graphics.Canvas
 * rather than a WebView. Drawing happens on a dedicated HandlerThread so
 * the render never competes with the media listener's binder callbacks.
 *
 * Framerate is adaptive: full rate only while the engine is visible and a
 * track is playing, a slow idle tick otherwise, and no drawing at all when
 * the launcher has scrolled the wallpaper out of sight. A live wallpaper
 * that draws flat-out is the single biggest battery complaint about this
 * category of app.
 */
class AfterGlowWallpaperService : WallpaperService() {

    override fun onCreateEngine(): Engine = AfterGlowEngine()

    inner class AfterGlowEngine : Engine() {

        private val sceneRenderer = SceneRenderer()
        private val lyricRenderer = LyricRenderer()
        private val handlerThread = HandlerThread("AfterGlowWallpaper").apply { start() }
        private val handler = Handler(handlerThread.looper)

        private var visible = false
        private var surfaceReady = false
        private var width = 0
        private var height = 0
        private var xOffset = 0f
        private var lastFrameMs = 0L
        private var startedAt = 0L

        /** Wakes the draw loop when a track or the look changes. */
        private val onStateChanged: () -> Unit = { scheduleNext(0L) }

        private val drawRunnable = object : Runnable {
            override fun run() {
                draw()
                scheduleNext(intervalMs())
            }
        }

        override fun onCreate(surfaceHolder: SurfaceHolder) {
            super.onCreate(surfaceHolder)
            SharedState.addListener(onStateChanged)
            SharedState.setEngineVisible(true)
        }

        override fun onDestroy() {
            SharedState.removeListener(onStateChanged)
            SharedState.setEngineVisible(false)
            handler.removeCallbacksAndMessages(null)
            handlerThread.quitSafely()
            super.onDestroy()
        }

        override fun onVisibilityChanged(isVisible: Boolean) {
            visible = isVisible
            SharedState.setEngineVisible(isVisible)
            if (isVisible) {
                // Catch up the clock so the scene does not jump after being
                // hidden for a while.
                lastFrameMs = 0L
                scheduleNext(0L)
            } else {
                handler.removeCallbacksAndMessages(null)
            }
        }

        override fun onSurfaceChanged(holder: SurfaceHolder, format: Int, newWidth: Int, newHeight: Int) {
            width = newWidth
            height = newHeight
            surfaceReady = true
            scheduleNext(0L)
        }

        override fun onSurfaceDestroyed(holder: SurfaceHolder) {
            surfaceReady = false
            handler.removeCallbacksAndMessages(null)
            super.onSurfaceDestroyed(holder)
        }

        override fun onOffsetsChanged(
            xOffset: Float,
            yOffset: Float,
            xOffsetStep: Float,
            yOffsetStep: Float,
            xPixelOffset: Int,
            yPixelOffset: Int,
        ) {
            this.xOffset = xOffset
        }

        private fun scheduleNext(delayMs: Long) {
            if (!visible || !surfaceReady) return
            handler.removeCallbacks(drawRunnable)
            handler.postDelayed(drawRunnable, delayMs)
        }

        /**
         * 60 fps while a track plays, 30 while idle, 4 fps when the device is
         * dozing or nothing is happening. Reduced motion caps at 15.
         */
        private fun intervalMs(): Long {
            val look = SharedState.look
            if (look.reduced) return 66L
            return if (SharedState.track.isPlaying) 33L else if (SharedState.audio.level > 0.01f) 33L else 250L
        }

        private fun draw() {
            val holder = surfaceHolder
            if (!holder.surface.isValid || width <= 0 || height <= 0) return

            val now = SystemClock.elapsedRealtime()
            if (startedAt == 0L) startedAt = now
            lastFrameMs = now
            val timeSeconds = (now - startedAt) / 1000f

            val canvas: Canvas = try {
                holder.lockCanvas() ?: return
            } catch (error: Exception) {
                return
            }

            try {
                val look = SharedState.look
                if (look.reduced) canvas.drawColor(android.graphics.Color.BLACK) else {
                    canvas.drawColor(0xFF000000.toInt(), PorterDuff.Mode.SRC)
                }

                sceneRenderer.draw(
                    canvas = canvas,
                    width = width.toFloat(),
                    height = height.toFloat(),
                    timeSeconds = timeSeconds,
                    look = look,
                    frame = SharedState.audio,
                    transparent = false,
                )

                val timeline = SharedState.timeline()
                if (timeline != null && look.lyrics) {
                    lyricRenderer.draw(
                        canvas = canvas,
                        width = width.toFloat(),
                        height = height.toFloat(),
                        timeline = timeline,
                        positionMs = SharedState.positionMs(),
                        look = look,
                        palette = look.palette,
                    )

                    // Position is extrapolated between session reports; when
                    // playback stops, let the last audio frame fall away
                    // instead of freezing mid-beat.
                    if (!SharedState.track.isPlaying) SharedState.decayAudio()
                }
            } finally {
                try {
                    holder.unlockCanvasAndPost(canvas)
                } catch (error: Exception) {
                    // Surface went away mid-frame; next draw will resync.
                }
            }
        }
    }
}
