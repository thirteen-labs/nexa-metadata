# Nexa Metadata — API (§42)

## Core

```ts
import { Metadata } from '@obsidian_north/nexa-metadata';

await Metadata.detect(uri)          // §1 magic + extension
await Metadata.identify(uri)        // alias
await Metadata.read(uri, { mode:'fast'|'complete', includeRaw, includeArtwork, useCache })
await Metadata.raw(uri)             // §23 escape hatch
await Metadata.streams(uri)         // §9
await Metadata.chapters(uri)        // §12
await Metadata.analyze(uri)         // §26 derived
```

## Batch / Scan / Performance (§33-§37)

```ts
await Metadata.scan(uris, { concurrency:4, mode:'fast', onProgress }) // §36
await Metadata.batch(uris, mapper, { concurrency, onProgress, signal }) // §33 atomic
await Metadata.batchRead(uris, { concurrency, onProgress }) // never throws per-file §38
Metadata.cache  // MemoryMetadataCache §37
Metadata.clearCache(uri?)
```

## Artwork §6

```ts
await Metadata.getArtwork(uri, { type:'front', maxSize:512 })
await Metadata.artwork(uri) // alias
await Metadata.extractArtwork(uri) // → file://
await Metadata.getPrimaryArtwork(uri)
await Metadata.saveArtwork(uri, outUri)
await Metadata.replaceArtwork(uri, artworkUri)
await Metadata.removeArtwork(uri)
await Metadata.writeArtwork(uri, artworkUri)
```

## Lyrics §7 / Loudness §5 / Identifiers §3

```ts
await Metadata.lyrics(uri) // { text, synchronized, lines:{time,text}[] }
await Metadata.audio(uri)  // includes loudness, identifiers
```

## Media shortcuts

```ts
await Metadata.audio(uri) // AudioMetadata
await Metadata.video(uri) // VideoMetadata + HDR
await Metadata.image(uri) // ImageMetadata + EXIF/IPTC/XMP/GPS
await Metadata.document(uri)
```

## Management §29-§32

```ts
await Metadata.write(uri, patch, { preserveTimestamp, backup, atomic })
await Metadata.remove(uri, ['comment','lyrics'])
await Metadata.sanitize(uri, { preset:'privacy', remove:['gps'] }) // §30
Metadata.compare(a,b) // §31
Metadata.merge(primary, secondary) // §32
await Metadata.compareFiles(uriA, uriB)
```

## Hash §22 / Capabilities §39 / Providers §28

```ts
await Metadata.hash(uri, { algorithm:'sha256', limitBytes:1_000_000 })
await Metadata.fingerprint(uri)
Metadata.capabilities() // per-format read/write/artwork/lyrics
Metadata.providers // ProviderRegistry
await Metadata.lookup(uri, 'musicbrainz', metadata)
```

## Error model §38

Never throws per-file in `scan`/`batchRead` — returns `{ results, errors }` where `errors[].error.code` ∈ `INVALID_URI|FILE_NOT_FOUND|UNSUPPORTED_FORMAT|...`.

## Result envelope §43

`{ file, identity, type, format, common, audio/video/image/document, artwork, lyrics, chapters, streams, location, camera, dates, loudness, identifiers, derived, raw, sources, warnings }`
