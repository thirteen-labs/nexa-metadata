# iOS native module

## Overview

Swift Expo module that reads and writes metadata through AVFoundation, ImageIO, PDFKit, CoreGraphics, CryptoKit and UniformTypeIdentifiers. The JS bridge calls it by the `NexaMetadata` name.

## Key files

| File | Owns |
|---|---|
| `NexaMetadataModule.swift` | Module definition, detection, read, write, remove, sanitize, hash, artwork |
| `NexaMetadata.podspec` | Pod name, iOS 15.1, Swift 5.9, ExpoModulesCore dependency |

## Conventions

- Keep method names and argument order in sync with `src/core/NativeBridge.ts`.
- Resolve `file://`, absolute paths and other URLs in `resolveURL`. Throw `InvalidURI` when resolution fails.
- Writes export through `AVAssetExportSession` with passthrough, then replace the original with `replaceItemAt`.
- Use exception names that match the JS codes: `InvalidURI`, `FILE_NOT_FOUND`, `WRITE_FAILED`, `UNSUPPORTED_FORMAT`, `NoArtwork`.
- Artwork is written to the temporary directory under `nexa-metadata/artwork` and returned as a `file://` URI.

## Gotchas

- `ph://` needs a host supplied `NSPhotoLibraryUsageDescription`. The config plugin does not add it.
- A write with no writable field throws `UNSUPPORTED_FORMAT`. `year` and `track` accept both `Int` and `NSNumber`.
- Chapters always return an empty list.
- `remove` exports metadata with the requested identifiers removed and fails when none match.
- `sanitize` strips GPS from images through ImageIO only. Other fields are best effort.
- `writeArtwork` deletes the original before moving the temp file, so a failed move can lose the file. Treat artwork writes as risky.
- Capabilities reflect native availability, not per field parity.

## Agent skills

- [swift](../.agents/skills/swift/): `margelo/react-native-skills`, Swift and AVFoundation API review
- [expo-migrate-module](../.agents/skills/expo-migrate-module/): `expo/skills`, Expo Modules API 2.0 migration
- [pdfkit](../.agents/skills/pdfkit/): `dpearson2699/swift-ios-skills`, PDFKit document work
- [cryptokit](../.agents/skills/cryptokit/): `dpearson2699/swift-ios-skills`, CryptoKit hashing
- [photokit](../.agents/skills/photokit/): `dpearson2699/swift-ios-skills`, PhotoKit and media permissions
- [swift-codable](../.agents/skills/swift-codable/): `dpearson2699/swift-ios-skills`, Codable bridge payloads

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
