package dev.afterglow.wallpaper.lyrics

/**
 * Kotlin counterpart of src/features/lyrics/timeline.ts.
 *
 * The sung-portion logic is the important part to preserve: line-only LRC
 * has no word timings, so spreading word windows across the whole interval
 * to the next line makes late words land seconds after they are sung when
 * the gap is actually instrumental. Words are therefore compressed into an
 * estimated sung portion, calibrated from the song's own median rate.
 */

data class TimedLine(
    val startMs: Long,
    val endMs: Long,
    val text: String,
    val words: List<String>,
    val wordTimings: List<WordTiming>,
    val singDurationMs: Long,
) {
    val durationMs: Long get() = (endMs - startMs).coerceAtLeast(1L)
}

data class TimedWord(
    val index: Int,
    val text: String,
    /** 0..1 reveal value, smoothstep-eased. */
    val reveal: Float,
    val active: Boolean,
    val completed: Boolean,
)

data class TimelineFrame(
    val queryTimeMs: Long,
    val lineIndex: Int,
    val line: TimedLine?,
    val previousLine: TimedLine?,
    val lineProgress: Float,
    val words: List<TimedWord>,
    val atEnd: Boolean,
)

class LyricTimeline(
    lyrics: ParsedLyrics,
    durationMs: Long = 0L,
    private val offsetMs: Long = 0L,
    private val fallbackTailMs: Long = 6_000L,
) {
    val songDurationMs: Long = if (durationMs > 0) durationMs else 0L

    val lines: List<TimedLine> = buildTimedLines(lyrics.lines, songDurationMs, fallbackTailMs)

    val isEmpty: Boolean get() = lines.isEmpty()

    fun frameAt(audioTimeMs: Long): TimelineFrame {
        val queryTimeMs = audioTimeMs - offsetMs
        val index = activeLineIndex(queryTimeMs)
        val line = lines.getOrNull(index)
            ?: return TimelineFrame(queryTimeMs, -1, null, null, 0f, emptyList(), false)

        val progress = ((queryTimeMs - line.startMs).toFloat() / line.durationMs).coerceIn(0f, 1f)
        return TimelineFrame(
            queryTimeMs = queryTimeMs,
            lineIndex = index,
            line = line,
            previousLine = lines.getOrNull(index - 1),
            lineProgress = progress,
            words = wordStates(line, progress),
            atEnd = songDurationMs > 0 && audioTimeMs >= songDurationMs - 30,
        )
    }

    private fun activeLineIndex(queryTimeMs: Long): Int {
        if (lines.isEmpty()) return -1
        var low = 0
        var high = lines.size - 1
        var result = -1
        while (low <= high) {
            val middle = (low + high) ushr 1
            if (lines[middle].startMs <= queryTimeMs) {
                result = middle
                low = middle + 1
            } else {
                high = middle - 1
            }
        }
        return result
    }

    private fun wordStates(line: TimedLine, progress: Float): List<TimedWord> {
        if (line.words.isEmpty()) return emptyList()

        if (line.wordTimings.size == line.words.size) {
            val starts = line.wordTimings.map { it.startMs - line.startMs }
            val timeInLine = progress * line.durationMs
            var active = -1
            starts.forEachIndexed { index, start -> if (start <= timeInLine + 1) active = index }
            return line.words.mapIndexed { index, text ->
                val start = starts.getOrElse(index) { 0L }
                val next = starts.getOrNull(index + 1) ?: maxOf(start + 200, line.durationMs)
                val reveal = smoothstep(
                    (timeInLine - start).toFloat() / maxOf(80f, (next - start).toFloat()),
                )
                TimedWord(index, text, reveal, active == index, index < active)
            }
        }

        // Estimated pacing across the sung portion.
        val weights = line.words.map { maxOf(2, it.length) }
        val total = weights.sum().coerceAtLeast(1)
        val singMs = line.singDurationMs.toFloat()
        val elapsedMs = progress * line.durationMs

        var walked = 0
        var activeIndex = 0
        val windows = weights.mapIndexed { index, weight ->
            val startMs = (walked.toFloat() / total) * 0.78f * singMs
            walked += weight
            val widthMs = maxOf(
                MIN_WORD_WINDOW * singMs,
                (weight.toFloat() / total) * 0.62f * singMs,
            )
            if (elapsedMs >= startMs) activeIndex = index
            startMs to widthMs
        }

        return line.words.mapIndexed { index, text ->
            val (startMs, widthMs) = windows[index]
            val reveal = smoothstep((elapsedMs - startMs) / maxOf(80f, widthMs))
            TimedWord(index, text, reveal, index == activeIndex, index < activeIndex)
        }
    }

    companion object {
        private const val MIN_WORD_WINDOW = 0.1f
        private const val SING_MS_PER_CHAR = 160f
        private const val SING_MIN_MS = 2_000f
        private const val GAP_RATIO = 2.4f

        fun smoothstep(value: Float): Float {
            val x = value.coerceIn(0f, 1f)
            return x * x * (3 - 2 * x)
        }

        private fun buildTimedLines(
            source: List<LyricLine>,
            durationMs: Long,
            fallbackTailMs: Long,
        ): List<TimedLine> = source.mapIndexed { index, line ->
            val next = source.getOrNull(index + 1)
            val naturalEnd = next?.startMs ?: (line.startMs + fallbackTailMs)
            val hasKnownEnd = next == null && durationMs > line.startMs
            val endMs = if (hasKnownEnd) durationMs else maxOf(line.startMs + 260, naturalEnd)
            val length = endMs - line.startMs
            TimedLine(
                startMs = line.startMs,
                endMs = endMs,
                text = line.text,
                words = line.words,
                wordTimings = line.wordTimings,
                singDurationMs = estimatedSingDurationMs(source, index, length),
            )
        }

        /**
         * Normally the sung portion is the whole interval to the next line.
         * When that interval is an instrumental gap, it is capped near how
         * long the text plausibly takes to sing, judged from this song's own
         * median rate when there are enough lines. Paced ballads are left
         * untouched because their intervals match the calibrated rate.
         */
        fun estimatedSingDurationMs(
            lines: List<LyricLine>,
            index: Int,
            intervalMs: Long,
        ): Long {
            if (intervalMs <= 0) return intervalMs
            val line = lines.getOrNull(index) ?: return intervalMs
            val chars = maxOf(1, line.text.trim().length)

            val rates = mutableListOf<Float>()
            for (i in 0 until lines.size - 1) {
                val span = lines[i + 1].startMs - lines[i].startMs
                if (span > 0) {
                    rates += maxOf(1, lines[i].text.trim().length) / (span / 1000f)
                }
            }

            if (rates.size >= 3) {
                rates.sort()
                val mid = rates.size / 2
                val typical = if (rates.size % 2 == 1) rates[mid]
                else (rates[mid - 1] + rates[mid]) / 2f
                if (typical > 0f) {
                    val expectedMs = chars / typical * 1000f
                    return if (intervalMs > expectedMs * 1.6f) {
                        minOf(intervalMs.toFloat(), maxOf(SING_MIN_MS, expectedMs * 1.25f)).toLong()
                    } else {
                        intervalMs
                    }
                }
            }

            val byContent = maxOf(SING_MIN_MS, chars * SING_MS_PER_CHAR)
            return if (intervalMs > GAP_RATIO * byContent) {
                minOf(intervalMs.toFloat(), byContent * 1.15f).toLong()
            } else {
                intervalMs
            }
        }
    }
}
