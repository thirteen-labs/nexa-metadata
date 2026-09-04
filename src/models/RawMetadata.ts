/**
 * §23 Raw metadata — never throw away.
 */
export interface RawMetadata {
  format: string; // ID3v2, Vorbis, MP4, EXIF...
  tags: Record<string, any>;
  headers?: Record<string, any>;
  native?: Record<string, any>;
}
