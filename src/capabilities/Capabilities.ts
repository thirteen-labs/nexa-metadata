/**
 * §39 Capability detection.
 */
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
}

export function getCapabilities(): Capabilities {
  return {
    audio: {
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
    },
    video: {
      mp4: { read: true, write: false, artwork: false, lyrics: false, chapters: true, streams: true },
      mkv: { read: true, write: false, artwork: false, lyrics: false, chapters: true, streams: true },
      avi: { read: true, write: false, artwork: false, lyrics: false, chapters: false, streams: true },
      mov: { read: true, write: false, artwork: false, lyrics: false, chapters: true, streams: true },
      webm: { read: true, write: false, artwork: false, lyrics: false, chapters: false, streams: true },
    },
    image: {
      jpeg: { read: true, write: false, artwork: false, lyrics: false, exif: true, gps: true },
      png: { read: true, write: false, artwork: false, lyrics: false, exif: false, gps: false },
      webp: { read: true, write: false, artwork: false, lyrics: false, exif: true, gps: false },
      heic: { read: true, write: false, artwork: false, lyrics: false, exif: true, gps: true },
      heif: { read: true, write: false, artwork: false, lyrics: false, exif: true, gps: true },
      gif: { read: true, write: false, artwork: false, lyrics: false, exif: false, gps: false },
      tiff: { read: true, write: false, artwork: false, lyrics: false, exif: true, gps: true },
      avif: { read: true, write: false, artwork: false, lyrics: false, exif: true, gps: false },
    },
    document: {
      pdf: { read: true, write: false, artwork: false, lyrics: false },
      epub: { read: true, write: false, artwork: true, lyrics: false },
    },
    generic: { hash: true, fingerprint: false, sanitize: true },
  };
}
