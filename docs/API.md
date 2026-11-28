# Nexa Metadata — API (§42)

All methods are available from `@obsidian_north/nexa-metadata`. Types are exported
alongside the runtime API.

## Core

```ts
import { Metadata } from '@obsidian_north/nexa-metadata';

await Metadata.detect(uri)          // §1 magic + extension/native detection
await Metadata.identify(uri)        // alias
await Metadata.read(uri, options)   // §35/§36/§37 normalized envelope
await Metadata.raw(uri, options)    // §23 raw tags; always bypasses cache
await Metadata.streams(uri)         // §9 StreamMetadata[] (flattens streamsByType)
await Metadata.chapters(uri)        // §12 ChapterMetadata[] ({ title, start, end? })
await Metadata.analyze(uri)         // §26 derived values
```

### ReadOptions (§37)

```ts
interface ReadOptions {
  mode?: 'fast' | 'complete'; // fast strips artwork/chapters/streams/derived
  includeRaw?: boolean;       // default true in complete mode
  includeArtwork?: boolean;
  maxArtwork?: number;
  includeChapters?: boolean;
  includeStreams?: boolean;
  includeSubtitles?: boolean;
  includeDerived?: boolean;
  includeHashes?: boolean;    // opt-in identity hash fields
  useCache?: boolean;         // default true
}
```

Cache keys include URI + mode + all shape flags. Writes, removes, sanitize and
artwork writes invalidate cached entries for the URI.

## Batch / Scan / Performance (§33-§37)

```ts
await Metadata.scan(uris, {
  concurrency: 4, mode: 'fast', onProgress, onError, signal
}) // → { results, errors }

await Metadata.batchRead(uris, {
  concurrency: 4, onProgress, onError, signal, ...ReadOptions
}) // → { results, errors }

await Metadata.batch(uris, mapper, {
  concurrency, onProgress, onError, signal, preserveTimestamp, backup, atomic
}) // → { succeeded: string[], failed: { uri, error }[] }

Metadata.cache        // MemoryMetadataCache (LRU + TTL)
Metadata.clearCache(uri?)
```

`scan`/`batchRead` never throw per file; failures are returned in `errors` and
delivered to `onError`. A pre-aborted `signal` yields one `CANCELLED` error per
remaining URI. `onProgress`/`onError` exceptions are swallowed so they cannot
corrupt results.

## Artwork §6

```ts
await Metadata.getArtwork(uri, { type: 'front', maxSize: 512 })
await Metadata.artwork(uri)              // alias
await Metadata.extractArtwork(uri)       // → file:// only; rejects base64-only fallbacks
await Metadata.getPrimaryArtwork(uri)
await Metadata.saveArtwork(uri, outUri)
await Metadata.replaceArtwork(uri, artworkUri) // remove then write; propagate failure
await Metadata.removeArtwork(uri)
await Metadata.writeArtwork(uri, artworkUri)   // native-only
```

## Lyrics §7 / Loudness §5 / Identifiers §3

```ts
await Metadata.lyrics(uri) // { text, synchronized, lines: { time, text }[] } | null
await Metadata.audio(uri)  // AudioMetadata with top-level loudness/identifiers
```

Normalization runs on `read()` as well: raw ID3/MP4/Vorbis-style tags fill missing
`common`, `loudness`, `identifiers` and `lyrics` fields. Existing values win.

## Media shortcuts

```ts
await Metadata.audio(uri)     // AudioMetadata
await Metadata.video(uri)     // VideoMetadata: streams: StreamMetadata[] + streamsByType?
await Metadata.image(uri)     // ImageMetadata: camera?, location?, dates?, exif
await Metadata.document(uri)  // DocumentMetadata: pageCount, creationDate, ...
```

## Management §29-§32

```ts
await Metadata.write(uri, patch, { preserveTimestamp, backup, atomic })
await Metadata.remove(uri, ['comment', 'lyrics'])
await Metadata.sanitize(uri, { preset: 'privacy', remove: ['gps'] })
Metadata.compare(a, b)          // order-independent deep equality
Metadata.merge(primary, secondary)
await Metadata.compareFiles(uriA, uriB)
```

Writes require the native module (or a parser declaring `supportsWrite`). Check
`Metadata.capabilities()` before offering edit UI; native field support is limited.

## Hash §22 / Capabilities §39 / Providers §28

```ts
await Metadata.hash(uri, { algorithm: 'sha256', limitBytes: 1_000_000 })
await Metadata.fingerprint(uri) // SHA-256 over first 1 MiB
Metadata.capabilities()         // write is gated by native/parser support

import { registerDefaultProviders, providerRegistry } from '@obsidian_north/nexa-metadata';
registerDefaultProviders();     // idempotent; also called automatically at import
await Metadata.lookup(uri, 'musicbrainz', metadata); // throws if not registered
```

Offline provider fallbacks return `mock: true` with low confidence. TMDB live
lookup requires `TMDB_API_KEY`.

## Error model §38

`scan`/`batchRead` return `{ results, errors }` instead of throwing per file.
Every error is normalized to `MetadataError` with
`code ∈ INVALID_URI | FILE_NOT_FOUND | PERMISSION_DENIED | UNSUPPORTED_FORMAT |
CORRUPTED_FILE | INVALID_METADATA | PARSER_ERROR | WRITE_FAILED | READ_FAILED |
TIMEOUT | CANCELLED | UNKNOWN`, plus `message`, `recoverable`, `uri` and `cause`.
`classifyErrorCode`, `wrapError` and `safeCallback` are exported for integrators.

## Result envelope §43

`{ file, identity?, format?, type, common?, audio/video/image/document?, artwork?,
lyrics?, chapters?, streams?, location?, camera?, dates?, loudness?, identifiers?,
derived?, sources?, warnings?, capabilities?, raw? }`

Fields marked optional depend on media type and native/platform coverage. In
Expo Go/web the JS fallback returns detection, normalized common fields and
derived values but not heavy native parsing.
