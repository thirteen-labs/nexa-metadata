/**
 * §9 Streams — container agnostic, used for video (& audio inside video).
 */
export type StreamType = "video" | "audio" | "subtitle" | "data" | "attachment";

export interface StreamMetadata {
  index: number;
  type: StreamType;
  codec: string;
  codecProfile?: string;
  codecLevel?: string;
  language?: string;
  title?: string;
  bitrate?: number;
  // video-only
  width?: number;
  height?: number;
  frameRate?: number;
  pixelFormat?: string;
  colorSpace?: string;
  hdr?: string;
  rotation?: number;
  isDefault?: boolean;
  isForced?: boolean;
  // audio-only
  sampleRate?: number;
  channels?: number;
  channelLayout?: string;
  // subtitle-only
  format?: string; // srt, ass, vtt, pgs, ttml...
  hearingImpaired?: boolean;
}

export type AudioTrackInfo = StreamMetadata & { type: "audio" };
export type VideoStreamInfoLegacy = StreamMetadata & { type: "video" };
export type SubtitleStreamInfoLegacy = StreamMetadata & { type: "subtitle" };
