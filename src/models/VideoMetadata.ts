import type { FileInfo } from "./FileInfo";
import type { ChapterMetadata } from "./ChapterMetadata";
import type { StreamMetadata } from "./StreamMetadata";
import type { MetadataEnvelopeFields } from "./MetadataEnvelope";

export interface VideoTechnical {
  container?: string;
  duration?: number;
  bitrate?: number;
  size?: number;
  width?: number;
  height?: number;
  frameRate?: number;
  pixelFormat?: string;
  colorSpace?: string; // BT.709, BT.2020, P3 ...
  colorRange?: string;
  transfer?: string;
  primaries?: string;
  hdr?: "SDR" | "HDR10" | "HDR10+" | "HLG" | "Dolby Vision" | string;
  codec?: string;
  codecProfile?: string;
  codecLevel?: string;
  rotation?: number;
  bitDepth?: number; // 8,10,12
}

export interface VideoMetadata extends MetadataEnvelopeFields {
  type: "video";
  file: FileInfo;
  video: VideoTechnical;
  streams: StreamMetadata[];
  /** Convenience partitioned view */
  streamsByType?: {
    video: StreamMetadata[];
    audio: StreamMetadata[];
    subtitle: StreamMetadata[];
  };
  audioTracks?: StreamMetadata[];
  subtitles?: StreamMetadata[];
  chapters?: ChapterMetadata[];
  raw?: Record<string, any>;
}

// Backwards compat aliases for previous shape
export type VideoStreamInfo = StreamMetadata;
export type AudioStreamInfo = StreamMetadata;
export type SubtitleStreamInfo = StreamMetadata;
export type ChapterInfo = ChapterMetadata;
