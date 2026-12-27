package com.tuntun.crashinfo

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.os.Build
import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** What Android and the app itself know about why Mooterio closed earlier. Reads only, sends nothing. */
class CrashInfoModule : Module() {
  private val context: Context?
    get() = appContext.reactContext

  override fun definition() = ModuleDefinition {
    Name("CrashInfo")

    /** Recent exits of the main process, newest first. Empty before Android 11. */
    Function("exits") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) emptyList() else exits().map {
        mapOf(
          "at" to it.timestamp.toDouble(),
          "reason" to it.reason,
          "status" to it.status,
          "description" to it.description
        )
      }
    }

    /** Android's own crash record (tombstone, Android 12+) of the exit at this time, as base64. */
    Function("nativeTrace") { at: Double ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
        null
      } else {
        exits()
          .firstOrNull { it.timestamp == at.toLong() && it.reason == ApplicationExitInfo.REASON_CRASH_NATIVE }
          ?.let { exit ->
            runCatching {
              exit.traceInputStream?.use { input ->
                val buffer = ByteArray(MAX_TRACE_BYTES)
                var size = 0
                while (size < buffer.size) {
                  val n = input.read(buffer, size, buffer.size - size)
                  if (n < 0) break
                  size += n
                }
                Base64.encodeToString(buffer, 0, size, Base64.NO_WRAP)
              }
            }.getOrNull()
          }
      }
    }

    /** The last uncaught error: time in ms on the first line, then the stack trace. */
    Function("lastError") {
      context?.let { c -> runCatching { CrashLog.file(c).takeIf { it.exists() }?.readText() }.getOrNull() }
    }
  }

  @androidx.annotation.RequiresApi(Build.VERSION_CODES.R)
  private fun exits(): List<ApplicationExitInfo> {
    val c = context ?: return emptyList()
    val manager = c.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return emptyList()
    return runCatching {
      manager.getHistoricalProcessExitReasons(c.packageName, 0, 10).filter { it.processName == c.packageName }
    }.getOrDefault(emptyList())
  }

  private companion object {
    const val MAX_TRACE_BYTES = 1_500_000
  }
}
