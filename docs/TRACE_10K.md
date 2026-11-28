# 10k Cold-Scan Trace — §34/§36

## Status

This document previously listed device-measured timings. Those measurements are
**not reproducible from this repository** and are not claimed as verified here.
The only executable benchmark in the repo is a simulated JS-overhead test in
`benchmark/scan.bench.ts` (mirrored by `tests/benchmark.test.ts`), which does no
filesystem or native I/O.

## What the code actually does

```
URI → detect() [native detect or magic bytes/extension] → read()
     → native read() or registry parser → normalize + derive → option filtering → cache
```

- `MetadataReader.read()` caches by `uri + mode + option flags` (see `readCacheKey`).
  `MemoryMetadataCache` also accepts optional `mtime`/`size`, but the JS reader
  does not stat files, so those fields are not part of the automatic JS key.
- `mode: 'fast'` filters the returned JS shape (artwork/chapters/streams/derived).
  Android audio now skips artwork parsing in fast mode; other native paths may
  still do more work before the JS filter runs.
- Android magic detection reads up to 32 bytes with a loop and recognizes RIFF,
  GIF, raw MP3 sync, ZIP/EPUB and `ftyp` brands.
- iOS magic detection now reads only 32 bytes instead of `readToEnd()`.

## Simulated JS overhead (`tests/benchmark.test.ts`)

These assertions cover pure JS helpers only:

```
cache 1k set+get              <50ms
deriveFromVideo 10k           <100ms
detectByMagicBytes 10k        <100ms
extensionToDetection 10k      <50ms
cold-scan 10k fast (JS)       <200ms  // derived/detection only, no I/O
```

## Not yet verified

- Real `Metadata.scan()` over 10k URIs on Android/iOS.
- Native `MediaStore`/Photos query timings.
- Per-file complete-read timings and single-read latency.
- Warm-scan timing with the LRU/TTL cache in a host app.
- HDR, chapter and IPTC/XMP extraction accuracy on devices.

## XMP / EPUB note

iOS ImageIO XMP and Android EPUB parsing are shallow/platform-dependent. Earlier
notes claiming verified XMP/EPUB fixtures referenced unrelated source lines and
have been removed until instrumented tests exist.
