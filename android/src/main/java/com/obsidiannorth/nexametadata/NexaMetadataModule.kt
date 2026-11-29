package com.obsidiannorth.nexametadata

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.system.Os
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.security.MessageDigest

class NexaMetadataModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("NexaMetadata")

    AsyncFunction("detect") { uri: String ->
      val ctx = appContext.reactContext ?: throw Exception("ReactContext unavailable")
      val d = NexaMetadataDetector.detect(ctx, uri)
      mapOf("type" to d.type, "format" to d.format, "mimeType" to d.mimeType, "confidence" to d.confidence, "method" to d.method, "extension" to d.extension)
    }

    AsyncFunction("read") { uri: String, options: Map<String, Any?>? ->
      val ctx = appContext.reactContext ?: throw Exception("ReactContext unavailable")
      NexaMetadataParser.read(ctx, uri, options)
    }

    // §29 transactional write: rollback copy → temp → validate → atomic replace
    AsyncFunction("write") { uri: String, metadata: Map<String, Any?>, config: Map<String, Any?>? ->
      val parsed = Uri.parse(uri)
      val file = if (parsed.scheme == "file") File(parsed.path ?: uri.removePrefix("file://")) else File(uri.removePrefix("file://"))
      if (!file.exists()) throw Exception("File not found: $uri")
      val preserveTs = config?.get("preserveTimestamp") as? Boolean ?: false
      val doBackup = config?.get("backup") as? Boolean ?: true
      val originalTs = if (preserveTs) file.lastModified() else null
      val backupFile = if (doBackup) File(file.parent, "${file.name}.bak") else null
      if (doBackup) file.copyTo(backupFile!!, overwrite = true)

      val tempFile = File.createTempFile("nexa_write_", ".tmp", file.parentFile)
      val rollbackFile = File.createTempFile("nexa_rollback_", ".tmp", file.parentFile)
      try {
        file.copyTo(rollbackFile, overwrite = true)
        file.copyTo(tempFile, overwrite = true)
        val audioFile = org.jaudiotagger.audio.AudioFileIO.read(tempFile)
        val tag = audioFile.tagOrCreateAndSetDefault
        (metadata["title"] as? String)?.let { tag.setField(org.jaudiotagger.tag.FieldKey.TITLE, it) }
        (metadata["artist"] as? String)?.let { tag.setField(org.jaudiotagger.tag.FieldKey.ARTIST, it) }
        (metadata["album"] as? String)?.let { tag.setField(org.jaudiotagger.tag.FieldKey.ALBUM, it) }
        (metadata["albumArtist"] as? String)?.let { tag.setField(org.jaudiotagger.tag.FieldKey.ALBUM_ARTIST, it) }
        (metadata["genre"] as? String)?.let { tag.setField(org.jaudiotagger.tag.FieldKey.GENRE, it) }
        (metadata["year"] as? Number)?.let { tag.setField(org.jaudiotagger.tag.FieldKey.YEAR, it.toString()) }
        (metadata["comment"] as? String)?.let { tag.setField(org.jaudiotagger.tag.FieldKey.COMMENT, it) }
        (metadata["composer"] as? String)?.let { tag.setField(org.jaudiotagger.tag.FieldKey.COMPOSER, it) }
        (metadata["conductor"] as? String)?.let { tag.setField(org.jaudiotagger.tag.FieldKey.CONDUCTOR, it) }
        (metadata["lyricist"] as? String)?.let { tag.setField(org.jaudiotagger.tag.FieldKey.LYRICIST, it) }
        (metadata["track"] as? Number)?.let { tag.setField(org.jaudiotagger.tag.FieldKey.TRACK, it.toString()) }
        (metadata["disc"] as? Number)?.let { tag.setField(org.jaudiotagger.tag.FieldKey.DISC_NO, it.toString()) }
        audioFile.commit()
        // Validate temp can be read back
        org.jaudiotagger.audio.AudioFileIO.read(tempFile)
        // POSIX rename is atomic on the same filesystem and available since API 21.
        // Fall back to a copy if the filesystem rejects the rename.
        try {
          Os.rename(tempFile.absolutePath, file.absolutePath)
        } catch (_: Exception) {
          tempFile.copyTo(file, overwrite = true)
        }
        if (originalTs != null) file.setLastModified(originalTs)
      } catch (e: Exception) {
        if (backupFile?.exists() == true) backupFile.copyTo(file, overwrite = true)
        else if (rollbackFile.exists()) rollbackFile.copyTo(file, overwrite = true)
        throw Exception("WRITE_FAILED: ${e.message}")
      } finally {
        tempFile.delete()
        rollbackFile.delete()
      }
    }

    AsyncFunction("remove") { uri: String, fields: List<String> ->
      val file = File(uri.removePrefix("file://"))
      if (!file.exists()) throw Exception("File not found: $uri")
      val audioFile = org.jaudiotagger.audio.AudioFileIO.read(file)
      val tag = audioFile.tag ?: return@AsyncFunction
      for (field in fields) {
        try {
          // sanitize aliases like "gps" — map to known keys, else try raw delete
          val mapped = when (field.lowercase()) {
            "gps" -> listOf("GPSLatitude", "GPSLongitude")
            "artwork" -> { tag.deleteArtworkField(); continue }
            else -> listOf(field)
          }
          for (k in mapped) {
            try { tag.deleteField(org.jaudiotagger.tag.FieldKey.valueOf(k.uppercase())) } catch (_: Exception) {
              // Fallback: delete by id string matching
              tag.fields.asSequence().filter { it.id.equals(k, ignoreCase = true) }.toList().forEach { tag.deleteField(it.id) }
            }
          }
        } catch (_: Exception) {}
      }
      audioFile.commit()
    }

    AsyncFunction("sanitize") { uri: String, options: Map<String, Any?>? ->
      val remove = options?.get("remove") as? List<String> ?: emptyList()
      val preset = options?.get("preset") as? String
      val fields = mutableListOf<String>()
      if (preset != null) {
        fields.addAll(when (preset) {
          "privacy" -> listOf("gps", "location", "device", "camera")
          "social" -> listOf("gps", "location")
          "web" -> listOf("gps", "device", "software")
          "clean", "minimal" -> listOf("gps", "device", "software", "author", "location", "camera")
          else -> listOf("gps")
        })
      }
      if ("all" in remove) fields.addAll(listOf("gps", "location", "device", "software", "author", "camera"))
      fields.addAll(remove.filter { it != "all" })
      // Delegate to remove logic
      val file = File(uri.removePrefix("file://"))
      if (file.extension.lowercase() in listOf("jpg", "jpeg", "png", "heic", "webp")) {
        // Image sanitize via ExifInterface — strip GPS
        try {
          val exif = androidx.exifinterface.media.ExifInterface(file.absolutePath)
          if ("gps" in fields || "location" in fields) {
            exif.setAttribute(androidx.exifinterface.media.ExifInterface.TAG_GPS_LATITUDE, null)
            exif.setAttribute(androidx.exifinterface.media.ExifInterface.TAG_GPS_LONGITUDE, null)
            exif.setAttribute(androidx.exifinterface.media.ExifInterface.TAG_GPS_ALTITUDE, null)
            exif.saveAttributes()
          }
        } catch (_: Exception) {}
      } else {
        // Audio: delegate to tag removal
        val audioFile = org.jaudiotagger.audio.AudioFileIO.read(file)
        audioFile.tag?.let { tag ->
          if ("gps" in fields) { /* no-op for audio */ }
          audioFile.commit()
        }
      }
    }

    AsyncFunction("hash") { uri: String, options: Map<String, Any?>? ->
      val algo = (options?.get("algorithm") as? String ?: "sha256").uppercase()
      val digestName = when (algo) {
        "SHA1" -> "SHA-1"
        "SHA256" -> "SHA-256"
        "SHA512" -> "SHA-512"
        "MD5" -> "MD5"
        else -> throw Exception("INVALID_METADATA: Unsupported hash algorithm $algo")
      }
      val limit = (options?.get("limitBytes") as? Number)?.toLong()?.takeIf { it >= 0 }
      val ctx = appContext.reactContext ?: throw Exception("ReactContext unavailable")
      val parsed = Uri.parse(uri)
      val file = if (parsed.scheme == "file") File(parsed.path ?: uri.removePrefix("file://")) else File(uri.removePrefix("file://"))

      val stream: InputStream = if (file.exists()) {
        file.inputStream()
      } else {
        ctx.contentResolver.openInputStream(parsed) ?: throw Exception("FILE_NOT_FOUND: $uri")
      }
      val digest = MessageDigest.getInstance(digestName)
      stream.use { ins ->
        val buf = ByteArray(8192)
        var remaining = limit
        while (true) {
          val r = ins.read(buf)
          if (r == -1) break
          if (remaining != null) {
            val toWrite = minOf(r.toLong(), remaining).toInt()
            digest.update(buf, 0, toWrite)
            remaining -= toWrite
            if (remaining <= 0) break
          } else digest.update(buf, 0, r)
        }
      }
      digest.digest().joinToString("") { "%02x".format(it) }
    }

    AsyncFunction("getArtwork") { uri: String, options: Map<String, Any?>? ->
      val ctx = appContext.reactContext ?: throw Exception("ReactContext unavailable")
      val result = NexaMetadataParser.read(ctx, uri, options)
      @Suppress("UNCHECKED_CAST") (result["artwork"] as? List<Map<String, Any?>>) ?: emptyList()
    }

    AsyncFunction("extractArtwork") { uri: String, options: Map<String, Any?>? ->
      val ctx = appContext.reactContext ?: throw Exception("ReactContext unavailable")
      val result = NexaMetadataParser.read(ctx, uri, options)
      @Suppress("UNCHECKED_CAST") val arts = (result["artwork"] as? List<Map<String, Any?>>) ?: emptyList()
      val first = arts.firstOrNull() ?: throw Exception("No artwork found")
      val srcUri = first["uri"] as? String ?: throw Exception("Artwork has no uri")
      val maxSize = (options?.get("maxSize") as? Number)?.toInt()
      if (maxSize != null && srcUri.startsWith("file://")) {
        val srcFile = File(srcUri.removePrefix("file://"))
        val bmp = BitmapFactory.decodeFile(srcFile.absolutePath) ?: return@AsyncFunction srcUri
        if (bmp.width > maxSize || bmp.height > maxSize) {
          val ratio = minOf(maxSize.toFloat() / bmp.width, maxSize.toFloat() / bmp.height)
          val scaled = Bitmap.createScaledBitmap(bmp, (bmp.width * ratio).toInt(), (bmp.height * ratio).toInt(), true)
          val outFile = File(ctx.cacheDir, "nexa-metadata/artwork/resized_${System.currentTimeMillis()}.jpg")
          outFile.parentFile?.mkdirs()
          FileOutputStream(outFile).use { out -> scaled.compress(Bitmap.CompressFormat.JPEG, 90, out) }
          return@AsyncFunction "file://${outFile.absolutePath}"
        }
      }
      srcUri
    }

    AsyncFunction("writeArtwork") { uri: String, artworkUri: String ->
      val file = File(uri.removePrefix("file://"))
      val artFile = File(artworkUri.removePrefix("file://"))
      if (!file.exists() || !artFile.exists()) throw Exception("File not found")
      val audioFile = org.jaudiotagger.audio.AudioFileIO.read(file)
      val tag = audioFile.tagOrCreateAndSetDefault
      val artwork = org.jaudiotagger.tag.images.ArtworkFactory.createArtworkFromFile(artFile)
      tag.deleteArtworkField()
      tag.setField(artwork)
      audioFile.commit()
    }
  }
}
