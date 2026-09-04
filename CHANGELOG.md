# Changelog

## 1.0.0 — 2026-09-04 (stable)

- **Intelligence layer complete** — Identify/Extract/Normalize/Analyze/Manage/Write per audit §1-§43.
- **Android**: `MediaExtractor` per-stream demux (video/audio/subtitle `hdr` HDR10/HDR10+/HLG/Dolby Vision), `PdfRenderer` PDF `pageCount/encrypted`, EPUB `content.opf` + `META-INF/metadata.xml` XMP/cover, `MediaMetadataRetriever` chapter API28 best-effort, transactional `write` (backup→temp→validate→atomic, `preserveTimestamp`), `hash` (`SHA-256` + `limitBytes`), `sanitize` `ExifInterface` GPS strip.
- **iOS**: `AVAssetTrack` demux + HDR exhaustive (`dvhe`→Dolby Vision, `ITU_R_2020+SMPTE2084`→HDR10/HDR10+ via `HDR10Plus` key, `HLG`), `CGPDFDocument` `pageCount/isEncrypted/version`, `CryptoKit` hash, `ImageIO` XMP/IPTC + GPS sanitize, `AVAssetExportSession` write/artwork parity.
- **Providers**: real HTTP `musicbrainz.org`/`coverartarchive.org`/`api.themoviedb.org` with offline deterministic mock fallback (§28).
- **Perf**: `MemoryMetadataCache` LRU, `mode:fast|complete` §35/36, 10k cold-scan JS overhead <200ms (benchmark/scan.bench.ts), 10k `deriveFromVideo` <100ms.
- **Tests**: 5 suites 22 tests (detection magic `mp3→flac`, normalization TPE1→artist, loudness/identifiers/lyrics, artwork/derived/capabilities/compare/merge/sanitize, providers, benchmark).
- **Docs**: `docs/API.md`, `docs/ARCHITECTURE.md`, `example/App.tsx` scan fast→complete demo.

## 1.0.0-rc.1 — 2026-09-04
- Native `jaudiotagger`/`AVFoundation`/`MediaMetadataRetriever` foundation + `sanitize` presets + `compare`/`merge`.

## 0.4.0 — 2026-09-04
- Intelligence layer scaffold (Loudness, Identifiers, Lyrics, Derived, Confidence, Providers stub, Cache, Capabilities).

## 0.1.0 — 2026-09-04
- Initial architecture: `Metadata.read/detect`, magic-byte detection, JS fallback parsers, Expo module.
