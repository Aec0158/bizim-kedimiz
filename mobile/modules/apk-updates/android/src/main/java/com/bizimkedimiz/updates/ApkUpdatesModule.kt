package com.bizimkedimiz.updates

import android.app.Activity
import android.app.ActivityManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Base64
import androidx.core.content.FileProvider
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.Signature
import java.security.spec.X509EncodedKeySpec
import org.json.JSONObject

private const val INSTALL_STATE = "apk-update-install"
private const val ACTIVE_SESSION = "session"
private const val ATTEMPTED_VERSION = "version"

class ApkUpdateProvider : FileProvider()

class ApkInstallReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1)
    val state = context.getSharedPreferences(INSTALL_STATE, Context.MODE_PRIVATE)
    if (id < 0 || state.getInt(ACTIVE_SESSION, -1) != id) return
    if (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE) ==
      PackageInstaller.STATUS_PENDING_USER_ACTION
    ) {
      // A manual install can use the same verified APK through FileProvider.
      runCatching { context.packageManager.packageInstaller.abandonSession(id) }
    }
    state.edit().remove(ACTIVE_SESSION).apply()
  }
}

class ApkUpdatesModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("BizimApkUpdates")
    AsyncFunction("schedule") { gameUrl: String -> GameUpdateJob.schedule(context, gameUrl) }
    AsyncFunction("prepare") { ApkUpdater.from(context).prepare() }
    AsyncFunction("applyAutomatically") { ApkUpdater.from(context).applyAutomatically() }
    AsyncFunction("install") {
      val activity = requireNotNull(appContext.currentActivity)
      ApkUpdater.from(context).install(activity)
    }.runOnQueue(Queues.MAIN)
  }
}

internal class ApkUpdater private constructor(private val context: Context) {
  private val directory get() = File(context.cacheDir, "apk-updates").apply { mkdirs() }
  private val apk get() = File(directory, "update.apk")
  @Volatile private var readyVersion: Int? = null

  fun install(activity: Activity): Boolean {
    check(readyVersion != null && apk.isFile)
    val state = context.getSharedPreferences(INSTALL_STATE, Context.MODE_PRIVATE)
    val pending = state.getInt(ACTIVE_SESSION, -1)
    if (pending >= 0 && context.packageManager.packageInstaller.getSessionInfo(pending) != null) return false
    if (Build.VERSION.SDK_INT >= 26 && !context.packageManager.canRequestPackageInstalls()) {
      activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}")))
      return false
    }
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.apkupdates", apk)
    activity.startActivity(Intent(Intent.ACTION_VIEW).apply {
      setDataAndType(uri, "application/vnd.android.package-archive")
      addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    })
    return true
  }

  @Synchronized
  fun applyAutomatically() {
    val version = readyVersion ?: return
    if (Build.VERSION.SDK_INT < 31 || !context.packageManager.canRequestPackageInstalls() || !apk.isFile) return
    if (gameVisible() || Thread.currentThread().isInterrupted) return

    val state = context.getSharedPreferences(INSTALL_STATE, Context.MODE_PRIVATE)
    if (state.getInt(ATTEMPTED_VERSION, 0) >= version) return
    val installer = context.packageManager.packageInstaller
    val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
      setAppPackageName(context.packageName)
      setSize(apk.length())
      setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
    }
    val id = installer.createSession(params)
    try {
      installer.openSession(id).use { session ->
        session.openWrite("base.apk", 0, apk.length()).use { output ->
          apk.inputStream().use { it.copyTo(output) }
          session.fsync(output)
        }
        if (gameVisible() || Thread.currentThread().isInterrupted) {
          installer.abandonSession(id)
          return
        }
        val receiver = PendingIntent.getBroadcast(
          context, id, Intent(context, ApkInstallReceiver::class.java),
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
        )
        state.edit().putInt(ACTIVE_SESSION, id).putInt(ATTEMPTED_VERSION, version).apply()
        session.commit(receiver.intentSender)
      }
    } catch (error: Exception) {
      runCatching { installer.abandonSession(id) }
      state.edit().remove(ACTIVE_SESSION).apply()
      throw error
    }
  }

  private fun gameVisible(): Boolean {
    val process = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(process)
    return process.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_VISIBLE
  }

  @Synchronized
  fun prepare(): Int? {
    if ((context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0) return null
    val manifest = JSONObject(String(fetch("latest.json", 8192), Charsets.UTF_8))
    val payload = Base64.decode(manifest.getString("payload"), Base64.DEFAULT)
    val signature = Base64.decode(manifest.getString("signature"), Base64.DEFAULT)
    val key = KeyFactory.getInstance("RSA").generatePublic(
      X509EncodedKeySpec(Base64.decode(PUBLIC_KEY, Base64.DEFAULT))
    )
    check(Signature.getInstance("SHA256withRSA").run {
      initVerify(key)
      update(payload)
      verify(signature)
    })
    val release = JSONObject(String(payload, Charsets.UTF_8))
    val version = release.getInt("versionCode")
    val info = context.packageManager.getPackageInfo(context.packageName, 0)
    @Suppress("DEPRECATION")
    val installed = if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else info.versionCode.toLong()
    if (version <= installed) {
      readyVersion = null
      apk.delete()
      return null
    }
    val bytes = release.getLong("bytes")
    val hash = release.getString("sha256")
    require(bytes in 1..150_000_000L && hash.matches(Regex("[a-f0-9]{64}")))
    if (apk.isFile && apk.length() == bytes && sha256(apk) == hash) {
      readyVersion = version
      return version
    }
    val digest = MessageDigest.getInstance("SHA-256")
    val partial = File(directory, "pending.apk")
    try {
      request("BizimKedimiz-$version.apk") { stream ->
        partial.outputStream().use { output ->
          var count = 0L
          val buffer = ByteArray(32 * 1024)
          while (true) {
            if (Thread.currentThread().isInterrupted) throw IOException("Update paused")
            val length = stream.read(buffer)
            if (length == -1) break
            count += length
            check(count <= bytes)
            digest.update(buffer, 0, length)
            output.write(buffer, 0, length)
          }
          check(count == bytes)
        }
      }
      check(digest.hexDigest() == hash)
      val archive = context.packageManager.getPackageArchiveInfo(partial.path, 0)
      @Suppress("DEPRECATION")
      val archiveVersion = archive?.let { if (Build.VERSION.SDK_INT >= 28) it.longVersionCode else it.versionCode.toLong() }
      check(archive?.packageName == context.packageName && archiveVersion == version.toLong())
      check(partial.renameTo(apk))
      readyVersion = version
      return version
    } finally {
      partial.delete()
    }
  }

  private fun sha256(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { stream ->
      val buffer = ByteArray(32 * 1024)
      while (true) {
        val length = stream.read(buffer)
        if (length == -1) break
        digest.update(buffer, 0, length)
      }
    }
    return digest.hexDigest()
  }

  private fun MessageDigest.hexDigest(): String = digest().joinToString("") { "%02x".format(it) }

  private fun fetch(path: String, limit: Int): ByteArray = request(path) { stream ->
    val output = java.io.ByteArrayOutputStream()
    val buffer = ByteArray(4096)
    while (true) {
      val length = stream.read(buffer)
      if (length == -1) break
      check(output.size() + length <= limit)
      output.write(buffer, 0, length)
    }
    output.toByteArray()
  }

  private fun <T> request(path: String, read: (java.io.InputStream) -> T): T {
    val connection = URL("http://100.116.236.20:8794/$path").openConnection() as HttpURLConnection
    try {
      connection.instanceFollowRedirects = false
      connection.useCaches = false
      connection.connectTimeout = 3000
      connection.readTimeout = 15000
      if (connection.responseCode != 200) throw IOException("Update server unavailable")
      return connection.inputStream.use(read)
    } finally {
      connection.disconnect()
    }
  }

  companion object {
    private var instance: ApkUpdater? = null

    @Synchronized
    fun from(context: Context): ApkUpdater = instance ?: ApkUpdater(context.applicationContext).also { instance = it }

    private const val PUBLIC_KEY = "MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAskNzemoVcyQsxZFufY929b035EP15m/JXD/eU5oXZfwHge/iqHe8pYP0zvxpVjJ1YXefPWM2U8Xk7fvxL86oJNfN7Ub9WypX9NVSISPHlBzN3VQakPw7qWgGZxlI9yEEVyIieeAXuYVkt+3NCUxuMW4lThFg323A0PRn89rpbYPKGxOWXpCIzj2bhCSCt49d3L+cvgL5u2kj8HfpWgReO4zU/Dr5yU7DRhaCLlpQln45EuYvyh0Ydaoodp+oIqwOHRe2dgNIQYNccB1c+6H2wTCaRJh+umkO0aXERDsoqEzBf27/O0LWzn7393Z9ayR2L7fQn/omv06NCzdXaQ/N2mrwqGZcoGIBvX8GzwgFFISg0fU+4lm0lyZLCtJ4FQcGE7ex7YzCEdwd4PB5ybKSP6sb7k/lsLyhn8A/WOZu/0xJ6BqqASVddj0q8v9LuZNhjbxR87ZVS/4v60COOSTFlY5HCfQjWswHaBT/n8x/4dgAYtou25j/O8/qkQokuwCzAgMBAAE="
  }
}
