package dev.afterglow.wallpaper.render

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import dev.afterglow.wallpaper.state.AudioFrame
import dev.afterglow.wallpaper.state.Look
import dev.afterglow.wallpaper.state.Palette
import dev.afterglow.wallpaper.state.Scene
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin

/**
 * Port of src/studio/scenes.ts to android.graphics.Canvas.
 *
 * The Windows version draws into a CanvasRenderingContext2D with hsla()
 * strings; here colours are packed ints and gradients are cached, because
 * the wallpaper redraws continuously and allocating a shader per frame
 * would churn the GC at 30 fps.
 *
 * Flux is a Canvas approximation of the original WebGL ribbon mesh: the
 * same control-curve maths drives stroked polylines instead of a shader.
 * The look matches; the per-pixel lighting does not.
 */
class SceneRenderer {

    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }

    private var glowShader: Shader? = null
    private var glowShaderKey = 0

    fun draw(
        canvas: Canvas,
        width: Float,
        height: Float,
        timeSeconds: Float,
        look: Look,
        frame: AudioFrame,
        transparent: Boolean = false,
    ) {
        val palette = look.palette
        val density = look.density
        val bass = minOf(1.5f, frame.bass * look.sensitivity)
        val mid = frame.mid * look.sensitivity

        if (!transparent) {
            canvas.drawColor(if (look.scene == Scene.FLUX) 0xFF100B09.toInt() else 0xFF090B0D.toInt())
        }

        canvas.save()
        when (look.scene) {
            Scene.FLUX -> drawFlux(canvas, width, height, timeSeconds, look, bass, mid, palette)
            Scene.CONSTELLATION -> drawConstellation(canvas, width, height, timeSeconds, frame, density, palette)
            Scene.BLOOM -> drawBloom(canvas, width, height, timeSeconds, bass, palette)
            Scene.PULSE, Scene.ECHO -> drawRings(canvas, width, height, timeSeconds, look, frame, bass, palette)
            Scene.SPECTRUM -> drawSpectrum(canvas, width, height, look, frame, palette)
            Scene.NOIR -> drawNoir(canvas, width, height, timeSeconds, mid, density, palette)
        }
        canvas.restore()
    }

    // --- Flux -------------------------------------------------------------

    private fun drawFlux(
        c: Canvas,
        w: Float,
        h: Float,
        t: Float,
        look: Look,
        bass: Float,
        mid: Float,
        palette: Palette,
    ) {
        val glowKey = (palette.primary * 31) xor (w * 7).toInt() xor (h * 13).toInt()
        if (glowShader == null || glowShaderKey != glowKey) {
            glowShader = RadialGradient(
                w * 0.56f, h * 0.51f, w * 0.64f,
                intArrayOf(withAlpha(palette.primary, 0.27f), withAlpha(palette.primary, 0f)),
                floatArrayOf(0f, 1f),
                Shader.TileMode.CLAMP,
            )
            glowShaderKey = glowKey
        }
        fill.shader = glowShader
        c.drawRect(0f, 0f, w, h, fill)
        fill.shader = null

        for (layer in 0 until 3) {
            val count = ((if (layer == 1) 68 else 42) * look.density).toInt()
            for (j in 0 until count) {
                val v = j.toFloat() / count
                val phase = t * 0.17f * look.speed + layer * 0.82f
                val path = android.graphics.Path()
                for (k in 0..88) {
                    val u = k / 88f
                    val twist = u * 6.6f + phase + v * 2.9f
                    val envelope = 0.12f + 0.2f * sin(u * 2.8f + 0.3f).pow2()
                    val center = 0.49f +
                        0.18f * sin(u * 6.3f + phase + layer * 0.5f) -
                        0.13f * cos(u * 3.1f - phase * 0.3f)
                    val y = center +
                        (v - 0.5f) * envelope * cos(twist) * 2.8f +
                        (0.07f + bass * 0.09f) * sin(twist * 1.7f + mid * 0.5f)
                    val x = (u * 1.16f - 0.08f) * w
                    if (k == 0) path.moveTo(x, y * h) else path.lineTo(x, y * h)
                }
                val sheen = sin(v * PI.toFloat()).pow3()
                val light = 26f + sheen * 48f + layer * 3f
                stroke.color = withAlpha(lift(palette.primary, light * look.intensity / 45f), 0.24f + sheen * 0.43f)
                stroke.strokeWidth = maxOf(0.55f, h / 660f) * (if (layer == 1) 1.35f else 0.8f)
                stroke.alpha = ((0.24f + sheen * 0.43f) * 255).toInt().coerceIn(0, 255)
                c.drawPath(path, stroke)
            }
        }
    }

    // --- Constellation ----------------------------------------------------

    private fun drawConstellation(
        c: Canvas,
        w: Float,
        h: Float,
        t: Float,
        frame: AudioFrame,
        density: Float,
        palette: Palette,
    ) {
        val count = (78 * density).toInt()
        val xs = FloatArray(count)
        val ys = FloatArray(count)
        for (i in 0 until count) {
            xs[i] = (((hash(i) + t * 0.002f * (1 + hash(i + 1))) % 1f) * w)
            ys[i] = (hash(i + 200) * 0.96f + 0.02f) * h
        }
        val minDim = minOf(w, h)
        stroke.strokeWidth = 1f

        for (i in 0 until count) {
            for (j in i + 1 until count) {
                val d = hypot(xs[i] - xs[j], ys[i] - ys[j]) / minDim
                if (d > 0.19f) continue
                stroke.color = palette.primary
                stroke.alpha = ((1f - d / 0.19f) * (0.4f + frame.treble * 0.55f) * 255)
                    .toInt().coerceIn(0, 255)
                c.drawLine(xs[i], ys[i], xs[j], ys[j], stroke)
            }
        }

        fill.color = lift(palette.secondary, 1f)
        for (i in 0 until count) {
            fill.alpha = (0.85f * 255).toInt()
            c.drawCircle(xs[i], ys[i], 1f + hash(i + 44) * 1.4f + frame.treble * 2f, fill)
        }
    }

    // --- Bloom ------------------------------------------------------------

    private fun drawBloom(
        c: Canvas,
        w: Float,
        h: Float,
        t: Float,
        bass: Float,
        palette: Palette,
    ) {
        c.save()
        c.translate(w / 2f, h / 2f)
        c.scale(h * 0.36f, h * 0.36f)
        for (i in 0 until 19) {
            c.rotate(2.39996f * 180f / PI.toFloat())
            val r = 0.66f + i * 0.018f + bass * 0.23f
            val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                shader = RadialGradient(
                    0f, -r * 0.55f, r * 0.56f,
                    intArrayOf(
                        withAlpha(rotateHue(palette.primary, i.toFloat()), 0.24f),
                        withAlpha(palette.secondary, 0.12f),
                        withAlpha(palette.primary, 0f),
                    ),
                    floatArrayOf(0f, 0.75f, 1f),
                    Shader.TileMode.CLAMP,
                )
            }
            val path = android.graphics.Path()
            val rect = android.graphics.RectF(
                -r * 0.32f, -r * 0.48f - r * 0.58f, r * 0.32f, -r * 0.48f + r * 0.58f,
            )
            val matrix = android.graphics.Matrix()
            matrix.postRotate(sin(t * 0.18f + i) * 15f)
            path.addOval(rect, android.graphics.Path.Direction.CW)
            path.transform(matrix)
            c.drawPath(path, paint)
        }
        c.restore()
    }

    // --- Pulse / Echo -----------------------------------------------------

    private fun drawRings(
        c: Canvas,
        w: Float,
        h: Float,
        t: Float,
        look: Look,
        frame: AudioFrame,
        bass: Float,
        palette: Palette,
    ) {
        val pulse = look.scene == Scene.PULSE
        for (i in 0 until 16) {
            val u = (i / 16f + t * 0.028f * look.speed) % 1f
            val r = h * (0.03f + u * 0.6f + frame.beat * 0.04f)
            stroke.color = if (pulse) palette.primary else palette.secondary
            stroke.alpha = ((1f - u) * 0.82f * 255).toInt().coerceIn(0, 255)
            stroke.strokeWidth = if (pulse) 2f + bass * 4f else 1f

            if (pulse) {
                val path = android.graphics.Path()
                for (j in 0..6) {
                    val a = (j * 2 * PI / 6).toFloat() + t * 0.035f + u * 0.8f
                    val x = w / 2 + r * cos(a)
                    val y = h / 2 + r * sin(a)
                    if (j == 0) path.moveTo(x, y) else path.lineTo(x, y)
                }
                path.close()
                c.drawPath(path, stroke)
            } else {
                // Widened, tilted wavefronts rather than true circles.
                c.save()
                c.rotate(-0.16f * 180f / PI.toFloat(), w / 2f, h * 0.52f)
                c.drawOval(
                    w / 2f - r * 1.8f,
                    h * 0.52f - r * 0.5f,
                    w / 2f + r * 1.8f,
                    h * 0.52f + r * 0.5f,
                    stroke,
                )
                c.restore()
            }
        }
    }

    // --- Spectrum ---------------------------------------------------------

    private fun drawSpectrum(
        c: Canvas,
        w: Float,
        h: Float,
        look: Look,
        frame: AudioFrame,
        palette: Palette,
    ) {
        val n = 56
        val barWidth = (w * 0.6f) / n
        for (i in 0 until n) {
            val v = frame.bins.getOrNull(i) ?: 0f
            val height = h * (0.004f + minOf(0.45f, v * 0.42f * look.sensitivity))
            val x = w * (0.08f + (0.84f * i) / n)
            fill.color = rotateHue(palette.primary, i * 0.8f)
            fill.alpha = ((0.55f + v * 0.45f) * 255).toInt().coerceIn(0, 255)
            c.drawRect(x, h / 2 - height, x + barWidth, h / 2 + height, fill)
        }
    }

    // --- Noir -------------------------------------------------------------

    private fun drawNoir(
        c: Canvas,
        w: Float,
        h: Float,
        t: Float,
        mid: Float,
        density: Float,
        palette: Palette,
    ) {
        val lines = 54 * density
        stroke.strokeWidth = 1f
        // Monochrome by definition: the album palette only sets the tint.
        val tint = Color.rgb(236, 236, 240)
        for (i in 0 until lines.toInt()) {
            val v = i / lines
            val path = android.graphics.Path()
            for (j in 0..80) {
                val x = j / 80f
                val y = 0.17f +
                    v * 0.66f +
                    sin(x * 8 + v * 7 + t * 0.28f) *
                    (0.1f + mid * 0.09f) *
                    sin(x * PI.toFloat())
                if (j == 0) path.moveTo(x * w, y * h) else path.lineTo(x * w, y * h)
            }
            stroke.color = tint
            stroke.alpha = 86
            c.drawPath(path, stroke)
        }
        // A whisper of the track's colour across the top edge.
        fill.shader = LinearGradient(
            0f, 0f, 0f, h * 0.4f,
            withAlpha(palette.primary, 0.18f), withAlpha(palette.primary, 0f),
            Shader.TileMode.CLAMP,
        )
        c.drawRect(0f, 0f, w, h * 0.4f, fill)
        fill.shader = null
    }

    // --- helpers ----------------------------------------------------------

    private fun hash(i: Int): Float {
        val x = sin(i * 91.71 + 38.4) * 43374.17
        return (x - kotlin.math.floor(x)).toFloat()
    }

    private fun Float.pow2() = this * this
    private fun Float.pow3() = this * this * this
    private fun Float.pow4() = pow2() * pow2()

    private fun withAlpha(color: Int, alpha: Float): Int =
        Color.argb((alpha.coerceIn(0f, 1f) * 255).toInt(), Color.red(color), Color.green(color), Color.blue(color))

    /** Scales a colour toward white without leaving its hue family. */
    private fun lift(color: Int, gain: Float): Int {
        val r = (Color.red(color) * gain).toInt().coerceIn(0, 255)
        val g = (Color.green(color) * gain).toInt().coerceIn(0, 255)
        val b = (Color.blue(color) * gain).toInt().coerceIn(0, 255)
        return Color.rgb(r, g, b)
    }

    private fun rotateHue(color: Int, degrees: Float): Int {
        val hsv = FloatArray(3)
        Color.colorToHSV(color, hsv)
        hsv[0] = (hsv[0] + degrees) % 360f
        return Color.HSVToColor(hsv)
    }
}
