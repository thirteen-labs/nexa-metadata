# Architecture — §40-§41

```
                    JS
                     │
              Nexa Metadata API (src/core/Metadata.ts)
                     │
              Native Bridge (src/core/NativeBridge.ts)
             ┌───────┴───────┐
             │               │
          Android           iOS
          Kotlin           Swift
       NexaMetadata      AVFoundation
       Detector.kt       ImageIO
       Parser.kt         UniformTypeIdentifiers
```

`src/` = `core/` (Metadata/Reader/Writer/Registry/NativeBridge) + `cache/` +
`models/` (§3-§26) + `normalization/` (§24) + `analysis/` + `capabilities/` +
`errors/` + `hashing/` + `providers/` + `management/` + `artwork/` + `lyrics/` +
`formats/`. Native sources live in the repo-root `android/` and `ios/` directories.

The JS layer owns the public contract, option handling, normalization, caching and
error wrapping. Native modules own heavy parsing/writing. This split lets Expo Go
and web use the same API with a reduced JS fallback. Providers are registered at
import time and can be unregistered/replaced through `providerRegistry`.
