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

`src/` = `core/` (MetadataReader/Writer/Registry/Cache) + `models/` (§3-§26) + `normalization/` (§24) + `analysis/` + `capabilities/` + `hashing/` + `providers/` + `management/` + `artwork/` + `lyrics/` + `formats/` (+ `android/`, `ios/`).

Offline-first, native-backed, format-aware, normalized, extensible (§28 providers opt-in).
