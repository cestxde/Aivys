package com.aivys.app

import android.app.Activity
import android.util.Log
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONObject

/**
 * The parts of the screen the system draws over: the status bar and camera
 * cutout, the navigation bar, the keyboard. The app is drawn edge to edge
 * (always, since Android 15), so the page reads these (`window.AivysInsets`)
 * in CSS pixels and keeps its content out of them; it hears of a change by
 * the `aivys-insets` event.
 *
 * Insets are taken from the window decor view (a listener on the WebView
 * alone often sees bottom = 0). Values are also pushed straight into CSS so
 * a missed early event cannot leave --safe-bottom at 0 under the nav bar.
 */
class SafeInsets(private val webView: WebView) {
  @Volatile private var current = JSONObject().put("top", 0).put("right", 0).put("bottom", 0).put("left", 0).toString()

  init {
    val attach = { target: View ->
      ViewCompat.setOnApplyWindowInsetsListener(target) { _, insets ->
        update(insets)
        insets
      }
      ViewCompat.requestApplyInsets(target)
    }
    attach(webView)
    webView.post { bindDecor(attach) }
    // Page may load before the first inset pass; refresh after layout.
    webView.postDelayed({ bindDecor(attach) }, 100)
    webView.postDelayed({ bindDecor(attach) }, 500)
  }

  private fun bindDecor(attach: (View) -> Unit) {
    val decor = (webView.context as? Activity)?.window?.decorView ?: return
    attach(decor)
    ViewCompat.getRootWindowInsets(decor)?.let(::update) ?: updateFromResources()
  }

  /** `{"top": .., "right": .., "bottom": .., "left": ..}` in CSS pixels. */
  @JavascriptInterface
  fun get(): String = current

  private fun update(insets: WindowInsetsCompat) {
    val cutout = insets.getInsets(WindowInsetsCompat.Type.displayCutout())
    val status = insets.getInsets(WindowInsetsCompat.Type.statusBars())
    val nav = insets.getInsetsIgnoringVisibility(WindowInsetsCompat.Type.navigationBars())
    val keyboard = insets.getInsets(WindowInsetsCompat.Type.ime())
    val density = webView.resources.displayMetrics.density
    val css = { px: Int -> (px / density).toDouble() }
    // Resource fallback: some WebView/inset paths report nav.bottom = 0 while
    // the 3-button bar is still drawn over the page (seen on Samsung A55).
    val bottomPx = maxOf(nav.bottom, keyboard.bottom, cutout.bottom, navigationBarHeightPx())
    val topPx = maxOf(status.top, cutout.top)
    publish(
      top = css(topPx),
      right = css(maxOf(nav.right, cutout.right)),
      bottom = css(bottomPx),
      left = css(maxOf(nav.left, cutout.left)),
    )
  }

  private fun updateFromResources() {
    val density = webView.resources.displayMetrics.density
    val css = { px: Int -> (px / density).toDouble() }
    val statusId = webView.resources.getIdentifier("status_bar_height", "dimen", "android")
    val statusPx = if (statusId > 0) webView.resources.getDimensionPixelSize(statusId) else 0
    publish(
      top = css(statusPx),
      right = 0.0,
      bottom = css(navigationBarHeightPx()),
      left = 0.0,
    )
  }

  private fun navigationBarHeightPx(): Int {
    val id = webView.resources.getIdentifier("navigation_bar_height", "dimen", "android")
    return if (id > 0) webView.resources.getDimensionPixelSize(id) else 0
  }

  private fun publish(top: Double, right: Double, bottom: Double, left: Double) {
    val next = JSONObject()
      .put("top", top)
      .put("right", right)
      .put("bottom", bottom)
      .put("left", left)
      .toString()
    if (next == current) {
      // Still push CSS once the document exists (first paint may have missed us).
      pushCss(top, right, bottom, left)
      return
    }
    current = next
    Log.d("AivysInsets", "insets css px top=$top bottom=$bottom")
    pushCss(top, right, bottom, left)
  }

  private fun pushCss(top: Double, right: Double, bottom: Double, left: Double) {
    // Set vars directly — do not rely only on the page polling get().
    val js = """
      (function(){
        var s=document.documentElement&&document.documentElement.style;
        if(!s) return;
        s.setProperty('--safe-top','${top}px');
        s.setProperty('--safe-right','${right}px');
        s.setProperty('--safe-bottom','${bottom}px');
        s.setProperty('--safe-left','${left}px');
        window.dispatchEvent(new Event('aivys-insets'));
      })();
    """.trimIndent().replace('\n', ' ')
    webView.post {
      webView.evaluateJavascript(js, null)
    }
  }
}
