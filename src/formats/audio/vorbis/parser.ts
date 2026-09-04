import type { Parser } from "../../../core/MetadataRegistry";
import type { DetectionResult } from "../../../models/DetectionResult";
import type { ReadOptions, MetadataResult } from "../../../models/MetadataResult";
import { getFileName } from "../../../utils/file";

export const VorbisParser: Parser = {
  id: "vorbis",
  formats: ["ogg", "opus"],
  types: ["audio"],
  canHandle(d) {
    return d.format === "ogg" || d.format === "opus";
  },
  async read(uri, detection): Promise<MetadataResult> {
    return {
      type: "audio",
      file: { uri, name: getFileName(uri), size: -1, extension: detection.extension, mimeType: detection.mimeType },
      common: {},
      audio: { codec: detection.format === "opus" ? "opus" : "vorbis", lossless: false },
      artwork: [],
      raw: { _parser: "vorbis-js-fallback" },
    } as unknown as MetadataResult;
  },
};
