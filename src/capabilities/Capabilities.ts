/**
 * §39 Capability detection.
 *
 * Format tables describe platform support. `write` is additionally gated by the
 * current runtime: native module present, or a registered JS parser that
 * advertises `supportsWrite`. This avoids claiming writes that cannot happen.
 */
import { isNativeAvailable } from "../core/NativeBridge";
import { MetadataRegistry } from "../core/MetadataRegistry";

export interface FormatCapabilities {
  read: boolean;
  write: boolean;
  artwork: boolean;
  lyrics: boolean;
  chapters?: boolean;
  streams?: boolean;
}

export interface Capabilities {
  audio: Record<string, FormatCapabilities>;
  video: Record<string, FormatCapabilities>;
  image: Record<string, FormatCapabilities & { exif: boolean; gps: boolean }>;
  document: Record<string, FormatCapabilities>;
  generic: { hash: boolean; fingerprint: boolean; sanitize: boolean };
  runtime: { native: boolean; jsFallback: boolean };
}

const AUDIO: Record<string, FormatCapabilities> = {
  mp3: { read: true, write: true, artwork: true, lyrics: true },
  flac: { read: true, write: true, artwork: true, lyrics: true },
  m4a: { read: true, write: true, artwork: true, lyrics: true },
  mp4: { read: true, write: false, artwork: true, lyrics: false },
  ogg: { read: true, write: true, artwork: false, lyrics: true },
  opus: { read: true, write: true, artwork: false, lyrics: true },
  wav: { read: true, write: false, artwork: false, lyrics: false },
  aiff: { read: true, write: false, artwork: false, lyrics: false },
  wma: { read: true, write: false, artwork: false, lyrics: false },
  ape: { read: true, write: true, artwork: true, lyrics: false },
  wv: { read: true, write: false, artwork: false, lyrics: false },
};

const VIDEO: Record<string, FormatCapabilities> = {
  mp4: { read: true, write: false, artwork: false, lyrics: false, chapters: true, streams: true },
  mkv: { read: true, write: false, artwork: false, lyrics: false, chapters: true, streams: true },
  avi: { read: true, write: false, artwork: false, lyrics: false, chapters: false, streams: true },
  mov: { read: true, write: false, artwork: false, lyrics: false, chapters: true, streams: true },
  webm: { read: true, write: false, artwork: false, lyrics: false, chapters: false, streams: true },
  m4v: { read: true, write: false, artwork: false, lyrics: false, chapters: true, streams: true },
  "3gp": { read: true, write: false, artwork: false, lyrics: false, chapters: false, streams: true },
};

const IMAGE: Record<string, FormatCapabilities & { exif: boolean; gps: boolean }> = {
  jpeg: { read: true, write: false, artwork: false, lyrics: false, exif: true, gps: true },
  png: { read: true, write: false, artwork: false, lyrics: false, exif: false, gps: false },
  webp: { read: true, write: false, artwork: false, lyrics: false, exif: true, gps: false },
  heic: { read: true, write: false, artwork: false, lyrics: false, exif: true, gps: true },
  heif: { read: true, write: false, artwork: false, lyrics: false, exif: true, gps: true },
  gif: { read: true, write: false, artwork: false, lyrics: false, exif: false, gps: false },
  tiff: { read: true, write: false, artwork: false, lyrics: false, exif: true, gps: true },
  avif: { read: true, write: false, artwork: false, lyrics: false, exif: true, gps: false },
};

const DOCUMENT: Record<string, FormatCapabilities> = {
  pdf: { read: true, write: false, artwork: false, lyrics: false },
  epub: { read: true, write: false, artwork: true, lyrics: false },
  mobi: { read: true, write: false, artwork: false, lyrics: false },
  cbz: { read: true, write: false, artwork: true, lyrics: false },
};

function registeredWritableFormats(): Set<string> {
  const formats = new Set<string>();
  for (const parser of MetadataRegistry.list()) {
    if (parser.supportsWrite && parser.write) parser.formats.forEach((f) => formats.add(f));
  }
  return formats;
}

function withRuntimeWrites<T extends FormatCapabilities>(table: Record<string, T>, native: boolean, writable: Set<string>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [format, caps] of Object.entries(table)) {
    out[format] = { ...caps, write: (caps.write && native) || writable.has(format) };
  }
  return out;
}

export function getCapabilities(): Capabilities {
  const native = isNativeAvailable();
  const writable = registeredWritableFormats();
  return {
    audio: withRuntimeWrites(AUDIO, native, writable),
    video: withRuntimeWrites(VIDEO, native, writable),
    image: withRuntimeWrites(IMAGE, native, writable),
    document: withRuntimeWrites(DOCUMENT, native, writable),
    generic: { hash: true, fingerprint: true, sanitize: native },
    runtime: { native, jsFallback: true },
  };
}
