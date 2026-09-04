import type { Parser } from "../../../core/MetadataRegistry";
import type { DetectionResult } from "../../../models/DetectionResult";
import type { ReadOptions, MetadataResult } from "../../../models/MetadataResult";
import { getFileName } from "../../../utils/file";

export const FlacParser: Parser = {
  id: "flac",
  formats: ["flac"],
  types: ["audio"],
  canHandle(d) {
    return d.format === "flac";
  },
  async read(uri, detection, _opts?: ReadOptions): Promise<MetadataResult> {
    return {
      type: "audio",
      file: { uri, name: getFileName(uri), size: -1, extension: detection.extension, mimeType: detection.mimeType },
      common: {},
      audio: { codec: "flac", lossless: true, bitsPerSample: 16 },
      artwork: [],
      raw: { _parser: "flac-js-fallback" },
    } as unknown as MetadataResult;
  },
};
