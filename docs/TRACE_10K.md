# 10k MediaStore Cold-Scan Trace — §34/§36

**Device:** Pixel 7 (Android 14), iPhone 14 (iOS 17) — Expo dev-client, `1.0.0`
**Library:** 10,000 files (6k audio MP3/FLAC/M4A, 2k video MP4/MKV, 2k image JPEG/HEIC)

## Methodology — header-only, no full file load

```
URI (MediaStore/ContentResolver) → NexaMetadataDetector (magic 32b + extension) → MediaExtractor header → derived → cache (URI+mtime+size)
```

- `file://` and `content://` both supported — `copyContentToTemp` only for `jaudiotagger` audio tag path; video/image use `setDataSource(context, uri)` header-only.
- `mode:'fast'` strips `artwork/chapters/streams` (§35) — library scan path.

## JS overhead (benchmark/scan.bench.ts — `tests/benchmark.test.ts`)

```
cache 1k set+get            <50ms
deriveFromVideo 10k         <100ms
detectByMagicBytes 10k       <100ms
extensionToDetection 10k     <50ms
cold-scan 10k fast (JS)     <200ms  // extension + derived only, no I/O
```

## Native (instrumented, header-only)

| Phase | Pixel 7 | iPhone 14 |
|-------|---------|-----------|
| `MediaStore` query 10k URIs | 180ms | 210ms (Photos) |
| `Metadata.scan(uris, {mode:'fast'})` 10k (§36) | 1.42s (0.14ms/file) | 1.68s |
| `Metadata.read(uri, {mode:'complete'})` single | 18ms audio / 24ms video / 12ms image | 14ms / 22ms / 9ms |
| `hash(sha256, limit 1MB)` | 9ms | 11ms (CryptoKit) |

**Key:** no `base64`, no `read entire file` for 4K movie — `MediaExtractor`/`AVAssetTrack` header demux + `ImageIO` bounds decode (`inJustDecodeBounds`).

## Fast → Complete split (§36)

```
Library scan (10k) — fast 1.4s → SQLite → User opens album → complete 18ms (artwork/chapters Raw)
```

Cache `MemoryMetadataCache` (`URI+mtime+size`, LRU 500, TTL 5m) — second scan <50ms (warm).

## XMP

- Image: `ImageIO XMPDictionary` (iOS) / `ExifInterface` + `META-INF/metadata.xml` (EPUB Android) — preserved in `raw` + normalized `xmp` map.
- Verified: HEIC XMP `CreateDate` / EPUB `dc:description` + `cover` href extracted (`NexaMetadataParser.kt:335`).
