# Tool discovery cache — nexa-metadata

Scanned 2026-11-29. Stack: Expo SDK 57 module (expo-modules-core), RN 0.87, TS 5,
Jest 29 + ts-jest, Kotlin (jaudiotagger, MediaStore, ExifInterface, PdfRenderer),
Swift (AVFoundation, ImageIO, PDFKit, CryptoKit, UniformTypeIdentifiers).

## Already installed (global, `~/.agents/skills`)

- expo/skills: building-native-ui, eas-update-insights, expo-api-routes, expo-brownfield,
  expo-dev-client, expo-module, expo-skill-eval, expo-ui, native-data-fetching, upgrading-expo
- vercel-labs/agent-skills: vercel-react-best-practices, vercel-react-native-skills,
  vercel-react-view-transitions, web-design-guidelines, writing-guidelines
- vercel-labs/skills: find-skills
- jsmastery-pro/skills: architect, audit, check, debug, develop, document, scope, sync, test

No project-level skills (`.agents/skills`, `.claude/skills`, `skills/` all absent).

## Confirmed candidates

| Layer | Package | Skill | Why |
|---|---|---|---|
| Expo | expo/skills | expo-migrate-module | Only expo/skills skill not installed that touches module authoring/migration |
| RN | margelo/react-native-skills | api-design | Public TS/JS/RN library API shape — matches `Metadata` contract in src/core/Metadata.ts |
| RN | callstackincubator/agent-skills | create-react-native-library | Local native module/view scaffolding conventions |
| RN | callstackincubator/agent-skills | react-native-best-practices | Native module + bridge overhead, Hermes, jank |
| TS | margelo/react-native-skills | api-design | (same as above; best TS-API fit found) |
| TS | wshobson/agents | typescript-advanced-types | 102.8K installs, generic advanced typing |
| Jest | github/awesome-copilot | javascript-typescript-jest | GitHub-maintained; mocking + structure for ts-jest |
| Kotlin | margelo/react-native-skills | kotlin | Explicitly covers Kotlin/Android APIs, nullability, coroutines, Java interop in RN native modules |
| Kotlin | android/skills | android-cli | Official Android org; APK install, emulator screenshots/UI dump, SDK mgmt, artifact inspection |
| Kotlin | android/skills | android-permissions-security | MediaStore / READ_MEDIA_AUDIO runtime permission + manifest review |
| Kotlin | android/skills | testing-setup | Android test harness setup (unit/UI/screenshot) |
| Swift | margelo/react-native-skills | swift | Explicitly covers Foundation/AVFoundation, DispatchQueue, actors in RN native modules |
| Swift | dpearson2699/swift-ios-skills | pdfkit | PDFKit display/manipulation — matches PdfRenderer/PDFKit parity work |
| Swift | dpearson2699/swift-ios-skills | cryptokit | CryptoKit hashing/HMAC — matches `hash` native method |
| Swift | dpearson2699/swift-ios-skills | photokit | PhotoKit + AVFoundation capture/media handling |
| Swift | dpearson2699/swift-ios-skills | swift-codable | Codable shaping for bridge payloads |
| Audio metadata | — | — | Nothing credible. Only `gwherrett/mako-sync@mp3-metadata` (3 installs) and `zgs225/my-skills@audiobookshelf-metadata-sync` (7). Declined. |

## MCP servers

No MCP servers connected in this workspace (`list_mcp_resources` → empty).
Web search unavailable (HTTP 402); used registry.npmjs.org + registry.modelcontextprotocol.io.

- `agent-device` (Callstack) — CLI + MCP server, iOS sim / Android emulator / device
  automation, RN+Expo aware. 3.4M monthly downloads. npm `agent-device`.
  Companion skill: `callstack/agent-device@agent-device` (22.1K installs).
- `XcodeBuildMCP` — Xcode project mgmt, simulator mgmt, app utilities.
  Registry `com.xcodebuildmcp/XcodeBuildMCP`, npm `xcodebuildmcp`, stdio via npx.
  Repo moved to github.com/getsentry/XcodeBuildMCP (v2.x).
- Expo: no official Expo MCP server on npm or in the MCP registry.
  Only `@divagnz/mcp-react-native-expo` (1.2K monthly, single maintainer) — declined as unproven.
- Android: no official Google/Android Studio MCP server in the registry.
  Android Studio acts as an MCP *client*; device automation is covered by agent-device.

## Declined

- callstackincubator@upgrading-react-native, react-native-tv-best-practices,
  react-native-brownfield-migration, assess-react-native-migration, github-actions,
  react-navigation, writing-user-docs — out of scope for a headless metadata module.
- expo/skills@expo-ui-swiftui, expo-ui-jetpack-compose, expo-router, expo-design-system,
  expo-animation, expo-app-clip — UI/navigation, no UI in this package.
- kotlin/kotlin-agent-skills — official but tooling/backend migrations (AGP9, JPA, Ktor).
- twostraws/*, avdlee/*, emilkowalski@write-swift — SwiftUI/UI craft, not native-module work.
- mindrally/skills@jest (926), anivar/jest-skill (224), bobmatnyc@jest-typescript (354) — low adoption.
