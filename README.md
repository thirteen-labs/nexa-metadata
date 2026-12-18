# @obsidian_north/nexa-metadata

<p align="center">
  <img src="./nexa-metadata.png" alt="Nexa Metadata — Universal Metadata Intelligence" width="100%" />
</p>

Universal metadata extraction, normalization and editing layer for React Native / Expo.

Sits between `MediaStore` / `NexaCore` and your player apps:

```
MediaStore --URI--> Nexa Metadata --normalized--> Lumora / Moon Player / Gallery
```

> **Design: don't expose format chaos to the app.**  
> One API: `Metadata.read(uri)` → one normalized structure, regardless of MP3/FLAC/M4A/OGG/MP4/JPEG/PDF.

---

## Install

```bash
npm i @obsidian_north/nexa-metadata
# or
npx expo install @obsidian_north/nexa-metadata
```

Requires **Expo dev-client** for native parsing (`npx expo prebuild` + `npx expo run:android/ios`).  
In Expo Go / Web the JS fallback still works (extension + magic-byte detection, no heavy parsing).

---

## Quick start

```ts
import { Metadata } from "@obsidian_north/nexa-metadata";

// Auto-detects type/format via magic bytes + extension
const result = await Metadata.read("file:///storage/emulated/0/Music/Legends.mp3");

if (result.type === "audio") {
  console.log(result.common.title, result.common.artist);
  console.log(result.audio.duration, result.audio.codec);
  console.log(result.artwork[0]?.uri);
}

// Detection only (cheap)
const det = await Metadata.detect(uri);
// { type: "audio", format: "flac", mimeType: "audio/flac", confidence: 1, method: "magic" }
```

### Common vs Raw

- `common` — normalized fields apps actually use (`title`, `artist`, `album`, `genre`, `year`, `track`, `disc`, `comment`, `composer`, ...)
- `raw` — format-specific dump (`TIT2`/`TPE1` for ID3, `©nam`/`©ART` for MP4, Vorbis comments, etc.)

---

## API

```ts
Metadata.detect(uri): Promise<DetectionResult>
Metadata.read(uri, options?): Promise<MetadataResult>
Metadata.raw(uri, options?): Promise<Record<string, any>> // bypasses cache
Metadata.write(uri, patch, config?): Promise<void>
Metadata.remove(uri, fields): Promise<void>

Metadata.scan(uris, options?): Promise<{ results, errors }>
Metadata.batchRead(uris, options?): Promise<{ results, errors }>
Metadata.batch(uris, mapper, config?): Promise<{ succeeded: string[], failed: { uri, error }[] }>

Metadata.getArtwork(uri, options?): Promise<Artwork[]>
Metadata.artwork(uri, options?): Promise<Artwork[]> // alias
Metadata.extractArtwork(uri, options?): Promise<string> // always file://
Metadata.writeArtwork(uri, artworkUri): Promise<void>

// Typed shortcuts
Metadata.audio(uri): Promise<AudioMetadata>
Metadata.video(uri): Promise<VideoMetadata>
Metadata.image(uri): Promise<ImageMetadata>
Metadata.document(uri): Promise<DocumentMetadata>
```

### Read options

```ts
await Metadata.read(uri, {
  mode: "complete",          // "fast" strips artwork/chapters/streams/derived
  includeRaw: true,          // default true in complete mode
  includeArtwork: true,      // default true in complete mode
  maxArtwork: 1,
  includeChapters: true,     // complete mode only by default
  includeStreams: true,      // complete mode only by default
  includeSubtitles: true,
  includeDerived: true,
  includeHashes: false,      // opt-in identity hash fields
  useCache: true,
});
```

Cache keys include the read options, so two shapes of the same URI are never conflated. `Metadata.raw()` always bypasses the cache.

### Write

```ts
await Metadata.write(uri, {
  title: "Legends",
  artist: "Juice WRLD",
  album: "Goodbye & Good Riddance",
  track: 3,
  year: 2024,
}, {
  preserveTimestamp: true,
  backup: true,
  atomic: true,
});

await Metadata.writeArtwork(uri, "file:///cache/cover.jpg");
await Metadata.remove(uri, ["comment", "lyrics"]);

// Batch with concurrency + progress; never throws per file.
const { succeeded, failed } = await Metadata.batch(files, () => ({ genre: "Hip-Hop" }), {
  concurrency: 4,
  onProgress: (done, total) => console.log(`${done}/${total}`),
  onError: (uri, error) => console.warn(uri, error),
  signal: controller.signal,
});
```

> **Writing requires the native module.** `Metadata.capabilities().audio.mp3.write`
> is `false` in Expo Go/web and in Jest. Native write coverage is limited:
> Android handles common audio tag fields via jaudiotagger; iOS handles common
> AVFoundation identifiers and rejects patches with no writable fields. Use
> `Metadata.capabilities()` at runtime before offering edit UI.

`backup: true` writes a `<name>.bak` copy beside the original on both
platforms. On Android this works for `file://` paths only: `content://` URIs
use a temp copy and cannot keep a `.bak` file.

### Artwork pipeline

```
Embedded artwork -> Decode -> Normalize -> Resize -> Cache -> file:// URI
```

```ts
const arts = await Metadata.getArtwork(uri, { type: "front", maxSize: 512 });
const fileUri = await Metadata.extractArtwork(uri, { maxSize: 1000, format: "jpeg", quality: 90 });
// fileUri is file://... — perfect for <Image source={{ uri: fileUri }} />
```

---

## Normalized result shapes

### Audio

```ts
{
  type: "audio",
  file: { uri, name, size, extension, mimeType },
  common: { title, artist, album, albumArtist, genre, year, track, disc, composer, ... },
  audio: { duration, bitrate, sampleRate, channels, codec, lossless, bitsPerSample },
  artwork: [{ type: "front", mimeType, uri, width, height }],
  raw: { ... }
}
```

### Video

```ts
{
  type: "video",
  file: { ... },
  video: { duration, width, height, frameRate, bitrate, videoCodec, audioCodec, container },
  streams: [{ type, codec, width, height, bitrate, language, ... }],
  streamsByType: { video: [...], audio: [...], subtitle: [...] }, // optional
  audioTracks: [...],
  subtitles: [...],
  chapters: [{ id?, title, start, end?, language? }], // seconds
  raw: { ... }
}
```

### Image

```ts
{
  type: "image",
  file: { ... },
  image: { width, height, orientation, mimeType, format },
  camera: { make, model, lens, ... },
  location: { latitude, longitude, altitude, ... }, // when available/allowed
  dates: { dateTime, dateTimeOriginal, ... },
  exif: { make, model, lens, dateTaken, fNumber, iso, focalLength, location, ... },
  iptc: { ... }, // native-dependent; may be empty
  xmp: { ... },  // native-dependent; may be empty
  raw: { ... }
}
```

### Document

```ts
{
  type: "document",
  file: { ... },
  document: {
    title, author, creator, producer, publisher, subject, subjects, keywords,
    language, identifier, description, pageCount, version, encrypted,
    creationDate, modificationDate, coverArtwork,
  },
  raw: { ... }
}
```

### Detection

```ts
{
  type: "audio" | "video" | "image" | "document" | "unknown",
  format: "mp3" | "flac" | "m4a" | "mp4" | "jpeg" | ... | "unknown",
  mimeType: "audio/mpeg",
  confidence: 1, // 1 = magic-byte verified, 0.6 = extension guess
  method: "magic" | "extension" | "mime" | "unknown",
  extension: "mp3"
}
```

---

## URI support

```ts
Metadata.read(uri) // accepts:
 // file://     — full support with native module; JS magic detection via fetch
 // content://  — Android read via ContentResolver; write/remove/sanitize/writeArtwork need a write grant
 // ph://       — not supported on iOS; export the Photos asset to a file:// URI first
 // asset://    — extension fallback only; no dedicated asset loader
 // https://    — best-effort header detection/fetch; reading full remote files depends on the runtime
```

The host app is responsible for URI access grants and platform permissions. The
bundled config plugin adds no permissions. On Android it enables core library
desugaring (`desugar_jdk_libs_nio`) in the host app so jaudiotagger's
`java.nio.file` use works on API 24/25.

---

## Architecture — 1.0.4

```
React Native / Expo
  |
  +-- JS API (src/core/Metadata.ts) — identify, read, normalize, analyze, manage, write
  |     +-- detection, cache, registry parsers, capabilities, errors, providers
  |
  +-- Native bridge (src/core/NativeBridge.ts)
        |
        +-- Android (Kotlin): MediaStore/ContentResolver, MediaExtractor,
        |   ExifInterface, PdfRenderer, jaudiotagger, MessageDigest hashing
        |
        +-- iOS (Swift): AVFoundation, ImageIO, PDFKit/CoreGraphics,
            CryptoKit hashing, UniformTypeIdentifiers
```

**Verification in this checkout:** `npm run build` is clean and
`npm test -- --runInBand` passes 10 suites / 51 tests. The Android Kotlin files
compile with `kotlinc` against Android 34, jaudiotagger and exifinterface jars
with Expo module stubs, and a JVM test of the MP4 `chpl` parser passed. The iOS
Swift file was syntax-parsed only. Full Expo Gradle builds, Swift compilation,
Expo prebuild autolinking, device runtime behavior and performance were **not**
validated here.

**Known limitations**

- Writes are native-only and field-limited (Android: common audio tags, artwork, lyrics, identifiers; iOS: common AVFoundation identifiers). `Metadata.capabilities()` reflects native availability but not per-field parity.
- `remove()` is now implemented on iOS via metadata export, and Android remains limited to mapped fields. Sanitize presets are mapped on both platforms, but full XMP/IPTC/privacy scrubbing is not guaranteed.
- Android and iOS read chapters from the Nero `chpl` box in MP4, M4A, M4V and MOV files. Other formats return `[]`. Chapters use `start`/`end` in seconds.
- Fast mode strips the JS result after reading. Native fast mode also skips some work (raw tag dump, loudness, identifiers, chapters, artwork), but native readers still do more work than the simulated JS benchmark implies.
- Image `iptc`/`xmp`, EPUB OPF parsing, and HDR detection remain native/platform-dependent and shallow.

**Providers (§28):** `musicbrainz`, `coverart` and `tmdb` are registered automatically
when the package is imported (also exported as `registerDefaultProviders` for
explicit/idempotent registration). Live HTTP results are high-confidence; offline
fallbacks are flagged `mock: true` with low confidence so apps never present them
as authoritative. Use `Metadata.lookup(uri, providerId, metadata)` after registration.

**Performance:** `benchmark/scan.bench.ts` and `tests/benchmark.test.ts` measure
simulated JS overhead (extension + derived only, no filesystem/native I/O). They
are not a real 10k `Metadata.scan()` benchmark.

No `MediaStore` dependency is required — pass any supported URI in and get a
normalized envelope out.

---

## Status — 1.0.4

| Area | Status |
|---|---|
| JS/TS API contract, options, cache, errors, batch/scan, normalization | Complete — verified by build + tests |
| Expo module config, version/dependency metadata, native compile blockers | Android Kotlin compiled with `kotlinc` and `chpl` parser tested; Swift syntax-parsed only; not device-verified |
| Native read/write parity, chapters, IPTC/XMP, real 10k scan performance | Partial / unverified — see limitations above |

```
v0.1  architecture, native module foundation, TS models, detection, read API        ✅
v0.2  MP3/ID3, FLAC, M4A/MP4, artwork + audio properties                            ✅ (platform-dependent depth)
v0.3  Video metadata, Image EXIF/GPS, Document metadata                            ✅ (IPTC/XMP/EPUB shallow)
v0.4  Metadata writing, artwork writing, batch operations                          ✅ (native/field-limited)
v1.0  Stable JS API, Android+iOS module, docs, providers                           ✅ (native runtime validation pending)
v1.0.1 Post-release audit fixes, native config corrections, expanded tests/docs    ✅ (static verification only)
v1.0.2 Android Kotlin compile fixes, config-plugin export                          ✅ (static verification only)
v1.0.3 Android R8 consumer rules, project context files                           ✅ (static verification only)
v1.0.4 Native read/edit fixes, iOS chpl chapters, Android compile + chpl checks   ✅ (Android compile verified; Swift syntax only)
```

---

## Custom parsers

```ts
import { MetadataRegistry } from "@obsidian_north/nexa-metadata";

MetadataRegistry.register({
  id: "my-parser",
  formats: ["myformat"],
  types: ["audio"],
  canHandle: (d) => d.format === "myformat",
  read: async (uri, detection) => ({ ... }),
});
```

---

## Ecosystem

```
@obsidian_north/nexacore
  +-- @obsidian_north/nexaui
  +-- @obsidian_north/mediastore
  +-- @obsidian_north/nexa-metadata  <- you are here
  +-- @obsidian_north/obsidian-media-player
```

---

## Developers

<p align="center">
  <a href="https://obsidian-northern.com">
    <img src="./obsidian-northern.png" alt="Obsidian Northern" width="180" />
  </a>
  &nbsp;&nbsp;&nbsp;&nbsp;
  <a href="https://thirteen-labs.com">
    <img src="./thirteen-labs.png" alt="Thirteen Labs" width="180" />
  </a>
</p>

<p align="center">
  <strong>Obsidian Northern</strong> &nbsp;·&nbsp; <strong>Thirteen Labs</strong><br/>
  <sub>Built for the Nexa ecosystem — Lumora · Moon Player · Docer</sub>
</p>

---

## License

MIT — Obsidian North
