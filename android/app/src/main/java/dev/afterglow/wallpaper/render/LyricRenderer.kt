package dev.afterglow.wallpaper.render

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import dev.afterglow.wallpaper.lyrics.LyricTimeline
import dev.afterglow.wallpaper.lyrics.TimedWord
import dev.afterglow.wallpaper.state.Look
import dev.afterglow.wallpaper.state.Palette
import kotlin.math.min

/**
 * Draws the active lyric line over a scene.
 *
 * Two treatments are carried over from the Windows build: "stars"
 * (Constellation words, where completed words dim and the active word
 * glows) and "lines" (a single centred line). Both word-weight and
 * per-word reveal come from LyricTimeline, so the pacing is identical.
 *
 * Text on a launcher background competes with icons and the dock, so the
 * default treatment keeps words large, low on screen and sharply
 * contrasted rather than subtle.
 */
class LyricRenderer {

    private val wordPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = Typeface.create("serif", Typeface.NORMAL)
        textAlign = Paint.Align.CENTER
    }
    private val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = Typeface.create("serif", Typeface.NORMAL)
        textAlign = Paint.Align.CENTER
        maskFilter = android.graphics.BlurMaskFilter(12f, android.graphics.BlurMaskFilter.Blur.NORMAL)
    }

    fun draw(
        canvas: Canvas,
        width: Float,
        height: Float,
        timeline: LyricTimeline,
        positionMs: Long,
        look: Look,
        palette: Palette,
    ) {
        if (timeline.isEmpty || !look.lyrics) return

        val frame = timeline.frameAt(positionMs)
        val line = frame.line ?: return
        if (frame.words.isEmpty()) return

        val baseSize = min(width, height) * 0.055f
        val baselineY = height * 0.68f
        val maxWidth = width * 0.86f

        wordPaint.textSize = baseSize
        glowPaint.textSize = baseSize

        val isLines = look.lyricStyle == "lines"

        if (isLines) {
            drawLineStyle(canvas, line.text, width / 2f, baselineY, maxWidth, frame.lineProgress, palette)
        } else {
            drawStarsStyle(canvas, frame.words, width / 2f, baselineY, maxWidth, palette)
        }
    }

    private fun drawStarsStyle(
        c: Canvas,
        words: List<TimedWord>,
        centerX: Float,
        baselineY: Float,
        maxWidth: Float,
        palette: Palette,
    ) {
        val space = wordPaint.measureText(" ")
        val widths = words.map { wordPaint.measureText(it.text) }
        var total = widths.sum() + space * (words.size - 1)
        var scale = 1f
        if (total > maxWidth) {
            scale = maxWidth / total
            total = maxWidth
        }

        var x = centerX - total / 2f
        for ((index, word) in words.withIndex()) {
            val w = widths[index] * scale
            val drawX = x + w / 2f
            val reveal = word.reveal

            // Completed words settle back; the active word carries the glow.
            val alpha: Float
            val sizeScale: Float
            when {
                word.active -> {
                    alpha = 1f
                    sizeScale = 1f + 0.06f * reveal
                }
                word.completed -> {
                    alpha = 0.62f
                    sizeScale = 1f
                }
                else -> {
                    alpha = 0.18f + 0.4f * reveal
                    sizeScale = 1f
                }
            }

            val size = wordPaint.textSize
            wordPaint.textSize = size * sizeScale
            wordPaint.color = palette.accent
            wordPaint.alpha = (alpha * 255).toInt().coerceIn(0, 255)
            c.drawText(word.text, drawX, baselineY, wordPaint)

            if (word.active) {
                glowPaint.textSize = wordPaint.textSize
                glowPaint.color = palette.primary
                glowPaint.alpha = 150
                c.drawText(word.text, drawX, baselineY, glowPaint)
            }

            wordPaint.textSize = size
            x += w + space * scale
        }
    }

    private fun drawLineStyle(
        c: Canvas,
        text: String,
        centerX: Float,
        baselineY: Float,
        maxWidth: Float,
        progress: Float,
        palette: Palette,
    ) {
        val width = wordPaint.measureText(text)
        if (width > maxWidth) wordPaint.textSize *= maxWidth / width

        // A soft under-glow keeps the line legible over a bright scene.
        glowPaint.textSize = wordPaint.textSize
        glowPaint.color = Color.BLACK
        glowPaint.alpha = (110 * (1f - progress * 0.4f)).toInt()
        c.drawText(text, centerX, baselineY + 2f, glowPaint)

        wordPaint.color = palette.accent
        wordPaint.alpha = 245
        c.drawText(text, centerX, baselineY, wordPaint)
    }
}
