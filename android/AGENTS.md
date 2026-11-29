# Android native module

## Overview

Kotlin Expo module that reads and writes metadata through MediaStore, ContentResolver, MediaExtractor, ExifInterface, PdfRenderer and jaudiotagger. The JS bridge calls it by the `NexaMetadata` name.

## Key files

| File | Owns |
|---|---|
| `src/main/java/com/obsidiannorth/nexametadata/NexaMetadataModule.kt` | Expo module definition, write, remove, sanitize, hash, artwork |
| `NexaMetadataDetector.kt` | Magic byte and extension detection |
| `NexaMetadataParser.kt` | Audio, video, image and document parsing |
| `src/main/AndroidManifest.xml` | Module manifest, no permissions |
| `build.gradle` | Library config, jaudiotagger dependency, consumer rules |
| `consumer-rules.pro` | R8 rules shipped to consuming apps |

## Conventions

- Keep method names and argument order in sync with `src/core/NativeBridge.ts`.
- Use `appContext.reactContext` and fail with a clear exception when it is null.
- For `content://` input, copy to a temp file before handing it to jaudiotagger.
- Writes follow the transactional pattern: backup, rollback copy, temp copy, commit, validate, then `Os.rename` with a copy fallback.
- Use `MetadataError` style messages such as `WRITE_FAILED: ...` so JS classification works.
- Keep `consumerProguardFiles 'consumer-rules.pro'` in `defaultConfig`.

## Gotchas

- jaudiotagger 2.2.5 references desktop only classes (`java.awt.image.BufferedImage`, `javax.imageio.ImageIO`, `javax.imageio.stream.ImageInputStream`). `consumer-rules.pro` carries `-dontwarn` for both packages. Without it R8 release builds fail with missing classes.
- jaudiotagger 2.2.5 has no `FieldKey.COPYRIGHT`. Read copyright from raw ids `TCOP`, `TCR`, `cprt`, `COPYRIGHT` and `Copyright`.
- `tag.fields` is iterator backed. Convert to a Kotlin sequence before filtering.
- Writes cover common audio tags only. `remove` and `sanitize` are best effort and map aliases such as `gps` to known keys.
- Chapter extraction uses undocumented `MediaMetadataRetriever` keys and usually returns an empty list.
- The config plugin adds no permissions. The host app owns URI grants and MediaStore access.
- `minSdkVersion` is 24 and the module compiles against SDK 34 by default.

## Agent skills

- [kotlin](../.agents/skills/kotlin/): `margelo/react-native-skills`, Kotlin and Android API review
- [android-cli](../.agents/skills/android-cli/): `android/skills`, device, emulator and APK tooling
- [android-permissions-security](../.agents/skills/android-permissions-security/): `android/skills`, manifest permissions and runtime flows
- [testing-setup](../.agents/skills/testing-setup/): `android/skills`, Android test harness strategy

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
