package dev.afterglow.wallpaper.lyrics

/**
 * Kotlin counterpart of src/features/lyrics/lrcParser.ts.
 *
 * Standard LRC plus enhanced word timestamps (`<mm:ss.xx>`). The Windows
 * parser also runs a romaniser over every line; here lines arrive already
 * romanised from the LRCLIB response or are shown as written, so this stays
 * a pure parser.
 */

data class WordTiming(val text: String, val startMs: Long)

data class LyricLine(
    val startMs: Long,
    val text: String,
    val words: List<String>,
    val wordTimings: List<WordTiming>,
)

data class ParsedLyrics(
    val lines: List<LyricLine>,
    val hasWordTimings: Boolean,
    val warnings: List<String>,
)

object LrcParser {

    private val TIMESTAMP = Regex("""\[(\d{1,3}):([0-5]?\d)(?:\.(\d{1,3}))?]""")
    private val WORD_TIMESTAMP = Regex("""<(\d{1,3}):([0-5]?\d)(?:\.(\d{1,3}))?>""")
    private val METADATA = Regex("""^\[([a-zA-Z][a-zA-Z0-9_-]*):(.*)]$""")
    private val CONTROL = Regex("[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]")
    private val WHITESPACE = Regex("\\s+")

    private fun stamp(minutes: String?, seconds: String?, fraction: String?): Long {
        val mins = minutes?.toLongOrNull() ?: 0L
        val secs = seconds?.toLongOrNull() ?: 0L
        val millis = if (fraction.isNullOrEmpty()) 0L
        else fraction.padEnd(3, '0').take(3).toLongOrNull() ?: 0L
        return (mins * 60 + secs) * 1000 + millis
    }

    private fun normalize(value: String): String =
        CONTROL.replace(value, "").let { WHITESPACE.replace(it, " ") }.trim()

    fun splitWords(text: String): List<String> =
        text.split(WHITESPACE).filter { it.isNotEmpty() }

    /** Returns null when the text has no usable timestamped lines. */
    fun parse(source: String?): ParsedLyrics? {
        if (source.isNullOrBlank() || source.length > 2_000_000) return null

        val warnings = mutableListOf<String>()
        val raw = mutableListOf<Pair<Long, String>>()
        var offsetMs = 0L

        val normalized = source
            .removePrefix("\uFEFF")
            .replace("\r\n", "\n")
            .replace('\r', '\n')

        normalized.split('\n').forEachIndexed { lineIndex, original ->
            val line = original.trim()
            if (line.isEmpty()) return@forEachIndexed

            // A metadata line is a single bracket tag and carries no timestamp.
            val metadata = METADATA.matchEntire(line)
            if (metadata != null && !TIMESTAMP.containsMatchIn(line)) {
                if (metadata.groupValues[1].lowercase() == "offset") {
                    offsetMs = metadata.groupValues[2]
                        .removePrefix("+")
                        .trim()
                        .toLongOrNull()
                        ?.coerceIn(-10_000L, 10_000L)
                        ?: 0L
                }
                return@forEachIndexed
            }

            val timestamps = TIMESTAMP.findAll(line).map { match ->
                stamp(match.groupValues[1], match.groupValues[2], match.groupValues[3])
            }.toList()

            if (timestamps.isEmpty()) {
                warnings += "Line ${lineIndex + 1}: skipped, no valid timestamp."
                return@forEachIndexed
            }

            val displayText = normalize(WORD_TIMESTAMP.replace(TIMESTAMP.replace(line, " "), " "))
            if (displayText.isEmpty()) {
                warnings += "Line ${lineIndex + 1}: skipped, lyric text is empty."
                return@forEachIndexed
            }

            if (splitWords(displayText).isEmpty()) return@forEachIndexed

            // Multiple stamps on one line repeat the same text, as LRC allows.
            for (start in timestamps) raw += start to displayText
        }

        if (raw.isEmpty()) return null

        // Stable sort keeps repeated timestamps in source order.
        val lines = raw
            .sortedBy { it.first }
            .map { (start, text) ->
                LyricLine(
                    startMs = start + offsetMs,
                    text = text,
                    words = splitWords(text),
                    // Plain LRC has no word stamps; the timeline then paces
                    // words evenly across the sung portion of the line.
                    wordTimings = emptyList(),
                )
            }

        val parsed = ParsedLyrics(lines, hasWordTimings = false, warnings = warnings)
        return if (WORD_TIMESTAMP.containsMatchIn(normalized)) {
            attachWordTimings(source, parsed, offsetMs)
        } else {
            parsed
        }
    }

    /**
     * Enhanced LRC marks the start of a group of words, not each word, so the
     * reported starts are spread proportionally across the line's words.
     */
    private fun attachWordTimings(
        source: String,
        parsed: ParsedLyrics,
        offsetMs: Long,
    ): ParsedLyrics {
        val startsByLine = mutableListOf<List<Long>>()
        source
            .removePrefix("\uFEFF")
            .replace("\r\n", "\n")
            .replace('\r', '\n')
            .split('\n')
            .forEach { original ->
                val line = original.trim()
                if (line.isEmpty() || !TIMESTAMP.containsMatchIn(line)) return@forEach
                val starts = WORD_TIMESTAMP
                    .findAll(TIMESTAMP.replace(line, " "))
                    .map { stamp(it.groupValues[1], it.groupValues[2], it.groupValues[3]) }
                    .toList()
                if (starts.isNotEmpty()) startsByLine += starts
            }

        if (startsByLine.isEmpty()) return parsed

        val rebuilt = parsed.lines.mapIndexed { index, line ->
            val starts = startsByLine.getOrNull(index) ?: return@mapIndexed line
            if (starts.isEmpty() || line.words.isEmpty()) return@mapIndexed line
            val wordCount = line.words.size
            line.copy(
                wordTimings = line.words.mapIndexed { wordIndex, word ->
                    val start = starts[(wordIndex * starts.size) / wordCount]
                    WordTiming(text = word, startMs = start + offsetMs)
                },
            )
        }

        return parsed.copy(
            lines = rebuilt,
            hasWordTimings = rebuilt.any { it.wordTimings.isNotEmpty() },
        )
    }
}
