/**
 * @obsidian_north/nexa-metadata — Universal metadata intelligence layer
 * Offline-first, native-backed, format-aware, normalized, extensible.
 */

export { Metadata, Metadata as default } from "./core/Metadata";
export { MetadataRegistry } from "./core/MetadataRegistry";
export { isNativeAvailable, getNativeModule } from "./core/NativeBridge";
export type { Parser } from "./core/MetadataRegistry";

// Models — §3-§43
export type { FileInfo } from "./models/FileInfo";
export type { FileIdentity, HashOptions } from "./models/FileIdentity";
export type { CommonMetadata } from "./models/CommonMetadata";
export type { Artwork, ArtworkType, ArtworkOptions, ExtractedArtwork } from "./models/Artwork";
export type { AudioMetadata, AudioTechnical, AudioCodec } from "./models/AudioMetadata";
export type { VideoMetadata, VideoTechnical } from "./models/VideoMetadata";
export type { StreamMetadata, StreamType } from "./models/StreamMetadata";
export type { ChapterMetadata } from "./models/ChapterMetadata";
export type { ImageMetadata, CameraInfo, LocationInfo, ImageTechnical, ImageDates } from "./models/ImageMetadata";
export type { DocumentMetadata } from "./models/DocumentMetadata";
export type { DetectionResult, MediaType, DetectedFormat, AudioFormat, VideoFormat, ImageFormat, DocumentFormat } from "./models/DetectionResult";
export type { MetadataResult, UnknownMetadata, RichMetadataEnvelope, ReadOptions, WriteOptions, WriteConfig, MetadataType, ReadMode } from "./models/MetadataResult";
export type { LyricsMetadata, LyricLine } from "./models/Lyrics";
export type { LoudnessMetadata } from "./models/Loudness";
export type { IdentifierMetadata } from "./models/Identifiers";
export type { DerivedMetadata } from "./models/Derived";
export type { FieldConfidence, ConfidenceMap, MetadataSourceType, MetadataSources } from "./models/Confidence";
export type { RawMetadata } from "./models/RawMetadata";

// Utils
export { extensionToDetection, MIME_MAP } from "./utils/mime";
export { getExtension, getFileName } from "./utils/file";
export { detectByMagicBytes, MAGIC_TABLE } from "./utils/magic";
export { normalizeCommon, normalizeLoudness, normalizeIdentifiers, normalizeLyrics } from "./normalization/MetadataNormalizer";

// Subsystems
export { registerDefaultParsers } from "./formats";
export { getArtwork, extractArtwork, writeArtwork, getPrimaryArtwork, saveArtwork, replaceArtwork, removeArtwork } from "./artwork/ArtworkManager";
export { getLyrics } from "./lyrics";
export { hash, fingerprint } from "./hashing";
export { getCapabilities } from "./capabilities/Capabilities";
export type { Capabilities, FormatCapabilities } from "./capabilities/Capabilities";
export { MetadataError, classifyErrorCode, wrapError, safeCallback } from "./errors/MetadataError";
export type { MetadataErrorCode, MetadataErrorDetail } from "./errors/MetadataError";
export { compareMetadata, compare, deepEqual } from "./management/compare";
export { mergeMetadata, merge } from "./management/merge";
export { sanitize } from "./management/sanitize";
export type { SanitizeOptions, SanitizePreset, SanitizeField } from "./management/sanitize";
export { providerRegistry, lookupWithProvider } from "./providers/types";
export { registerDefaultProviders } from "./providers";
export type { MetadataProvider, ProviderResult } from "./providers/types";
export { metadataCache, MemoryMetadataCache } from "./cache/MetadataCache";
export { deriveFromAudio, deriveFromVideo } from "./analysis/DerivedAnalyzer";
export { extensionToDetection as extensionToMime } from "./utils/mime";
