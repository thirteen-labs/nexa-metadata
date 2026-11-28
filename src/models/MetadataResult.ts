import type { AudioMetadata } from "./AudioMetadata";
import type { VideoMetadata } from "./VideoMetadata";
import type { ImageMetadata } from "./ImageMetadata";
import type { DocumentMetadata } from "./DocumentMetadata";
import type { FileInfo } from "./FileInfo";
import type { FileIdentity } from "./FileIdentity";
import type { CommonMetadata } from "./CommonMetadata";
import type { Artwork } from "./Artwork";
import type { DerivedMetadata } from "./Derived";
import type { MetadataSources } from "./Confidence";
import type { MetadataEnvelopeFields } from "./MetadataEnvelope";

export type { MetadataEnvelopeFields } from "./MetadataEnvelope";

export type MetadataType = "audio" | "video" | "image" | "document" | "book" | "archive" | "font" | "application" | "generic" | "unknown";

export type MetadataResult =
  | AudioMetadata
  | VideoMetadata
  | ImageMetadata
  | DocumentMetadata
  | UnknownMetadata;

export interface UnknownMetadata extends MetadataEnvelopeFields {
  type: "unknown";
  file: FileInfo;
  common: CommonMetadata;
  artwork: Artwork[];
  raw?: Record<string, any>;
}

/** §43 Recommended result envelope */
export interface RichMetadataEnvelope {
  file: FileInfo;
  identity: FileIdentity;
  type: MetadataType;
  format: { name: string; mimeType: string; confidence: number; method: string };
  common: CommonMetadata;
  audio?: AudioMetadata["audio"];
  video?: VideoMetadata["video"];
  image?: ImageMetadata["image"];
  document?: DocumentMetadata["document"];
  artwork: Artwork[];
  lyrics?: any;
  chapters: any[];
  streams: any[];
  location?: any;
  camera?: any;
  dates?: any;
  loudness?: any;
  identifiers?: any;
  derived: DerivedMetadata;
  raw: Record<string, any>;
  sources: MetadataSources;
  capabilities?: any;
  warnings: string[];
}

export type ReadMode = "fast" | "complete";

export interface ReadOptions {
  includeRaw?: boolean;
  includeArtwork?: boolean;
  maxArtwork?: number;
  includeChapters?: boolean;
  includeStreams?: boolean;
  mode?: ReadMode; // §35 streaming / partial reads
  includeHashes?: boolean;
  includeDerived?: boolean;
  // cache
  useCache?: boolean;
  // streams detail
  includeSubtitles?: boolean;
}

export interface WriteOptions extends Partial<CommonMetadata> {
  artwork?: string | Artwork | (string | Artwork)[];
  loudness?: any;
  identifiers?: any;
  lyrics?: any;
}

export interface WriteConfig {
  preserveTimestamp?: boolean;
  backup?: boolean;
  atomic?: boolean;
}
