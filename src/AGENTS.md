# JS API and parsers

## Overview

The TypeScript layer that defines the public contract for the package. It detects files, reads and normalizes metadata, caches results, wraps errors, and falls back to JS parsers when the native module is missing.

## Key files

| File | Owns |
|---|---|
| `core/Metadata.ts` | Public `Metadata` object and section API |
| `core/MetadataReader.ts` | Detect, read pipeline, option filtering, cache key, scan |
| `core/MetadataWriter.ts` | Write, remove, sanitize, batch |
| `core/NativeBridge.ts` | Native module lookup and required method check |
| `core/MetadataRegistry.ts` | Parser registry, last registered wins |
| `formats/` | One parser per audio, video, image and document family |
| `models/` | Public result and option types |
| `cache/MetadataCache.ts` | LRU cache keyed by URI, mtime and size |
| `errors/MetadataError.ts` | Error codes, classification and wrapping |
| `providers/` | MusicBrainz, Cover Art and TMDB providers |
| `normalization/` | Raw tag to common field mapping |
| `management/` | Compare, merge and sanitize |
| `artwork/`, `lyrics/`, `hashing/` | Artwork, lyrics and identity helpers |
| `capabilities/` | Runtime aware format capability table |
| `analysis/` | Derived values such as aspect ratio and bitrate |

## Conventions

- Add public surface to the `Metadata` object first, then re-export types from `src/index.ts`.
- A parser implements `Parser` and declares `id`, `formats`, `types`, `canHandle` and `read`. Set `supportsWrite` and `write` only when the parser can really write.
- Detection prefers magic bytes, then extension, then MIME. Native detection is tried first when available.
- `applyReadOptions` is the single place that strips raw, artwork, streams, chapters, derived and hashes. Do not filter shape inside parsers.
- `readCacheKey` must include every option that changes the returned shape. Update it when you add an option.
- Providers are registered at import time. Offline fallback results must set `mock: true` and low confidence.
- Fatal read codes (`FILE_NOT_FOUND`, `INVALID_URI`, `PERMISSION_DENIED`) throw. Other native or parser failures become warnings.
- Use dynamic imports for optional subsystems such as lyrics and hashing to keep the main bundle small.

## Gotchas

- `Metadata.raw()` forces `includeRaw: true` and `useCache: false`, so a reduced cached read never hides raw tags.
- Fast mode strips the result after the native read. Native work is not actually reduced.
- The JS fallback can detect files but cannot do heavy parsing. Typed shortcuts still return a stub for unknown formats.
- `getCapabilities()` gates `write` on native availability or a registered writable parser. It does not guarantee per field parity.
- `providerRegistry.register` replaces by id. `registerDefaultProviders` is idempotent.
- The cache itself keys on URI, mtime and size. The reader passes a key string that also carries mode and shape flags.

## Agent skills

- [api-design](../.agents/skills/api-design/): `margelo/react-native-skills`, public API and option object design
- [typescript-advanced-types](../.agents/skills/typescript-advanced-types/): `wshobson/agents`, generic and utility type design
- [javascript-typescript-jest](../.agents/skills/javascript-typescript-jest/): `github/awesome-copilot`, Jest mocking and test structure

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
