import type { Parser } from "../../../core/MetadataRegistry";
import type { DetectionResult } from "../../../models/DetectionResult";
import type { MetadataResult } from "../../../models/MetadataResult";
import { getFileName } from "../../../utils/file";

export const MP4Parser: Parser = {
  id: "mp4",
  formats: ["m4a", "mp4", "m4v", "aac"],
  types: ["audio", "video"],
  canHandle(d) {
    return ["m4a", "mp4", "m4v", "aac"].includes(d.format);
  },
  async read(uri, detection): Promise<MetadataResult> {
    const isVideo = detection.type === "video";
    if (isVideo) {
      return {
        type: "video",
        file: { uri, name: getFileName(uri), size: -1, extension: detection.extension, mimeType: detection.mimeType },
        video: { container: "mp4" },
        streams: { video: [], audio: [], subtitle: [] },
        chapters: [],
        raw: { _parser: "mp4-js-fallback" },
      } as unknown as MetadataResult;
    }
    return {
      type: "audio",
      file: { uri, name: getFileName(uri), size: -1, extension: detection.extension, mimeType: detection.mimeType },
      common: {},
      audio: { codec: "aac", lossless: false },
      artwork: [],
      raw: { _parser: "mp4-js-fallback" },
    } as unknown as MetadataResult;
  },
};
