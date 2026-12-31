package dev.afterglow.wallpaper.lyrics

import android.util.Log
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.atomic.AtomicLong

/**
 * Kotlin counterpart of electron/lyrics/lrclib.ts.
 *
 * The matching heuristics are carried over unchanged because they are the
 * part that took the most tuning on Windows: YouTube-heavy titles such as
 * "Song (Official Music Video)" must be stripped before searching, and
 * live/remix/instrumental qualifiers must reduce a candidate's score so a
 * studio track is not silently paired with a live recording.
 *
 * Uses HttpURLConnection and org.json, both part of the platform, so the
 * APK carries no HTTP library.
 */
object LrcRepository {

    private const val TAG = "AfterGlowLyrics"
    private const val SEARCH_URL = "https://lrclib.net/api/search"
    private const val USER_AGENT =
        "AfterGlowAndroid/1.0.0 (ambient live wallpaper; https://github.com/Pxjjuzz/AFTERGLOW)"
    private const val MIN_SCORE = 0.6
    private const val MIN_INTERVAL_MS = 450L
    private const val TIMEOUT_MS = 9000

    private val lastRequestAt = AtomicLong(0L)

    /** Small in-memory cache so seeking or re-theming never re-hits the network. */
    private val cache = LinkedHashMap<String, ParsedLyrics?>(8, 0.75f, true)

    data class Candidate(
        val id: Long,
        val trackName: String,
        val artistName: String,
        val albumName: String,
        val duration: Int,
        val instrumental: Boolean,
        val plainLyrics: String?,
        val syncedLyrics: String?,
    )

    data class Query(
        val title: String,
        val artist: String = "",
        val album: String = "",
        val duration: Int = 0,
    )

    fun lookup(title: String, artist: String, durationMs: Long): ParsedLyrics? {
        if (title.isBlank()) return null
        val key = "${title.lowercase()}\u0000${artist.lowercase()}"
        synchronized(cache) { cache[key]?.let { return it } }
        if (synchronized(cache) { cache.containsKey(key) }) return null

        val query = Query(
            title = title,
            artist = artist,
            duration = (durationMs / 1000L).toInt(),
        )
        val result = try {
            find(query)
        } catch (error: Exception) {
            Log.w(TAG, "LRCLIB lookup failed", error)
            null
        }
        synchronized(cache) {
            if (cache.size > 16) cache.remove(cache.keys.first())
            cache[key] = result
        }
        return result
    }

    private fun find(query: Query): ParsedLyrics? {
        val records = mutableListOf<Candidate>()
        val seen = HashSet<String>()
        var best: Pair<Candidate, Double>? = null
        var attempt = 0

        // Try each formulation in turn (raw, YouTube-cleaned, free-text,
        // base title) until one yields a confident match.
        for (params in searchVariants(query)) {
            attempt += 1
            try {
                for (found in search(params)) {
                    val key = "${found.id}|${found.trackName}|${found.artistName}|${found.duration}"
                    if (seen.add(key)) records += found
                }
            } catch (error: IOException) {
                if (attempt == 1 && records.isEmpty()) throw error
                break
            }
            best = pickBest(query, records)
            if (best != null) break
        }

        val match = best ?: return null
        if (match.first.instrumental) return null

        val lrc = match.first.syncedLyrics?.trim().orEmpty()
        if (lrc.isEmpty()) return null

        val parsed = LrcParser.parse(lrc) ?: return null
        return if (parsed.lines.isEmpty()) null else parsed
    }

    // --- matching ---------------------------------------------------------

    private val VERSION_FLAGS = listOf(
        Regex("""\bremaster(ed)?\b""", RegexOption.IGNORE_CASE) to "remaster",
        Regex("""\blive\b""", RegexOption.IGNORE_CASE) to "live",
        Regex("""\bacoustic\b""", RegexOption.IGNORE_CASE) to "acoustic",
        Regex("""\bunplugged\b""", RegexOption.IGNORE_CASE) to "acoustic",
        Regex("""\bremix\b""", RegexOption.IGNORE_CASE) to "remix",
        Regex("""\bradio edit\b""", RegexOption.IGNORE_CASE) to "edit",
        Regex("""\bextended\b""", RegexOption.IGNORE_CASE) to "extended",
        Regex("""\binstrumental\b""", RegexOption.IGNORE_CASE) to "instrumental",
        Regex("""\bkaraoke\b""", RegexOption.IGNORE_CASE) to "karaoke",
        Regex("""\bdemo\b""", RegexOption.IGNORE_CASE) to "demo",
        Regex("""\bcover\b""", RegexOption.IGNORE_CASE) to "cover",
        Regex("""\bsped up\b""", RegexOption.IGNORE_CASE) to "sped-up",
        Regex("""\bslowed\b""", RegexOption.IGNORE_CASE) to "slowed",
        Regex("""\bnightcore\b""", RegexOption.IGNORE_CASE) to "nightcore",
        Regex("""\bexplicit\b""", RegexOption.IGNORE_CASE) to "explicit",
        Regex("""\bclean\b""", RegexOption.IGNORE_CASE) to "clean",
    )

    private val VERSION_TAIL = Regex(
        """\b(remaster(ed)?|live|acoustic|unplugged|remix|radio edit|extended|instrumental|karaoke|demo|cover|sped up|slowed|nightcore|deluxe|bonus|explicit|clean|mono|stereo|official|music|lyric|audio|video|visualizer|vevo|topic|hd|uhd|4k|8k|1080p|720p|youtube)\b""",
        RegexOption.IGNORE_CASE,
    )

    private val YOUTUBE_JUNK_TAIL = Regex(
        """^(official|music|lyric|audio|video|visualizer|vevo|topic|hd|uhd|4k|8k|1080p|720p|full|remaster(ed)?|live|acoustic|unplugged|remix|karaoke|instrumental|explicit|clean)\b""",
        RegexOption.IGNORE_CASE,
    )

    /**
     * YouTube titles carry junk around the song name — "(Official Music
     * Video)", "4K", "- YouTube", VEVO/Topic suffixes. LRCLIB entries are
     * plain track names, so the junk must go before searching.
     */
    fun cleanQueryTitle(title: String): String {
        var out = title.trim()
        out = out.replace(Regex("""\s*(?:-|–|—|\|)\s*youtube\b.*$""", RegexOption.IGNORE_CASE), " ")
        out = out.replace(
            Regex(
                """[(\[][^)\]]*\b(?:official|music video|lyric video|audio|video|visualizer|vevo|4k|8k|1080p|720p|uhd|hd)\b[^)\]]*[)\]]""",
                RegexOption.IGNORE_CASE,
            ),
            " ",
        )
        val parts = out.split(Regex("""\s+-\s+""")).toMutableList()
        while (parts.size > 1 && YOUTUBE_JUNK_TAIL.containsMatchIn(parts.last().trim())) {
            parts.removeAt(parts.size - 1)
        }
        out = parts.joinToString(" - ")
        out = out.replace(Regex("""\s+(?:vevo|topic)\s*$""", RegexOption.IGNORE_CASE), " ")
        out = out.replace(Regex("""\s+"""), " ").trim().replace(Regex("""\s+-\s*$"""), "").trim()
        return out.ifEmpty { title.trim() }
    }

    fun cleanQueryArtist(artist: String): String {
        val cleaned = artist
            .replace(Regex("""\s*-\s*topic\s*$""", RegexOption.IGNORE_CASE), "")
            .replace(Regex("""\s+(?:vevo|topic)\s*$""", RegexOption.IGNORE_CASE), "")
            .trim()
        return cleaned.ifEmpty { artist.trim() }
    }

    private fun normalizeForMatch(value: String): String {
        // NFKD plus diacritic stripping, matching the Windows implementation.
        val decomposed = java.text.Normalizer.normalize(value, java.text.Normalizer.Form.NFKD)
            .replace(Regex("""[\u0300-\u036f]"""), "")
            .lowercase()
            .replace("&", " and ")
            .replace(Regex("""['\u2019`]"""), "")
            .replace(Regex("""[^a-z0-9]+"""), " ")
            .trim()
            .replace(Regex("""\s+"""), " ")
        return decomposed.ifEmpty { value.trim().lowercase() }
    }

    /** Title without version qualifiers, used as a secondary match key. */
    private fun baseTitle(title: String): String {
        var out = title
            .replace(Regex("""\s*(?:-|–|—|\|)\s*youtube\b.*$""", RegexOption.IGNORE_CASE), " ")
            .replace(Regex("""\([^)]*\)"""), " ")
            .replace(Regex("""\[[^\]]*]"""), " ")
        val parts = out.split(Regex("""\s+-\s+"""))
        if (parts.size > 1 && VERSION_TAIL.containsMatchIn(parts.drop(1).joinToString(" - "))) {
            out = parts.first()
        }
        out = out.replace(Regex("""\s+\b(feat\.?|featuring|ft\.?)\s+.*$""", RegexOption.IGNORE_CASE), " ")
        return normalizeForMatch(out).ifEmpty { normalizeForMatch(title) }
    }

    private fun versionFlags(value: String): Set<String> =
        VERSION_FLAGS.filter { it.first.containsMatchIn(value) }.map { it.second }.toSet()

    private fun tokenOverlap(a: String, b: String): Double {
        val left = a.split(' ').filter { it.isNotEmpty() }.toSet()
        val right = b.split(' ').filter { it.isNotEmpty() }.toSet()
        if (left.isEmpty() || right.isEmpty()) return 0.0
        return left.count { it in right }.toDouble() / maxOf(left.size, right.size)
    }

    private fun titleScore(queryTitle: String, candidateTitle: String): Double {
        val left = normalizeForMatch(queryTitle)
        val right = normalizeForMatch(candidateTitle)
        if (left.isEmpty() || right.isEmpty()) return 0.0
        if (left == right) return 1.0
        val leftBase = baseTitle(queryTitle)
        val rightBase = baseTitle(candidateTitle)
        if (leftBase.isNotEmpty() && leftBase == rightBase) return 0.95
        if (left.contains(right) || right.contains(left)) return 0.82
        val overlap = tokenOverlap(leftBase, rightBase)
        if (overlap >= 0.6) return 0.62 + overlap * 0.22
        return overlap * 0.5
    }

    private fun artistScore(queryArtist: String, candidateArtist: String): Double? {
        val left = normalizeForMatch(queryArtist)
        if (left.isEmpty()) return null
        val right = normalizeForMatch(candidateArtist)
        if (right.isEmpty()) return 0.4
        if (left == right) return 1.0
        if (left.contains(right) || right.contains(left)) return 0.85
        return tokenOverlap(left, right) * 0.8
    }

    private fun durationScore(querySeconds: Int, candidateSeconds: Int): Double? {
        if (querySeconds <= 0 || candidateSeconds <= 0) return null
        return when (val diff = kotlin.math.abs(querySeconds - candidateSeconds)) {
            in 0..2 -> 1.0
            in 3..5 -> 0.9
            in 6..10 -> 0.7
            in 11..20 -> 0.42
            in 21..40 -> 0.16
            else -> 0.0
        }
    }

    /**
     * Similarity in 0..1, weighted title then artist then duration. Version
     * qualifiers reduce a match so a live take is not paired with a studio
     * track.
     */
    fun scoreCandidate(query: Query, candidate: Candidate): Double {
        val title = titleScore(query.title, candidate.trackName)
        val artist = artistScore(query.artist, candidate.artistName)
        val duration = durationScore(query.duration, candidate.duration)

        var weightSum = 0.0
        var total = 0.0
        val titleWeight = if (artist == null) 0.7 else 0.52
        val durationWeight = if (artist == null) 0.3 else 0.2
        val artistWeight = if (artist == null) 0.0 else 0.28

        total += title * titleWeight
        weightSum += titleWeight
        if (artist != null) {
            total += artist * artistWeight
            weightSum += artistWeight
        }
        if (duration != null) {
            total += duration * durationWeight
            weightSum += durationWeight
        }

        var score = if (weightSum > 0) total / weightSum else 0.0

        val queryFlags = versionFlags(query.title)
        val candidateFlags = versionFlags(candidate.trackName)
        for (flag in queryFlags) if (flag !in candidateFlags) score -= 0.09
        for (flag in candidateFlags) if (flag !in queryFlags) score -= 0.07

        if (query.album.isNotEmpty() &&
            normalizeForMatch(query.album) == normalizeForMatch(candidate.albumName)
        ) {
            score += 0.02
        }

        return score.coerceIn(0.0, 1.0)
    }

    fun searchVariants(query: Query): List<Map<String, String>> {
        val variants = mutableListOf<Map<String, String>>()
        val seen = HashSet<String>()
        fun add(params: Map<String, String>) {
            val clean = params.filterValues { it.isNotBlank() }
            if (!clean.containsKey("track_name") && !clean.containsKey("q")) return
            val key = clean.entries.sortedBy { it.key }
                .joinToString("|") { "${it.key}=${it.value.lowercase()}" }
            if (!seen.add(key)) return
            variants += clean
        }

        val artist = query.artist.trim()
        val album = query.album.trim()
        val cleanedTitle = cleanQueryTitle(query.title)
        val cleanedArtist = cleanQueryArtist(artist)

        add(mapOf("track_name" to query.title, "artist_name" to artist, "album_name" to album))
        add(mapOf("track_name" to cleanedTitle, "artist_name" to cleanedArtist, "album_name" to album))

        val dashParts = cleanedTitle.split(Regex("""\s+-\s+"""))
        if (dashParts.size > 1) {
            add(
                mapOf(
                    "track_name" to dashParts.drop(1).joinToString(" - "),
                    "artist_name" to cleanedArtist.ifEmpty { dashParts.first() },
                ),
            )
        }
        if (cleanedArtist.isNotEmpty()) {
            add(mapOf("q" to "$cleanedArtist $cleanedTitle"))
        }
        add(mapOf("track_name" to baseTitle(query.title), "artist_name" to cleanedArtist))
        return variants
    }

    private fun pickBest(
        query: Query,
        candidates: List<Candidate>,
        minScore: Double = MIN_SCORE,
    ): Pair<Candidate, Double>? = candidates
        .filter { !it.syncedLyrics.isNullOrBlank() && !it.instrumental }
        .map { it to scoreCandidate(query, it) }
        .filter { it.second >= minScore }
        .sortedWith(
            compareByDescending<Pair<Candidate, Double>> { it.second }
                .thenBy { kotlin.math.abs(query.duration - it.first.duration) },
        )
        .firstOrNull()

    // --- network ----------------------------------------------------------

    private fun search(params: Map<String, String>): List<Candidate> {
        val query = params.entries.joinToString("&") { (key, value) ->
            "${URLEncoder.encode(key, "UTF-8")}=${URLEncoder.encode(value, "UTF-8")}"
        }
        val payload = requestJson("$SEARCH_URL?$query") ?: return emptyList()

        val array = try {
            org.json.JSONArray(payload)
        } catch (error: Exception) {
            return emptyList()
        }
        val out = mutableListOf<Candidate>()
        for (i in 0 until array.length()) {
            val entry = array.optJSONObject(i) ?: continue
            out += asCandidate(entry) ?: continue
        }
        return out
    }

    private fun asCandidate(raw: JSONObject): Candidate? {
        val track = raw.optString("trackName")
        val artist = raw.optString("artistName")
        if (track.isEmpty() || artist.isEmpty()) return null
        return Candidate(
            id = raw.optLong("id", 0L),
            trackName = track,
            artistName = artist,
            albumName = raw.optString("albumName"),
            duration = raw.optDouble("duration", 0.0).toInt(),
            instrumental = raw.optBoolean("instrumental", false),
            plainLyrics = raw.optString("plainLyrics").ifEmpty { null },
            syncedLyrics = raw.optString("syncedLyrics").ifEmpty { null },
        )
    }

    /** LRCLIB asks clients to stay under roughly two requests a second. */
    private fun waitForSlot() {
        val now = System.currentTimeMillis()
        val wait = lastRequestAt.get() + MIN_INTERVAL_MS - now
        if (wait > 0) Thread.sleep(wait)
        lastRequestAt.set(System.currentTimeMillis())
    }

    private fun requestJson(url: String): String? {
        var lastError: Exception? = null
        for (attempt in 0..2) {
            waitForSlot()
            var connection: HttpURLConnection? = null
            try {
                connection = (URL(url).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = TIMEOUT_MS
                    readTimeout = TIMEOUT_MS
                    setRequestProperty("User-Agent", USER_AGENT)
                    setRequestProperty("Accept", "application/json")
                }
                val status = connection.responseCode
                if (status == 404) return null
                if (status == 429 || status >= 500) {
                    lastError = IOException("LRCLIB is busy (HTTP $status).")
                    Thread.sleep(600L * (attempt + 1))
                    continue
                }
                if (status !in 200..299) {
                    throw IOException("LRCLIB returned HTTP $status.")
                }
                return connection.inputStream.bufferedReader().use { it.readText() }
            } catch (error: Exception) {
                lastError = error
                if (attempt < 2) Thread.sleep(600L * (attempt + 1))
            } finally {
                connection?.disconnect()
            }
        }
        throw lastError ?: IOException("LRCLIB request failed.")
    }
}
