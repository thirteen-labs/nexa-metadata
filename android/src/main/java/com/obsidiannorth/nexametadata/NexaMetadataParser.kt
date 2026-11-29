package com.obsidiannorth.nexametadata

import android.content.Context
import android.graphics.BitmapFactory
import android.graphics.pdf.PdfRenderer
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.MediaStore
import androidx.exifinterface.media.ExifInterface
import org.jaudiotagger.audio.AudioFileIO
import org.jaudiotagger.tag.FieldKey
import org.jaudiotagger.tag.Tag
import java.io.File

/**
 * Central parser — delegates to platform APIs + jaudiotagger.
 * Implements §3-§43 intelligence layer enrichment.
 */
object NexaMetadataParser {

  fun read(context: Context, uriString: String, options: Map<String, Any?>?): Map<String, Any?> {
    val mode = options?.get("mode") as? String ?: "complete"
    val includeRaw = options?.get("includeRaw") as? Boolean ?: true
    val detection = NexaMetadataDetector.detect(context, uriString)
    val result = when (detection.type) {
      "audio" -> readAudio(context, uriString, detection, options)
      "video" -> readVideo(context, uriString, detection, options)
      "image" -> readImage(context, uriString, detection)
      "document" -> readDocument(context, uriString, detection)
      else -> readUnknown(uriString, detection)
    }
    // §35 fast mode stripping is done in JS, but respect includeRaw here
    if (!includeRaw) {
      val mutable = result.toMutableMap()
      mutable.remove("raw")
      return mutable
    }
    // Include derived warnings for fallback
    if (mode == "fast" && result["type"] == "audio") {
      // No artwork in fast unless requested — handled JS side
    }
    return result
  }

  private fun readAudio(context: Context, uriString: String, detection: DetectionResult, options: Map<String, Any?>?): Map<String, Any?> {
    val fast = (options?.get("mode") as? String) == "fast"
    val includeArtwork = options?.get("includeArtwork") as? Boolean ?: !fast
    val fileInfo = buildFileInfo(context, uriString, detection)
    val common = mutableMapOf<String, Any?>()
    val audioProps = mutableMapOf<String, Any?>()
    val raw = mutableMapOf<String, Any?>()
    val artwork = mutableListOf<Map<String, Any?>>()
    val loudness = mutableMapOf<String, Any?>()
    val identifiers = mutableMapOf<String, Any?>()
    var lyrics: Map<String, Any?>? = null

    var warnings = mutableListOf<String>()

    try {
      val file = resolveFile(context, uriString)
      // For content:// we copy to temp for jaudiotagger
      val targetFile = file?.takeIf { it.exists() } ?: copyContentToTemp(context, Uri.parse(uriString))

      if (targetFile != null && targetFile.exists()) {
        val audioFile = AudioFileIO.read(targetFile)
        val tag = audioFile.tag
        if (tag != null) {
          common["title"] = tag.getFirst(FieldKey.TITLE).takeIf { it.isNotEmpty() }
          common["artist"] = tag.getFirst(FieldKey.ARTIST).takeIf { it.isNotEmpty() }
          common["album"] = tag.getFirst(FieldKey.ALBUM).takeIf { it.isNotEmpty() }
          common["albumArtist"] = tag.getFirst(FieldKey.ALBUM_ARTIST).takeIf { it.isNotEmpty() }
          common["genre"] = tag.getFirst(FieldKey.GENRE).takeIf { it.isNotEmpty() }
          common["year"] = tag.getFirst(FieldKey.YEAR).takeIf { it.isNotEmpty() }?.take(4)?.toIntOrNull()
          common["track"] = tag.getFirst(FieldKey.TRACK).takeIf { it.isNotEmpty() }?.split("/")?.firstOrNull()?.toIntOrNull()
          common["trackOf"] = tag.getFirst(FieldKey.TRACK_TOTAL).takeIf { it.isNotEmpty() }?.toIntOrNull() ?: tag.getFirst(FieldKey.TRACK).takeIf { it.contains("/") }?.split("/")?.getOrNull(1)?.toIntOrNull()
          common["disc"] = tag.getFirst(FieldKey.DISC_NO).takeIf { it.isNotEmpty() }?.split("/")?.firstOrNull()?.toIntOrNull()
          common["discOf"] = tag.getFirst(FieldKey.DISC_TOTAL).takeIf { it.isNotEmpty() }?.toIntOrNull() ?: tag.getFirst(FieldKey.DISC_NO).takeIf { it.contains("/") }?.split("/")?.getOrNull(1)?.toIntOrNull()
          common["composer"] = tag.getFirst(FieldKey.COMPOSER).takeIf { it.isNotEmpty() }
          common["conductor"] = tag.getFirst(FieldKey.CONDUCTOR).takeIf { it.isNotEmpty() }
          common["lyricist"] = tag.getFirst(FieldKey.LYRICIST).takeIf { it.isNotEmpty() }
          common["comment"] = tag.getFirst(FieldKey.COMMENT).takeIf { it.isNotEmpty() }
          common["copyright"] = firstRawTagValue(tag, "TCOP", "TCR", "cprt", "COPYRIGHT", "Copyright")
          common["encoder"] = tag.getFirst(FieldKey.ENCODER).takeIf { it.isNotEmpty() }
          common["language"] = tag.getFirst(FieldKey.LANGUAGE).takeIf { it.isNotEmpty() }
          // ReplayGain / R128 §5
          tag.getFirst(FieldKey.CUSTOM1).takeIf { it.isNotEmpty() }?.let { raw["custom1"] = it }
          // Generic custom fields for loudness
          listOf("REPLAYGAIN_TRACK_GAIN", "REPLAYGAIN_TRACK_PEAK", "REPLAYGAIN_ALBUM_GAIN", "REPLAYGAIN_ALBUM_PEAK", "R128_TRACK_GAIN", "R128_ALBUM_GAIN").forEach { key ->
            try {
              val v = tag.getFirst(key).takeIf { it.isNotEmpty() }
              if (v != null) {
                raw[key] = v
                when (key) {
                  "REPLAYGAIN_TRACK_GAIN" -> loudness["trackGain"] = parseGain(v)
                  "REPLAYGAIN_TRACK_PEAK" -> loudness["trackPeak"] = v.toDoubleOrNull()
                  "REPLAYGAIN_ALBUM_GAIN" -> loudness["albumGain"] = parseGain(v)
                  "REPLAYGAIN_ALBUM_PEAK" -> loudness["albumPeak"] = v.toDoubleOrNull()
                  "R128_TRACK_GAIN" -> loudness["r128TrackGain"] = parseGain(v)
                  "R128_ALBUM_GAIN" -> loudness["r128AlbumGain"] = parseGain(v)
                }
              }
            } catch (_: Exception) {}
          }
          // Identifiers §3
          identifiers["isrc"] = tag.getFirst(FieldKey.ISRC).takeIf { it.isNotEmpty() }
          identifiers["musicbrainzRecordingId"] = tag.getFirst(FieldKey.MUSICBRAINZ_TRACK_ID).takeIf { it.isNotEmpty() }
          identifiers["musicbrainzReleaseId"] = tag.getFirst(FieldKey.MUSICBRAINZ_RELEASEID).takeIf { it.isNotEmpty() }
          identifiers["musicbrainzArtistId"] = tag.getFirst(FieldKey.MUSICBRAINZ_ARTISTID).takeIf { it.isNotEmpty() }

          // Lyrics §7
          val uslt = tag.getFirst(FieldKey.LYRICS).takeIf { it.isNotEmpty() }
          if (uslt != null) {
            lyrics = mapOf("text" to uslt, "synchronized" to false, "source" to "USLT")
          }

          // Preserve raw jaudiotagger dump §23
          try {
            raw["jaudiotagger"] = tag.fields.asSequence().associate { it.id to it.toString() }
            raw["format"] = audioFile.audioHeader.format
          } catch (_: Exception) {}

          // Artwork — all artworks, not just first §6. Skipped in fast scans.
          if (includeArtwork) {
            val arts = tag.artworkList
            arts.forEachIndexed { idx, art ->
              val cached = cacheArtwork(context, art.binaryData, art.mimeType)
              val dims = getImageDimensions(art.binaryData)
              artwork.add(mapOf(
                "type" to when (idx) { 0 -> "front" else -> "other" },
                "mimeType" to (art.mimeType ?: "image/jpeg"),
                "uri" to cached,
                "width" to dims.first,
                "height" to dims.second,
                "description" to art.description
              ))
            }
          }
        }
        val header = audioFile.audioHeader
        audioProps["duration"] = header.trackLength.takeIf { it > 0 }?.toDouble()
        audioProps["bitrate"] = header.bitRate.takeIf { it.isNotEmpty() }?.toLongOrNull()?.times(1000)
        audioProps["sampleRate"] = header.sampleRate.takeIf { it.isNotEmpty() }?.toIntOrNull()
        audioProps["channels"] = header.channels.takeIf { it.isNotEmpty() }?.toIntOrNull()
        audioProps["bitsPerSample"] = header.bitsPerSample.takeIf { it > 0 }
        audioProps["codec"] = detection.format
        audioProps["codecProfile"] = header.format
        audioProps["lossless"] = detection.format == "flac" || detection.format == "wav" || detection.format == "ape" || detection.format == "wv" || header.isLossless
        // Bitrate mode heuristic
        audioProps["bitrateMode"] = if (header.isVariableBitRate) "vbr" else "cbr"
        // Channel layout
        audioProps["channelLayout"] = when (header.channels) {
          "1" -> "mono"
          "2" -> "stereo"
          else -> "${header.channels}ch"
        }
      } else {
        warnings.add("file not resolvable for jaudiotagger, falling back to MediaMetadataRetriever")
      }
    } catch (e: Exception) {
      raw["error"] = e.message
      warnings.add("jaudiotagger failed: ${e.message}")
      try {
        val mmr = MediaMetadataRetriever()
        mmr.setDataSource(context, Uri.parse(uriString))
        audioProps["duration"] = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()?.div(1000.0)
        audioProps["bitrate"] = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_BITRATE)?.toLongOrNull()
        mmr.release()
      } catch (_: Exception) {}
    }

    val derived = buildAudioDerived(audioProps)

    return mapOf(
      "type" to "audio",
      "file" to fileInfo,
      "identity" to mapOf("mime" to detection.mimeType, "extension" to detection.extension, "detectedFormat" to detection.format),
      "common" to common.filterValues { it != null },
      "audio" to audioProps.filterValues { it != null },
      "artwork" to artwork,
      "lyrics" to lyrics,
      "loudness" to loudness.filterValues { it != null }.takeIf { it.isNotEmpty() },
      "identifiers" to identifiers.filterValues { it != null }.takeIf { it.isNotEmpty() },
      "derived" to derived,
      "warnings" to warnings,
      "sources" to mapOf("common" to "embedded", "audio" to "codec"),
      "raw" to raw
    ).filterValues { it != null }
  }

  private fun buildAudioDerived(audioProps: Map<String, Any?>): Map<String, Any?> {
    val duration = audioProps["duration"] as? Double
    val lossless = audioProps["lossless"] as? Boolean
    val bitrate = audioProps["bitrate"] as? Long
    val sampleRate = audioProps["sampleRate"] as? Int
    val quality = when {
      lossless == true -> "lossless"
      (sampleRate ?: 0) >= 96000 -> "high"
      (bitrate ?: 0) >= 256000 -> "high"
      (bitrate ?: 0) >= 128000 -> "medium"
      else -> "low"
    }
    val durationClass = when {
      duration == null -> null
      duration < 180 -> "short"
      duration < 600 -> "medium"
      else -> "long"
    }
    return mapOf("quality" to quality, "isLossless" to lossless, "durationClass" to durationClass, "estimatedQualityScore" to (if (lossless == true) 95 else if (quality == "high") 80 else 55)).filterValues { it != null }
  }

  private fun parseGain(v: String): Double? {
    val m = Regex("""-?\d+(\.\d+)?""").find(v)
    return m?.value?.toDoubleOrNull()
  }

  // jaudiotagger has no FieldKey for copyright; read the format-specific raw ids.
  private fun firstRawTagValue(tag: Tag, vararg ids: String): String? {
    for (id in ids) {
      try {
        val value = tag.getFirst(id)
        if (value.isNotEmpty()) return value
      } catch (_: Exception) {}
    }
    return null
  }

  private fun copyContentToTemp(context: Context, uri: Uri): File? {
    return try {
      context.contentResolver.openInputStream(uri)?.use { input ->
        val temp = File.createTempFile("nexa_", ".tmp", context.cacheDir)
        temp.deleteOnExit()
        temp.outputStream().use { out -> input.copyTo(out) }
        temp
      }
    } catch (_: Exception) { null }
  }

  private fun readVideo(context: Context, uriString: String, detection: DetectionResult, options: Map<String, Any?>?): Map<String, Any?> {
    val fileInfo = buildFileInfo(context, uriString, detection)
    val video = mutableMapOf<String, Any?>()
    val streams = mutableListOf<Map<String, Any?>>()
    var warnings = mutableListOf<String>()

    // §34 MediaExtractor per-stream demux (container-aware)
    try {
      val extractor = MediaExtractor()
      try {
        val uri = Uri.parse(uriString)
        // Prefer direct DataSource for file://, else via contentResolver
        try {
          extractor.setDataSource(context, uri, null)
        } catch (_: Exception) {
          val file = resolveFile(context, uriString) ?: copyContentToTemp(context, uri) ?: throw Exception("Cannot resolve video uri")
          extractor.setDataSource(file.absolutePath)
        }

        for (i in 0 until extractor.trackCount) {
          val format = extractor.getTrackFormat(i)
          val mime = format.getString(MediaFormat.KEY_MIME) ?: "unknown"
          when {
            mime == "video/dolby-vision" || mime == "video/vnd.dolby.vision" -> {
              val w = try { format.getInteger(MediaFormat.KEY_WIDTH) } catch (_: Exception) { null }
              val h = try { format.getInteger(MediaFormat.KEY_HEIGHT) } catch (_: Exception) { null }
              val fps = try { format.getInteger(MediaFormat.KEY_FRAME_RATE) } catch (_: Exception) { null }
              val bitrate = try { format.getInteger(MediaFormat.KEY_BIT_RATE) } catch (_: Exception) { null }
              val rotation = try { format.getInteger(MediaFormat.KEY_ROTATION) } catch (_: Exception) { null }
              streams.add(mapOf(
                "index" to i, "type" to "video", "codec" to "dolby-vision", "codecProfile" to "dvhe",
                "width" to w, "height" to h, "frameRate" to fps, "bitrate" to bitrate,
                "rotation" to rotation, "hdr" to "Dolby Vision", "mime" to mime
              ).filterValues { it != null })
              video["videoCodec"] = "dolby-vision"
              video["hdr"] = "Dolby Vision"
            }
            mime.startsWith("video/") -> {
              val codec = mime.removePrefix("video/")
              val w = try { format.getInteger(MediaFormat.KEY_WIDTH) } catch (_: Exception) { null }
              val h = try { format.getInteger(MediaFormat.KEY_HEIGHT) } catch (_: Exception) { null }
              val fps = try { format.getInteger(MediaFormat.KEY_FRAME_RATE) } catch (_: Exception) { null }
              val bitrate = try { format.getInteger(MediaFormat.KEY_BIT_RATE) } catch (_: Exception) { null }
              val rotation = try { format.getInteger(MediaFormat.KEY_ROTATION) } catch (_: Exception) { null }
              val profile = try { format.getInteger(MediaFormat.KEY_PROFILE) } catch (_: Exception) { null }
              val hdr = detectHDR(format)
              if (w != null) video["width"] = w
              if (h != null) video["height"] = h
              if (fps != null) video["frameRate"] = fps
              if (bitrate != null) video["bitrate"] = bitrate.toLong()
              video["videoCodec"] = codec
              video["codecProfile"] = profile?.toString()
              video["rotation"] = rotation
              if (hdr != null) video["hdr"] = hdr
              streams.add(mapOf(
                "index" to i, "type" to "video", "codec" to codec, "codecProfile" to profile,
                "width" to w, "height" to h, "frameRate" to fps, "bitrate" to bitrate,
                "rotation" to rotation, "hdr" to hdr, "mime" to mime
              ).filterValues { it != null })
            }
            mime.startsWith("audio/") -> {
              val codec = mime.removePrefix("audio/")
              val sr = try { format.getInteger(MediaFormat.KEY_SAMPLE_RATE) } catch (_: Exception) { null }
              val ch = try { format.getInteger(MediaFormat.KEY_CHANNEL_COUNT) } catch (_: Exception) { null }
              val br = try { format.getInteger(MediaFormat.KEY_BIT_RATE) } catch (_: Exception) { null }
              val lang = try { format.getString(MediaFormat.KEY_LANGUAGE) } catch (_: Exception) { null }
              streams.add(mapOf(
                "index" to i, "type" to "audio", "codec" to codec, "sampleRate" to sr,
                "channels" to ch, "bitrate" to br, "language" to lang, "mime" to mime
              ).filterValues { it != null })
            }
            mime.startsWith("text/") || mime == "application/ttml+xml" || mime.contains("subtitle") -> {
              val lang = try { format.getString(MediaFormat.KEY_LANGUAGE) } catch (_: Exception) { null }
              streams.add(mapOf("index" to i, "type" to "subtitle", "codec" to mime, "language" to lang, "mime" to mime).filterValues { it != null })
            }
            else -> streams.add(mapOf("index" to i, "type" to "data", "codec" to mime, "mime" to mime))
          }
        }
      } finally {
        extractor.release()
      }
      // Fallback / supplement via MediaMetadataRetriever for container-level
      try {
        val mmr = MediaMetadataRetriever()
        mmr.setDataSource(context, Uri.parse(uriString))
        if (video["duration"] == null) video["duration"] = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()?.div(1000.0)
        if (video["width"] == null) video["width"] = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull()
        if (video["height"] == null) video["height"] = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull()
        mmr.release()
      } catch (_: Exception) {}

      video["container"] = detection.format
      if (!video.containsKey("hdr") && video["width"] != null) video["hdr"] = "SDR"
      if (!video.containsKey("pixelFormat")) video["pixelFormat"] = "yuv420p"
    } catch (e: Exception) {
      warnings.add("MediaExtractor failed: ${e.message}")
      video["error"] = e.message
    }

    val chapters = extractChapters(context, Uri.parse(uriString))

    val vw = video["width"] as? Int
    val vh = video["height"] as? Int
    val derived = if (vw != null && vh != null && vh != 0) mapOf(
      "aspectRatio" to vw.toDouble() / vh.toDouble(),
      "resolutionClass" to resolutionClass(vw, vh),
      "isHDR" to (video["hdr"] != "SDR" && video["hdr"] != null)
    ) else emptyMap()

    val videoStreams = streams.filter { it["type"] == "video" }
    val audioStreams = streams.filter { it["type"] == "audio" }
    val subtitleStreams = streams.filter { it["type"] == "subtitle" }

    return mapOf(
      "type" to "video",
      "file" to fileInfo,
      "identity" to mapOf("mime" to detection.mimeType, "extension" to detection.extension, "detectedFormat" to detection.format),
      "video" to video.filterValues { it != null },
      "streams" to streams,
      "streamsByType" to mapOf("video" to videoStreams, "audio" to audioStreams, "subtitle" to subtitleStreams),
      "audioTracks" to audioStreams,
      "subtitles" to subtitleStreams,
      "chapters" to chapters,
      "derived" to derived,
      "warnings" to warnings,
      "raw" to mapOf("trackCount" to streams.size, "chaptersFound" to chapters.size)
    )
  }

  private fun detectHDR(format: MediaFormat): String? {
    return try {
      // Dolby Vision is signaled via mime, not color — caller checks mime first
      val colorStandard = if (android.os.Build.VERSION.SDK_INT >= 29) {
        try { format.getInteger(MediaFormat.KEY_COLOR_STANDARD) } catch (_: Exception) { null }
      } else null
      val transfer = if (android.os.Build.VERSION.SDK_INT >= 29) {
        try { format.getInteger(MediaFormat.KEY_COLOR_TRANSFER) } catch (_: Exception) { null }
      } else null
      val range = if (android.os.Build.VERSION.SDK_INT >= 29) {
        try { format.getInteger(MediaFormat.KEY_COLOR_RANGE) } catch (_: Exception) { null }
      } else null
      when {
        // Check mime-level Dolby Vision before calling this — but also via transfer
        transfer == MediaFormat.COLOR_TRANSFER_HLG -> "HLG"
        colorStandard == MediaFormat.COLOR_STANDARD_BT2020 && transfer == MediaFormat.COLOR_TRANSFER_ST2084 -> {
          // Distinguish HDR10 vs HDR10+ via presence of HDR10+ dynamic metadata (best-effort via feature)
          // MediaFormat.KEY_HDR10_PLUS_INFO exists on API 29+ for HDR10+
          val hasHdr10Plus = try { format.containsKey("hdr10-plus-info") || format.containsKey(MediaFormat.KEY_HDR10_PLUS_INFO) } catch (_: Exception) { false }
          if (hasHdr10Plus) "HDR10+" else "HDR10"
        }
        transfer == MediaFormat.COLOR_TRANSFER_ST2084 -> "HDR10"
        colorStandard == MediaFormat.COLOR_STANDARD_BT2020 -> "BT.2020/SDR"
        else -> null
      }
    } catch (_: Exception) { null }
  }

  private fun extractChapters(context: Context, uri: Uri): List<Map<String, Any?>> {
    // Best-effort: undocumented MediaMetadataRetriever chapter keys are not
    // available on every API level/device, so an empty list is normal.
    val mmr = MediaMetadataRetriever()
    try {
      mmr.setDataSource(context, uri)
      val countStr = try { mmr.extractMetadata(100 /* METADATA_KEY_CHAPTER_COUNT */) } catch (_: Exception) { null }
      val count = countStr?.toIntOrNull() ?: 0
      if (count <= 0) return emptyList()
      return (1..count).mapNotNull { idx ->
        val title = try { mmr.extractMetadata(101 + idx) } catch (_: Exception) { null }
        val start = try { mmr.extractMetadata(200 + idx) } catch (_: Exception) { null }
        if (title != null || start != null) {
          mapOf("id" to idx, "title" to (title ?: "Chapter $idx"), "start" to (start?.toLongOrNull()?.div(1000.0) ?: (idx - 1) * 60.0))
        } else null
      }
    } catch (_: Exception) {
      return emptyList()
    } finally {
      try { mmr.release() } catch (_: Exception) {}
    }
  }

  private fun resolutionClass(w: Int, h: Int): String {
    val px = w * h
    return when {
      px >= 7680 * 4320 -> "8K"
      px >= 3840 * 2160 -> "4K"
      px >= 2560 * 1440 -> "2K"
      px >= 1920 * 1080 -> "FullHD"
      px >= 1280 * 720 -> "HD"
      else -> "SD"
    }
  }

  private fun readImage(context: Context, uriString: String, detection: DetectionResult): Map<String, Any?> {
    val fileInfo = buildFileInfo(context, uriString, detection)
    var width = 0
    var height = 0
    val exifMap = mutableMapOf<String, Any?>()
    val iptc = mutableMapOf<String, Any?>()
    var orientation: Int? = null
    try {
      val input = context.contentResolver.openInputStream(Uri.parse(uriString))
        ?: resolveFile(context, uriString)?.inputStream()
      input?.use { stream ->
        val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeStream(stream, null, opts)
        width = opts.outWidth
        height = opts.outHeight
      }
      val exifInput = context.contentResolver.openInputStream(Uri.parse(uriString))
        ?: resolveFile(context, uriString)?.inputStream()
      exifInput?.use { stream ->
        val exif = ExifInterface(stream)
        exifMap["make"] = exif.getAttribute(ExifInterface.TAG_MAKE)
        exifMap["model"] = exif.getAttribute(ExifInterface.TAG_MODEL)
        exifMap["lens"] = exif.getAttribute(ExifInterface.TAG_LENS_MODEL)
        exifMap["dateTaken"] = exif.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL)
        exifMap["fNumber"] = exif.getAttributeDouble(ExifInterface.TAG_F_NUMBER, Double.NaN).takeIf { !it.isNaN() }
        exifMap["iso"] = exif.getAttributeInt(ExifInterface.TAG_ISO_SPEED_RATINGS, -1).takeIf { it != -1 }
        exifMap["focalLength"] = exif.getAttributeDouble(ExifInterface.TAG_FOCAL_LENGTH, Double.NaN).takeIf { !it.isNaN() }
        orientation = exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, -1).takeIf { it != -1 }
        val latLong = exif.latLong
        if (latLong != null) {
          exifMap["location"] = mapOf("latitude" to latLong[0], "longitude" to latLong[1], "altitude" to exif.getAttributeDouble(ExifInterface.TAG_GPS_ALTITUDE, Double.NaN).takeIf { !it.isNaN() })
        }
      }
    } catch (_: Exception) {}
    val dates = mapOf("taken" to exifMap["dateTaken"]).filterValues { it != null }
    return mapOf(
      "type" to "image",
      "file" to fileInfo,
      "identity" to mapOf("mime" to detection.mimeType, "extension" to detection.extension, "detectedFormat" to detection.format),
      "image" to mapOf("width" to width, "height" to height, "mimeType" to detection.mimeType, "orientation" to orientation).filterValues { it != null },
      "camera" to exifMap.filterValues { it != null },
      "location" to exifMap["location"],
      "dates" to dates,
      "exif" to exifMap.filterValues { it != null },
      "iptc" to iptc,
      "xmp" to emptyMap<String, Any?>(),
      "derived" to mapOf("aspectRatio" to if (width > 0 && height > 0) width.toDouble() / height.toDouble() else null).filterValues { it != null },
      "raw" to exifMap
    ).filterValues { it != null }
  }

  private fun readDocument(context: Context, uriString: String, detection: DetectionResult): Map<String, Any?> {
    val fileInfo = buildFileInfo(context, uriString, detection)
    val doc = mutableMapOf<String, Any?>()
    var warnings = mutableListOf<String>()
    try {
      val ext = detection.extension.lowercase()
      when (ext) {
        "pdf" -> {
          val file = resolveFile(context, uriString) ?: copyContentToTemp(context, Uri.parse(uriString))
          if (file != null && file.exists()) {
            var pfd: ParcelFileDescriptor? = null
            var renderer: PdfRenderer? = null
            try {
              pfd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
              renderer = PdfRenderer(pfd)
              doc["pageCount"] = renderer.pageCount
              doc["version"] = "1.x"
              doc["encrypted"] = false
              // Producer/creator via file header fallback — parse %PDF
              doc["title"] = file.nameWithoutExtension
            } catch (e: Exception) {
              if (e.message?.contains("encrypted") == true) doc["encrypted"] = true
              warnings.add("PdfRenderer: ${e.message}")
            } finally {
              renderer?.close()
              pfd?.close()
            }
          }
        }
        "epub" -> {
          // EPUB is ZIP — parse container.xml / content.opf for title/author
          try {
            val file = resolveFile(context, uriString) ?: copyContentToTemp(context, Uri.parse(uriString))
            if (file != null) {
              java.util.zip.ZipFile(file).use { zip ->
                val opfEntry = zip.getEntry("OEBPS/content.opf") ?: zip.getEntry("content.opf") ?: zip.entries().asSequence().firstOrNull { it.name.endsWith(".opf") }
                if (opfEntry != null) {
                  val text = zip.getInputStream(opfEntry).bufferedReader().readText()
                  doc["title"] = Regex("""<dc:title[^>]*>([^<]+)</dc:title>""").find(text)?.groupValues?.get(1)
                  doc["author"] = Regex("""<dc:creator[^>]*>([^<]+)</dc:creator>""").find(text)?.groupValues?.get(1)
                  doc["language"] = Regex("""<dc:language[^>]*>([^<]+)</dc:language>""").find(text)?.groupValues?.get(1)
                  doc["publisher"] = Regex("""<dc:publisher[^>]*>([^<]+)</dc:publisher>""").find(text)?.groupValues?.get(1)
                  doc["description"] = Regex("""<dc:description[^>]*>([^<]+)</dc:description>""").find(text)?.groupValues?.get(1)?.take(500)
                  // XMP-like <meta> extraction
                  val xmp = mutableMapOf<String, String>()
                  Regex("""<meta[^>]+property="([^"]+)"[^>]*content="([^"]+)"[^>]*>""").findAll(text).forEach { m -> xmp[m.groupValues[1]] = m.groupValues[2] }
                  if (xmp.isNotEmpty()) doc["xmp"] = xmp
                  // Cover image detection
                  val coverId = Regex("""<meta[^>]+name="cover"[^>]+content="([^"]+)"""").find(text)?.groupValues?.get(1)
                  if (coverId != null) {
                    val coverHref = Regex("""<item[^>]+id="$coverId"[^>]+href="([^"]+)"""").find(text)?.groupValues?.get(1)
                    if (coverHref != null) doc["cover"] = coverHref
                  }
                  doc["pageCount"] = Regex("""<meta[^>]+name="pageCount"[^>]+content="([^"]+)"""").find(text)?.groupValues?.get(1)?.toIntOrNull()
                }
                // Also try META-INF/metadata.xml XMP
                zip.getEntry("META-INF/metadata.xml")?.let { xmpEntry ->
                  try {
                    val xmpText = zip.getInputStream(xmpEntry).bufferedReader().readText().take(2000)
                    if (xmpText.contains("xmp")) doc["xmpRaw"] = xmpText.take(1000)
                  } catch (_: Exception) {}
                }
              }
            }
          } catch (e: Exception) { warnings.add("EPUB parse: ${e.message}") }
        }
        else -> warnings.add("Document format $ext metadata limited")
      }
    } catch (e: Exception) { warnings.add(e.message ?: "document error") }

    return mapOf(
      "type" to "document",
      "file" to fileInfo,
      "identity" to mapOf("mime" to detection.mimeType, "extension" to detection.extension, "detectedFormat" to detection.format),
      "document" to doc.filterValues { it != null },
      "raw" to emptyMap<String, Any?>(),
      "warnings" to warnings
    ).filterValues { it != null }
  }

  private fun readUnknown(uriString: String, detection: DetectionResult): Map<String, Any?> {
    return mapOf(
      "type" to "unknown",
      "file" to mapOf("uri" to uriString, "name" to uriString.split("/").lastOrNull(), "size" to -1, "extension" to detection.extension, "mimeType" to detection.mimeType),
      "common" to emptyMap<String, Any?>(),
      "artwork" to emptyList<Any>(),
      "warnings" to listOf("unsupported format"),
      "raw" to mapOf("detection" to mapOf(
        "type" to detection.type,
        "format" to detection.format,
        "mimeType" to detection.mimeType,
        "confidence" to detection.confidence,
        "method" to detection.method,
        "extension" to detection.extension
      ))
    )
  }

  private fun buildFileInfo(context: Context, uriString: String, detection: DetectionResult): Map<String, Any?> {
    val uri = Uri.parse(uriString)
    var name = uri.lastPathSegment?.split("/")?.lastOrNull() ?: "unknown"
    var size: Long = -1
    try {
      context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
        val nameIdx = cursor.getColumnIndex(MediaStore.MediaColumns.DISPLAY_NAME)
        val sizeIdx = cursor.getColumnIndex(MediaStore.MediaColumns.SIZE)
        if (cursor.moveToFirst()) {
          if (nameIdx != -1) name = cursor.getString(nameIdx) ?: name
          if (sizeIdx != -1) size = cursor.getLong(sizeIdx)
        }
      }
      if (size == -1L) resolveFile(context, uriString)?.let { size = it.length() }
    } catch (_: Exception) {}
    return mapOf("uri" to uriString, "name" to name, "size" to size, "extension" to detection.extension, "mimeType" to detection.mimeType)
  }

  private fun resolveFile(context: Context, uriString: String): File? {
    return try {
      when {
        uriString.startsWith("file://") -> File(Uri.parse(uriString).path ?: return null)
        uriString.startsWith("/") -> File(uriString)
        else -> null
      }
    } catch (_: Exception) { null }
  }

  private fun cacheArtwork(context: Context, data: ByteArray, mimeType: String?): String {
    val ext = when (mimeType) {
      "image/png" -> "png"
      "image/webp" -> "webp"
      else -> "jpg"
    }
    val dir = File(context.cacheDir, "nexa-metadata/artwork").apply { mkdirs() }
    val file = File(dir, "art_${data.hashCode()}.$ext")
    if (!file.exists()) file.writeBytes(data)
    return "file://${file.absolutePath}"
  }

  private fun getImageDimensions(data: ByteArray): Pair<Int?, Int?> {
    return try {
      val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeByteArray(data, 0, data.size, opts)
      Pair(opts.outWidth.takeIf { it > 0 }, opts.outHeight.takeIf { it > 0 })
    } catch (_: Exception) { Pair(null, null) }
  }
}
