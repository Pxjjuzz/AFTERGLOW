package dev.afterglow.wallpaper.media

import android.graphics.Bitmap
import android.graphics.Color
import dev.afterglow.wallpaper.state.Palette

/**
 * Extracts the wallpaper's theme colours from album art.
 *
 * This is the reliable half of "reacts to the song": the media session
 * always exposes cover art, so the palette changes on every track without
 * needing audio capture. A small quantiser over a downsampled bitmap is
 * enough — the output is three swatches, not an ImageMagick palette.
 */
object PaletteExtractor {

    private const val SAMPLE = 24

    fun extract(art: Bitmap?): Palette {
        if (art == null) return Palette.DEFAULT

        val sampled = Bitmap.createScaledBitmap(art, SAMPLE, SAMPLE, true)
        val counts = HashMap<Int, Int>()
        val weightSum = DoubleArray(1)

        // Quantise to 4 bits per channel, ignoring near-black and near-white
        // pixels: a thumbnail's letterboxing and glare are not the mood.
        for (y in 0 until sampled.height) {
            for (x in 0 until sampled.width) {
                val pixel = sampled.getPixel(x, y)
                val alpha = Color.alpha(pixel)
                if (alpha < 200) continue
                val r = Color.red(pixel)
                val g = Color.green(pixel)
                val b = Color.blue(pixel)
                val luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255.0
                if (luma < 0.06 || luma > 0.96) continue
                val key = (r shr 4 shl 8) or (g shr 4 shl 4) or (b shr 4)
                counts[key] = (counts[key] ?: 0) + 1
            }
        }
        if (sampled !== art) sampled.recycle()
        if (counts.isEmpty()) return Palette.DEFAULT

        val ranked = counts.entries
            .sortedByDescending { it.value }
            .take(8)

        fun centre(key: Int, boost: Float): Int {
            val r = (((key shr 8) and 0xF) * 17 * boost).toInt().coerceIn(0, 255)
            val g = (((key shr 4) and 0xF) * 17 * boost).toInt().coerceIn(0, 255)
            val b = ((key and 0xF) * 17 * boost).toInt().coerceIn(0, 255)
            return Color.rgb(r, g, b)
        }

        val dominant = centre(ranked[0].key, 1.0f)
        // A lighter supporting swatch keeps gradients from going flat.
        val secondary = centre(ranked.getOrNull(1)?.key ?: ranked[0].key, 1.55f)
        // Accent is a saturated version of the dominant, near-white for glow.
        val accent = lift(dominant, 2.2f)

        val hsv = FloatArray(3)
        Color.colorToHSV(dominant, hsv)

        return Palette(
            primary = dominant,
            secondary = secondary,
            accent = accent,
            hueShift = hsv[0],
        )
    }

    private fun lift(color: Int, gain: Float): Int {
        val hsv = FloatArray(3)
        Color.colorToHSV(color, hsv)
        hsv[1] = (hsv[1] * 0.85f).coerceIn(0f, 1f)
        hsv[2] = (hsv[2] * gain).coerceIn(0f, 1f)
        return Color.HSVToColor(hsv)
    }
}
