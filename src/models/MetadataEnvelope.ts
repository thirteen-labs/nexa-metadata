import type { FileIdentity } from "./FileIdentity";
import type { CommonMetadata } from "./CommonMetadata";
import type { Artwork } from "./Artwork";
import type { DerivedMetadata } from "./Derived";
import type { MetadataSources } from "./Confidence";

/** §43 fields present on most native/fallback results regardless of media type. */
export interface MetadataEnvelopeFields {
  identity?: FileIdentity;
  format?: { name: string; mimeType: string; confidence: number; method: string };
  common?: CommonMetadata;
  artwork?: Artwork[];
  chapters?: any[];
  streams?: any[];
  derived?: DerivedMetadata;
  sources?: MetadataSources;
  warnings?: string[];
  capabilities?: any;
  raw?: Record<string, any>;
}
