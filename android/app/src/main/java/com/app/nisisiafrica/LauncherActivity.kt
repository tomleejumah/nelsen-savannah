package com.app.nisisiafrica

import android.content.Intent
import android.graphics.Color
import android.graphics.SurfaceTexture
import android.media.MediaPlayer
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.util.Log
import android.view.Surface
import android.view.TextureView
import android.view.View
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.lifecycleScope
import com.app.nisisiafrica.Auth.LoginSignUpActivity
import com.app.nisisiafrica.Utils.AppUpdateManager
import com.app.nisisiafrica.Utils.Util
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class LauncherActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_PENDING_APP_LINK = "extra_pending_app_link"
        private const val SPLASH_TIMEOUT_MS = 5000L
    }

    private var splashFinished = false
    private var navigated = false
    private var pendingDestination: Intent? = null
    private var player: MediaPlayer? = null
    private var surface: Surface? = null
    private var prepared = false
    private var timeoutJob: Job? = null
    private var holdJob: Job? = null

    private lateinit var video: TextureView
    private lateinit var fallback: View

    override fun onCreate(savedInstanceState: Bundle?) {
        val splashScreen = installSplashScreen()
        super.onCreate(savedInstanceState)
        splashScreen.setOnExitAnimationListener { it.remove() }
        persistIncomingLink(intent)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.BLACK),
            navigationBarStyle = SystemBarStyle.dark(Color.BLACK),
        )
        window.decorView.setBackgroundColor(Color.BLACK)
        setContentView(R.layout.activity_launcher)

        video = findViewById(R.id.splashVideo)
        fallback = findViewById(R.id.splashFallback)

        val reducedMotion = Settings.Global.getFloat(
            contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f
        ) == 0f
        splashFinished = savedInstanceState?.getBoolean("splashFinished", false) ?: false

        when {
            splashFinished -> showFallback()
            reducedMotion -> {
                showFallback()
                finishSplashAfter(1200)
            }
            else -> {
                video.surfaceTextureListener = object : TextureView.SurfaceTextureListener {
                    override fun onSurfaceTextureAvailable(texture: SurfaceTexture, width: Int, height: Int) {
                        if (!splashFinished) startPlayback(texture)
                    }

                    override fun onSurfaceTextureSizeChanged(texture: SurfaceTexture, width: Int, height: Int) = Unit

                    override fun onSurfaceTextureDestroyed(texture: SurfaceTexture): Boolean {
                        releasePlayer()
                        return true
                    }

                    override fun onSurfaceTextureUpdated(texture: SurfaceTexture) = Unit
                }
                timeoutJob = lifecycleScope.launch {
                    delay(SPLASH_TIMEOUT_MS)
                    finishSplash()
                }
            }
        }

        AppUpdateManager.scheduleBackgroundChecks(applicationContext)
        AppUpdateManager.checkForUpdates(
            activity = this,
            forceShow = false,
            onUpdateRequired = {
                // Keep a static brand image behind the update dialog.
                if (!splashFinished) {
                    timeoutJob?.cancel()
                    holdJob?.cancel()
                    splashFinished = true
                    releasePlayer()
                    showFallback()
                }
            },
            onReady = {
                continueLaunch()
            },
        )
    }

    private fun startPlayback(texture: SurfaceTexture) {
        releasePlayer()
        try {
            val videoSurface = Surface(texture)
            surface = videoSurface
            val media = MediaPlayer()
            player = media
            media.setSurface(videoSurface)
            media.setDataSource(
                this,
                Uri.parse("android.resource://$packageName/${R.raw.nelsen_splash}")
            )
            media.isLooping = false
            media.setVolume(0f, 0f)
            media.setOnPreparedListener {
                if (player === it) {
                    prepared = true
                    if (lifecycle.currentState.isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED)) {
                        it.start()
                    }
                }
            }
            media.setOnCompletionListener {
                if (player === it) finishSplash()
            }
            media.setOnErrorListener { mp, _, _ ->
                if (player === mp) playbackFailed()
                true
            }
            media.prepareAsync()
        } catch (e: Exception) {
            Log.w("LauncherActivity", "Could not play splash video", e)
            playbackFailed()
        }
    }

    private fun playbackFailed() {
        releasePlayer()
        showFallback()
        timeoutJob?.cancel()
        finishSplashAfter(1200)
    }

    private fun showFallback() {
        video.visibility = View.INVISIBLE
        fallback.visibility = View.VISIBLE
    }

    private fun finishSplashAfter(milliseconds: Long) {
        holdJob?.cancel()
        holdJob = lifecycleScope.launch {
            delay(milliseconds)
            finishSplash()
        }
    }

    private fun finishSplash() {
        splashFinished = true
        timeoutJob?.cancel()
        holdJob?.cancel()
        navigateIfReady()
    }

    private fun releasePlayer() {
        val media = player
        player = null
        prepared = false
        try {
            media?.release()
        } catch (_: Exception) {
        }
        surface?.release()
        surface = null
    }

    override fun onResume() {
        super.onResume()
        try {
            if (prepared && !splashFinished) player?.start()
        } catch (e: Exception) {
            playbackFailed()
        }
        navigateIfReady()
    }

    override fun onPause() {
        try {
            if (prepared && player?.isPlaying == true) player?.pause()
        } catch (_: Exception) {
        }
        super.onPause()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        outState.putBoolean("splashFinished", splashFinished)
        super.onSaveInstanceState(outState)
    }

    override fun onDestroy() {
        releasePlayer()
        super.onDestroy()
    }

    // The launcher is singleTop. A second shared URL arriving while startup is
    // in progress must replace the pending destination, not silently disappear.
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        persistIncomingLink(intent)
    }

    private fun persistIncomingLink(source: Intent?) {
        // Keep canonical App Links through intro, sign-in, verification and PIN.
        source?.data?.takeIf {
            it.scheme == "https" && it.host == "nelsen-savannah.co.ke"
        }?.let { link ->
            getSharedPreferences("nelsen_app_links", MODE_PRIVATE)
                .edit().putString("pending_url", link.toString()).apply()
        }
    }

    private fun continueLaunch() {
        lifecycleScope.launch {
            val isFirstTime = Util.getState("is-FirstTime", true)
            val auth = FirebaseAuth.getInstance()
            val user = auth.currentUser

            when {
                isFirstTime -> navigateAndFinish(Intent(this@LauncherActivity, IntroActivity::class.java))

                user == null -> navigateAndFinish(Intent(this@LauncherActivity, LoginSignUpActivity::class.java))

                else -> {
                    user.reload()
                        .addOnSuccessListener { navigateAuthenticatedUser(user) }
                        .addOnFailureListener { e ->
                            Log.w("LauncherActivity", "reload failed, using cached session", e)
                            navigateAuthenticatedUser(user)
                        }
                }
            }
        }
    }

    private fun navigateAuthenticatedUser(user: com.google.firebase.auth.FirebaseUser) {
        try {
            val destination = if (user.isEmailVerified) {
                if (PinManager.hasPin(this, user.uid)) {
                    Intent(this, LockScreenActivity::class.java)
                } else {
                    Intent(this, MainActivity::class.java)
                }
            } else {
                Intent(this, VerifyEmailActivity::class.java)
            }
            navigateAndFinish(destination)
        } catch (e: Exception) {
            Log.e("LauncherActivity", "PIN check failed, opening main", e)
            navigateAndFinish(Intent(this, MainActivity::class.java))
        }
    }

    private fun navigateAndFinish(destination: Intent) {
        pendingDestination = destination
        navigateIfReady()
    }

    private fun navigateIfReady() {
        val destination = pendingDestination ?: return
        if (!splashFinished || navigated || isFinishing || isDestroyed) return
        if (!lifecycle.currentState.isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED)) return

        val incoming = intent?.data
        if (incoming != null && incoming.scheme == "https" && incoming.host == "nelsen-savannah.co.ke") {
            destination.putExtra(EXTRA_PENDING_APP_LINK, incoming.toString())
        }
        navigated = true
        pendingDestination = null
        startActivity(destination)
        @Suppress("DEPRECATION")
        overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out)
        finish()
    }
}
