import type { Parser } from "../../core/MetadataRegistry";
import type { DetectionResult } from "../../models/DetectionResult";
import type { MetadataResult } from "../../models/MetadataResult";
import { getFileName } from "../../utils/file";

export const VideoParser: Parser = {
  id: "video",
  formats: ["mp4", "mkv", "avi", "mov", "webm", "flv", "wmv", "m4v", "3gp"],
  types: ["video"],
  canHandle(d) {
    return d.type === "video";
  },
  async read(uri, detection): Promise<MetadataResult> {
    return {
      type: "video",
      file: { uri, name: getFileName(uri), size: -1, extension: detection.extension, mimeType: detection.mimeType },
      video: { container: detection.format },
      streams: [],
      streamsByType: { video: [], audio: [], subtitle: [] },
      audioTracks: [],
      subtitles: [],
      chapters: [],
      raw: { _parser: "video-js-fallback", note: "Native MediaMetadataRetriever / AVFoundation required for full stream extraction" },
    } as unknown as MetadataResult;
  },
};
