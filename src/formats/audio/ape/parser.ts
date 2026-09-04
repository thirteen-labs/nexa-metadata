import type { Parser } from "../../../core/MetadataRegistry";
import type { DetectionResult } from "../../../models/DetectionResult";
import type { MetadataResult } from "../../../models/MetadataResult";
import { getFileName } from "../../../utils/file";

export const APEParser: Parser = {
  id: "ape",
  formats: ["ape", "wv"],
  types: ["audio"],
  canHandle(d) {
    return d.format === "ape" || d.format === "wv";
  },
  async read(uri, detection): Promise<MetadataResult> {
    return {
      type: "audio",
      file: { uri, name: getFileName(uri), size: -1, extension: detection.extension, mimeType: detection.mimeType },
      common: {},
      audio: { codec: detection.format, lossless: true },
      artwork: [],
      raw: { _parser: "ape-js-fallback" },
    } as unknown as MetadataResult;
  },
};
