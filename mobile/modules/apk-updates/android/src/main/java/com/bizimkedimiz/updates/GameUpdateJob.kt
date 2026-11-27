package com.bizimkedimiz.updates

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.PersistableBundle
import android.os.SystemClock
import android.util.Log
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import kotlin.concurrent.thread

/** A maintenance page shares the game's WebView cache without opening the game or signing in. */
class GameUpdateJob : JobService() {
  private class Update(val parameters: JobParameters, val view: WebView) {
    val expires = SystemClock.elapsedRealtime() + TIMEOUT_MS
    var webReady: Boolean? = null
    var apkFinished = false
    var download: Thread? = null
  }

  private val handler = Handler(Looper.getMainLooper())
  private var current: Update? = null

  override fun onStartJob(params: JobParameters): Boolean {
    val url = params.extras.getString(SYNC_URL) ?: return false
    val web = runCatching { WebView(this) }.getOrElse { return false }
    val update = Update(params, web)
    current = update
    web.settings.apply {
      javaScriptEnabled = true
      domStorageEnabled = true
      allowContentAccess = false
      allowFileAccess = false
    }
    web.webViewClient = object : WebViewClient() {
      override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
        request.url.toString() != url

      override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
        if (request.isForMainFrame) finishWeb(update, false)
      }

      override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
        if (request.isForMainFrame) finishWeb(update, false)
      }

      override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
        finishWeb(update, false)
        return true
      }
    }
    web.loadUrl(url)
    poll(update)

    update.download = thread(name = "bizim-apk-update") {
      runCatching {
        val apk = ApkUpdater.from(this)
        apk.prepare()
        apk.applyAutomatically()
      }
      handler.post {
        update.apkFinished = true
        finish(update)
      }
    }
    return true
  }

  private fun poll(update: Update) {
    handler.postDelayed({
      if (current !== update || update.webReady != null) return@postDelayed
      if (SystemClock.elapsedRealtime() >= update.expires) {
        finishWeb(update, false)
        return@postDelayed
      }
      update.view.evaluateJavascript("document.documentElement?.dataset.gameSync") { value ->
        when (value) {
          "\"ready\"" -> finishWeb(update, true)
          "\"failed\"" -> finishWeb(update, false)
          else -> if (current === update) poll(update)
        }
      }
    }, 500)
  }

  private fun finishWeb(update: Update, ready: Boolean) {
    if (current !== update || update.webReady != null) return
    update.webReady = ready
    update.view.destroy()
    finish(update)
  }

  private fun finish(update: Update) {
    val ready = update.webReady ?: return
    if (current !== update || !update.apkFinished) return
    current = null
    Log.i("BizimGameUpdate", if (ready) "Game files ready" else "Game sync deferred")
    jobFinished(update.parameters, !ready)
  }

  override fun onStopJob(params: JobParameters): Boolean {
    val update = current ?: return true
    current = null
    handler.removeCallbacksAndMessages(null)
    update.download?.interrupt()
    if (update.webReady == null) update.view.destroy()
    return true
  }

  companion object {
    private const val JOB_ID = 18461
    private const val SYNC_URL = "game_sync_url"
    private const val TIMEOUT_MS = 120_000L

    fun schedule(context: Context, gameUrl: String) {
      val game = Uri.parse(gameUrl)
      if (game.scheme != "https" || game.host.isNullOrBlank() || game.userInfo != null) return
      val url = game.buildUpon().path("/game-sync.html").clearQuery().fragment(null).build().toString()
      val scheduler = context.getSystemService(JobScheduler::class.java) ?: return
      if (scheduler.getPendingJob(JOB_ID)?.extras?.getString(SYNC_URL) == url) return
      val extras = PersistableBundle().apply { putString(SYNC_URL, url) }
      val job = JobInfo.Builder(JOB_ID, ComponentName(context, GameUpdateJob::class.java))
        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
        .setPeriodic(30 * 60_000L)
        .setPersisted(true)
        .setExtras(extras)
        .build()
      scheduler.schedule(job)
    }
  }
}
