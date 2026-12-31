package dev.afterglow.wallpaper.render

import android.content.Context
import android.graphics.Canvas
import android.os.SystemClock
import android.util.AttributeSet
import android.view.View
import dev.afterglow.wallpaper.state.SharedState

/**
 * Live preview of the wallpaper inside the setup screen.
 *
 * Runs the same SceneRenderer the wallpaper uses, so what is configured
 * here is what gets drawn on the launcher. Paused with the activity so the
 * setup screen does not cost battery in the background.
 */
class PreviewView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    private val sceneRenderer = SceneRenderer()
    private val lyricRenderer = LyricRenderer()
    private var startedAt = 0L
    private var running = false

    private val onStateChanged = Runnable { invalidate() }

    fun resume() {
        if (running) return
        running = true
        startedAt = SystemClock.elapsedRealtime()
        SharedState.addListener({ post(onStateChanged) })
        invalidate()
    }

    fun pause() {
        running = false
    }

    override fun onDraw(canvas: Canvas) {
        val width = width.toFloat()
        val height = height.toFloat()
        if (width <= 0f || height <= 0f) return

        val elapsed = if (startedAt == 0L) 0f else (SystemClock.elapsedRealtime() - startedAt) / 1000f
        val look = SharedState.look

        sceneRenderer.draw(
            canvas = canvas,
            width = width,
            height = height,
            timeSeconds = elapsed,
            look = look,
            frame = SharedState.audio,
            transparent = false,
        )

        val timeline = SharedState.timeline()
        if (timeline != null && look.lyrics) {
            lyricRenderer.draw(
                canvas = canvas,
                width = width,
                height = height,
                timeline = timeline,
                positionMs = SharedState.positionMs(),
                look = look,
                palette = look.palette,
            )
        }

        // Sample words make the preview judgeable when nothing is playing,
        // the same behaviour as the Windows studio preview.
        if (timeline == null) drawSampleLine(canvas, width, height, look)

        if (running) postInvalidateOnAnimation()
    }

    private fun drawSampleLine(canvas: Canvas, width: Float, height: Float, look: dev.afterglow.wallpaper.state.Look) {
        val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
            color = look.palette.accent
            textSize = minOf(width, height) * 0.055f
            textAlign = android.graphics.Paint.Align.CENTER
            alpha = 120
            typeface = android.graphics.Typeface.create("serif", android.graphics.Typeface.NORMAL)
        }
        canvas.drawText("sample lyric line", width / 2f, height * 0.68f, paint)
    }
}
