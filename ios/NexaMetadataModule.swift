import ExpoModulesCore
import AVFoundation
import AudioToolbox
import CoreMedia
import ImageIO
import UIKit
import UniformTypeIdentifiers
import CryptoKit

public class NexaMetadataModule: Module {
  public func definition() -> ModuleDefinition {
    Name("NexaMetadata")

    AsyncFunction("detect") { (uri: String) throws -> [String: Any] in
      try Self.rejectPhotoLibraryURI(uri)
      let ext = (uri as NSString).pathExtension.lowercased()
        .components(separatedBy: "?").first?.components(separatedBy: "#").first ?? ""
      let cleanExt = ext.lowercased()
      if let magic = try? Self.detectByMagic(uri: uri, ext: cleanExt) { return magic }
      if let mapped = Self.extensionMap[cleanExt] {
        return ["type": mapped.type, "format": mapped.format, "mimeType": mapped.mime, "confidence": 0.6, "method": "extension", "extension": cleanExt]
      }
      if let uti = UTType(filenameExtension: cleanExt) {
        let mime = uti.preferredMIMEType ?? "application/octet-stream"
        let type: String
        if uti.conforms(to: .audio) { type = "audio" }
        else if uti.conforms(to: .movie) || uti.conforms(to: .video) { type = "video" }
        else if uti.conforms(to: .image) { type = "image" }
        else if uti.conforms(to: .pdf) || uti.conforms(to: .epub) { type = "document" }
        else { type = "unknown" }
        return ["type": type, "format": cleanExt, "mimeType": mime, "confidence": 0.5, "method": "mime", "extension": cleanExt]
      }
      return ["type": "unknown", "format": "unknown", "mimeType": "application/octet-stream", "confidence": 0, "method": "unknown", "extension": cleanExt]
    }

    AsyncFunction("read") { (uri: String, options: [String: Any]?) throws -> [String: Any] in
      try Self.rejectPhotoLibraryURI(uri)
      guard let url = Self.resolveURL(uri) else { throw Exception(name: "InvalidURI", description: "Cannot resolve URI: \(uri)") }
      let detection = try Self.detectInternal(uri: uri)
      let opts = options ?? [:]
      let fast = (opts["mode"] as? String) == "fast"
      let includeArtwork = (opts["includeArtwork"] as? Bool) ?? !fast
      let includeChapters = (opts["includeChapters"] as? Bool) ?? !fast
      var result: [String: Any]
      switch detection["type"] as? String {
      case "audio": result = try Self.readAudio(url: url, uri: uri, detection: detection, includeArtwork: includeArtwork, includeChapters: includeChapters)
      case "video": result = try Self.readVideo(url: url, uri: uri, detection: detection, includeChapters: includeChapters)
      case "image": result = try Self.readImage(url: url, uri: uri, detection: detection)
      case "document": result = try Self.readDocument(url: url, uri: uri, detection: detection)
      default: result = ["type": "unknown", "file": Self.fileInfo(uri: uri, detection: detection), "common": [:], "artwork": [], "raw": [:]]
      }
      if opts["includeRaw"] as? Bool == false {
        result.removeValue(forKey: "raw")
      }
      return result
    }

    // §29 transactional write via AVAsset metadata — preserve unpatched items,
    // export to temp, then atomically replace the original.
    AsyncFunction("write") { (uri: String, metadata: [String: Any], config: [String: Any]?) throws -> Void in
      guard let url = Self.resolveURL(uri) else { throw Exception(name: "InvalidURI", description: uri) }
      let preserveTs = config?["preserveTimestamp"] as? Bool ?? false
      let makeBackup = config?["backup"] as? Bool ?? false
      var originalTs: Date? = nil
      if preserveTs, let attrs = try? FileManager.default.attributesOfItem(atPath: url.path) {
        originalTs = attrs[.modificationDate] as? Date
      }
      let asset = AVURLAsset(url: url)
      var items = asset.metadata
      let replace: (AVMetadataIdentifier, Any) -> Void = { identifier, value in
        items.removeAll { $0.identifier == identifier }
        let item = AVMutableMetadataItem()
        item.identifier = identifier
        item.value = value
        items.append(item)
      }
      var patched = 0
      if let v = metadata["title"] as? String { replace(.commonIdentifierTitle, v as NSString); patched += 1 }
      if let v = metadata["artist"] as? String { replace(.commonIdentifierArtist, v as NSString); patched += 1 }
      if let v = metadata["album"] as? String { replace(.commonIdentifierAlbumName, v as NSString); patched += 1 }
      if let v = metadata["genre"] as? String { replace(.commonIdentifierGenre, v as NSString); patched += 1 }
      if let v = metadata["composer"] as? String { replace(.iTunesMetadataComposer, v as NSString); patched += 1 }
      if let v = metadata["comment"] as? String { replace(.iTunesMetadataComment, v as NSString); patched += 1 }
      if let v = metadata["year"] as? Int { replace(.iTunesMetadataYear, NSNumber(value: v)); patched += 1 }
      else if let v = metadata["year"] as? NSNumber { replace(.iTunesMetadataYear, v); patched += 1 }
      if let v = metadata["track"] as? Int { replace(.iTunesMetadataTrackNumber, NSNumber(value: v)); patched += 1 }
      else if let v = metadata["track"] as? NSNumber { replace(.iTunesMetadataTrackNumber, v); patched += 1 }
      if patched == 0 {
        throw Exception(name: "UNSUPPORTED_FORMAT", description: "No writable fields for \(url.pathExtension)")
      }

      let fm = FileManager.default
      let temp = fm.temporaryDirectory.appendingPathComponent("nexa_write_\(UUID().uuidString).\(url.pathExtension)")
      defer { try? fm.removeItem(at: temp) }
      guard let session = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetPassthrough) else {
        throw Exception(name: "WRITE_FAILED", description: "Cannot create export session")
      }
      session.metadata = items
      session.outputURL = temp
      session.outputFileType = try Self.chooseOutputFileType(for: url, session: session)
      session.shouldOptimizeForNetworkUse = false
      await session.export()
      if session.status != .completed {
        throw Exception(name: "WRITE_FAILED", description: session.error?.localizedDescription ?? "export failed")
      }
      let result = try fm.replaceItemAt(
        url,
        withItemAt: temp,
        backupItemName: makeBackup ? "\(url.lastPathComponent).bak" : nil,
        options: []
      )
      guard result != nil else { throw Exception(name: "WRITE_FAILED", description: "Atomic replace failed") }
      if let ts = originalTs { try? fm.setAttributes([.modificationDate: ts], ofItemAtPath: url.path) }
    }

    AsyncFunction("remove") { (uri: String, fields: [String]) throws -> Void in
      guard let url = Self.resolveURL(uri) else { throw Exception(name: "InvalidURI", description: uri) }
      let requested = Set(fields.map { $0.lowercased() })
      var removeIds = Set<AVMetadataIdentifier>()
      if requested.contains("title") { removeIds.insert(.commonIdentifierTitle) }
      if requested.contains("artist") { removeIds.insert(.commonIdentifierArtist) }
      if requested.contains("album") { removeIds.insert(.commonIdentifierAlbumName) }
      if requested.contains("genre") { removeIds.insert(.commonIdentifierGenre) }
      if requested.contains("composer") { removeIds.insert(.iTunesMetadataComposer) }
      if requested.contains("comment") { removeIds.insert(.iTunesMetadataComment) }
      if requested.contains("year") { removeIds.insert(.iTunesMetadataYear) }
      if requested.contains("track") { removeIds.insert(.iTunesMetadataTrackNumber) }
      if requested.contains("lyrics") { removeIds.insert(.iTunesMetadataLyrics) }
      if requested.contains("artwork") { removeIds.insert(.commonIdentifierArtwork) }
      let asset = AVURLAsset(url: url)
      let hasRemovable = !removeIds.isEmpty && asset.metadata.contains { removeIds.contains($0.identifier) }
      guard !removeIds.isEmpty, hasRemovable else {
        throw Exception(name: "UNSUPPORTED_FORMAT", description: "No removable fields matched: \(fields.joined(separator: ","))")
      }
      let kept = asset.metadata.filter { !removeIds.contains($0.identifier) }
      let fm = FileManager.default
      let temp = fm.temporaryDirectory.appendingPathComponent("nexa_remove_\(UUID().uuidString).\(url.pathExtension)")
      defer { try? fm.removeItem(at: temp) }
      guard let session = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetPassthrough) else {
        throw Exception(name: "WRITE_FAILED", description: "Cannot create export session")
      }
      session.metadata = kept
      session.outputURL = temp
      session.outputFileType = try Self.chooseOutputFileType(for: url, session: session)
      session.shouldOptimizeForNetworkUse = false
      await session.export()
      if session.status != .completed {
        throw Exception(name: "WRITE_FAILED", description: session.error?.localizedDescription ?? "export failed")
      }
      let replaced = try fm.replaceItemAt(url, withItemAt: temp, backupItemName: nil, options: [])
      guard replaced != nil else {
        throw Exception(name: "WRITE_FAILED", description: "Atomic replace failed")
      }
    }

    AsyncFunction("sanitize") { (uri: String, options: [String: Any]?) throws -> Void in
      guard let url = Self.resolveURL(uri) else { throw Exception(name: "InvalidURI", description: uri) }
      guard let uti = UTType(filenameExtension: url.pathExtension.lowercased()), uti.conforms(to: .image) else {
        throw Exception(name: "UNSUPPORTED_FORMAT", description: "sanitize is only supported for images on iOS")
      }
      let remove = (options?["remove"] as? [String] ?? []).map { $0.lowercased() }
      let preset = options?["preset"] as? String
      var fields = remove
      switch preset {
      case "privacy": fields += ["gps", "location", "device", "camera"]
      case "social": fields += ["gps", "location"]
      case "web": fields += ["gps", "device", "software"]
      case "clean", "minimal": fields += ["gps", "device", "software", "author", "location", "camera"]
      default: break
      }
      if fields.contains("all") {
        fields += ["gps", "location", "device", "software", "author", "camera"]
        fields.removeAll { $0 == "all" }
      }
      let wantsGps = fields.contains("gps") || fields.contains("location")
      let wantsDevice = fields.contains("device") || fields.contains("camera")
      let wantsSoftware = fields.contains("software")
      let wantsAuthor = fields.contains("author")
      guard wantsGps || wantsDevice || wantsSoftware || wantsAuthor else {
        throw Exception(name: "UNSUPPORTED_FORMAT", description: "No sanitizable fields matched: \(fields.joined(separator: ","))")
      }
      guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
            let type = CGImageSourceGetType(src) else {
        throw Exception(name: "READ_FAILED", description: "Cannot read image: \(uri)")
      }
      let count = CGImageSourceGetCount(src)
      let destData = NSMutableData()
      guard let dest = CGImageDestinationCreateWithData(destData, type, count, nil) else {
        throw Exception(name: "WRITE_FAILED", description: "Cannot create image destination")
      }
      for i in 0..<count {
        guard let props = CGImageSourceCopyPropertiesAtIndex(src, i, nil) as? [String: Any] else { continue }
        var newProps = props
        if wantsGps {
          newProps.removeValue(forKey: kCGImagePropertyGPSDictionary as String)
        }
        if wantsDevice {
          if var tiff = newProps[kCGImagePropertyTIFFDictionary as String] as? [String: Any] {
            tiff.removeValue(forKey: kCGImagePropertyTIFFMake as String)
            tiff.removeValue(forKey: kCGImagePropertyTIFFModel as String)
            newProps[kCGImagePropertyTIFFDictionary as String] = tiff
          }
          if var exif = newProps[kCGImagePropertyExifDictionary as String] as? [String: Any] {
            exif.removeValue(forKey: kCGImagePropertyExifLensModel as String)
            newProps[kCGImagePropertyExifDictionary as String] = exif
          }
        }
        if wantsSoftware {
          if var tiff = newProps[kCGImagePropertyTIFFDictionary as String] as? [String: Any] {
            tiff.removeValue(forKey: kCGImagePropertyTIFFSoftware as String)
            newProps[kCGImagePropertyTIFFDictionary as String] = tiff
          }
        }
        if wantsAuthor {
          if var tiff = newProps[kCGImagePropertyTIFFDictionary as String] as? [String: Any] {
            tiff.removeValue(forKey: kCGImagePropertyTIFFArtist as String)
            newProps[kCGImagePropertyTIFFDictionary as String] = tiff
          }
        }
        if let cg = CGImageSourceCreateImageAtIndex(src, i, nil) {
          CGImageDestinationAddImage(dest, cg, newProps as CFDictionary)
        }
      }
      guard CGImageDestinationFinalize(dest) else {
        throw Exception(name: "WRITE_FAILED", description: "sanitize failed for \(uri)")
      }
      do {
        try (destData as Data).write(to: url)
      } catch {
        throw Exception(name: "WRITE_FAILED", description: error.localizedDescription)
      }
    }

    AsyncFunction("hash") { (uri: String, options: [String: Any]?) throws -> String in
      guard let url = Self.resolveURL(uri) else { throw Exception(name: "InvalidURI", description: uri) }
      let algo = (options?["algorithm"] as? String ?? "sha256").lowercased()
      guard ["sha1", "sha256", "sha512", "md5"].contains(algo) else {
        throw Exception(name: "INVALID_METADATA", description: "Unsupported hash algorithm: \(algo)")
      }
      let limit = (options?["limitBytes"] as? Int).flatMap { $0 >= 0 ? $0 : nil }
      guard let handle = try? FileHandle(forReadingFrom: url) else {
        throw Exception(name: "FILE_NOT_FOUND", description: uri)
      }
      defer { try? handle.close() }
      var remaining = limit
      // Stream chunks into the hasher so large files never load into memory.
      func nextChunk() -> Data? {
        if let left = remaining, left <= 0 { return nil }
        guard let chunk = try? handle.read(upToCount: 8192), !chunk.isEmpty else { return nil }
        if let left = remaining {
          let take = min(left, chunk.count)
          remaining = left - take
          return chunk.prefix(take)
        }
        return chunk
      }
      switch algo {
      case "sha1":
        var hasher = Insecure.SHA1()
        while let chunk = nextChunk() { hasher.update(data: chunk) }
        return hasher.finalize().map { String(format: "%02x", $0) }.joined()
      case "sha512":
        var hasher = SHA512()
        while let chunk = nextChunk() { hasher.update(data: chunk) }
        return hasher.finalize().map { String(format: "%02x", $0) }.joined()
      case "md5":
        var hasher = Insecure.MD5()
        while let chunk = nextChunk() { hasher.update(data: chunk) }
        return hasher.finalize().map { String(format: "%02x", $0) }.joined()
      default:
        var hasher = SHA256()
        while let chunk = nextChunk() { hasher.update(data: chunk) }
        return hasher.finalize().map { String(format: "%02x", $0) }.joined()
      }
    }

    AsyncFunction("getArtwork") { (uri: String, options: [String: Any]?) -> [[String: Any]] in
      guard let url = Self.resolveURL(uri) else { return [] }
      return (try? Self.extractArtworks(url: url, options: options)) ?? []
    }

    AsyncFunction("extractArtwork") { (uri: String, options: [String: Any]?) throws -> String in
      guard let url = Self.resolveURL(uri) else { throw Exception(name: "NoArtwork", description: "Cannot resolve URI") }
      guard let arts = try? Self.extractArtworks(url: url, options: options), let first = arts.first,
            let fileUri = first["uri"] as? String else {
        throw Exception(name: "NoArtwork", description: "No artwork found for \(uri)")
      }
      if let maxSize = options?["maxSize"] as? Int, fileUri.hasPrefix("file://") {
        let path = fileUri.replacingOccurrences(of: "file://", with: "")
        if let data = try? Data(contentsOf: URL(fileURLWithPath: path)), let img = UIImage(data: data) {
          let ratio = min(CGFloat(maxSize) / img.size.width, CGFloat(maxSize) / img.size.height)
          if ratio < 1 {
            let newSize = CGSize(width: img.size.width * ratio, height: img.size.height * ratio)
            UIGraphicsBeginImageContextWithOptions(newSize, false, 1)
            img.draw(in: CGRect(origin: .zero, size: newSize))
            let resized = UIGraphicsGetImageFromCurrentImageContext()
            UIGraphicsEndImageContext()
            if let resized = resized, let jpeg = resized.jpegData(compressionQuality: 0.9) {
              try? FileManager.default.createDirectory(at: Self.artworkCacheDir, withIntermediateDirectories: true)
              let digest = Self.sha256Hex(jpeg).prefix(16)
              let out = Self.artworkCacheDir.appendingPathComponent("resized_\(digest)_\(maxSize).jpg")
              if !FileManager.default.fileExists(atPath: out.path) {
                try? jpeg.write(to: out)
                Self.pruneArtworkCache(keep: out)
              }
              return "file://\(out.path)"
            }
          }
        }
      }
      return fileUri
    }

    AsyncFunction("saveArtwork") { (uri: String, outUri: String, options: [String: Any]?) throws -> String in
      guard let url = Self.resolveURL(uri) else { throw Exception(name: "InvalidURI", description: uri) }
      guard let outURL = Self.resolveURL(outUri), outURL.isFileURL else {
        throw Exception(name: "INVALID_URI", description: "saveArtwork needs a file:// outUri")
      }
      guard let arts = try? Self.extractArtworks(url: url, options: options), let first = arts.first,
            let fileUri = first["uri"] as? String, let artURL = Self.resolveURL(fileUri) else {
        throw Exception(name: "NoArtwork", description: "No artwork found for \(uri)")
      }
      if artURL.standardizedFileURL == outURL.standardizedFileURL { return outUri }
      let fm = FileManager.default
      try? fm.createDirectory(at: outURL.deletingLastPathComponent(), withIntermediateDirectories: true)
      if fm.fileExists(atPath: outURL.path) { try fm.removeItem(at: outURL) }
      try fm.copyItem(at: artURL, to: outURL)
      return outUri
    }

    AsyncFunction("writeArtwork") { (uri: String, artworkUri: String) throws -> Void in
      guard let url = Self.resolveURL(uri), let artURL = Self.resolveURL(artworkUri),
            let data = try? Data(contentsOf: artURL) else { throw Exception(name: "FILE_NOT_FOUND", description: artworkUri) }
      let asset = AVURLAsset(url: url)
      // Keep all existing metadata; replace only the artwork items.
      var items = asset.metadata.filter { $0.commonKey != .artwork && $0.identifier != .commonIdentifierArtwork }
      let item = AVMutableMetadataItem()
      item.identifier = .commonIdentifierArtwork
      item.value = data as NSData
      items.append(item)
      let temp = FileManager.default.temporaryDirectory.appendingPathComponent("nexa_art_\(UUID().uuidString).\(url.pathExtension)")
      defer { try? FileManager.default.removeItem(at: temp) }
      guard let session = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetPassthrough) else {
        throw Exception(name: "WRITE_FAILED", description: "export session failed")
      }
      session.metadata = items
      session.outputURL = temp
      session.outputFileType = try Self.chooseOutputFileType(for: url, session: session)
      session.shouldOptimizeForNetworkUse = false
      await session.export()
      if session.status == .completed {
        let replaced = try FileManager.default.replaceItemAt(url, withItemAt: temp, backupItemName: nil, options: [])
        guard replaced != nil else { throw Exception(name: "WRITE_FAILED", description: "Atomic replace failed") }
      } else {
        throw Exception(name: "WRITE_FAILED", description: session.error?.localizedDescription ?? "artwork write failed")
      }
    }
  }

  struct ExtMapping { let type: String; let format: String; let mime: String }
  static let extensionMap: [String: ExtMapping] = [
    "mp3": ExtMapping(type: "audio", format: "mp3", mime: "audio/mpeg"),
    "flac": ExtMapping(type: "audio", format: "flac", mime: "audio/flac"),
    "m4a": ExtMapping(type: "audio", format: "m4a", mime: "audio/mp4"),
    "mp4": ExtMapping(type: "video", format: "mp4", mime: "video/mp4"),
    "m4v": ExtMapping(type: "video", format: "m4v", mime: "video/mp4"),
    "ogg": ExtMapping(type: "audio", format: "ogg", mime: "audio/ogg"),
    "opus": ExtMapping(type: "audio", format: "opus", mime: "audio/opus"),
    "wav": ExtMapping(type: "audio", format: "wav", mime: "audio/wav"),
    "mkv": ExtMapping(type: "video", format: "mkv", mime: "video/x-matroska"),
    "avi": ExtMapping(type: "video", format: "avi", mime: "video/x-msvideo"),
    "mov": ExtMapping(type: "video", format: "mov", mime: "video/quicktime"),
    "webm": ExtMapping(type: "video", format: "webm", mime: "video/webm"),
    "jpg": ExtMapping(type: "image", format: "jpeg", mime: "image/jpeg"),
    "jpeg": ExtMapping(type: "image", format: "jpeg", mime: "image/jpeg"),
    "png": ExtMapping(type: "image", format: "png", mime: "image/png"),
    "webp": ExtMapping(type: "image", format: "webp", mime: "image/webp"),
    "heic": ExtMapping(type: "image", format: "heic", mime: "image/heic"),
    "gif": ExtMapping(type: "image", format: "gif", mime: "image/gif"),
    "pdf": ExtMapping(type: "document", format: "pdf", mime: "application/pdf"),
    "epub": ExtMapping(type: "document", format: "epub", mime: "application/epub+zip"),
  ]

  static let artworkCacheDir: URL = FileManager.default.temporaryDirectory.appendingPathComponent("nexa-metadata/artwork")

  static func sha256Hex(_ data: Data) -> String {
    SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
  }

  /// Keep the iOS artwork temp cache bounded (128 files, 7 days).
  static func pruneArtworkCache(keep: URL? = nil) {
    let fm = FileManager.default
    guard let urls = try? fm.contentsOfDirectory(at: artworkCacheDir, includingPropertiesForKeys: [.contentModificationDateKey], options: []) else { return }
    var dated: [(URL, Date)] = urls.filter { $0 != keep }.map { url in
      let date = (try? url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
      return (url, date)
    }
    dated.sort { $0.1 > $1.1 }
    let now = Date()
    var kept = keep == nil ? 0 : 1
    for entry in dated {
      if kept >= 128 || now.timeIntervalSince(entry.1) > 7 * 24 * 60 * 60 {
        try? fm.removeItem(at: entry.0)
      } else {
        kept += 1
      }
    }
  }

  static func readChunk(_ handle: FileHandle, _ count: Int) -> Data? {
    if count <= 0 { return Data() }
    var out = Data()
    while out.count < count {
      guard let part = try? handle.read(upToCount: count - out.count), !part.isEmpty else { return nil }
      out.append(part)
    }
    return out
  }

  static func readToEnd(_ handle: FileHandle, limit: Int) -> Data {
    var out = Data()
    while out.count < limit {
      guard let part = try? handle.read(upToCount: min(65536, limit - out.count)), !part.isEmpty else { break }
      out.append(part)
    }
    return out
  }

  static func be32(_ bytes: [UInt8], _ offset: Int) -> UInt32 {
    (UInt32(bytes[offset]) << 24) | (UInt32(bytes[offset + 1]) << 16) | (UInt32(bytes[offset + 2]) << 8) | UInt32(bytes[offset + 3])
  }

  static func be64(_ bytes: [UInt8], _ offset: Int) -> UInt64 {
    var v: UInt64 = 0
    for k in 0..<8 { v = (v << 8) | UInt64(bytes[offset + k]) }
    return v
  }

  static func findChpl(_ bytes: [UInt8], start: Int = 0, end: Int? = nil, depth: Int = 0) -> [UInt8]? {
    let limit = end ?? bytes.count
    if depth > 6 { return nil }
    var i = start
    while i + 8 <= limit {
      let size32 = be32(bytes, i)
      let type = String(bytes: bytes[(i + 4)..<(i + 8)], encoding: .ascii) ?? ""
      var size = UInt64(size32)
      var headerSize = 8
      if size32 == 1 {
        if i + 16 > limit { return nil }
        size = be64(bytes, i + 8)
        headerSize = 16
      } else if size32 == 0 {
        size = UInt64(limit - i)
      }
      guard size >= UInt64(headerSize), size <= UInt64(limit - i) else { return nil }
      let bodyStart = i + headerSize
      let bodyEnd = i + Int(size)
      if type == "chpl" { return Array(bytes[bodyStart..<bodyEnd]) }
      if type == "moov" || type == "udta" {
        if let found = findChpl(bytes, start: bodyStart, end: bodyEnd, depth: depth + 1) { return found }
      }
      i = bodyEnd
    }
    return nil
  }

  static func parseChpl(_ payload: [UInt8]) -> [[String: Any]] {
    if payload.count < 6 { return [] }
    let version = Int(payload[0])
    var idx = 4
    var timeBaseNs: UInt64 = 100
    if version >= 1 {
      if payload.count < 9 { return [] }
      let tb = UInt64(be32(payload, idx))
      if tb != 0 { timeBaseNs = tb }
      idx += 4
    }
    if idx >= payload.count { return [] }
    let count = Int(payload[idx])
    idx += 1
    var out: [[String: Any]] = []
    if count > 0 {
      for n in 1...count {
        if idx + 9 > payload.count { break }
        let start = be64(payload, idx)
        idx += 8
        let titleLen = Int(payload[idx])
        idx += 1
        if idx + titleLen > payload.count { break }
        let rawTitle = String(bytes: payload[idx..<(idx + titleLen)], encoding: .utf8) ?? ""
        let title = rawTitle.trimmingCharacters(in: CharacterSet(charactersIn: "\0"))
        idx += titleLen
        let seconds = Double(start) * Double(timeBaseNs) / 1_000_000_000.0
        out.append(["id": n, "title": title.isEmpty ? "Chapter \(n)" : title, "start": seconds])
      }
    }
    return out
  }

  static func chapters(url: URL, detection: [String: Any]) -> [[String: Any]] {
    let format = detection["format"] as? String ?? ""
    if !["mp4", "m4a", "m4v", "mov"].contains(format) { return [] }
    return extractChapters(url: url)
  }

  /// §12 Read the Nero chpl chapter box used by MP4, M4A, M4V and MOV files.
  static func extractChapters(url: URL) -> [[String: Any]] {
    guard let handle = try? FileHandle(forReadingFrom: url) else { return [] }
    defer { try? handle.close() }
    var position: UInt64 = 0
    while true {
      guard let headerData = readChunk(handle, 8) else { return [] }
      let header = [UInt8](headerData)
      let size32 = be32(header, 0)
      let type = String(bytes: header[4..<8], encoding: .ascii) ?? ""
      var size = UInt64(size32)
      var headerSize: UInt64 = 8
      if size32 == 1 {
        guard let largeData = readChunk(handle, 8) else { return [] }
        size = be64([UInt8](largeData), 0)
        headerSize = 16
      } else if size32 == 0 {
        size = UInt64.max
      }
      guard size >= headerSize else { return [] }
      if type == "moov" {
        let payload: Data
        if size == UInt64.max {
          payload = readToEnd(handle, limit: 128 * 1024 * 1024)
        } else {
          let remaining = size - headerSize
          if remaining > 128 * 1024 * 1024 { return [] }
          guard let exact = readChunk(handle, Int(remaining)) else { return [] }
          payload = exact
        }
        guard let chpl = findChpl([UInt8](payload)) else { return [] }
        return parseChpl(chpl)
      }
      if size == UInt64.max { return [] }
      position += size
      do { try handle.seek(toOffset: position) } catch { return [] }
    }
  }

  /// Never change the container: only export to a type that matches the source extension.
  static func chooseOutputFileType(for url: URL, session: AVAssetExportSession) throws -> AVFileType {
    let preferred: AVFileType?
    switch url.pathExtension.lowercased() {
    case "m4a": preferred = .m4a
    case "mp4": preferred = .mp4
    case "m4v": preferred = .m4v
    case "mov": preferred = .mov
    case "mp3": preferred = .mp3
    case "wav": preferred = .wav
    case "aiff", "aif": preferred = .aiff
    case "ac3": preferred = .ac3
    default: preferred = nil
    }
    guard let type = preferred, session.supportedFileTypes.contains(type) else {
      throw Exception(name: "UNSUPPORTED_FORMAT", description: "Cannot write .\(url.pathExtension) without changing the container")
    }
    return type
  }

  static func resolveURL(_ uri: String) -> URL? {
    if uri.hasPrefix("ph://") { return nil }
    if uri.hasPrefix("file://") { return URL(string: uri) }
    if uri.hasPrefix("/") { return URL(fileURLWithPath: uri) }
    return URL(string: uri)
  }

  /// ph:// needs PhotoKit asset loading, which this module does not implement.
  static func rejectPhotoLibraryURI(_ uri: String) throws {
    if uri.hasPrefix("ph://") {
      throw Exception(name: "UNSUPPORTED_FORMAT", description: "ph:// URIs are not supported on iOS; export the photo to a file:// URI first")
    }
  }

  static func fourCCString(_ code: FourCharCode) -> String {
    let bytes: [UInt8] = [
      UInt8((code >> 24) & 0xff),
      UInt8((code >> 16) & 0xff),
      UInt8((code >> 8) & 0xff),
      UInt8(code & 0xff),
    ]
    return String(bytes: bytes, encoding: .ascii)?.trimmingCharacters(in: .whitespaces) ?? ""
  }

  static func audioCodecName(_ formatID: AudioFormatID) -> String {
    switch formatID {
    case kAudioFormatMPEG4AAC, kAudioFormatMPEG4AAC_HE, kAudioFormatMPEG4AAC_HE_V2, kAudioFormatMPEG4AAC_LD, kAudioFormatMPEG4AAC_ELD:
      return "aac"
    case kAudioFormatAppleLossless:
      return "alac"
    case kAudioFormatMPEGLayer3:
      return "mp3"
    case kAudioFormatAC3:
      return "ac3"
    case kAudioFormatEnhancedAC3:
      return "eac3"
    case kAudioFormatFLAC:
      return "flac"
    case kAudioFormatOpus:
      return "opus"
    case kAudioFormatLinearPCM:
      return "lpcm"
    default:
      let name = fourCCString(formatID).lowercased()
      return name.isEmpty ? "unknown" : name
    }
  }

  static func detectByMagic(uri: String, ext: String) throws -> [String: Any]? {
    guard let url = resolveURL(uri), let handle = try? FileHandle(forReadingFrom: url) else { return nil }
    defer { try? handle.close() }
    let data = handle.readData(ofLength: 32)
    let bytes = [UInt8](data.prefix(32))
    guard bytes.count >= 4 else { return nil }
    if bytes[0]==0x49 && bytes[1]==0x44 && bytes[2]==0x33 { return ["type":"audio","format":"mp3","mimeType":"audio/mpeg","confidence":1,"method":"magic","extension":ext] }
    if bytes[0]==0x66 && bytes[1]==0x4c && bytes[2]==0x61 && bytes[3]==0x43 { return ["type":"audio","format":"flac","mimeType":"audio/flac","confidence":1,"method":"magic","extension":ext] }
    if bytes[0]==0x4f && bytes[1]==0x67 && bytes[2]==0x67 && bytes[3]==0x53 { return ["type":"audio","format":"ogg","mimeType":"audio/ogg","confidence":1,"method":"magic","extension":ext] }
    if bytes.count>=12 && bytes[4]==0x66 && bytes[5]==0x74 && bytes[6]==0x79 && bytes[7]==0x70 {
      let brand = String(bytes: bytes[8..<12], encoding: .ascii) ?? ""
      if ["heic","heix","hevc","hevx"].contains(brand) {
        return ["type":"image","format":"heic","mimeType":"image/heic","confidence":1,"method":"magic","extension":ext]
      }
      if ["mif1","msf1"].contains(brand) {
        return ["type":"image","format":"heif","mimeType":"image/heif","confidence":1,"method":"magic","extension":ext]
      }
      if brand == "avif" || brand == "avis" {
        return ["type":"image","format":"avif","mimeType":"image/avif","confidence":1,"method":"magic","extension":ext]
      }
      if brand == "qt  " {
        return ["type":"video","format":"mov","mimeType":"video/quicktime","confidence":1,"method":"magic","extension":ext]
      }
      let audioBrand = brand == "M4A " || brand == "M4B " || brand == "mp4a"
      let isAudio = audioBrand || ext=="m4a" || ext=="m4b" || ext=="aac"
      return ["type": isAudio ? "audio":"video","format": isAudio ? "m4a":"mp4","mimeType": isAudio ? "audio/mp4":"video/mp4","confidence": audioBrand ? 1 : 0.7,"method": audioBrand ? "magic" : "extension","extension":ext]
    }
    if bytes[0]==0xFF && bytes[1]==0xD8 && bytes[2]==0xFF { return ["type":"image","format":"jpeg","mimeType":"image/jpeg","confidence":1,"method":"magic","extension":ext] }
    if bytes[0]==0x89 && bytes[1]==0x50 && bytes[2]==0x4E && bytes[3]==0x47 { return ["type":"image","format":"png","mimeType":"image/png","confidence":1,"method":"magic","extension":ext] }
    if bytes[0]==0x25 && bytes[1]==0x50 && bytes[2]==0x44 && bytes[3]==0x46 { return ["type":"document","format":"pdf","mimeType":"application/pdf","confidence":1,"method":"magic","extension":ext] }
    return nil
  }

  static func detectInternal(uri: String) throws -> [String: Any] {
    let ext = (uri as NSString).pathExtension.lowercased()
    if let m = try detectByMagic(uri: uri, ext: ext) { return m }
    if let map = extensionMap[ext] { return ["type":map.type,"format":map.format,"mimeType":map.mime,"confidence":0.6,"method":"extension","extension":ext] }
    return ["type":"unknown","format":"unknown","mimeType":"application/octet-stream","confidence":0,"method":"unknown","extension":ext]
  }

  static func fileInfo(uri: String, detection: [String: Any]) -> [String: Any] {
    let url = resolveURL(uri)
    let name = url?.lastPathComponent ?? (uri.components(separatedBy: "/").last ?? "unknown")
    var size: Int64 = -1
    if let url = url, let attrs = try? FileManager.default.attributesOfItem(atPath: url.path) { size = (attrs[.size] as? Int64) ?? -1 }
    return ["uri": uri, "name": name, "size": size, "extension": detection["extension"] as? String ?? "", "mimeType": detection["mimeType"] as? String ?? "application/octet-stream"]
  }

  static func readAudio(url: URL, uri: String, detection: [String: Any], includeArtwork: Bool = true, includeChapters: Bool = true) throws -> [String: Any] {
    let asset = AVURLAsset(url: url)
    let duration = CMTimeGetSeconds(asset.duration)
    var common: [String: Any] = [:]
    var raw: [String: Any] = [:]
    for item in asset.metadata {
      if let key = item.commonKey?.rawValue, let value = item.stringValue {
        raw[key] = value
        switch key {
        case "title": common["title"] = value
        case "artist": common["artist"] = value
        case "albumName": common["album"] = value
        case "type": common["genre"] = value
        default: break
        }
      }
    }
    for item in asset.metadata(forFormat: .iTunesMetadata) { raw[item.identifier?.rawValue ?? "unknown"] = item.stringValue ?? "" }
    let artwork = includeArtwork ? ((try? extractArtworks(url: url, options: nil)) ?? []) : []
    let audio: [String: Any] = ["duration": duration.isFinite ? duration : NSNull(), "codec": detection["format"] as? String ?? "unknown"].compactMapValues { $0 is NSNull ? nil : $0 }
    let chapters = includeChapters ? Self.chapters(url: url, detection: detection) : []
    return ["type":"audio","file": fileInfo(uri: uri, detection: detection),"common": common,"audio": audio,"artwork": artwork,"chapters": chapters,"raw": raw]
  }

  static func readVideo(url: URL, uri: String, detection: [String: Any], includeChapters: Bool = true) throws -> [String: Any] {
    let asset = AVURLAsset(url: url)
    let duration = CMTimeGetSeconds(asset.duration)
    var video: [String: Any] = ["container": detection["format"] as? String ?? "unknown"]
    if duration.isFinite { video["duration"] = duration }
    var streams: [[String: Any]] = []
    // Per-track demux via AVAssetTrack §9 + HDR exhaustive
    for track in asset.tracks {
      let mime = track.mediaType.rawValue
      var entry: [String: Any] = ["index": track.trackID, "type": track.mediaType == .video ? "video" : track.mediaType == .audio ? "audio" : "other"]
      if track.mediaType == .video {
        let fourCC = track.formatDescriptions.first.flatMap { CMFormatDescriptionGetMediaSubType($0 as! CMFormatDescription) } .map { String(format: "%c%c%c%c", ($0>>24)&0xff, ($0>>16)&0xff, ($0>>8)&0xff, $0&0xff) } ?? "h264"
        // Dolby Vision signaled via fourCC dvhe/dvav or codec string
        if fourCC.lowercased().hasPrefix("dv") || fourCC == "dovi" {
          entry["codec"] = "dolby-vision"
          entry["hdr"] = "Dolby Vision"
          video["hdr"] = "Dolby Vision"
          video["videoCodec"] = "dolby-vision"
        } else {
          entry["codec"] = fourCC.lowercased()
          if video["videoCodec"] == nil { video["videoCodec"] = fourCC.lowercased() }
        }
        entry["width"] = Int(track.naturalSize.width)
        entry["height"] = Int(track.naturalSize.height)
        entry["frameRate"] = track.nominalFrameRate
        entry["language"] = track.languageCode
        // HDR detection via formatDescriptions extensions
        if let desc = track.formatDescriptions.first as? CMFormatDescription,
           let ext = CMFormatDescriptionGetExtensions(desc) as? [String:Any] {
          if let colorPrimaries = ext[kCMFormatDescriptionExtension_ColorPrimaries as String] as? String,
             let transfer = ext[kCMFormatDescriptionExtension_TransferFunction as String] as? String {
            if colorPrimaries.contains("ITU_R_2020") && transfer.contains("SMPTE2084") {
              // Check for HDR10+ via presence of HDR10Plus key (iOS 17+)
              if ext["HDR10Plus"] != nil || ext["HasHDR10Plus"] != nil {
                entry["hdr"] = "HDR10+"
                video["hdr"] = "HDR10+"
              } else if video["hdr"] == nil {
                entry["hdr"] = "HDR10"
                video["hdr"] = "HDR10"
              }
            } else if transfer.contains("HLG") {
              entry["hdr"] = "HLG"
              video["hdr"] = "HLG"
            }
          }
          // Fallback via transfer alone
          if let t = ext[kCMFormatDescriptionExtension_TransferFunction as String] as? String, t.contains("HLG"), video["hdr"] == nil {
            video["hdr"] = "HLG"
          }
        }
      } else if track.mediaType == .audio {
        var codec = "unknown"
        var channels: Int? = nil
        if let anyDesc = track.formatDescriptions.first {
          let desc = anyDesc as! CMFormatDescription
          if let asbd = CMAudioFormatDescriptionGetStreamBasicDescription(desc)?.pointee {
            codec = Self.audioCodecName(asbd.mFormatID)
            channels = Int(asbd.mChannelsPerFrame)
          } else {
            let name = Self.fourCCString(CMFormatDescriptionGetMediaSubType(desc)).lowercased()
            codec = name.isEmpty ? "unknown" : name
          }
        }
        entry["codec"] = codec
        entry["language"] = track.languageCode
        if let channels = channels { entry["channels"] = channels }
      } else if track.mediaType == .subtitle || track.mediaType == .closedCaption || track.mediaType == .text {
        entry["codec"] = "subtitle"
        entry["language"] = track.languageCode
      } else {
        entry["codec"] = mime
      }
      streams.append(entry)
    }
    if streams.isEmpty, let track = asset.tracks(withMediaType: .video).first {
      video["width"] = Int(track.naturalSize.width)
      video["height"] = Int(track.naturalSize.height)
      video["frameRate"] = track.nominalFrameRate
    }
    let vStreams = streams.filter { ($0["type"] as? String) == "video" }
    let aStreams = streams.filter { ($0["type"] as? String) == "audio" }
    let sStreams = streams.filter { ($0["type"] as? String) == "subtitle" }
    if video["hdr"] == nil { video["hdr"] = "SDR" }
    let chapters = includeChapters ? Self.chapters(url: url, detection: detection) : []
    return ["type":"video","file": fileInfo(uri: uri, detection: detection),"video": video,"streams": streams,"streamsByType": ["video":vStreams,"audio":aStreams,"subtitle":sStreams],"audioTracks": aStreams,"subtitles": sStreams,"chapters": chapters,"raw": [:]]
  }

  static func readImage(url: URL, uri: String, detection: [String: Any]) throws -> [String: Any] {
    guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
          let props = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [String: Any] else {
      return ["type":"image","file": fileInfo(uri: uri, detection: detection),"image":["width":0,"height":0,"mimeType": detection["mimeType"] as? String ?? "image/jpeg"],"exif": [:],"raw": [:]]
    }
    let w = props[kCGImagePropertyPixelWidth as String] as? Int ?? 0
    let h = props[kCGImagePropertyPixelHeight as String] as? Int ?? 0
    var exif: [String: Any] = [:]
    if let tiff = props[kCGImagePropertyTIFFDictionary as String] as? [String: Any] {
      exif["make"] = tiff[kCGImagePropertyTIFFMake as String]
      exif["model"] = tiff[kCGImagePropertyTIFFModel as String]
    }
    if let exifDict = props[kCGImagePropertyExifDictionary as String] as? [String: Any] {
      exif["fNumber"] = exifDict[kCGImagePropertyExifFNumber as String]
      exif["iso"] = (exifDict[kCGImagePropertyExifISOSpeedRatings as String] as? [Int])?.first
      exif["focalLength"] = exifDict[kCGImagePropertyExifFocalLength as String]
      exif["dateTaken"] = exifDict[kCGImagePropertyExifDateTimeOriginal as String]
    }
    if let gps = props[kCGImagePropertyGPSDictionary as String] as? [String: Any],
       let lat = gps[kCGImagePropertyGPSLatitude as String] as? Double, let lon = gps[kCGImagePropertyGPSLongitude as String] as? Double {
      exif["location"] = ["latitude": lat, "longitude": lon]
    }
    var xmp: [String:Any]? = nil
    if let x = props[kCGImagePropertyXMPDictionary as String] as? [String:Any] { xmp = x }
    // Include IPTC if present
    let iptc = props[kCGImagePropertyIPTCDictionary as String] as? [String:Any]
    return ["type":"image","file": fileInfo(uri: uri, detection: detection),"image":["width":w,"height":h,"mimeType": detection["mimeType"] as? String ?? "image/jpeg"],"exif": exif.compactMapValues{ $0 },"iptc": iptc ?? [:],"xmp": xmp ?? [:],"raw": props]
  }

  static func readDocument(url: URL, uri: String, detection: [String: Any]) throws -> [String: Any] {
    var doc: [String: Any] = [:]
    if url.pathExtension.lowercased() == "pdf", let pdf = CGPDFDocument(url as CFURL) {
      doc["pageCount"] = pdf.numberOfPages
      if let info = pdf.info as? [String:Any] {
        doc["title"] = info["Title"] ?? info["title"]
        doc["author"] = info["Author"] ?? info["author"]
        doc["creator"] = info["Creator"]
      }
      doc["encrypted"] = pdf.isEncrypted
      doc["version"] = "\(pdf.majorVersion).\(pdf.minorVersion)"
    }
    return ["type":"document","file": fileInfo(uri: uri, detection: detection),"document": doc,"raw": [:]]
  }

  static func extractArtworks(url: URL, options: [String: Any]?) throws -> [[String: Any]] {
    let asset = AVURLAsset(url: url)
    let fm = FileManager.default
    var results: [[String: Any]] = []
    for item in asset.metadata where item.commonKey == .artwork {
      if let data = item.dataValue {
        try? fm.createDirectory(at: artworkCacheDir, withIntermediateDirectories: true)
        let src = CGImageSourceCreateWithData(data as CFData, nil)
        var mime = "image/jpeg"
        var ext = "jpg"
        if let uti = src.flatMap({ CGImageSourceGetType($0) }).flatMap({ UTType($0 as String) }) {
          mime = uti.preferredMIMEType ?? mime
          ext = uti.preferredFilenameExtension ?? ext
        }
        let file = artworkCacheDir.appendingPathComponent("art_\(sha256Hex(data).prefix(16)).\(ext)")
        if !fm.fileExists(atPath: file.path) {
          try? data.write(to: file)
          pruneArtworkCache(keep: file)
        } else {
          try? fm.setAttributes([.modificationDate: Date()], ofItemAtPath: file.path)
        }
        var entry: [String: Any] = [
          "type": results.isEmpty ? "front" : "other",
          "mimeType": mime,
          "uri": "file://\(file.path)",
        ]
        if let props = src.flatMap({ CGImageSourceCopyPropertiesAtIndex($0, 0, nil) as? [String: Any] }) {
          if let w = props[kCGImagePropertyPixelWidth as String] as? Int { entry["width"] = w }
          if let h = props[kCGImagePropertyPixelHeight as String] as? Int { entry["height"] = h }
        }
        results.append(entry)
      }
    }
    return results
  }
}
