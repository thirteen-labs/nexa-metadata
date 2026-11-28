import { hash, fingerprint } from "../src/hashing";
import { getArtwork, extractArtwork } from "../src/artwork/ArtworkManager";
import { MetadataRegistry, type Parser } from "../src/core/MetadataRegistry";
import { metadataCache } from "../src/cache/MetadataCache";
import type { MetadataResult } from "../src/models/MetadataResult";

const URI = "file:///tmp/hash.bin";
const ART_URI = "file:///tmp/a.jpeg";
const originalFetch = globalThis.fetch;
const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, "crypto");

describe("§22 hashing fallback", () => {
  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalCrypto) Object.defineProperty(globalThis, "crypto", originalCrypto);
    else delete (globalThis as any).crypto;
  });

  test("uses Range requests and respects limitBytes with WebCrypto", async () => {
    const digest = jest.fn(async () => new Uint8Array([0xde, 0xad]).buffer);
    Object.defineProperty(globalThis, "crypto", { configurable: true, value: { subtle: { digest } } });
    const fetchMock = jest.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
    }));
    globalThis.fetch = fetchMock as any;

    expect(await hash("https://example.test/a.bin", { algorithm: "sha256", limitBytes: 2 })).toBe("dead");
    expect(fetchMock).toHaveBeenCalledWith("https://example.test/a.bin", {
      headers: { Range: "bytes=0-1" },
    });
    expect((digest.mock.calls[0] as any[])[1].byteLength).toBe(2);
  });

  test("fingerprint hashes at most 1 MiB", async () => {
    const digest = jest.fn(async () => new Uint8Array([0x01]).buffer);
    Object.defineProperty(globalThis, "crypto", { configurable: true, value: { subtle: { digest } } });
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
    })) as any;

    expect(await fingerprint(URI)).toBe("01");
    expect((digest.mock.calls[0] as any[])[1].byteLength).toBe(4);
  });

  test("rejects unsupported algorithms rather than silently downgrading", async () => {
    await expect(hash(URI, { algorithm: "md5" })).rejects.toMatchObject({ code: "UNSUPPORTED_FORMAT" });
    await expect(hash(URI, { algorithm: "banana" as any })).rejects.toMatchObject({ code: "INVALID_METADATA" });
  });
});

describe("§6 artwork manager", () => {
  const parser: Parser = {
    id: "artwork-test-parser",
    formats: ["jpeg", "jpg"],
    types: ["image"],
    canHandle: (d) => d.type === "image",
    async read() {
      return {
        type: "image",
        file: { uri: "file:///tmp/a.jpeg", name: "a.jpeg", size: 2, extension: "jpeg", mimeType: "image/jpeg" },
        image: { width: 1, height: 1, mimeType: "image/jpeg" },
        camera: {},
        dates: {},
        exif: {},
        artwork: [
          { type: "front", uri: "file:///tmp/front.jpg", mimeType: "image/jpeg" },
          { type: "back", data: "AAAA", mimeType: "image/jpeg" },
        ],
        raw: {},
      } as unknown as MetadataResult;
    },
  };

  beforeEach(() => {
    metadataCache.invalidate();
    MetadataRegistry.register(parser);
  });

  afterEach(() => {
    MetadataRegistry.unregister(parser.id);
    metadataCache.invalidate();
  });

  test("getArtwork honors the type filter", async () => {
    const arts = await getArtwork(ART_URI, { type: "front" });
    expect(arts).toHaveLength(1);
    expect(arts[0].uri).toBe("file:///tmp/front.jpg");
  });

  test("extractArtwork returns only file:// URIs", async () => {
    expect(await extractArtwork(ART_URI)).toBe("file:///tmp/front.jpg");
    await expect(extractArtwork(ART_URI, { type: "back" })).rejects.toMatchObject({ code: "UNSUPPORTED_FORMAT" });
  });
});
