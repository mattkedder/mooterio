package com.tuntun.crashinfo

import android.content.Context
import java.io.File

/** The last uncaught error, written to the app's own storage. Works on every Android version. */
internal object CrashLog {
  private const val MAX_CHARS = 6000
  private var installed = false

  fun file(context: Context) = File(context.filesDir, "last-crash.txt")

  @Synchronized
  fun install(context: Context) {
    if (installed) return
    installed = true
    val file = file(context.applicationContext)
    val previous = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { thread, error ->
      try {
        file.writeText("${System.currentTimeMillis()}\n" + error.stackTraceToString().take(MAX_CHARS))
      } catch (_: Throwable) {
        // Never get in the way of the normal crash handling.
      }
      previous?.uncaughtException(thread, error)
    }
  }
}
