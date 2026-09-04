import type { Parser } from "../../../core/MetadataRegistry";
import type { DetectionResult } from "../../../models/DetectionResult";
import type { ReadOptions, MetadataResult } from "../../../models/MetadataResult";
import { getFileName } from "../../../utils/file";

/**
 * ID3 parser — lightweight JS fallback.
 * Full ID3v1/ID3v2 parsing lives in native (Kotlin/Swift).
 * JS fallback returns file info + empty common so app never crashes
 * when running in Expo Go / Web.
 */
export const ID3Parser: Parser = {
  id: "id3",
  formats: ["mp3", "wav", "aiff"],
  types: ["audio"],
  canHandle(d: DetectionResult) {
    return d.format === "mp3" || d.format === "wav" || d.format === "aiff";
  },
  async read(uri: string, detection: DetectionResult, _options?: ReadOptions): Promise<MetadataResult> {
    return {
      type: "audio",
      file: {
        uri,
        name: getFileName(uri),
        size: -1,
        extension: detection.extension,
        mimeType: detection.mimeType,
      },
      common: {},
      audio: {
        codec: detection.format,
        lossless: false,
      },
      artwork: [],
      raw: { _parser: "id3-js-fallback", note: "Build native module for full ID3v1/ID3v2 parsing" },
    } as unknown as MetadataResult;
  },
  supportsWrite: false,
};
