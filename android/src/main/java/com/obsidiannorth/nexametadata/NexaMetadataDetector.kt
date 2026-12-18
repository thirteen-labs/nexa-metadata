package com.obsidiannorth.nexametadata

import android.content.Context
import android.net.Uri
import android.provider.MediaStore
import java.io.File
import java.io.InputStream

data class DetectionResult(
  val type: String,
  val format: String,
  val mimeType: String,
  val confidence: Double,
  val method: String,
  val extension: String
)

object NexaMetadataDetector {

  private val extensionMap = mapOf(
    "mp3" to Triple("audio", "mp3", "audio/mpeg"),
    "flac" to Triple("audio", "flac", "audio/flac"),
    "m4a" to Triple("audio", "m4a", "audio/mp4"),
    "mp4" to Triple("video", "mp4", "video/mp4"),
    "m4v" to Triple("video", "m4v", "video/mp4"),
    "ogg" to Triple("audio", "ogg", "audio/ogg"),
    "opus" to Triple("audio", "opus", "audio/opus"),
    "wav" to Triple("audio", "wav", "audio/wav"),
    "mkv" to Triple("video", "mkv", "video/x-matroska"),
    "avi" to Triple("video", "avi", "video/x-msvideo"),
    "mov" to Triple("video", "mov", "video/quicktime"),
    "webm" to Triple("video", "webm", "video/webm"),
    "jpg" to Triple("image", "jpeg", "image/jpeg"),
    "jpeg" to Triple("image", "jpeg", "image/jpeg"),
    "png" to Triple("image", "png", "image/png"),
    "webp" to Triple("image", "webp", "image/webp"),
    "heic" to Triple("image", "heic", "image/heic"),
    "gif" to Triple("image", "gif", "image/gif"),
    "pdf" to Triple("document", "pdf", "application/pdf"),
    "epub" to Triple("document", "epub", "application/epub+zip")
  )

  fun detect(context: Context, uriString: String): DetectionResult {
    val uri = Uri.parse(uriString)
    val ext = getExtension(uriString).lowercase()
    val extFallback = extensionMap[ext]

    // Try magic bytes via InputStream
    try {
      context.contentResolver.openInputStream(uri)?.use { input ->
        val header = readHeader(input, 32)
        val magic = detectByMagic(header, ext)
        if (magic != null) return magic
      }
    } catch (_: Exception) {}

    // Try file path fallback; decode percent escapes such as %20.
    try {
      val file = resolveLocalFile(uriString)
      if (file != null && file.exists()) {
        file.inputStream().use { input ->
          val header = readHeader(input, 32)
          val magic = detectByMagic(header, ext)
          if (magic != null) return magic
        }
      }
    } catch (_: Exception) {}

    // Fallback to extension
    if (extFallback != null) {
      return DetectionResult(extFallback.first, extFallback.second, extFallback.third, 0.6, "extension", ext)
    }

    // Try ContentResolver MIME
    try {
      val mime = context.contentResolver.getType(uri)
      if (mime != null) {
        val type = when {
          mime.startsWith("audio/") -> "audio"
          mime.startsWith("video/") -> "video"
          mime.startsWith("image/") -> "image"
          mime == "application/pdf" || mime.contains("epub") -> "document"
          else -> "unknown"
        }
        return DetectionResult(type, ext.ifEmpty { "unknown" }, mime, 0.5, "mime", ext)
      }
    } catch (_: Exception) {}

    return DetectionResult("unknown", "unknown", "application/octet-stream", 0.0, "unknown", ext)
  }

  private fun readHeader(input: InputStream, length: Int): ByteArray {
    val header = ByteArray(length)
    var offset = 0
    while (offset < length) {
      val read = input.read(header, offset, length - offset)
      if (read == -1) break
      offset += read
    }
    return header
  }

  private fun detectByMagic(header: ByteArray, ext: String): DetectionResult? {
    // ID3v2
    if (header[0] == 0x49.toByte() && header[1] == 0x44.toByte() && header[2] == 0x33.toByte()) {
      return DetectionResult("audio", "mp3", "audio/mpeg", 1.0, "magic", ext)
    }
    // fLaC
    if (header[0] == 0x66.toByte() && header[1] == 0x4c.toByte() && header[2] == 0x61.toByte() && header[3] == 0x43.toByte()) {
      return DetectionResult("audio", "flac", "audio/flac", 1.0, "magic", ext)
    }
    // OggS
    if (header[0] == 0x4f.toByte() && header[1] == 0x67.toByte() && header[2] == 0x67.toByte() && header[3] == 0x53.toByte()) {
      return DetectionResult("audio", "ogg", "audio/ogg", 1.0, "magic", ext)
    }
    // Raw MP3 frame sync (no ID3 header)
    if (header[0] == 0xFF.toByte() && (header[1] == 0xFB.toByte() || header[1] == 0xF3.toByte() || header[1] == 0xF2.toByte())) {
      return DetectionResult("audio", "mp3", "audio/mpeg", 0.9, "magic", ext)
    }
    // RIFF container — WAV / AVI / WEBP
    if (header.size >= 12 && header[0] == 0x52.toByte() && header[1] == 0x49.toByte() && header[2] == 0x46.toByte() && header[3] == 0x46.toByte()) {
      val form = String(header, 8, 4, Charsets.US_ASCII)
      return when (form) {
        "WAVE" -> DetectionResult("audio", "wav", "audio/wav", 1.0, "magic", ext)
        "AVI " -> DetectionResult("video", "avi", "video/x-msvideo", 1.0, "magic", ext)
        "WEBP" -> DetectionResult("image", "webp", "image/webp", 1.0, "magic", ext)
        else -> DetectionResult("unknown", "riff", "application/octet-stream", 0.6, "magic", ext)
      }
    }
    // GIF / ZIP-based documents
    if (header[0] == 0x47.toByte() && header[1] == 0x49.toByte() && header[2] == 0x46.toByte() && header[3] == 0x38.toByte()) {
      return DetectionResult("image", "gif", "image/gif", 1.0, "magic", ext)
    }
    if (header[0] == 0x50.toByte() && header[1] == 0x4B.toByte() && header[2] == 0x03.toByte() && header[3] == 0x04.toByte()) {
      // ZIP magic alone is not EPUB: zip, docx, cbz and apk share it. Trust only .epub here.
      if (ext == "epub") {
        return DetectionResult("document", "epub", "application/epub+zip", 0.9, "magic", ext)
      }
      return null
    }
    // ftyp
    if (header.size >= 12 && header[4] == 0x66.toByte() && header[5] == 0x74.toByte() && header[6] == 0x79.toByte() && header[7] == 0x70.toByte()) {
      val brand = String(header, 8, 4, Charsets.US_ASCII)
      when (brand) {
        "heic", "heix", "hevc", "hevx" -> return DetectionResult("image", "heic", "image/heic", 1.0, "magic", ext)
        "mif1", "msf1" -> return DetectionResult("image", "heif", "image/heif", 1.0, "magic", ext)
        "avif", "avis" -> return DetectionResult("image", "avif", "image/avif", 1.0, "magic", ext)
        "qt  " -> return DetectionResult("video", "mov", "video/quicktime", 1.0, "magic", ext)
      }
      val audioBrand = brand == "M4A " || brand == "M4B " || brand == "mp4a"
      val isAudio = audioBrand || ext == "m4a" || ext == "m4b" || ext == "aac"
      return DetectionResult(
        if (isAudio) "audio" else "video",
        if (isAudio) "m4a" else "mp4",
        if (isAudio) "audio/mp4" else "video/mp4",
        if (audioBrand) 1.0 else 0.7,
        if (audioBrand) "magic" else "extension",
        ext
      )
    }
    // EBML (mkv/webm)
    if (header[0] == 0x1a.toByte() && header[1] == 0x45.toByte() && header[2] == 0xDF.toByte() && header[3] == 0xA3.toByte()) {
      return DetectionResult("video", "mkv", "video/x-matroska", 1.0, "magic", ext)
    }
    // JPEG
    if (header[0] == 0xFF.toByte() && header[1] == 0xD8.toByte() && header[2] == 0xFF.toByte()) {
      return DetectionResult("image", "jpeg", "image/jpeg", 1.0, "magic", ext)
    }
    // PNG
    if (header[0] == 0x89.toByte() && header[1] == 0x50.toByte() && header[2] == 0x4E.toByte() && header[3] == 0x47.toByte()) {
      return DetectionResult("image", "png", "image/png", 1.0, "magic", ext)
    }
    // PDF
    if (header[0] == 0x25.toByte() && header[1] == 0x50.toByte() && header[2] == 0x44.toByte() && header[3] == 0x46.toByte()) {
      return DetectionResult("document", "pdf", "application/pdf", 1.0, "magic", ext)
    }
    return null
  }

  private fun resolveLocalFile(uriString: String): File? {
    val uri = Uri.parse(uriString)
    if (uri.scheme != null && uri.scheme != "file") return null
    val path = uri.path ?: return null
    return if (path.startsWith("/")) File(path) else File(uriString.removePrefix("file://"))
  }

  private fun getExtension(uri: String): String {
    val clean = uri.split("?")[0].split("#")[0]
    val seg = clean.split("/").lastOrNull() ?: return ""
    val dot = seg.lastIndexOf(".")
    return if (dot == -1) "" else seg.substring(dot + 1)
  }
}
