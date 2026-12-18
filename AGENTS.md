# Nexa Metadata

## Stack

- **Language / Runtime**: TypeScript (strict, ES2017) plus Kotlin and Swift
- **Framework**: Expo module built on expo-modules-core for React Native and Expo
- **Key dependencies**: expo-modules-core, jaudiotagger 2.2.5 on Android, AVFoundation and ImageIO on iOS, Jest with ts-jest
- **Package manager**: npm (pnpm lockfile also present)

## Build approach

<TBD, set by /scope>

## Commands

```bash
npm install
npm run build      # tsc --noEmit type check
npm test           # jest, single worker
npm run test:watch
npx expo prebuild  # then run:android or run:ios from a host app
```

## Specs

No specs yet. `docs/` holds `ARCHITECTURE.md`, `API.md` and `TRACE_10K.md`.

## Rules

- The public API is the `Metadata` object in `src/core/Metadata.ts`. Export new public types and functions from `src/index.ts`.
- Keep the split: JS owns the contract, options, cache, errors and normalization. Native owns heavy parsing and writing.
- Every read must work without the native module. `NativeBridge` returns null in Jest, Expo Go and web, then JS parsers or a fallback stub take over.
- Register parsers through `MetadataRegistry` and providers through `providerRegistry`. The most recently registered parser wins, so custom ones override built ins.
- Wrap errors with `MetadataError` and `wrapError`. `scan`, `batch` and `batchRead` never throw per file. They return `errors`.
- Cache keys include URI, mode and shape options. `Metadata.raw()` always bypasses the cache.
- Keep native method names and argument order in sync across `NativeBridge.ts`, the Android module and the iOS module: detect, read, write, remove, sanitize, hash, getArtwork, extractArtwork, saveArtwork, writeArtwork.
- Code comments and docs use section markers such as §29 or §42. `docs/ARCHITECTURE.md` maps the layers.
- Tests live in `tests/*.test.ts` and run under Jest with no native runtime. Use a stub parser for native behavior.

## Agent skills

- [create-react-native-library](.agents/skills/create-react-native-library/): `callstackincubator/agent-skills`, native module scaffolding conventions
- [react-native-best-practices](.agents/skills/react-native-best-practices/): `callstackincubator/agent-skills`, bridge overhead and runtime performance

MCP servers: agent-device (recommended)

## Context files

- [src/AGENTS.md](src/AGENTS.md): JS API, parsers, cache, errors and providers
- [android/AGENTS.md](android/AGENTS.md): Kotlin Expo module and jaudiotagger
- [ios/AGENTS.md](ios/AGENTS.md): Swift Expo module and AVFoundation

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
