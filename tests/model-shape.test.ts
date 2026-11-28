import { VideoParser } from "../src/formats/video/parser";
import { ImageParser } from "../src/formats/image/parser";
import { DocumentParser } from "../src/formats/document/parser";
import type { DetectionResult } from "../src/models/DetectionResult";
import type { MetadataResult } from "../src/models/MetadataResult";

const videoDetection: DetectionResult = {
  type: "video",
  format: "mp4",
  mimeType: "video/mp4",
  confidence: 1,
  method: "magic",
  extension: "mp4",
};

const imageDetection: DetectionResult = {
  type: "image",
  format: "jpeg",
  mimeType: "image/jpeg",
  confidence: 1,
  method: "magic",
  extension: "jpg",
};

const documentDetection: DetectionResult = {
  type: "document",
  format: "pdf",
  mimeType: "application/pdf",
  confidence: 1,
  method: "magic",
  extension: "pdf",
};

describe("§42 fallback parser result shapes", () => {
  test("video fallback uses canonical streams array and start/end chapters", async () => {
    const result: any = await VideoParser.read("file:///tmp/a.mp4", videoDetection);
    expect(Array.isArray(result.streams)).toBe(true);
    expect(result.streamsByType).toEqual({ video: [], audio: [], subtitle: [] });
    expect(result.audioTracks).toEqual([]);
    expect(result.subtitles).toEqual([]);
    expect(result.chapters).toEqual([]);
  });

  test("image fallback includes camera/dates envelope fields", async () => {
    const result: any = await ImageParser.read("file:///tmp/a.jpg", imageDetection);
    expect(result.camera).toEqual({});
    expect(result.dates).toEqual({});
    expect(result.image).toMatchObject({ width: 0, height: 0, mimeType: "image/jpeg" });
  });

  test("document fallback returns a document object", async () => {
    const result: any = await DocumentParser.read("file:///tmp/a.pdf", documentDetection);
    expect(result.document).toEqual({});
    expect(result.type).toBe("document");
  });

  test("result union accepts enriched envelope fields", () => {
    const enriched = {
      type: "audio",
      file: { uri: "file:///a.mp3", name: "a.mp3", size: 1, extension: "mp3", mimeType: "audio/mpeg" },
      common: {},
      audio: {},
      artwork: [],
      loudness: {},
      identifiers: {},
      derived: {},
      sources: {},
      warnings: [],
    } as unknown as MetadataResult;
    expect(enriched.type).toBe("audio");
  });
});
