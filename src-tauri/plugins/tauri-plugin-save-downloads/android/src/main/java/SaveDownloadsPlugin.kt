package app.electroassist.savedownloads

import android.app.Activity
import android.content.ContentResolver
import android.content.ContentValues
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.provider.OpenableColumns
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File

@InvokeArg
class SaveArgs {
    lateinit var path: String
    lateinit var filename: String
    var mime: String? = null
}

@TauriPlugin
class SaveDownloadsPlugin(private val activity: Activity) : Plugin(activity) {
    private fun displayName(resolver: ContentResolver, uri: Uri): String? {
        var cursor: android.database.Cursor? = null
        try {
            cursor = resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
            if (cursor != null && cursor.moveToFirst()) {
                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0) return cursor.getString(idx)
            }
        } catch (_: Exception) {
        } finally {
            cursor?.close()
        }
        return null
    }

    private fun uniqueFile(dir: File, filename: String): File {
        var candidate = File(dir, filename)
        if (!candidate.exists()) return candidate
        val dot = filename.lastIndexOf('.')
        val stem = if (dot > 0) filename.substring(0, dot) else filename
        val ext = if (dot > 0) filename.substring(dot) else ""
        var i = 2
        while (i < 1000) {
            candidate = File(dir, "$stem ($i)$ext")
            if (!candidate.exists()) return candidate
            i++
        }
        return File(dir, "$stem-${System.currentTimeMillis()}$ext")
    }

    @Command
    fun saveToDownloads(invoke: Invoke) {
        try {
            val args = invoke.parseArgs(SaveArgs::class.java)
            val source = File(args.path)
            if (!source.exists()) throw Exception("Временный файл не найден")
            val mime = if (args.mime.isNullOrBlank()) "application/octet-stream" else args.mime!!
            val result = JSObject()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val resolver = activity.contentResolver
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, args.filename)
                    put(MediaStore.Downloads.MIME_TYPE, mime)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: throw Exception("Не удалось создать файл в «Загрузках»")
                try {
                    val out = resolver.openOutputStream(uri)
                        ?: throw Exception("Не удалось открыть файл в «Загрузках»")
                    out.use { stream ->
                        source.inputStream().use { input -> input.copyTo(stream) }
                    }
                    values.clear()
                    values.put(MediaStore.Downloads.IS_PENDING, 0)
                    resolver.update(uri, values, null, null)
                } catch (e: Exception) {
                    try { resolver.delete(uri, null, null) } catch (_: Exception) {}
                    throw e
                }
                val name = displayName(resolver, uri) ?: args.filename
                result.put("location", "Загрузки/$name")
                result.put("path", "/storage/emulated/0/Download/$name")
            } else {
                val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                if (!dir.exists()) dir.mkdirs()
                val dest = uniqueFile(dir, args.filename)
                source.copyTo(dest, overwrite = false)
                result.put("location", "Загрузки/${dest.name}")
                result.put("path", dest.absolutePath)
            }
            invoke.resolve(result)
        } catch (e: Exception) {
            invoke.reject(e.message ?: "Не удалось сохранить файл в «Загрузки»")
        }
    }
}
