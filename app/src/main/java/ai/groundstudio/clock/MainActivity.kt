package ai.groundstudio.clock

import android.annotation.SuppressLint
import android.os.Bundle
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.webkit.WebViewAssetLoader

class MainActivity : AppCompatActivity() {

    private external fun nativeReadClockSnapshotJson(pinnedCore: Int, adpfActive: Boolean): String

    private lateinit var webView: WebView

    inner class GroundClockBridge {
        @JavascriptInterface
        fun readHardwareSnapshotJson(): String {
            return nativeReadClockSnapshotJson(
                OsSchedulerRuntime.pinnedBigCore,
                OsSchedulerRuntime.adpfSessionActive
            )
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun dispatchTouchEvent(ev: android.view.MotionEvent): Boolean {
        if (ev.actionMasked == android.view.MotionEvent.ACTION_DOWN) {
            try { window?.decorView?.requestUnbufferedDispatch(ev) } catch (_: Throwable) {}
            try { OsSchedulerRuntime.reportTapBoostNs(7_600_000L) } catch (_: Throwable) {}
        }
        return super.dispatchTouchEvent(ev)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        OsSchedulerRuntime.initBigCoreAndAdpf(this)

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            settings.mediaPlaybackRequiresUserGesture = false
            overScrollMode = WebView.OVER_SCROLL_NEVER
            addJavascriptInterface(GroundClockBridge(), "GroundClockNative")
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }
            }
        }

        setContentView(webView)
        webView.loadUrl("https://appassets.androidplatform.net/assets/ui/index.html")
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }
}
