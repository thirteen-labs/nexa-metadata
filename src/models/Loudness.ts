/**
 * §5 ReplayGain / Loudness — normalized for Lumora.
 */
export interface LoudnessMetadata {
  trackGain?: number; // dB
  trackPeak?: number; // 0..1 or dB depending on source; normalized to linear 0..1
  albumGain?: number;
  albumPeak?: number;
  r128TrackGain?: number; // LUFS
  r128AlbumGain?: number;
  /** Raw strings as found in tags */
  raw?: Record<string, string>;
}
