/**
 * Normalized common fields — §3 of audit.
 * Covers Lumora's critical tags plus conduction layer.
 */
export interface CommonMetadata {
  // -- basic tags (§3 basic)
  title?: string;
  artist?: string;
  album?: string;
  albumArtist?: string;
  composer?: string;
  conductor?: string;
  lyricist?: string;
  genre?: string;
  grouping?: string;
  comment?: string;
  description?: string;
  copyright?: string;
  publisher?: string;
  label?: string;
  encoder?: string;
  language?: string;

  // -- track / disc (§3 track information)
  track?: number;
  trackOf?: number;
  disc?: number;
  discOf?: number;
  movementNumber?: number;
  movementName?: string;

  // -- dates (§3 date information)
  year?: number;
  date?: string; // ISO 8601
  originalDate?: string;
  releaseDate?: string;
  recordingDate?: string;
  purchaseDate?: string;

  // -- misc
  bpm?: number;
  rating?: number;
  compilation?: boolean;
}
