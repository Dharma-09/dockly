package com.dockly.app

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions

class MainActivity : AppCompatActivity() {

    private lateinit var web: WebView
    private val prefs by lazy { getSharedPreferences("dockly", MODE_PRIVATE) }

    // QR scanner result -> save URL and load the panel
    private val scanLauncher = registerForActivityResult(ScanContract()) { result ->
        result.contents?.let { saveAndLoad(it) } ?: askForUrl()
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) // it's a desk panel: never sleep

        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true   // localStorage for token + notes
            settings.mediaPlaybackRequiresUserGesture = false
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    val url = request.url
                    if (!request.isForMainFrame || url.scheme != "https" ||
                        (url.host != "chatgpt.com" && url.host != "learn.chatgpt.com")) return false
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, url))
                    } catch (_: ActivityNotFoundException) {
                        Toast.makeText(this@MainActivity, "Open ChatGPT to review Codex requests.", Toast.LENGTH_LONG).show()
                    }
                    return true
                }

                override fun onReceivedError(
                    view: WebView, errorCode: Int, description: String?, failingUrl: String?
                ) {
                    // PC not reachable yet (agent off / USB not forwarded): retry in 3s
                    view.postDelayed({ view.loadUrl(failingUrl ?: return@postDelayed) }, 3000)
                }

                override fun onPageFinished(view: WebView, url: String?) {
                    // A pairing link (/pair?code=...) works ONCE; the server then redirects to /panel/.
                    // Remember that final address, so the next launch opens it directly - the phone is
                    // recognised by the cookie the server set, no scan needed.
                    if (url != null && url.contains("/panel/")) prefs.edit().putString("url", url).apply()
                    CookieManager.getInstance().flush()
                }
            }
        }
        setContentView(web)
        goFullscreen()
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                web.evaluateJavascript("""
                    (() => {
                        const menu = document.querySelector('dialog[open]');
                        if (!menu) return false;
                        menu.close();
                        return true;
                    })()
                """.trimIndent()) { closed -> if (closed != "true") askForUrl() }
            }
        })

        val saved = prefs.getString("url", null)
        if (saved != null) web.loadUrl(saved) else askForUrl()
    }

    private fun askForUrl() {
        val input = EditText(this).apply {
            hint = "http://192.168.1.20:8765/pair?code=..."
            setText(prefs.getString("url", ""))
        }
        AlertDialog.Builder(this)
            .setTitle("Connect to your PC")
            .setMessage("Scan the QR from Dockly Settings → Connect phone, or paste the URL. Press Back to change it later.")
            .setView(input)
            .setPositiveButton("Connect") { _, _ -> saveAndLoad(input.text.toString().trim()) }
            .setNeutralButton("Scan QR") { _, _ ->
                scanLauncher.launch(ScanOptions().setPrompt("Scan the Dockly QR code").setBeepEnabled(false))
            }
            .setCancelable(false)
            .show()
    }

    private fun saveAndLoad(url: String) {
        if (!url.startsWith("http")) { askForUrl(); return }
        prefs.edit().putString("url", url).apply()
        web.loadUrl(url)
    }

    @Suppress("DEPRECATION")
    private fun goFullscreen() {
        window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) goFullscreen()
    }

    override fun onPause() { CookieManager.getInstance().flush(); super.onPause() } // keep the pairing cookie on disk

    override fun onDestroy() { web.destroy(); super.onDestroy() }
}
