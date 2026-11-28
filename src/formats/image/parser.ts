import type { Parser } from "../../core/MetadataRegistry";
import type { DetectionResult } from "../../models/DetectionResult";
import type { MetadataResult } from "../../models/MetadataResult";
import { getFileName } from "../../utils/file";

export const ImageParser: Parser = {
  id: "image",
  formats: ["jpeg", "png", "webp", "heic", "heif", "gif", "bmp", "tiff", "avif"],
  types: ["image"],
  canHandle(d) {
    return d.type === "image";
  },
  async read(uri, detection): Promise<MetadataResult> {
    return {
      type: "image",
      file: { uri, name: getFileName(uri), size: -1, extension: detection.extension, mimeType: detection.mimeType },
      image: { width: 0, height: 0, mimeType: detection.mimeType, format: detection.format },
      camera: {},
      dates: {},
      exif: {},
      raw: { _parser: "image-js-fallback", note: "Native ExifInterface / ImageIO required for full EXIF" },
    } as unknown as MetadataResult;
  },
};
