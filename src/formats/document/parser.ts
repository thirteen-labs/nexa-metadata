import type { Parser } from "../../core/MetadataRegistry";
import type { DetectionResult } from "../../models/DetectionResult";
import type { MetadataResult } from "../../models/MetadataResult";
import { getFileName } from "../../utils/file";

export const DocumentParser: Parser = {
  id: "document",
  formats: ["pdf", "epub", "mobi", "cbz"],
  types: ["document"],
  canHandle(d) {
    return d.type === "document";
  },
  async read(uri, detection): Promise<MetadataResult> {
    return {
      type: "document",
      file: { uri, name: getFileName(uri), size: -1, extension: detection.extension, mimeType: detection.mimeType },
      document: {},
      raw: { _parser: "document-js-fallback" },
    } as unknown as MetadataResult;
  },
};
