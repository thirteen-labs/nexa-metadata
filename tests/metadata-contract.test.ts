import { Metadata } from "../src/core/Metadata";
import { MetadataRegistry, type Parser } from "../src/core/MetadataRegistry";
import { readCacheKey } from "../src/core/MetadataReader";
import { metadataCache } from "../src/cache/MetadataCache";
import type { DetectionResult } from "../src/models/DetectionResult";
import type { MetadataResult } from "../src/models/MetadataResult";

const URI = "file:///tmp/contract.flac";
const URI2 = "file:///tmp/contract-2.flac";
const detection: DetectionResult = {
  type: "audio",
  format: "flac",
  mimeType: "audio/flac",
  confidence: 0.6,
  method: "extension",
  extension: "flac",
};

let reads = 0;
let writes = 0;

const parser: Parser = {
  id: "contract-test-parser",
  formats: ["flac"],
  types: ["audio"],
  supportsWrite: true,
  canHandle: (d) => d.format === "flac",
  async read() {
    reads++;
    return {
      type: "audio",
      file: { uri: URI, name: "contract.flac", size: 1, extension: "flac", mimeType: "audio/flac" },
      common: {},
      audio: { codec: "flac", duration: 12, lossless: true, sampleRate: 44100 },
      artwork: [],
      streamsByType: {
        video: [],
        audio: [{ type: "audio", codec: "flac" }],
        subtitle: [],
      },
      raw: {
        TIT2: "Raw Title",
        TPE1: "Raw Artist",
        REPLAYGAIN_TRACK_GAIN: "-6.00 dB",
        ISRC: "US-TEST-0001",
        USLT: "hello lyrics",
      },
    } as unknown as MetadataResult;
  },
  async write() {
    writes++;
  },
};

beforeEach(() => {
  reads = 0;
  writes = 0;
  metadataCache.invalidate();
  MetadataRegistry.register(parser);
});

afterEach(() => {
  MetadataRegistry.unregister(parser.id);
  metadataCache.invalidate();
});

describe("§42 Metadata API contracts", () => {
  test("read cache key includes read options; useCache:false bypasses it", async () => {
    expect(readCacheKey(URI, { mode: "fast" })).not.toBe(readCacheKey(URI, { mode: "complete" }));

    await Metadata.read(URI, { includeRaw: true });
    expect(reads).toBe(1);

    const reduced = (await Metadata.read(URI, { includeRaw: false })) as any;
    expect(reads).toBe(2);
    expect(reduced.raw).toBeUndefined();

    await Metadata.read(URI, { includeRaw: true });
    expect(reads).toBe(2); // cached under its own option-aware key

    await Metadata.read(URI, { includeRaw: true, useCache: false });
    expect(reads).toBe(3);
  });

  test("raw() bypasses a shape-reduced cache entry", async () => {
    await Metadata.read(URI, { includeRaw: false });
    expect((await Metadata.raw(URI)).TIT2).toBe("Raw Title");
  });

  test("read wires normalizers into common/loudness/identifiers/lyrics", async () => {
    const result = (await Metadata.read(URI)) as any;
    expect(result.common.title).toBe("Raw Title");
    expect(result.common.artist).toBe("Raw Artist");
    expect(result.loudness.trackGain).toBe(-6);
    expect(result.identifiers.isrc).toBe("US-TEST-0001");
    expect(result.lyrics.text).toBe("hello lyrics");
  });

  test("streams() flattens streamsByType into the canonical array", async () => {
    const streams = await Metadata.streams(URI);
    expect(streams).toHaveLength(1);
    expect(streams[0].codec).toBe("flac");
  });

  test("write invalidates cached reads for the URI", async () => {
    await Metadata.read(URI, { includeRaw: true });
    expect(metadataCache.get(readCacheKey(URI, { includeRaw: true }))).toBeDefined();

    await Metadata.write(URI, { title: "Changed" });
    expect(writes).toBe(1);
    expect(metadataCache.get(readCacheKey(URI, { includeRaw: true }))).toBeUndefined();
  });

  test("batch returns succeeded/failed and reports progress", async () => {
    const onProgress = jest.fn();
    const onError = jest.fn();
    const result = await Metadata.batch([URI, URI2], () => ({ title: "x" }), {
      concurrency: 2,
      onProgress,
      onError,
    });

    expect(result.succeeded).toEqual([URI, URI2]);
    expect(result.failed).toEqual([]);
    expect(writes).toBe(2);
    expect(onProgress).toHaveBeenCalledTimes(2);
    expect(onError).not.toHaveBeenCalled();
  });

  test("batch and batchRead report CANCELLED per file instead of throwing", async () => {
    const controller = new AbortController();
    controller.abort();

    const written = await Metadata.batch([URI], () => ({ title: "x" }), { signal: controller.signal });
    expect(written.failed).toHaveLength(1);
    expect(written.failed[0].error.code).toBe("CANCELLED");

    const read = await Metadata.batchRead([URI], { signal: controller.signal });
    expect(read.errors).toHaveLength(1);
    expect(read.errors[0].error.code).toBe("CANCELLED");
  });

  test("batchRead/SCAN never throws for a per-item parser failure", async () => {
    MetadataRegistry.unregister(parser.id);
    const failing: Parser = {
      id: "contract-failing-parser",
      formats: ["flac"],
      types: ["audio"],
      canHandle: (d) => d.format === "flac",
      async read() {
        throw new Error("File not found: contract fixture");
      },
    };
    MetadataRegistry.register(failing);
    try {
      const result = await Metadata.scan([URI], { onError: jest.fn() });
      expect(result.results).toEqual([]);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].error.code).toBe("FILE_NOT_FOUND");
    } finally {
      MetadataRegistry.unregister(failing.id);
    }
  });

  test("default providers are registered and lookup rejects unknown ids", async () => {
    expect(Metadata.providers.get("musicbrainz")).toBeDefined();
    await expect(Metadata.lookup(URI, "not-a-provider", {})).rejects.toThrow(/not registered/);
  });
});
