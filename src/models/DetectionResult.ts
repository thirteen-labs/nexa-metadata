export type MediaType = "audio" | "video" | "image" | "document" | "unknown";

export type AudioFormat = "mp3" | "flac" | "m4a" | "mp4" | "ogg" | "opus" | "wav" | "aiff" | "wma" | "ape" | "wv";
export type VideoFormat = "mp4" | "mkv" | "avi" | "mov" | "webm" | "flv" | "wmv" | "m4v" | "3gp";
export type ImageFormat = "jpeg" | "png" | "webp" | "heic" | "heif" | "gif" | "bmp" | "tiff" | "avif";
export type DocumentFormat = "pdf" | "epub" | "mobi" | "cbz" | "djvu";

export type DetectedFormat = AudioFormat | VideoFormat | ImageFormat | DocumentFormat | string;

export interface DetectionResult {
  /** Broad category */
  type: MediaType;
  /** Container / codec-level format */
  format: DetectedFormat | "unknown";
  mimeType: string;
  /** 0..1 confidence — 1 = magic-byte verified, <1 = extension guess */
  confidence: number;
  /** Detection method */
  method: "magic" | "extension" | "mime" | "unknown";
  /** Original extension */
  extension: string;
}
