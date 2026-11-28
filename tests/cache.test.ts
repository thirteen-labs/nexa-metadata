import { MemoryMetadataCache } from "../src/cache/MetadataCache";
import { MetadataError, classifyErrorCode, wrapError } from "../src/errors/MetadataError";

describe("§37 cache / §38 errors", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  });

  afterEach(() => jest.useRealTimers());

  test("TTL expires entries", () => {
    const cache = new MemoryMetadataCache(1000);
    cache.set("file:///a.mp3", { title: "A" });
    jest.advanceTimersByTime(1001);
    expect(cache.get("file:///a.mp3")).toBeUndefined();
  });

  test("eviction is LRU, and updating an entry does not evict another", () => {
    const cache = new MemoryMetadataCache(10_000, 2);
    cache.set("a", 1);
    cache.set("b", 2);
    expect(cache.get("a")).toBe(1); // refresh a: b is now least-recently-used

    cache.set("c", 3);
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe(1);
    expect(cache.get("c")).toBe(3);

    cache.set("a", 11);
    cache.set("d", 4);
    expect(cache.get("c")).toBeUndefined();
    expect(cache.get("a")).toBe(11);
  });

  test("invalidate(uri) clears only that URI's option-variant keys", () => {
    const cache = new MemoryMetadataCache();
    cache.set("file:///a.mp3::complete::raw=true", 1);
    cache.set("file:///a.mp3::fast::raw=false", 2);
    cache.set("file:///b.mp3::complete::raw=true", 3);

    cache.invalidate("file:///a.mp3");
    expect(cache.get("file:///a.mp3::complete::raw=true")).toBeUndefined();
    expect(cache.get("file:///a.mp3::fast::raw=false")).toBeUndefined();
    expect(cache.get("file:///b.mp3::complete::raw=true")).toBe(3);

    cache.invalidate();
    expect(cache.get("file:///b.mp3::complete::raw=true")).toBeUndefined();
  });

  test("error classification wraps native strings and keeps MetadataError identity", () => {
    expect(classifyErrorCode(new Error("ENOENT: no such file"))).toBe("FILE_NOT_FOUND");
    expect(classifyErrorCode("InvalidURI", "UNKNOWN")).toBe("INVALID_URI");
    expect(classifyErrorCode(new Error("operation aborted"))).toBe("CANCELLED");

    const existing = new MetadataError({ code: "CANCELLED", message: "stop", recoverable: false });
    expect(wrapError(existing, "READ_FAILED", "file:///a.mp3")).toBe(existing);

    const denied = new Error("Permission denied");
    const wrapped = wrapError(denied, classifyErrorCode(denied, "READ_FAILED"), "file:///a.mp3");
    expect(wrapped.code).toBe("PERMISSION_DENIED");
    expect(wrapped.toJSON()).toMatchObject({ uri: "file:///a.mp3", recoverable: false });
  });
});
