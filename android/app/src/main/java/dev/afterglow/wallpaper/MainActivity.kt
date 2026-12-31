package dev.afterglow.wallpaper

import android.Manifest
import android.app.WallpaperManager
import android.content.ComponentName
import android.content.Intent
import android.graphics.Color
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import dev.afterglow.wallpaper.media.CaptureService
import dev.afterglow.wallpaper.render.PreviewView
import dev.afterglow.wallpaper.state.Look
import dev.afterglow.wallpaper.state.Scene
import dev.afterglow.wallpaper.state.SharedState

/**
 * Setup surface: permissions, scene choice and a live preview.
 *
 * Deliberately built from framework views rather than a WebView: the whole
 * point of the Android port is that the wallpaper is native, and pulling in
 * the React studio here would mean maintaining two rendering paths.
 */
class MainActivity : ComponentActivity() {

    private lateinit var preview: PreviewView
    private lateinit var statusText: TextView
    private lateinit var sceneRow: LinearLayout
    private lateinit var beatText: TextView

    private val projectionLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val data = result.data
            if (result.resultCode == RESULT_OK && data != null) {
                startService(CaptureService.startIntent(this, result.resultCode, data))
            }
            refreshStatus()
        }

    private val notificationAccessLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult(),
    ) { refreshStatus() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 100)
        }

        setContentView(buildLayout())
        refreshStatus()
    }

    override fun onResume() {
        super.onResume()
        refreshStatus()
        preview.resume()
    }

    override fun onPause() {
        preview.pause()
        super.onPause()
    }

    private fun buildLayout(): View {
        val scroll = ScrollView(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#0B0B0F"))
            setPadding(dp(24), dp(32), dp(24), dp(32))
        }
        scroll.addView(root)
        scroll.setBackgroundColor(Color.parseColor("#0B0B0F"))

        root.addView(title("AfterGlow"))
        root.addView(
            body(
                "Scenes that follow what you are listening to. Colours come from the " +
                    "album art of the current track.",
            ),
        )

        preview = PreviewView(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(260),
            ).apply { bottomMargin = dp(20) }
        }
        root.addView(preview)

        statusText = body("")
        root.addView(statusText)

        root.addView(sectionLabel("Scenes"))
        sceneRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(8) }
        }
        root.addView(sceneRow)
        buildSceneButtons()

        root.addView(sectionLabel("Setup"))
        root.addView(action("Grant notification access", primary = true) { openNotificationAccess() })
        root.addView(
            hint("Reads the title, artist and album art of whatever is playing. Asked once and kept across reboots."),
        )
        root.addView(action("Open live wallpaper picker", primary = false) { openWallpaperPicker() })
        root.addView(hint("Choose AfterGlow as your wallpaper."))
        root.addView(action("Enable beat-reactive mode", primary = false) { requestCapture() })
        root.addView(
            hint(
                "Optional. Needs screen-capture consent, which Android drops on every reboot. " +
                    "Without it the wallpaper still changes colour and scene per track.",
            ),
        )

        beatText = body("")
        root.addView(beatText)

        setContentView(scroll)
        return scroll
    }

    private fun buildSceneButtons() {
        sceneRow.removeAllViews()
        val current = SharedState.look.scene
        for (scene in Scene.entries) {
            val chip = TextView(this).apply {
                text = scene.name.lowercase().replaceFirstChar { it.uppercase() }
                setTextColor(if (scene == current) Color.parseColor("#0B0B0F") else Color.parseColor("#E8E8EE"))
                setBackgroundColor(
                    if (scene == current) Color.parseColor("#E8A85C") else Color.parseColor("#1C1C22"),
                )
                setPadding(dp(12), dp(8), dp(12), dp(8))
                textSize = 13f
                setOnClickListener {
                    SharedState.setLook(SharedState.look.copy(scene = scene))
                    buildSceneButtons()
                }
            }
            sceneRow.addView(chip, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply { marginEnd = dp(8) })
        }
    }

    private fun refreshStatus() {
        val hasAccess = hasNotificationAccess()
        val track = SharedState.track
        statusText.text = buildString {
            append(if (hasAccess) "✓ Notification access granted" else "✗ Notification access missing")
            append("\n")
            append(
                if (track.identity.isEmpty()) "Nothing playing yet"
                else "Now playing: ${track.title} — ${track.artist}",
            )
        }
        statusText.setTextColor(
            if (hasAccess) Color.parseColor("#B9E4C9") else Color.parseColor("#F0B4A8"),
        )
        beatText.text = if (SharedState.audio.level > 0.001f) {
            "Beat-reactive layer: active"
        } else {
            "Beat-reactive layer: off (palette mode)"
        }
        beatText.setTextColor(Color.parseColor("#8A8A96"))
    }

    private fun hasNotificationAccess(): Boolean {
        val flat = Settings.Secure.getString(contentResolver, "enabled_notification_listeners") ?: return false
        val component = ComponentName(this, dev.afterglow.wallpaper.media.MediaListenerService::class.java)
        return flat.split(':').any { ComponentName.unflattenFromString(it) == component }
    }

    private fun openNotificationAccess() {
        val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
        notificationAccessLauncher.launch(intent)
    }

    private fun openWallpaperPicker() {
        val component = ComponentName(
            this,
            dev.afterglow.wallpaper.render.AfterGlowWallpaperService::class.java,
        )
        val intent = Intent(WallpaperManager.ACTION_CHANGE_LIVE_WALLPAPER).apply {
            putExtra(WallpaperManager.EXTRA_LIVE_WALLPAPER_COMPONENT, component)
        }
        try {
            startActivity(intent)
        } catch (error: Exception) {
            // Some launchers do not expose the picker directly.
            startActivity(Intent(WallpaperManager.ACTION_LIVE_WALLPAPER_CHOOSER))
        }
    }

    private fun requestCapture() {
        val manager = getSystemService(MediaProjectionManager::class.java)
        projectionLauncher.launch(manager.createScreenCaptureIntent())
    }

    // --- small view helpers ----------------------------------------------

    private fun title(text: String) = TextView(this).apply {
        this.text = text
        setTextColor(Color.parseColor("#F4F1EA"))
        textSize = 30f
        setTypeface(typeface, android.graphics.Typeface.BOLD)
    }

    private fun body(text: String) = TextView(this).apply {
        this.text = text
        setTextColor(Color.parseColor("#B4B4C0"))
        textSize = 14f
        setLineSpacing(dp(4).toFloat(), 1f)
        setPadding(0, dp(8), 0, dp(8))
    }

    private fun hint(text: String) = TextView(this).apply {
        this.text = text
        setTextColor(Color.parseColor("#71717E"))
        textSize = 12f
        setLineSpacing(dp(2).toFloat(), 1f)
        setPadding(0, dp(4), 0, dp(16))
    }

    private fun sectionLabel(text: String) = TextView(this).apply {
        this.text = text.uppercase()
        setTextColor(Color.parseColor("#8A8A96"))
        textSize = 11f
        letterSpacing = 0.2f
        setPadding(0, dp(24), 0, dp(4))
    }

    private fun action(label: String, primary: Boolean, onClick: () -> Unit) =
        Button(this).apply {
            text = label
            isAllCaps = false
            setTextColor(if (primary) Color.parseColor("#0B0B0F") else Color.parseColor("#F4F1EA"))
            setBackgroundColor(if (primary) Color.parseColor("#E8A85C") else Color.parseColor("#1C1C22"))
            setOnClickListener { onClick() }
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            )
            gravity = Gravity.CENTER
        }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()
}
