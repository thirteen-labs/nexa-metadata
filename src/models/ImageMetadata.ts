import type { FileInfo } from "./FileInfo";
import type { MetadataEnvelopeFields } from "./MetadataEnvelope";

export interface LocationInfo {
  latitude: number;
  longitude: number;
  altitude?: number;
  direction?: number;
  speed?: number;
  bearing?: number;
  timestamp?: string;
  processingMethod?: string;
}

export interface CameraInfo {
  make?: string;
  model?: string;
  lens?: string;
  lensModel?: string;
  focalLength?: number;
  aperture?: number; // fNumber
  iso?: number;
  exposureTime?: string;
  shutterSpeed?: string;
  flash?: number;
  whiteBalance?: string;
  meteringMode?: string;
  exposureProgram?: string;
  exposureCompensation?: number;
}

export interface ImageTechnical {
  width: number;
  height: number;
  orientation?: number;
  mimeType: string;
  format?: string; // jpeg, png, webp...
  colorSpace?: string;
  bitDepth?: number;
  compression?: string;
  hasAlpha?: boolean;
}

export interface ImageDates {
  created?: string;
  modified?: string;
  taken?: string; // DateTimeOriginal
  digitized?: string;
  original?: string;
}

export interface ImageMetadata extends MetadataEnvelopeFields {
  type: "image";
  file: FileInfo;
  image: ImageTechnical;
  camera?: CameraInfo;
  location?: LocationInfo;
  dates?: ImageDates;
  exif: Record<string, any>; // normalized EXIF subset + legacy
  iptc?: Record<string, any>;
  xmp?: Record<string, any>;
  raw?: Record<string, any>;
}
