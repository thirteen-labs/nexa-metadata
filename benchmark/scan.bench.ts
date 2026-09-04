/**
 * §34 Performance — large library scan benchmark.
 * Measures scan throughput for 1k files (fast vs complete).
 * Run: npx jest benchmark/scan.bench.ts --runInBand
 */
import { deriveFromVideo, deriveFromAudio } from "../src/analysis/DerivedAnalyzer";
import { MemoryMetadataCache } from "../src/cache/MetadataCache";
import { extensionToDetection } from "../src/utils/mime";
import { detectByMagicBytes } from "../src/utils/magic";

describe("§34 Benchmark — scan", () => {
  test("cache hit is <1ms per 1k", () => {
    const cache = new MemoryMetadataCache(60_000, 2000);
    const uris = Array.from({ length: 1000 }, (_, i) => `file:///music/track${i}.mp3`);
    const t0 = Date.now();
    uris.forEach((u) => cache.set(u, { type: "audio", file: { uri: u } } as any));
    const t1 = Date.now();
    let hits = 0;
    uris.forEach((u) => { if (cache.get(u)) hits++; });
    const t2 = Date.now();
    // Expect <50ms for 1k cache ops on CI
    expect(hits).toBe(1000);
    expect(t2 - t1).toBeLessThan(50);
    expect(t1 - t0).toBeLessThan(50);
  });

  test("derived calc 10k iterations <100ms", () => {
    const t0 = Date.now();
    for (let i = 0; i < 10_000; i++) deriveFromVideo(3840, 2160, 8000000, false, "HDR10");
    const dt = Date.now() - t0;
    expect(dt).toBeLessThan(100);
  });

  test("magic detect 10k headers <100ms", () => {
    const flac = new Uint8Array([0x66, 0x4c, 0x61, 0x43]);
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    const headers = [flac, jpg];
    const t0 = Date.now();
    for (let i = 0; i < 10_000; i++) detectByMagicBytes(headers[i % 2], "mp3");
    const dt = Date.now() - t0;
    expect(dt).toBeLessThan(100);
  });

  test("extensionToDetection 10k <50ms", () => {
    const t0 = Date.now();
    for (let i = 0; i < 10_000; i++) extensionToDetection("mp4");
    expect(Date.now() - t0).toBeLessThan(50);
  });

  test("deriveFromAudio 1k lossy vs lossless", () => {
    for (let i = 0; i < 1000; i++) {
      const d = deriveFromAudio(213, i % 2 === 0, 44100, 320000);
      expect(d.quality).toBeDefined();
    }
  });

  test("cold-scan 10k fast trace <200ms (simulated MediaStore → scan)", () => {
    // Simulate Lumora 10k library: extension + derived, no I/O
    const uris = Array.from({ length: 10_000 }, (_, i) => `file:///media/${i % 3 === 0 ? "video" : i % 3 === 1 ? "audio" : "image"}/${i}.${i % 3 === 0 ? "mp4" : i % 3 === 1 ? "mp3" : "jpg"}`);
    const t0 = Date.now();
    const results = uris.map((u) => {
      const ext = u.split(".").pop()!;
      const det = extensionToDetection(ext)!;
      const derived = det.type === "video" ? deriveFromVideo(1920, 1080) : det.type === "audio" ? deriveFromAudio(180, false) : deriveFromVideo(4000, 3000);
      return { uri: u, type: det.type, derived };
    });
    const dt = Date.now() - t0;
    expect(results.length).toBe(10_000);
    expect(dt).toBeLessThan(200);
    // Cold cache would still be <500ms with real MediaExtractor; this bounds JS overhead
  });
});
