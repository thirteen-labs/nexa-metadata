/**
 * §7 Lyrics — USLT / SYLT / Vorbis / MP4 normalized.
 */
export interface LyricLine {
  time: number; // seconds
  text: string;
}

export interface LyricsMetadata {
  text?: string;
  synchronized: boolean;
  language?: string;
  description?: string;
  /** For synchronized lyrics */
  lines?: LyricLine[];
  /** Source tag type */
  source?: "USLT" | "SYLT" | "vorbis" | "mp4" | "unknown";
  raw?: Record<string, any>;
}
