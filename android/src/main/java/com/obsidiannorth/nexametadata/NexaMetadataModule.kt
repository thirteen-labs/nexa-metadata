package com.obsidiannorth.nexametadata

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.system.Os
import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.jaudiotagger.audio.AudioFileIO
import org.jaudiotagger.tag.FieldKey
import org.jaudiotagger.tag.Tag
import org.jaudiotagger.tag.TagOptionSingleton
import org.jaudiotagger.tag.images.ArtworkFactory
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.security.MessageDigest

/** A file to edit: either the real file or a temp copy of a content:// stream. */
private class EditableFile(val file: File, val temp: Boolean)

private val IMAGE_EXTENSIONS = setOf("jpg", "jpeg", "png", "webp", "heic", "heif", "tif", "tiff", "gif")

private val MIME_EXTENSIONS = mapOf(
  "audio/mpeg" to "mp3", "audio/mp3" to "mp3", "audio/flac" to "flac", "audio/x-flac" to "flac",
  "audio/mp4" to "m4a", "audio/x-m4a" to "m4a", "audio/m4a" to "m4a", "audio/aac" to "aac",
  "audio/ogg" to "ogg", "audio/opus" to "opus", "audio/wav" to "wav", "audio/x-wav" to "wav",
  "audio/aiff" to "aiff", "audio/x-aiff" to "aiff", "audio/ape" to "ape",
  "image/jpeg" to "jpg", "image/png" to "png", "image/webp" to "webp", "image/heic" to "heic",
  "image/heif" to "heif", "image/gif" to "gif", "image/tiff" to "tiff",
  "video/mp4" to "mp4", "video/quicktime" to "mov", "application/pdf" to "pdf",
  "application/epub+zip" to "epub", "application/zip" to "zip"
)

private fun extensionForContent(context: Context, uri: Uri, uriString: String): String {
  val clean = uriString.split("?")[0].split("#")[0]
  val segment = uri.lastPathSegment ?: clean.substringAfterLast('/')
  val fromPath = segment.substringAfterLast('.', "").lowercase()
  if (fromPath.isNotEmpty() && fromPath.length <= 5 && fromPath.all { it.isLetterOrDigit() }) return fromPath
  val mime = try { context.contentResolver.getType(uri) } catch (_: Exception) { null }
  return mime?.lowercase()?.let { MIME_EXTENSIONS[it] } ?: "tmp"
}

private fun resolveEditableFile(context: Context, uriString: String): EditableFile {
  val uri = Uri.parse(uriString)
  val scheme = uri.scheme
  if (scheme == null || scheme == "file") {
    val path = uri.path ?: uriString.removePrefix("file://")
    val file = File(path)
    if (!file.exists()) throw Exception("FILE_NOT_FOUND: File not found: $uriString")
    return EditableFile(file, false)
  }
  if (scheme == "content") {
    val ext = extensionForContent(context, uri, uriString)
    val temp = File.createTempFile("nexa_edit_", ".$ext", context.cacheDir)
    try {
      val input = context.contentResolver.openInputStream(uri)
        ?: throw Exception("FILE_NOT_FOUND: Cannot open $uriString")
      input.use { ins -> temp.outputStream().use { out -> ins.copyTo(out) } }
    } catch (e: Exception) {
      temp.delete()
      throw e
    }
    return EditableFile(temp, true)
  }
  throw Exception("INVALID_URI: Unsupported URI scheme: $scheme")
}

private fun commitEditableFile(context: Context, uriString: String, editable: EditableFile) {
  if (!editable.temp) return
  val uri = Uri.parse(uriString)
  val out = context.contentResolver.openOutputStream(uri, "wt")
    ?: throw Exception("WRITE_FAILED: Cannot open $uriString for writing")
  out.use { o -> editable.file.inputStream().use { it.copyTo(o) } }
}

private val AUDIO_FIELD_KEYS = mapOf(
  "title" to FieldKey.TITLE,
  "artist" to FieldKey.ARTIST,
  "album" to FieldKey.ALBUM,
  "albumArtist" to FieldKey.ALBUM_ARTIST,
  "genre" to FieldKey.GENRE,
  "comment" to FieldKey.COMMENT,
  "composer" to FieldKey.COMPOSER,
  "conductor" to FieldKey.CONDUCTOR,
  "lyricist" to FieldKey.LYRICIST,
  "encoder" to FieldKey.ENCODER,
  "language" to FieldKey.LANGUAGE
)

private val AUDIO_NUMBER_KEYS = mapOf(
  "year" to FieldKey.YEAR,
  "track" to FieldKey.TRACK,
  "trackOf" to FieldKey.TRACK_TOTAL,
  "disc" to FieldKey.DISC_NO,
  "discOf" to FieldKey.DISC_TOTAL
)

private val IDENTIFIER_KEYS = mapOf(
  "isrc" to FieldKey.ISRC,
  "musicbrainzRecordingId" to FieldKey.MUSICBRAINZ_TRACK_ID,
  "musicbrainzReleaseId" to FieldKey.MUSICBRAINZ_RELEASEID,
  "musicbrainzArtistId" to FieldKey.MUSICBRAINZ_ARTISTID
)

private val AUDIO_FIELD_ALIASES = mapOf(
  "title" to "TITLE", "artist" to "ARTIST", "album" to "ALBUM", "albumartist" to "ALBUM_ARTIST",
  "genre" to "GENRE", "comment" to "COMMENT", "composer" to "COMPOSER", "conductor" to "CONDUCTOR",
  "lyricist" to "LYRICIST", "lyrics" to "LYRICS", "year" to "YEAR", "track" to "TRACK",
  "trackof" to "TRACK_TOTAL", "disc" to "DISC_NO", "discof" to "DISC_TOTAL", "encoder" to "ENCODER",
  "language" to "LANGUAGE", "isrc" to "ISRC"
)

private val HANDLED_WRITE_KEYS = setOf("artwork", "lyrics", "loudness", "identifiers") +
  AUDIO_FIELD_KEYS.keys + AUDIO_NUMBER_KEYS.keys

private fun validateWritePatch(metadata: Map<String, Any?>) {
  val unsupported = metadata.keys.filter { key ->
    val value = metadata[key]
    value != null && key !in HANDLED_WRITE_KEYS
  }
  if (unsupported.isNotEmpty()) {
    throw Exception("UNSUPPORTED_FORMAT: Unsupported write fields: ${unsupported.joinToString(", ")}")
  }
  val loudness = metadata["loudness"]
  if (loudness != null && !(loudness is Map<*, *> && loudness.isEmpty())) {
    throw Exception("UNSUPPORTED_FORMAT: loudness writing is not supported")
  }
}

private fun applyWritePatch(tag: Tag, metadata: Map<String, Any?>): Int {
  var patched = 0
  for ((key, field) in AUDIO_FIELD_KEYS) {
    val value = metadata[key] as? String ?: continue
    tag.setField(field, value)
    patched++
  }
  for ((key, field) in AUDIO_NUMBER_KEYS) {
    val value = metadata[key] as? Number ?: continue
    tag.setField(field, value.toString())
    patched++
  }
  val lyrics = metadata["lyrics"]
  val lyricText = when (lyrics) {
    is String -> lyrics
    is Map<*, *> -> lyrics["text"] as? String
    else -> null
  }
  if (lyricText != null) {
    tag.setField(FieldKey.LYRICS, lyricText)
    patched++
  }
  val ids = metadata["identifiers"] as? Map<*, *>
  if (ids != null) {
    for ((key, field) in IDENTIFIER_KEYS) {
      val value = ids[key] as? String ?: continue
      if (value.isNotEmpty()) {
        tag.setField(field, value)
        patched++
      }
    }
  }
  return patched
}

private fun findArtworkSource(context: Context, artwork: Any?): EditableFile? {
  when (artwork) {
    null -> return null
    is List<*> -> return findArtworkSource(context, artwork.firstOrNull())
    is String -> return resolveEditableFile(context, artwork)
    is Map<*, *> -> {
      val uri = artwork["uri"] as? String
      if (uri != null) return resolveEditableFile(context, uri)
      val data = artwork["data"] as? String ?: return null
      val bytes = try { Base64.decode(data, Base64.DEFAULT) } catch (_: Exception) { return null }
      val mime = (artwork["mimeType"] as? String)?.lowercase() ?: "image/jpeg"
      val ext = when (mime) {
        "image/png" -> "png"
        "image/webp" -> "webp"
        "image/gif" -> "gif"
        else -> "jpg"
      }
      val temp = File.createTempFile("nexa_artwork_src_", ".$ext", context.cacheDir)
      temp.writeBytes(bytes)
      return EditableFile(temp, true)
    }
    else -> return null
  }
}

private fun attachArtwork(tag: Tag, artFile: File) {
  // jaudiotagger uses desktop java.awt/javax.imageio artwork unless Android mode is on.
  TagOptionSingleton.getInstance().isAndroid = true
  val bytes = artFile.readBytes()
  if (bytes.isEmpty()) throw Exception("UNSUPPORTED_FORMAT: Artwork file is empty")
  val mime = when (artFile.extension.lowercase()) {
    "png" -> "image/png"
    "webp" -> "image/webp"
    "gif" -> "image/gif"
    else -> "image/jpeg"
  }
  val artwork = ArtworkFactory.getNew()
  artwork.binaryData = bytes
  artwork.mimeType = mime
  tag.deleteArtworkField()
  tag.setField(artwork)
}

private fun audioKeysForFields(fields: List<String>): List<String> {
  val keys = mutableListOf<String>()
  for (raw in fields) {
    when (raw.lowercase()) {
      "artwork" -> keys.add("artwork")
      "gps", "location", "gpslatitude", "gpslongitude", "gpsaltitude" ->
        keys.addAll(listOf("GPSLatitude", "GPSLongitude", "GPSAltitude", "location", "Location"))
      "device", "software", "history", "producer", "creator", "creatortool" -> keys.add("ENCODER")
      "author", "artist", "byline" -> keys.addAll(listOf("ARTIST", "ALBUM_ARTIST", "COMPOSER", "LYRICIST"))
      else -> keys.add(raw)
    }
  }
  return keys
}

private fun removeAudioFields(tag: Tag, fields: List<String>): Int {
  var removed = 0
  for (rawKey in audioKeysForFields(fields)) {
    if (rawKey == "artwork") {
      try {
        if (tag.artworkList.isNotEmpty()) {
          tag.deleteArtworkField()
          removed++
        }
      } catch (_: Exception) {}
      continue
    }
    val trimmed = rawKey.trim()
    if (trimmed.isEmpty()) continue
    val key = AUDIO_FIELD_ALIASES[trimmed.lowercase()] ?: trimmed
    val fieldKey = try { FieldKey.valueOf(key.uppercase()) } catch (_: Exception) { null }
    if (fieldKey != null && try { tag.getFirst(fieldKey).isNotEmpty() } catch (_: Exception) { false }) {
      try {
        tag.deleteField(fieldKey)
        removed++
        continue
      } catch (_: Exception) {}
    }
    val matches = try {
      tag.fields.asSequence().filter { it.id.equals(key, ignoreCase = true) }.toList()
    } catch (_: Exception) { emptyList() }
    for (match in matches) {
      try {
        tag.deleteField(match.id)
        removed++
      } catch (_: Exception) {}
    }
  }
  return removed
}

private val EXIF_GPS_TAGS = listOf(
  androidx.exifinterface.media.ExifInterface.TAG_GPS_LATITUDE,
  androidx.exifinterface.media.ExifInterface.TAG_GPS_LATITUDE_REF,
  androidx.exifinterface.media.ExifInterface.TAG_GPS_LONGITUDE,
  androidx.exifinterface.media.ExifInterface.TAG_GPS_LONGITUDE_REF,
  androidx.exifinterface.media.ExifInterface.TAG_GPS_ALTITUDE,
  androidx.exifinterface.media.ExifInterface.TAG_GPS_ALTITUDE_REF,
  androidx.exifinterface.media.ExifInterface.TAG_GPS_TIMESTAMP,
  androidx.exifinterface.media.ExifInterface.TAG_GPS_DATESTAMP,
  androidx.exifinterface.media.ExifInterface.TAG_GPS_PROCESSING_METHOD,
  androidx.exifinterface.media.ExifInterface.TAG_GPS_SPEED,
  androidx.exifinterface.media.ExifInterface.TAG_GPS_SPEED_REF,
  androidx.exifinterface.media.ExifInterface.TAG_GPS_TRACK,
  androidx.exifinterface.media.ExifInterface.TAG_GPS_TRACK_REF,
  androidx.exifinterface.media.ExifInterface.TAG_GPS_IMG_DIRECTION,
  androidx.exifinterface.media.ExifInterface.TAG_GPS_IMG_DIRECTION_REF
)
private val EXIF_DEVICE_TAGS = listOf(
  androidx.exifinterface.media.ExifInterface.TAG_MAKE,
  androidx.exifinterface.media.ExifInterface.TAG_MODEL,
  androidx.exifinterface.media.ExifInterface.TAG_LENS_MODEL,
  androidx.exifinterface.media.ExifInterface.TAG_SOFTWARE
)
private val EXIF_CAMERA_TAGS = listOf(
  androidx.exifinterface.media.ExifInterface.TAG_MAKE,
  androidx.exifinterface.media.ExifInterface.TAG_MODEL,
  androidx.exifinterface.media.ExifInterface.TAG_LENS_MODEL,
  androidx.exifinterface.media.ExifInterface.TAG_F_NUMBER,
  androidx.exifinterface.media.ExifInterface.TAG_EXPOSURE_TIME,
  androidx.exifinterface.media.ExifInterface.TAG_ISO_SPEED_RATINGS,
  androidx.exifinterface.media.ExifInterface.TAG_FOCAL_LENGTH
)
private val EXIF_AUTHOR_TAGS = listOf(
  androidx.exifinterface.media.ExifInterface.TAG_ARTIST,
  androidx.exifinterface.media.ExifInterface.TAG_COPYRIGHT
)
private val EXIF_SOFTWARE_TAGS = listOf(
  androidx.exifinterface.media.ExifInterface.TAG_SOFTWARE
)

private fun exifTagsForFields(fields: List<String>): List<String> {
  val tags = linkedSetOf<String>()
  for (raw in fields) {
    val key = raw.lowercase().replace("_", "").replace("-", "")
    when (key) {
      "gps", "location", "gpslatitude", "gpslongitude", "gpsaltitude", "gps*" -> tags.addAll(EXIF_GPS_TAGS)
      "device", "hostcomputer" -> tags.addAll(EXIF_DEVICE_TAGS)
      "software", "history", "producer", "creator", "creatortool" -> tags.addAll(EXIF_SOFTWARE_TAGS)
      "author", "artist", "byline", "copyright" -> tags.addAll(EXIF_AUTHOR_TAGS)
      "camera", "make", "model", "lens", "lensmodel", "exposuretime", "fnumber", "isospeedratings", "focallength" ->
        tags.addAll(EXIF_CAMERA_TAGS)
      else -> tags.add(raw)
    }
  }
  return tags.toList()
}

private fun removeImageFields(file: File, fields: List<String>): Int {
  val exif = androidx.exifinterface.media.ExifInterface(file.absolutePath)
  var removed = 0
  for (tag in exifTagsForFields(fields)) {
    if (exif.getAttribute(tag) != null) {
      exif.setAttribute(tag, null)
      removed++
    }
  }
  if (removed > 0) exif.saveAttributes()
  return removed
}

/** Edit a copy of the file, validate it, then replace the original with a rollback copy on failure. */
private fun replaceAudioFile(file: File, atomic: Boolean = true, apply: (Tag) -> Int): Int {
  val suffix = file.extension.ifEmpty { "tmp" }
  val tempFile = File.createTempFile("nexa_write_", ".$suffix", file.parentFile)
  val rollbackFile = File.createTempFile("nexa_rollback_", ".tmp", file.parentFile)
  try {
    file.copyTo(rollbackFile, overwrite = true)
    file.copyTo(tempFile, overwrite = true)
    val audioFile = try {
      AudioFileIO.read(tempFile)
    } catch (e: Exception) {
      throw Exception("UNSUPPORTED_FORMAT: Tag writing is not supported for .$suffix files")
    }
    val patched = apply(audioFile.tagOrCreateAndSetDefault)
    if (patched == 0) throw Exception("UNSUPPORTED_FORMAT: No writable fields in patch")
    audioFile.commit()
    // Validate the edited temp file can be read back before replacing the original.
    AudioFileIO.read(tempFile)
    if (atomic) {
      try {
        Os.rename(tempFile.absolutePath, file.absolutePath)
      } catch (_: Exception) {
        tempFile.copyTo(file, overwrite = true)
      }
    } else {
      tempFile.copyTo(file, overwrite = true)
    }
    return patched
  } catch (e: Exception) {
    try {
      if (rollbackFile.exists()) rollbackFile.copyTo(file, overwrite = true)
    } catch (_: Exception) {}
    val msg = e.message ?: "write failed"
    if (msg.startsWith("UNSUPPORTED_FORMAT")) throw e
    throw Exception("WRITE_FAILED: $msg")
  } finally {
    tempFile.delete()
    rollbackFile.delete()
  }
}

/** Remove mapped tags from an image (EXIF) or an audio file (jaudiotagger). */
private fun removeFieldsFromFile(file: File, fields: List<String>): Int {
  val ext = file.extension.lowercase()
  if (ext in IMAGE_EXTENSIONS) return removeImageFields(file, fields)
  val audioFile = try {
    AudioFileIO.read(file)
  } catch (e: Exception) {
    throw Exception("UNSUPPORTED_FORMAT: Tag editing is not supported for .$ext files")
  }
  val tag = audioFile.tag ?: return 0
  val removed = removeAudioFields(tag, fields)
  if (removed > 0) audioFile.commit()
  return removed
}

private fun readArtwork(ctx: Context, uri: String, options: Map<String, Any?>?): List<Map<String, Any?>> {
  // Only artwork is needed here: skip the raw tag dump.
  val readOptions = (options ?: emptyMap()).toMutableMap().apply {
    put("includeRaw", false)
    put("includeArtwork", true)
  }
  val result = NexaMetadataParser.read(ctx, uri, readOptions)
  @Suppress("UNCHECKED_CAST")
  return (result["artwork"] as? List<Map<String, Any?>>) ?: emptyList()
}

class NexaMetadataModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("NexaMetadata")

    OnCreate {
      // jaudiotagger must use its Android artwork path, not desktop java.awt / javax.imageio.
      TagOptionSingleton.getInstance().isAndroid = true
    }

    AsyncFunction("detect") { uri: String ->
      val ctx = appContext.reactContext ?: throw Exception("ReactContext unavailable")
      val d = NexaMetadataDetector.detect(ctx, uri)
      mapOf("type" to d.type, "format" to d.format, "mimeType" to d.mimeType, "confidence" to d.confidence, "method" to d.method, "extension" to d.extension)
    }

    AsyncFunction("read") { uri: String, options: Map<String, Any?>? ->
      val ctx = appContext.reactContext ?: throw Exception("ReactContext unavailable")
      NexaMetadataParser.read(ctx, uri, options)
    }

    AsyncFunction("write") { uri: String, metadata: Map<String, Any?>, config: Map<String, Any?>? ->
      val ctx = appContext.reactContext ?: throw Exception("ReactContext unavailable")
      validateWritePatch(metadata)
      val editable = resolveEditableFile(ctx, uri)
      var artTemp: File? = null
      try {
        val artworkValue = metadata["artwork"]
        val hasArtwork = artworkValue != null && !(artworkValue is List<*> && artworkValue.isEmpty())
        val artSource = findArtworkSource(ctx, artworkValue)
        if (hasArtwork && artSource == null) {
          throw Exception("UNSUPPORTED_FORMAT: artwork must be a file URI, data object, or list")
        }
        if (artSource?.temp == true) artTemp = artSource.file
        val file = editable.file
        val preserveTs = config?.get("preserveTimestamp") as? Boolean ?: false
        val atomic = config?.get("atomic") as? Boolean ?: true
        val doBackup = config?.get("backup") as? Boolean ?: false
        val originalTs = if (preserveTs) file.lastModified() else null
        replaceAudioFile(file, atomic) { tag ->
          var patched = applyWritePatch(tag, metadata)
          if (artSource != null) {
            attachArtwork(tag, artSource.file)
            patched++
          }
          patched
        }
        if (originalTs != null) file.setLastModified(originalTs)
        if (doBackup && !editable.temp) file.copyTo(File(file.parentFile, "${file.name}.bak"), overwrite = true)
        commitEditableFile(ctx, uri, editable)
      } finally {
        if (editable.temp) editable.file.delete()
        artTemp?.delete()
      }
    }

    AsyncFunction("remove") { uri: String, fields: List<String> ->
      val ctx = appContext.reactContext ?: throw Exception("ReactContext unavailable")
      val editable = resolveEditableFile(ctx, uri)
      try {
        val removed = removeFieldsFromFile(editable.file, fields)
        if (removed == 0) throw Exception("UNSUPPORTED_FORMAT: No removable fields matched")
        commitEditableFile(ctx, uri, editable)
      } finally {
        if (editable.temp) editable.file.delete()
      }
    }

    AsyncFunction("sanitize") { uri: String, options: Map<String, Any?>? ->
      val ctx = appContext.reactContext ?: throw Exception("ReactContext unavailable")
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
      if (fields.isEmpty()) throw Exception("INVALID_METADATA: No sanitize fields requested")
      val editable = resolveEditableFile(ctx, uri)
      try {
        val removed = removeFieldsFromFile(editable.file, fields)
        if (removed == 0) throw Exception("UNSUPPORTED_FORMAT: No sanitizable fields matched")
        commitEditableFile(ctx, uri, editable)
      } finally {
        if (editable.temp) editable.file.delete()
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
      readArtwork(ctx, uri, options)
    }

    AsyncFunction("extractArtwork") { uri: String, options: Map<String, Any?>? ->
      val ctx = appContext.reactContext ?: throw Exception("ReactContext unavailable")
      val arts = readArtwork(ctx, uri, options)
      val first = arts.firstOrNull() ?: throw Exception("No artwork found")
      val srcUri = first["uri"] as? String ?: throw Exception("Artwork has no uri")
      val maxSize = (options?.get("maxSize") as? Number)?.toInt()
      if (maxSize != null && srcUri.startsWith("file://")) {
        val srcFile = File(Uri.parse(srcUri).path ?: srcUri.removePrefix("file://"))
        val bmp = BitmapFactory.decodeFile(srcFile.absolutePath) ?: return@AsyncFunction srcUri
        if (bmp.width > maxSize || bmp.height > maxSize) {
          val ratio = minOf(maxSize.toFloat() / bmp.width, maxSize.toFloat() / bmp.height)
          val scaled = Bitmap.createScaledBitmap(bmp, (bmp.width * ratio).toInt(), (bmp.height * ratio).toInt(), true)
          val dir = NexaMetadataParser.artworkCacheDir(ctx)
          val outFile = File(dir, "resized_${System.currentTimeMillis()}.jpg")
          FileOutputStream(outFile).use { out -> scaled.compress(Bitmap.CompressFormat.JPEG, 90, out) }
          NexaMetadataParser.pruneArtworkCache(dir, outFile)
          return@AsyncFunction "file://${outFile.absolutePath}"
        }
      }
      srcUri
    }

    AsyncFunction("saveArtwork") { uri: String, outUri: String, options: Map<String, Any?>? ->
      val ctx = appContext.reactContext ?: throw Exception("ReactContext unavailable")
      val first = readArtwork(ctx, uri, options).firstOrNull() ?: throw Exception("NoArtwork: No artwork found for $uri")
      val srcUri = first["uri"] as? String ?: throw Exception("NoArtwork: Artwork has no uri")
      val outParsed = Uri.parse(outUri)
      val dest = if (outParsed.scheme == "file" || outParsed.scheme == null) {
        File(outParsed.path ?: outUri.removePrefix("file://"))
      } else {
        throw Exception("INVALID_URI: saveArtwork needs a file:// outUri")
      }
      val source = resolveEditableFile(ctx, srcUri)
      try {
        if (dest.canonicalPath == source.file.canonicalPath) {
          return@AsyncFunction if (outUri.startsWith("file://")) outUri else "file://${dest.absolutePath}"
        }
        dest.parentFile?.mkdirs()
        source.file.copyTo(dest, overwrite = true)
      } finally {
        if (source.temp) source.file.delete()
      }
      if (outUri.startsWith("file://")) outUri else "file://${dest.absolutePath}"
    }

    AsyncFunction("writeArtwork") { uri: String, artworkUri: String ->
      val ctx = appContext.reactContext ?: throw Exception("ReactContext unavailable")
      val editable = resolveEditableFile(ctx, uri)
      var artTemp: File? = null
      try {
        val artSource = resolveEditableFile(ctx, artworkUri)
        if (artSource.temp) artTemp = artSource.file
        replaceAudioFile(editable.file) { tag ->
          attachArtwork(tag, artSource.file)
          1
        }
        commitEditableFile(ctx, uri, editable)
      } finally {
        if (editable.temp) editable.file.delete()
        artTemp?.delete()
      }
    }
  }
}
