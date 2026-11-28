import type { Artwork } from "./Artwork";
import type { CommonMetadata } from "./CommonMetadata";
import type { FileInfo } from "./FileInfo";
import type { LoudnessMetadata } from "./Loudness";
import type { IdentifierMetadata } from "./Identifiers";
import type { LyricsMetadata } from "./Lyrics";
import type { MetadataEnvelopeFields } from "./MetadataEnvelope";

export type AudioCodec =
  | "mp3"
  | "aac"
  | "alac"
  | "flac"
  | "opus"
  | "vorbis"
  | "wav"
  | "pcm"
  | "aiff"
  | "wma"
  | "ape"
  | "wv"
  | string;

export interface AudioTechnical {
  codec?: AudioCodec;
  codecProfile?: string;
  duration?: number; // seconds
  bitrate?: number; // bps
  bitrateMode?: "cbr" | "vbr" | "abr" | "unknown";
  sampleRate?: number;
  bitsPerSample?: number;
  channels?: number;
  channelLayout?: string; // e.g. "stereo", "5.1", "mono"
  lossless?: boolean;
  compression?: string;
  encoder?: string;
}

export interface AudioMetadata extends MetadataEnvelopeFields {
  type: "audio";
  file: FileInfo;
  common: CommonMetadata;
  audio: AudioTechnical;
  artwork: Artwork[];
  lyrics?: LyricsMetadata;
  loudness?: LoudnessMetadata;
  identifiers?: IdentifierMetadata;
  raw?: Record<string, any>;
}
