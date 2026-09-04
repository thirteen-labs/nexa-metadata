/**
 * §6 Embedded Artwork — first-class.
 */
export type ArtworkType =
  | "front"
  | "back"
  | "artist"
  | "band"
  | "leaflet"
  | "media"
  | "leadArtist"
  | "conductor"
  | "composer"
  | "lyricist"
  | "recordingLocation"
  | "studio"
  | "publisher"
  | "other";

export interface Artwork {
  type: ArtworkType;
  mimeType: string;
  /** file:// URI to cached artwork — preferred for mobile (never huge base64 by default) */
  uri?: string;
  data?: string; // base64 when returnBase64:true
  width?: number;
  height?: number;
  description?: string;
  /** Picture type numeric id per ID3 APIC */
  pictureType?: number;
}

export interface ArtworkOptions {
  type?: ArtworkType;
  maxSize?: number;
  format?: "jpeg" | "png" | "webp";
  quality?: number;
  returnBase64?: boolean;
}

export interface ExtractedArtwork extends Artwork {
  uri: string;
}
