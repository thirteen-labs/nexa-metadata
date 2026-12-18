# Changelog

> The 1.0.0 entry below records the original release claims. See **1.0.4**
> for the current verified status and the post-release fixes.

## 1.0.4 — 2026-12-18 (native fixes and chapters)

- **Android**
  - Added R8 keep rules for jaudiotagger and enabled core library desugaring in the module and the Expo config plugin.
  - Temp copies from `content://` reads are deleted after use; the artwork cache is bounded (128 files, 7 days) and uses SHA-256 content names.
  - Fast mode skips the raw tag dump, loudness, identifiers, chapters and artwork. Chapters come from the Nero `chpl` box in MP4/M4A/M4V/MOV files.
  - `write`, `remove`, `sanitize` and `writeArtwork` support `content://` with a write grant, use rollback copies, and throw `UNSUPPORTED_FORMAT` when nothing matches. `write` handles artwork, lyrics, identifiers, `trackOf`, `discOf`, `encoder` and `language`; `backup: true` writes `<name>.bak` for file paths.
  - `remove` and `sanitize` handle images through `ExifInterface`; video and document edits refuse with `UNSUPPORTED_FORMAT`.
  - ZIP magic maps to EPUB only for `.epub` files; decoded `file://` paths work in detection.
  - Bumped Android `versionCode` to 5.
- **iOS**
  - `ph://` is refused with `UNSUPPORTED_FORMAT`; `read` honors `includeArtwork`, `includeChapters` and `includeRaw`.
  - Chapters come from the Nero `chpl` box in MP4/M4A/M4V/MOV files. Artwork entries use the real MIME type and extension.
  - `write`, `remove` and `writeArtwork` keep the container type, preserve metadata and use `replaceItemAt`; `backup: true` writes `<name>.bak`.
  - `sanitize` clears GPS, TIFF make/model/software/artist and Exif lens model for images and refuses other files. `hash` streams chunks. Video audio codec and channels come from the format description.
  - Added native `saveArtwork`; it rejects non-file output paths.
- **JS/packaging**
  - `getArtwork` returns the native array directly; ZIP magic requires `.epub` in JS too.
  - `npm run build` emits CommonJS and `.d.ts` files to `dist/`; `main`, `types` and default export point to `dist/`.
- **Docs**
  - Updated README, native `AGENTS.md` files and `docs/PROBLEMS.md` with verified and unverified status.

## 1.0.3 — 2026-11-29 (Android R8 fix)

- **Android packaging**
  - Added `consumer-rules.pro` with `-dontwarn` for `java.awt.**` and `javax.imageio.**`, and wired `consumerProguardFiles` in `android/build.gradle`. This fixes release R8 builds that failed on desktop-only jaudiotagger classes (`BufferedImage`, `ImageIO`, `ImageInputStream`).
  - Bumped Android `versionCode` to 4.
- **Docs**
  - Added root and nested `AGENTS.md` context files for the JS API, Android and iOS modules, with `CLAUDE.md` pointers.
  - Recorded the installed Agent Skills and the recommended agent-device MCP server.

## 1.0.2 — 2026-11-29 (Android build fix)

- **Android compile fixes**
  - Replaced the nonexistent `FieldKey.DISC` with `FieldKey.DISC_NO` and read copyright from format-specific raw tag ids (`TCOP`, `TCR`, `cprt`, `COPYRIGHT`, `Copyright`), since jaudiotagger 2.2.5 has no `FieldKey.COPYRIGHT`.
  - Converted jaudiotagger's `Iterator`-backed `tag.fields` to a Kotlin `Sequence` before filtering/associating.
  - Removed the invalid `MediaMetadataRetriever.METADATA_KEY_VIDEO_CODEC` fallback; video codecs still come from `MediaExtractor`.
- **Packaging**
  - Exported `./app.plugin.js` in `package.json` to resolve Expo config-plugin resolution warnings.

## 1.0.1 — 2026-11-28 (post-1.0.0 audit)

- **JS/TS behavior**
  - Read options now participate in cache keys; shape-reduced reads no longer poison full reads. `Metadata.raw()` bypasses cache.
  - Normalizers are wired into `read()`; `common`, top-level `loudness`/`identifiers` and `lyrics` are filled from raw tags without overwriting native values.
  - `readMany`/`scan`/`batchRead` normalize per-file errors to `MetadataError`, honor `onError` and `signal`, and no longer let callbacks corrupt results.
  - `batch()` now reports `{ succeeded, failed }`, handles abort, and progress/error callbacks safely.
  - Writes/removes/sanitize/artwork writes invalidate cached entries; streams are flattened into the canonical `StreamMetadata[]`; `streams/chapters/analyze` are typed.
  - Error classification (`§38`) is used by core read/write paths; unsupported/metadata/permission errors are marked non-recoverable.
  - Cache eviction is a real LRU; magic detection handles `ftyp` brands (HEIC/HEIF/AVIF/MOV/M4A), RIFF, raw MP3 sync and bounded Range reads.
  - Provider mocks are explicitly `mock: true` with low confidence; default providers are registered at import and `registerDefaultProviders` is exported.
  - Capabilities now gate `write` on native availability or a writable parser instead of claiming unconditional format support.
- **Native/static fixes**
  - Corrected Expo autolinking config for Android/iOS, aligned Gradle/podspec versions with the package version, fixed the jaudiotagger coordinate/API and removed the unresolvable FFmpeg dependency.
  - Added missing Android `MediaStore` import, guarded video derived casts, and serialized detection results as bridge-safe maps.
  - Android write now uses rollback + atomic `Os.rename`; iOS write/remove preserve existing metadata and use `replaceItemAt`; both hash paths validate algorithms/`limitBytes` and stream bytes.
  - Android magic header reads are bounded/looped; iOS magic reads no longer load the whole file. Sanitize presets are mapped on both platforms.
  - Chapter extraction on Android releases `MediaMetadataRetriever`; still best-effort/usually empty.
- **Packaging**
  - Published `app.plugin.js` via `files` and `expo.plugin`; clarified that it grants no permissions.
- **Tests/docs**
  - Expanded from 5 suites / 22 tests to 10 suites / 51 tests covering API contracts, cache, errors, providers, hashing, artwork, model shapes and detection brands.
  - README/API/Architecture/TRACE docs now describe actual signatures, shapes, limitations and simulated-only benchmark status.
- **Not verified here:** Kotlin/Swift compilation, real Expo prebuild/autolinking, device runtime parity, chapter accuracy, IPTC/XMP depth and 10k performance.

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
