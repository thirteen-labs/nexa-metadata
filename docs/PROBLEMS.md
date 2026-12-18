# Problems in `@obsidian_north/nexa-metadata` 1.0.3

Problems I found in `@obsidian_north/nexa-metadata` 1.0.3. I read the package source and native code. I did not run it on a device.

**Verification policy:** an item says **DONE (verified)** only when a check ran and passed for that fix. Checks run here:

- JS/packaging: `npm run build` (typecheck plus CommonJS/`.d.ts` emit to `dist/`), `npm test -- --runInBand` (10 suites, 51 tests) and Node checks against `dist/`.
- Android compile: the three Kotlin files compiled with `kotlinc` 2.0.21 and JDK 17 against Android 34 `android.jar`, jaudiotagger 2.2.5, exifinterface 1.3.7 classes and small Expo module stubs. Exit 0 with 4 warnings. No full Expo Gradle build, no R8 release build and no device run were possible here (no Android SDK/NDK).
- Android chapter behavior: a JVM test called the compiled `findChpl` and `parseChpl` on a synthetic MP4 `moov/udta/chpl` box with two chapters. It returned both chapters with the right titles and start times.
- iOS: no Swift compiler or Xcode exists on this Windows machine. A tree-sitter Swift parse of `NexaMetadataModule.swift` found 0 syntax errors. Type checking and runtime behavior were not verified.

- **DONE (verified):** items 15, 17.
- **PARTIAL (verified in part):** items 12 (video/document still refuse), 16 (Android `chpl` parser verified; iOS syntax only; other formats return `[]`), 18 (JS magic table verified; Android detector compiled, not run).
- **COMPILE VERIFIED — NOT DEVICE TESTED (Android) / SWIFT SYNTAX ONLY (iOS):** Android Kotlin fixes, and the mixed Android+iOS items 14, 21, 22 and 23.
- **NOT VERIFIED:** items 1, 2 (no Gradle or R8 build) and the Swift-only items 13, 20, 24, 25, 26 (syntax parsed, not compiled).

**Release build (affects Deep Player now)**
1. **R8 strips jaudiotagger reflection.** The package rules only contain `-dontwarn`. jaudiotagger loads classes by name (`Class.forName` for ID3 frame bodies, reflection copy in `ID3Tags.copyObject`, ASF chunk readers). Release R8 removes them. The app now covers this with six rules in `app.json`.
   - **Status: NOT VERIFIED** — `android/consumer-rules.pro` keeps `org.jaudiotagger.**` with all members, plus `Signature`, `InnerClasses` and `EnclosingMethod`. No R8 release build was run.
2. **`java.nio.file` needs API 26, but the module allows minSdk 24.** jaudiotagger's `AudioFileIO`/`MP3File` use `java.nio.file`. Tag reads can fail on Android 7.x unless Java desugaring is on.
   - **Status: NOT VERIFIED** — `android/build.gradle` enables core library desugaring with `desugar_jdk_libs_nio:2.1.5`. `app.plugin.js` adds the same flag and dependency to the host app's Groovy `android/app/build.gradle`. The plugin helper was checked with Node and is idempotent. No Gradle build was run.

**Android read path (the part Deep Player uses)**
3. **`content://` reads leak full file copies into the cache.** `NexaMetadataParser.copyContentToTemp` copies the whole file, then calls `deleteOnExit()`. That call does nothing on Android. Every `content://` read leaves a full-size temp file in `cacheDir`.
   - **Status: COMPILE VERIFIED — NOT DEVICE TESTED** — temp copies are deleted in `finally` for audio, video, PDF and EPUB reads. `deleteOnExit()` is gone. The temp copy keeps the media extension.
4. **Artwork cache has no limit or cleanup.** `cacheArtwork` writes files to `cache/nexa-metadata/artwork` and never removes old ones. `extractArtwork` also writes resized files with a timestamp name.
   - **Status: COMPILE VERIFIED (Android) — SWIFT SYNTAX ONLY (iOS)** — Android prunes the artwork cache to 128 files and 7 days on every new file. Cache hits refresh the file time. Artwork file names use a SHA-256 content hash on both platforms. The prune count now includes the kept file (no off-by-one). iOS uses the same prune limit.
5. **`file://` paths with spaces or `%20` can miss magic-byte detection.** `NexaMetadataDetector.detect` builds `File(uriString.removePrefix("file://"))` without decoding. It then falls back to the file extension with 0.6 confidence.
   - **Status: COMPILE VERIFIED — NOT DEVICE TESTED** — the file fallback uses the decoded `Uri.path` and runs in its own `try` block.
6. **`getArtwork` and `extractArtwork` each do a full read.** They call `NexaMetadataParser.read` with no `includeRaw:false`, so they build the full envelope. This is extra work if the app calls them per track.
   - **Status: COMPILE VERIFIED — NOT DEVICE TESTED** — Android `getArtwork` and `extractArtwork` pass `includeRaw: false` and `includeArtwork: true`. iOS already extracts artwork directly.

**Android edit path (not used by Deep Player today)**
7. **`writeArtwork` likely fails on Android.** jaudiotagger's `TagOptionSingleton.isAndroid` stays `false`, so `ArtworkFactory` uses desktop `java.awt`/`javax.imageio` classes. The `-dontwarn` rules hide the warning but do not add the classes.
   - **Status: COMPILE VERIFIED — NOT DEVICE TESTED** — the module sets `TagOptionSingleton.isAndroid = true` in `OnCreate`. Artwork is attached as bytes with `ArtworkFactory.getNew()`.
8. **`write`, `remove`, and `writeArtwork` reject `content://` URIs.** They build `File(uri.removePrefix("file://"))`, so they throw "File not found" for content URIs.
   - **Status: COMPILE VERIFIED — NOT DEVICE TESTED** — `write`, `remove`, `sanitize` and `writeArtwork` copy `content://` input to a temp file with the right extension, edit it, then write it back with `ContentResolver.openOutputStream(uri, "wt")`. The host app must hold a write grant.
9. **`write` leaves a `.bak` file beside the track.** It copies to `<name>.bak` and never deletes it. Media scan can then index the duplicate.
   - **Status: COMPILE VERIFIED (Android) — SWIFT SYNTAX ONLY (iOS)** — a rollback copy restores the file on failure. Backup now defaults to `false` on both platforms. With `backup: true`, both platforms write `<name>.bak` beside the file; Android does this for file paths only (`content://` has no sidecar path).
10. **`write` silently ignores many accepted fields.** It only sets 12 common text fields. `artwork`, `lyrics`, `loudness`, and `identifiers` from `WriteOptions` are dropped without error.
    - **Status: COMPILE VERIFIED — NOT DEVICE TESTED** — `write` now sets artwork, lyrics (`text` or string), identifiers (ISRC, MusicBrainz ids), `trackOf`, `discOf`, `encoder` and `language`. Unsupported fields and `loudness` throw `UNSUPPORTED_FORMAT`.
11. **`sanitize` does not clean audio tags.** The audio branch only commits the tag and deletes nothing. The image branch only clears GPS latitude, longitude, and altitude. Preset fields like `device`, `software`, and `author` do nothing.
    - **Status: COMPILE VERIFIED (Android) — SWIFT SYNTAX ONLY (iOS)** — Android `sanitize` deletes mapped audio tags (artist fields for `author`, encoder for `device`/`software`, raw GPS ids for `gps`) and clears mapped EXIF tags for images. It throws `UNSUPPORTED_FORMAT` when nothing matched. iOS clears GPS, TIFF make/model/software/artist and Exif lens model, and throws for non-image files.
12. **`remove` fails for images, videos, and documents.** It always calls jaudiotagger `AudioFileIO.read`, which throws on non-audio files.
    - **Status: PARTIAL — COMPILE VERIFIED (Android), NOT DEVICE TESTED** — images now use `ExifInterface`; audio uses jaudiotagger. Video and document files now throw a clear `UNSUPPORTED_FORMAT` instead of a jaudiotagger crash. Removing tags from video and document containers is still not implemented.

**iOS (brief)**
13. **`write` can change the container type.** It exports with `AVAssetExportPresetPassthrough` and falls back to `.m4a` when the original type is not in `availableExportFileTypes`. That can put M4A data in an `.mp3` or `.flac` file.
    - **Status: SWIFT SYNTAX PARSED ONLY — NOT COMPILED** — `chooseOutputFileType` picks the export type from the original extension and throws `UNSUPPORTED_FORMAT` when `session.supportedFileTypes` does not include it. Used by `write`, `remove` and `writeArtwork`.
14. **`saveArtwork(uri, outUri)` cannot copy to a new path.** No platform implements native `saveArtwork`, so the JS layer throws `UNSUPPORTED_FORMAT` when `outUri` differs.
    - **Status: COMPILE VERIFIED (Android) — SWIFT SYNTAX ONLY (iOS)** — Android and iOS now implement native `saveArtwork(uri, outUri, options)` and copy the artwork to `outUri`. Both reject an `outUri` that is not a file path (`INVALID_URI`), and both return early when the output path is the artwork path.

**Packaging**
15. **The package ships TypeScript source only** (`main: src/index.ts`). Metro handles it, but plain Node or Jest without a TS transform cannot load it.
    - **Status: DONE (verified)** — `npm run build` emits CommonJS and `.d.ts` files to `dist/` via `tsconfig.build.json`. `main`, `types` and the default export point to `dist/`; the `react-native` condition still points to `src/index.ts`. `prepack` runs the build. `node -e "require('./dist/index.js')"` loaded the API, and Jest passes.
16. **Chapters on Android always return `[]`.** `extractChapters` uses magic metadata keys 100/101/200, not public constants. The README admits this.
    - **Status: PARTIAL — Android `chpl` parser compiled and verified with a JVM test (two chapters, right titles and start times); iOS `chpl` parser syntax-parsed only, not compiled or run** — hidden `MediaMetadataRetriever` keys are gone. Android and iOS both parse the Nero `chpl` box in MP4, M4A, M4V and MOV files (audio and video reads). Android also opens plain local paths for chapters, and fast mode skips chapter reads. Other formats still return `[]`.

Items 1–9 affect real behavior. Items 1 and 2 matter for the release APK. Items 3 and 4 affect disk use during library scans. Items 7–12 matter only if you add tag editing later.

The following missing items use the app's main path: Android reads, scan and artwork.

**Read and scan path**

17. **`getArtwork` often does two full reads.** When native returns an empty list, or when `options.type` filters out every item, the JS layer does not stop. It calls `read(uri)` again, and that calls native `read` again. On Android, native `getArtwork` ignores `type`, so a request for `front` on a track with only `other` artwork causes a second read. Repeated calls hit the cache after the first one. (`src/artwork/ArtworkManager.ts`)
    - **Status: DONE (verified)** — a native array result, even empty or fully filtered, is returned as is. A Node check against `dist/` with a mocked native module returned `[]`, called native `getArtwork` once and called JS `read` zero times.
18. **Any ZIP file is detected as EPUB on Android.** `detectByMagic` maps the ZIP header `PK\x03\x04` to `document/epub` with confidence 0.8. Plain ZIP, DOCX, CBZ and APK files all get this result. (`NexaMetadataDetector.kt`)
    - **Status: PARTIAL** — the JS magic table is verified with a Node check: `PK\x03\x04` with `zip` or `docx` returns no magic match, and with `epub` returns EPUB. The Android detector change compiled with `kotlinc`, but was not run on a device.
19. **`scan()` and fast mode still do full native work.** Android `readAudio` copies `content://` files to temp, reads all tags, and builds the raw tag dump, loudness and identifiers. The JS layer strips the result after the read. (`MetadataReader.ts`, `NexaMetadataParser.kt`)
    - **Status: COMPILE VERIFIED — NOT DEVICE TESTED** — fast mode skips the `tag.fields` raw dump, the ReplayGain/R128 loudness block and the identifiers block. The raw dump still runs in fast mode when `includeRaw: true` is passed. Common tags are still read for the scan result.
20. **iOS `read` ignores the read options.** The Swift `read` gets `options` but drops them. `readAudio` always extracts artwork and writes temp files, even in fast mode or with `includeArtwork: false`. The artwork temp name uses `hashValue`, which changes each launch, so old files pile up. (`NexaMetadataModule.swift`, item 4)
    - **Status: SWIFT SYNTAX PARSED ONLY — NOT COMPILED** — iOS `read` (now a `throws` AsyncFunction closure) honors `includeArtwork` (off by default in fast mode), `includeChapters` and `includeRaw: false`. Artwork temp names use a SHA-256 prefix and the temp folder is pruned. iOS artwork entries now use the real MIME type and extension, with the first item `front` and later items `other`.

**Edit path**

21. **`remove` and `sanitize` report success when nothing changed.** Android `remove` catches every field error, commits and returns normally. Android `sanitize` commits audio tags with no change, and catches image errors. iOS `sanitize` returns success for audio and video files and changes nothing. An edit UI will show success when the file is unchanged.
    - **Status: COMPILE VERIFIED (Android) — SWIFT SYNTAX ONLY (iOS)** — Android `remove` and `sanitize` count removed fields and throw `UNSUPPORTED_FORMAT` when the count is zero. iOS `sanitize` throws for non-image files and unsupported fields, and reports write errors. iOS `remove` requires at least one requested item to be present.
22. **Android `write` ignores `atomic` and accepts a no-op patch.** It always uses a temp copy and rename. It also returns success when the patch has no accepted field, while iOS throws `UNSUPPORTED_FORMAT`. Backup also differs by platform: Android defaults to `true`, iOS to `false`. This extends item 10 and item 9.
    - **Status: COMPILE VERIFIED (Android) — SWIFT SYNTAX ONLY (iOS)** — `atomic: false` copies over the file instead of renaming. An empty or fully unsupported patch throws `UNSUPPORTED_FORMAT`. Backup now defaults to `false` on Android and iOS, and `backup: true` writes `<name>.bak` beside the file on both platforms (Android file paths only).
23. **iOS `writeArtwork` drops all other metadata.** It sets `session.metadata = [item]`, so title, artist and all other tags are lost. It also deletes the original before moving the temp file, so a failed move loses the track. Android `writeArtwork` writes directly to the original with no backup or rollback, so a failed commit can corrupt it. (`NexaMetadataModule.swift`, `NexaMetadataModule.kt`)
    - **Status: COMPILE VERIFIED (Android) — SWIFT SYNTAX ONLY (iOS)** — iOS keeps existing metadata items, replaces only artwork, and uses `replaceItemAt`. Android `writeArtwork` uses a rollback copy, temp edit, read-back check and rename.

**iOS read and files**

24. **`ph://` URLs fail on iOS.** No Photos or PhotoKit code exists, and `resolveURL` just builds a URL from the string. The README and `app.plugin.js` say the host app only needs a usage string. A usage string alone does not make AVFoundation read `ph://`. Also, `extractArtwork` uses `UIImage` with no `import UIKit` line, which is a likely Swift compile error.
    - **Status: SWIFT SYNTAX PARSED ONLY — NOT COMPILED** — `ph://` is refused with `UNSUPPORTED_FORMAT`, `resolveURL` returns nil for it, `import UIKit` is added, and the README/plugin/AGENTS text is updated. No Swift build was run.
25. **iOS `hash` loads the whole file into memory** when `limitBytes` is not set. It appends every chunk to one `Data` value. A large video can exhaust memory. Android streams the digest.
    - **Status: SWIFT SYNTAX PARSED ONLY — NOT COMPILED** — iOS updates the CryptoKit hasher with each 8 KiB chunk.
26. **iOS video stream data is wrong for audio tracks.** It sets `channels` to `track.formatDescriptions.count` and hardcodes the codec to `"aac"`. (`NexaMetadataModule.swift`, `readVideo`)
    - **Status: SWIFT SYNTAX PARSED ONLY — NOT COMPILED** — `readVideo` reads the codec and channel count from the audio format description.
