/**
 * Magic-byte detection — inspects first bytes of file header.
 * Used as primary detection before extension fallback.
 */
import type { DetectionResult } from "../models/DetectionResult";
import { extensionToDetection } from "./mime";

export interface MagicSignature {
  offset: number;
  bytes: number[];
  mask?: number[];
  type: DetectionResult["type"];
  format: string;
  mimeType: string;
}

/**
 * Subset of high-value signatures. Full table lives natively; JS fallback
 * covers the common cases to avoid misclassifying renamed files like
 * `song.mp3` that is actually FLAC.
 */
export const MAGIC_TABLE: MagicSignature[] = [
  // Audio
  { offset: 0, bytes: [0x49, 0x44, 0x33], type: "audio", format: "mp3", mimeType: "audio/mpeg" }, // ID3v2
  // Raw MPEG audio frame sync (no ID3 tag); mask allows layer/protection variants.
  { offset: 0, bytes: [0xff, 0xfb], mask: [0xff, 0xf2], type: "audio", format: "mp3", mimeType: "audio/mpeg" },
  { offset: 0, bytes: [0x66, 0x4c, 0x61, 0x43], type: "audio", format: "flac", mimeType: "audio/flac" }, // fLaC
  { offset: 0, bytes: [0x4f, 0x67, 0x67, 0x53], type: "audio", format: "ogg", mimeType: "audio/ogg" }, // OggS
  { offset: 0, bytes: [0x52, 0x49, 0x46, 0x46], type: "audio", format: "wav", mimeType: "audio/wav" }, // RIFF (wav/avi)
  { offset: 0, bytes: [0x4d, 0x41, 0x43, 0x20], type: "audio", format: "ape", mimeType: "audio/x-ape" }, // MAC (APE)

  // Video / container — ftyp box at offset 4
  { offset: 4, bytes: [0x66, 0x74, 0x79, 0x70], type: "video", format: "mp4", mimeType: "video/mp4" },
  { offset: 0, bytes: [0x1a, 0x45, 0xdf, 0xa3], type: "video", format: "mkv", mimeType: "video/x-matroska" },

  // Images
  { offset: 0, bytes: [0xff, 0xd8, 0xff], type: "image", format: "jpeg", mimeType: "image/jpeg" },
  { offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], type: "image", format: "png", mimeType: "image/png" },
  { offset: 0, bytes: [0x47, 0x49, 0x46, 0x38], type: "image", format: "gif", mimeType: "image/gif" },
  { offset: 0, bytes: [0x42, 0x4d], type: "image", format: "bmp", mimeType: "image/bmp" },
  { offset: 0, bytes: [0x52, 0x49, 0x46, 0x46], type: "image", format: "webp", mimeType: "image/webp" }, // RIFF+WEBP needs extra check but good enough for fallback
  { offset: 0, bytes: [0x49, 0x49, 0x2a, 0x00], type: "image", format: "tiff", mimeType: "image/tiff" },
  { offset: 0, bytes: [0x4d, 0x4d, 0x00, 0x2a], type: "image", format: "tiff", mimeType: "image/tiff" },

  // Documents
  { offset: 0, bytes: [0x25, 0x50, 0x44, 0x46], type: "document", format: "pdf", mimeType: "application/pdf" }, // %PDF
  { offset: 0, bytes: [0x50, 0x4b, 0x03, 0x04], type: "document", format: "epub", mimeType: "application/epub+zip" }, // ZIP (epub/cbz)
];

export function detectByMagicBytes(header: Uint8Array, extension: string): DetectionResult | null {
  for (const sig of MAGIC_TABLE) {
    if (header.length < sig.offset + sig.bytes.length) continue;
    let match = true;
    for (let i = 0; i < sig.bytes.length; i++) {
      const mask = sig.mask?.[i] ?? 0xff;
      if ((header[sig.offset + i] & mask) !== (sig.bytes[i] & mask)) {
        match = false;
        break;
      }
    }
    if (match) {
      // ZIP magic alone is not EPUB: require the .epub extension.
      if (sig.format === "epub" && extension.toLowerCase() !== "epub") continue;
      // Special-case RIFF: distinguish WAV vs AVI vs WEBP via bytes 8-11
      if (sig.bytes[0] === 0x52 && sig.bytes[1] === 0x49) {
        // RIFF header — check form type if we have enough bytes
        if (header.length >= 12) {
          const form = String.fromCharCode(header[8], header[9], header[10], header[11]);
          if (form === "WAVE") return { type: "audio", format: "wav", mimeType: "audio/wav", confidence: 1, method: "magic", extension };
          if (form === "AVI ") return { type: "video", format: "avi", mimeType: "video/x-msvideo", confidence: 1, method: "magic", extension };
          if (form === "WEBP") return { type: "image", format: "webp", mimeType: "image/webp", confidence: 1, method: "magic", extension };
        }
        continue;
      }
      // ftyp: refine brand. Gate on the ftyp signature itself — fLaC also starts with 0x66.
      if (sig.offset === 4 && sig.format === "mp4" && header.length >= 12) {
        const brand = String.fromCharCode(header[8], header[9], header[10], header[11]);
        const imageBrand: Record<string, { format: string; mimeType: string }> = {
          heic: { format: "heic", mimeType: "image/heic" },
          heix: { format: "heic", mimeType: "image/heic" },
          hevc: { format: "heic", mimeType: "image/heic" },
          hevx: { format: "heic", mimeType: "image/heic" },
          mif1: { format: "heif", mimeType: "image/heif" },
          msf1: { format: "heif", mimeType: "image/heif" },
          avif: { format: "avif", mimeType: "image/avif" },
          avis: { format: "avif", mimeType: "image/avif" },
        };
        const image = imageBrand[brand];
        if (image) {
          return {
            type: "image",
            format: image.format,
            mimeType: image.mimeType,
            confidence: 1,
            method: "magic",
            extension,
          };
        }
        if (brand === "qt  ") {
          return { type: "video", format: "mov", mimeType: "video/quicktime", confidence: 1, method: "magic", extension };
        }
        // Audio-only brands are authoritative; generic isom/mp42 need the extension
        // to disambiguate, so confidence is lowered rather than pretending certainty.
        const audioBrand = brand === "M4A " || brand === "M4B " || brand === "mp4a";
        const genericBrand = brand === "isom" || brand === "mp42" || brand === "avc1" || brand === "hvc1";
        if (audioBrand || genericBrand) {
          const isAudio = audioBrand || extension === "m4a" || extension === "m4b" || extension === "aac";
          return {
            type: isAudio ? "audio" : "video",
            format: isAudio ? "m4a" : "mp4",
            mimeType: isAudio ? "audio/mp4" : "video/mp4",
            confidence: audioBrand ? 1 : 0.7,
            method: audioBrand ? "magic" : "extension",
            extension,
          };
        }
      }
      return {
        type: sig.type,
        format: sig.format,
        mimeType: sig.mimeType,
        confidence: 1,
        method: "magic",
        extension,
      };
    }
  }
  return null;
}

/**
 * Read first N bytes via fetch / RNFS — best-effort JS fallback.
 * Returns null if unable to fetch (e.g. content:// on native-only).
 */
export async function readHeaderBytes(uri: string, length = 32): Promise<Uint8Array | null> {
  try {
    // file:// and http(s):// can be fetched; content:// will fail -> null
    if (uri.startsWith("content://") || uri.startsWith("ph://") || uri.startsWith("asset://")) {
      return null;
    }
    const isRemote = /^https?:\/\//i.test(uri);
    const res = await fetch(uri, isRemote ? { headers: { Range: `bytes=0-${Math.max(0, length - 1)}` } } : undefined);
    if (!res.ok && res.status !== 206) return null;
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf.slice(0, length));
  } catch {
    return null;
  }
}

export function reconcileDetection(magic: DetectionResult | null, extFallback: DetectionResult | null): DetectionResult {
  if (magic) return magic;
  if (extFallback) return extFallback;
  return {
    type: "unknown",
    format: "unknown",
    mimeType: "application/octet-stream",
    confidence: 0,
    method: "unknown",
    extension: "",
  };
}
