package dev.afterglow.wallpaper.media

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.media.AudioFormat
import android.media.AudioPlaybackCaptureConfiguration
import android.media.AudioRecord
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.annotation.RequiresApi
import dev.afterglow.wallpaper.state.AudioFrame
import dev.afterglow.wallpaper.state.SharedState
import kotlin.concurrent.thread
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.ln
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Optional beat-reactive layer.
 *
 * This is deliberately NOT required for the wallpaper to work. Audio
 * capture on Android needs a MediaProjection consent prompt that cannot be
 * started from a wallpaper, is revoked on every reboot, and silently fails
 * for apps that opt out of capture. The wallpaper therefore reacts to the
 * track (palette, scene) without this service; when capture is running it
 * additionally gets level and beat.
 *
 * Design rule: when capture fails or is revoked, the wallpaper degrades to
 * the metadata tier and keeps working. Nothing here is a dependency.
 */
@RequiresApi(Build.VERSION_CODES.Q)
class CaptureService : Service() {

    private var projection: MediaProjection? = null
    private var recorder: AudioRecord? = null
    private var worker: Thread? = null
    @Volatile private var running = false

    private var smoothedLevel = 0f
    private var adaptiveCeiling = 0.35f
    private var beatEnvelope = 0f
    private var previousBass = 0f

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        startForeground(NOTIFICATION_ID, buildNotification())
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> start(intent)
            ACTION_STOP -> stop()
        }
        return START_NOT_STICKY
    }

    private fun start(intent: Intent) {
        val token = intent.getStringExtra(EXTRA_TOKEN) ?: return stop()
        val resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, -1)
        val data = intent.getParcelableExtra<Intent>(EXTRA_RESULT_DATA) ?: return stop()

        val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        val mediaProjection = try {
            manager.getMediaProjection(resultCode, data)
        } catch (error: Exception) {
            Log.w(TAG, "media projection unavailable", error)
            return stop()
        }
        if (mediaProjection == null) return stop()
        projection = mediaProjection

        // Android 14 requires the foreground service type to be registered
        // before the projection starts producing audio.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                buildNotification(),
                android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION,
            )
        }

        mediaProjection.registerCallback(object : MediaProjection.Callback() {
            override fun onStop() {
                // The user revoked capture, or the system did. Degrade to the
                // metadata tier rather than dying.
                stop()
            }
        }, null)

        val configuration = AudioPlaybackCaptureConfiguration.Builder(mediaProjection)
            .addMatchingUsage(android.media.AudioAttributes.USAGE_MEDIA)
            .addMatchingUsage(android.media.AudioAttributes.USAGE_GAME)
            .addMatchingUsage(android.media.AudioAttributes.USAGE_UNKNOWN)
            .build()

        val format = AudioFormat.Builder()
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setSampleRate(SAMPLE_RATE)
            .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
            .build()

        val minimal = AudioRecord.getMinBufferSize(
            SAMPLE_RATE,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
        )
        val bufferSize = maxOf(minimal, FFT_SIZE * 2 * 4)

        val audioRecord = try {
            AudioRecord.Builder()
                .setAudioFormat(format)
                .setBufferSizeInBytes(bufferSize)
                .setAudioPlaybackCaptureConfig(configuration)
                .build()
        } catch (error: Exception) {
            // Source app opted out of capture, or the OEM blocks it.
            Log.w(TAG, "playback capture rejected", error)
            return stop()
        }

        recorder = audioRecord
        try {
            audioRecord.startRecording()
        } catch (error: Exception) {
            Log.w(TAG, "could not start recording", error)
            return stop()
        }

        running = true
        worker = thread(name = "AfterGlowFFT", isDaemon = true) { pump(audioRecord) }
    }

    private fun pump(audioRecord: AudioRecord) {
        val buffer = ShortArray(FFT_SIZE)
        val real = FloatArray(FFT_SIZE)
        val imaginary = FloatArray(FFT_SIZE)
        val bins = FloatArray(SPECTRUM_BINS)

        while (running) {
            val read = audioRecord.read(buffer, 0, buffer.size)
            if (read <= 0) {
                Thread.sleep(16)
                continue
            }

            var sumSquares = 0.0
            for (i in 0 until read) {
                val sample = buffer[i] / 32768f
                sumSquares += sample * sample
                real[i] = sample
                imaginary[i] = 0f
            }
            val rms = sqrt(sumSquares / read).toFloat()

            // Level with an adaptive ceiling, so quiet masters still fill the
            // scene and loud ones do not clip it.
            val peak = rms
            adaptiveCeiling = maxOf(peak, adaptiveCeiling * 0.995f).coerceIn(0.06f, 1f)
            val normalized = (peak / adaptiveCeiling).coerceIn(0f, 1f)
            smoothedLevel = smoothedLevel * 0.72f + normalized * 0.28f

            fft(real, imaginary)

            val bass = band(real, 1, BASS_MAX_BIN)
            val mid = band(real, BASS_MAX_BIN, MID_MAX_BIN)
            val treble = band(real, MID_MAX_BIN, TREBLE_MAX_BIN)

            // Onset detection: bass rising sharply above its own envelope.
            beatEnvelope = beatEnvelope * 0.94f + bass * 0.06f
            val rising = bass - beatEnvelope
            if (rising > 0.06f && previousBass <= rising) {
                beatPulse = 1f
            }
            previousBass = bass
            beatPulse = (beatPulse - 0.08f).coerceAtLeast(0f)

            SharedState.setAudio(
                AudioFrame(
                    level = smoothedLevel,
                    bass = bass,
                    mid = mid,
                    treble = treble,
                    beat = beatPulse,
                    bins = fillSpectrum(real, bins),
                ),
            )
        }
    }

    private var beatPulse = 0f

    private fun band(data: FloatArray, from: Int, to: Int): Float {
        val end = to.coerceAtMost(data.size)
        if (from >= end) return 0f
        var sum = 0f
        for (i in from until end) sum += data[i]
        val average = sum / (end - from)
        return (Math.pow(average.toDouble(), 1.35) * 1.25).toFloat().coerceIn(0f, 1f)
    }

    /** 56 logarithmic bins, matching the Windows spectrum field. */
    private fun fillSpectrum(magnitudes: FloatArray, out: FloatArray): FloatArray {
        val maxBin = magnitudes.size / 2
        for (i in out.indices) {
            val low = ((i.toFloat() / out.size) * maxBin).toInt().coerceIn(1, maxBin - 1)
            val high = (((i + 1f) / out.size) * maxBin).toInt().coerceIn(low + 1, maxBin)
            var sum = 0f
            for (b in low until high) sum += magnitudes[b]
            out[i] = (sum / (high - low)).coerceIn(0f, 1f)
        }
        return out
    }

    /** In-place iterative radix-2 Cooley-Tukey FFT. */
    private fun fft(real: FloatArray, imaginary: FloatArray) {
        val n = real.size
        var j = 0
        for (i in 1 until n) {
            var bit = n shr 1
            while (j and bit != 0) {
                j = j xor bit
                bit = bit shr 1
            }
            j = j xor bit
            if (i < j) {
                real[i] = real[j].also { real[j] = real[i] }
                imaginary[i] = imaginary[j].also { imaginary[j] = imaginary[i] }
            }
        }
        var length = 2
        while (length <= n) {
            val angle = -2 * PI / length
            val wReal = cos(angle).toFloat()
            val wImag = sin(angle).toFloat()
            var i = 0
            while (i < n) {
                var curReal = 1f
                var curImag = 0f
                for (k in 0 until length / 2) {
                    val aReal = real[i + k]
                    val aImag = imaginary[i + k]
                    val bReal = real[i + k + length / 2] * curReal - imaginary[i + k + length / 2] * curImag
                    val bImag = real[i + k + length / 2] * curImag + imaginary[i + k + length / 2] * curReal
                    real[i + k] = aReal + bReal
                    imaginary[i + k] = aImag + bImag
                    real[i + k + length / 2] = aReal - bReal
                    imaginary[i + k + length / 2] = aImag - bImag
                    val nextReal = curReal * wReal - curImag * wImag
                    curImag = curReal * wImag + curImag * wReal
                    curReal = nextReal
                }
                i += length
            }
            length = length shl 1
        }
        // Magnitudes, normalised for the window length.
        for (i in 0 until n / 2) {
            real[i] = hypot(real[i], imaginary[i]) / (n / 2f)
        }
    }

    private fun stop() {
        running = false
        worker?.join(250)
        worker = null
        try {
            recorder?.stop()
        } catch (error: Exception) {
            // Already stopped by the system.
        }
        recorder?.release()
        recorder = null
        try {
            projection?.stop()
        } catch (error: Exception) {
            // Already revoked.
        }
        projection = null
        SharedState.setAudio(AudioFrame.SILENT)
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        running = false
        worker?.join(250)
        worker = null
        recorder?.release()
        recorder = null
        projection = null
        super.onDestroy()
    }

    private fun buildNotification(): Notification {
        val manager = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(
                NotificationChannel(
                    CHANNEL_ID,
                    "Audio capture",
                    NotificationManager.IMPORTANCE_LOW,
                ).apply { description = "Lets the wallpaper follow the music beat." },
            )
        }
        return Notification.Builder(this, CHANNEL_ID)
            .setContentTitle("AfterGlow is following the music")
            .setContentText("Beat-reactive wallpaper is active")
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setOngoing(true)
            .build()
    }

    companion object {
        private const val TAG = "AfterGlowCapture"
        private const val CHANNEL_ID = "afterglow_capture"
        private const val NOTIFICATION_ID = 4201
        private const val SAMPLE_RATE = 44100
        private const val FFT_SIZE = 2048
        private const val SPECTRUM_BINS = 56
        private const val BASS_MAX_BIN = 12
        private const val MID_MAX_BIN = 120
        private const val TREBLE_MAX_BIN = 480

        const val ACTION_START = "dev.afterglow.wallpaper.CAPTURE_START"
        const val ACTION_STOP = "dev.afterglow.wallpaper.CAPTURE_STOP"
        const val EXTRA_RESULT_CODE = "result_code"
        const val EXTRA_RESULT_DATA = "result_data"
        const val EXTRA_TOKEN = "token"

        fun startIntent(context: Context, resultCode: Int, data: Intent): Intent =
            Intent(context, CaptureService::class.java).apply {
                action = ACTION_START
                putExtra(EXTRA_RESULT_CODE, resultCode)
                putExtra(EXTRA_RESULT_DATA, data)
            }
    }
}
