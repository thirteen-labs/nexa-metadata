/**
 * §25 Confidence + §27 Source tracking.
 */
export type MetadataSourceType =
  | "embedded"
  | "filesystem"
  | "container"
  | "codec"
  | "exif"
  | "xmp"
  | "iptc"
  | "derived"
  | "external"
  | "user"
  | "filename"
  | "folder"
  | "inferred";

export interface FieldConfidence<T = any> {
  value: T;
  source: MetadataSourceType;
  format?: string; // ID3v2.4, Vorbis, MP4...
  confidence: number; // 0..1
}

export type ConfidenceMap<T extends object> = {
  [K in keyof T]?: FieldConfidence<T[K]>;
};

export interface MetadataSources {
  [field: string]: MetadataSourceType;
}
