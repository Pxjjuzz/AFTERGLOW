package dev.afterglow.wallpaper.state

import android.graphics.Bitmap
import android.graphics.Color
import kotlin.math.abs
import kotlin.math.max

/**
 * Turns album art into the three-swatch [Palette] the scenes are tinted from.
 *
 * This is the part of the Android build that makes the wallpaper react to a
 * song with no permissions at all: the media listener hands us the cover,
 * we pull its dominant colours, and every scene re-themes on track change.
 *
 * Approach is deliberately dependency-free:
 *   - scale the art down to a 24 px square, which averages sensor noise and
 *     JPEG blocking out of the result for free
 *   - quantise to a 4-bit-per-channel histogram (4096 buckets)
 *   - drop near-black, near-white and low-saturation buckets, because cover
 *     art is mostly letterbox, text and shadows that would otherwise win
 *   - take the three heaviest remaining buckets as primary, secondary and
 *     accent, then lift each one to a luminance the renderer can work with
 *
 * A 24 px sample over a 4096-bucket histogram is a few thousand comparisons,
 * so the whole thing runs comfortably on the binder callback thread.
 */
object PaletteExtractor {

    /** Where the sampling bitmap is scaled to before quantising. */
    private const val SAMPLE_SIZE = 24

    /** 4 bits per channel: 16 * 16 * 16 buckets. */
    private const val BITS = 4

    private const val BUCKET_COUNT = 1 shl (BITS * 3)

    /** Rejected as background rather than as colour. */
    private const val MIN_VALUE = 0.10f
    private const val MAX_VALUE = 0.97f
    private const val MIN_SATURATION = 0.12f

    /** Weight below which a bucket is considered noise. */
    private const val MIN_SHARE = 0.015f

    /** Luminance window the chosen swatches are lifted into. */
    private const val TARGET_LUMA = 0.62f

    fun extract(art: Bitmap?): Palette {
        if (art == null || art.isRecycled) return keepPreviousHue(Palette.DEFAULT)

        val histogram = histogramOf(art)
        val ranked = rank(histogram)
        if (ranked.isEmpty()) return keepPreviousHue(Palette.DEFAULT)

        val candidate = when (ranked.size) {
            1 -> {
                // A single flat colour still needs three usable shades, so
                // derive them by separating along lightness instead.
                val base = ranked[0]
                Palette(
                    primary = base,
                    secondary = adjust(base, lumaScale = 1.18f, saturationScale = 0.86f),
                    accent = adjust(base, lumaScale = 1.42f, saturationScale = 0.70f),
                )
            }

            else -> Palette(
                primary = ranked[0],
                secondary = ranked.getOrElse(1) { ranked[0] },
                accent = ranked.getOrElse(2) { ranked[0] },
            )
        }

        return Palette(
            primary = candidate.primary,
            secondary = candidate.secondary,
            accent = candidate.accent,
            hueShift = hueOf(candidate.primary),
        )
    }

    /**
     * No usable art (a player with no cover, or a cover that is a solid
     * black square) should not repaint the wallpaper; keeping the default
     * warm ember is less jarring than jumping to grey.
     */
    private fun keepPreviousHue(fallback: Palette): Palette =
        Palette.DEFAULT.copy(hueShift = fallback.hueShift)

    private fun histogramOf(art: Bitmap): IntArray {
        val sample = Bitmap.createScaledBitmap(art, SAMPLE_SIZE, SAMPLE_SIZE, true)
        val histogram = IntArray(BUCKET_COUNT)
        val pixels = IntArray(SAMPLE_SIZE * SAMPLE_SIZE)
        sample.getPixels(pixels, 0, SAMPLE_SIZE, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE)
        if (sample !== art) sample.recycle()

        for (pixel in pixels) {
            if (Color.alpha(pixel) < 0x40) continue
            val r = Color.red(pixel)
            val g = Color.green(pixel)
            val b = Color.blue(pixel)
            val hsv = FloatArray(3)
            Color.RGBToHSV(r, g, b, hsv)
            val value = hsv[2]
            val saturation = hsv[1]
            if (value < MIN_VALUE || value > MAX_VALUE) continue
            if (saturation < MIN_SATURATION) continue

            histogram[bucketIndex(r, g, b)]++
        }
        return histogram
    }

    private fun bucketIndex(r: Int, g: Int, b: Int): Int {
        val shift = 8 - BITS
        val rb = r shr shift
        val gb = g shr shift
        val bb = b shr shift
        val mask = (1 shl BITS) - 1
        return (rb shl (BITS * 2)) or (gb shl BITS) or (bb and mask) and (BUCKET_COUNT - 1)
    }

    private fun colorOf(index: Int): Int {
        val mask = (1 shl BITS) - 1
        val rb = (index shr (BITS * 2)) and mask
        val gb = (index shr BITS) and mask
        val bb = index and mask
        // Centre of the bucket, not its corner, so averaged swatches are not
        // systematically dark.
        val step = 255 / mask
        val half = step / 2
        return Color.rgb(rb * step + half, gb * step + half, bb * step + half)
    }

    private fun rank(histogram: IntArray): List<Int> {
        val total = histogram.sum()
        if (total == 0) return emptyList()
        val minimum = max(1, (total * MIN_SHARE).toInt())

        val picks = ArrayList<Int>(3)
        val used = ArrayList<FloatArray>(3)

        val order = histogram.indices
            .filter { histogram[it] >= minimum }
            .sortedByDescending { histogram[it] }

        for (index in order) {
            if (picks.size >= 3) break
            val color = colorOf(index)
            val hsv = FloatArray(3)
            Color.RGBToHSV(
                Color.red(color),
                Color.green(color),
                Color.blue(color),
                hsv,
            )
            // Skip anything too close to an already-chosen swatch; three
            // near-identical shades read as one flat colour.
            if (used.any { similar(it, hsv) }) continue
            used.add(hsv)
            picks.add(lift(color))
        }
        return picks
    }

    private fun similar(a: FloatArray, b: FloatArray): Boolean {
        val hueGap = abs(a[0] - b[0]).let { minOf(it, 360f - it) }
        val saturationGap = abs(a[1] - b[1])
        val valueGap = abs(a[2] - b[2])
        return hueGap < 14f && saturationGap < 0.15f && valueGap < 0.12f
    }

    /** Raise a swatch into the luminance band the scenes are tuned for. */
    private fun lift(color: Int): Int = adjust(color, lumaScale = 1f, saturationScale = 1f)

    private fun adjust(color: Int, lumaScale: Float, saturationScale: Float): Int {
        val hsv = FloatArray(3)
        Color.RGBToHSV(Color.red(color), Color.green(color), Color.blue(color), hsv)
        val targetValue = (TARGET_LUMA * hsv[2] / max(hsv[2], 0.25f)).coerceIn(0.25f, 1f)
        hsv[2] = (targetValue * lumaScale).coerceIn(0.18f, 1f)
        hsv[1] = (hsv[1] * saturationScale).coerceIn(0.08f, 1f)
        return Color.HSVToColor(hsv)
    }

    private fun hueOf(color: Int): Float = Color.red(color).let { r ->
        FloatArray(3).also {
            Color.RGBToHSV(r, Color.green(color), Color.blue(color), it)
        }[0]
    }
}
