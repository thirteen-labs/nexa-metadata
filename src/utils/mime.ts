import type { DetectionResult, MediaType, DetectedFormat } from "../models/DetectionResult";

export const MIME_MAP: Record<string, { type: MediaType; format: DetectedFormat; mimeType: string }> = {
  // audio
  mp3: { type: "audio", format: "mp3", mimeType: "audio/mpeg" },
  flac: { type: "audio", format: "flac", mimeType: "audio/flac" },
  m4a: { type: "audio", format: "m4a", mimeType: "audio/mp4" },
  mp4: { type: "video", format: "mp4", mimeType: "video/mp4" },
  m4v: { type: "video", format: "m4v", mimeType: "video/mp4" },
  aac: { type: "audio", format: "m4a", mimeType: "audio/aac" },
  ogg: { type: "audio", format: "ogg", mimeType: "audio/ogg" },
  oga: { type: "audio", format: "ogg", mimeType: "audio/ogg" },
  opus: { type: "audio", format: "opus", mimeType: "audio/opus" },
  wav: { type: "audio", format: "wav", mimeType: "audio/wav" },
  aiff: { type: "audio", format: "aiff", mimeType: "audio/aiff" },
  aif: { type: "audio", format: "aiff", mimeType: "audio/aiff" },
  wma: { type: "audio", format: "wma", mimeType: "audio/x-ms-wma" },
  ape: { type: "audio", format: "ape", mimeType: "audio/x-ape" },
  wv: { type: "audio", format: "wv", mimeType: "audio/x-wavpack" },
  // video
  mkv: { type: "video", format: "mkv", mimeType: "video/x-matroska" },
  avi: { type: "video", format: "avi", mimeType: "video/x-msvideo" },
  mov: { type: "video", format: "mov", mimeType: "video/quicktime" },
  webm: { type: "video", format: "webm", mimeType: "video/webm" },
  flv: { type: "video", format: "flv", mimeType: "video/x-flv" },
  wmv: { type: "video", format: "wmv", mimeType: "video/x-ms-wmv" },
  "3gp": { type: "video", format: "3gp", mimeType: "video/3gpp" },
  // image
  jpg: { type: "image", format: "jpeg", mimeType: "image/jpeg" },
  jpeg: { type: "image", format: "jpeg", mimeType: "image/jpeg" },
  png: { type: "image", format: "png", mimeType: "image/png" },
  webp: { type: "image", format: "webp", mimeType: "image/webp" },
  heic: { type: "image", format: "heic", mimeType: "image/heic" },
  heif: { type: "image", format: "heif", mimeType: "image/heif" },
  gif: { type: "image", format: "gif", mimeType: "image/gif" },
  bmp: { type: "image", format: "bmp", mimeType: "image/bmp" },
  tiff: { type: "image", format: "tiff", mimeType: "image/tiff" },
  tif: { type: "image", format: "tiff", mimeType: "image/tiff" },
  avif: { type: "image", format: "avif", mimeType: "image/avif" },
  // document
  pdf: { type: "document", format: "pdf", mimeType: "application/pdf" },
  epub: { type: "document", format: "epub", mimeType: "application/epub+zip" },
  mobi: { type: "document", format: "mobi", mimeType: "application/x-mobipocket-ebook" },
  cbz: { type: "document", format: "cbz", mimeType: "application/x-cbz" },
};

export function extensionToDetection(ext: string): DetectionResult | null {
  const lower = ext.toLowerCase().replace(/^\./, "");
  const entry = MIME_MAP[lower];
  if (!entry) return null;
  return {
    type: entry.type,
    format: entry.format,
    mimeType: entry.mimeType,
    confidence: 0.6,
    method: "extension",
    extension: lower,
  };
}

export function mimeToExtension(mime: string): string | null {
  for (const [ext, v] of Object.entries(MIME_MAP)) {
    if (v.mimeType === mime) return ext;
  }
  return null;
}
