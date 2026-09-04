import { getFileName, getExtension } from "../utils/file";
import { extensionToDetection } from "../utils/mime";
import { detectByMagicBytes, readHeaderBytes, reconcileDetection } from "../utils/magic";
import type { DetectionResult } from "../models/DetectionResult";
import type { MetadataResult, ReadOptions } from "../models/MetadataResult";
import { getNativeModule, isNativeAvailable } from "./NativeBridge";
import { MetadataRegistry } from "./MetadataRegistry";
import { metadataCache } from "../cache/MetadataCache";
import { deriveFromAudio, deriveFromVideo } from "../analysis/DerivedAnalyzer";

/**
 * Detection — §1 Identify
 * magic bytes where possible, else extension fallback.
 * Native does ContentResolver / AVFoundation + magic.
 */
export async function detect(uri: string): Promise<DetectionResult> {
  const ext = getExtension(uri);
  if (isNativeAvailable()) {
    try {
      const native = getNativeModule()!;
      const result = await native.detect(uri);
      if (result) return result;
    } catch {}
  }
  const extFallback = ext ? extensionToDetection(ext) : null;
  const header = await readHeaderBytes(uri, 32);
  if (header) {
    const magic = detectByMagicBytes(header, ext);
    if (magic) return reconcileDetection(magic, extFallback);
  }
  return reconcileDetection(null, extFallback);
}

/**
 * Read — §35 streaming / §36 scan mode / §37 caching
 * 1) cache check (URI + mtime+size key when available)
 * 2) detect
 * 3) native (full) with mode fast|complete
 * 4) registry parsers
 * 5) minimal stub + derived enrichment
 */
export async function read(uri: string, options: ReadOptions = {}): Promise<MetadataResult> {
  const mode = options.mode ?? "complete";
  const useCache = options.useCache ?? true;

  // Cheap cache key via file size/mtime if native can provide quickly — for JS fallback we just key by uri+mode
  const cacheKeyUri = `${uri}::${mode}`;
  if (useCache) {
    const cached = metadataCache.get<MetadataResult>(cacheKeyUri);
    if (cached) return cached;
  }

  const detection = await detect(uri);

  // Native path — respects includeRaw, mode, etc.
  if (isNativeAvailable()) {
    try {
      const native = getNativeModule()!;
      const result = await native.read(uri, options);
      if (result) {
        const enriched = enrichWithDerived(result, options);
        if (useCache) metadataCache.set(cacheKeyUri, enriched);
        return enriched;
      }
    } catch (e) {
      console.warn("[nexa-metadata] native read failed, falling back to JS:", e);
    }
  }

  const parser = MetadataRegistry.find(detection);
  if (parser) {
    try {
      const r = await parser.read(uri, detection, options);
      const enriched = enrichWithDerived(r, options);
      // §23 raw preservation — already in r; ensure includeRaw:false strips if requested
      const finalRes = options.includeRaw === false ? { ...enriched, raw: undefined } as any : enriched;
      // §35 fast mode: strip heavy fields
      const stripped = mode === "fast" ? stripForFastMode(finalRes, options) : finalRes;
      if (useCache) metadataCache.set(cacheKeyUri, stripped);
      return stripped;
    } catch (e) {
      console.warn(`[nexa-metadata] parser ${parser.id} failed:`, e);
    }
  }

  const stub: any = {
    type: detection.type === "unknown" ? "unknown" : detection.type,
    file: {
      uri,
      name: getFileName(uri),
      size: -1,
      extension: detection.extension || getExtension(uri),
      mimeType: detection.mimeType,
    },
    identity: { mime: detection.mimeType, extension: detection.extension, detectedFormat: detection.format },
    common: {},
    artwork: [],
    streams: [],
    chapters: [],
    derived: {},
    warnings: ["fallback stub — native module unavailable"],
    sources: {},
    raw: { _fallback: true, detection },
  };
  const enriched = enrichWithDerived(stub, options);
  if (useCache) metadataCache.set(cacheKeyUri, enriched);
  return enriched as unknown as MetadataResult;
}

function enrichWithDerived(result: any, options: ReadOptions): any {
  if (options.includeDerived === false) return result;
  try {
    if (result.type === "video" && result.video) {
      const d = deriveFromVideo(result.video.width, result.video.height, result.video.bitrate, undefined, result.video.hdr);
      result.derived = { ...(result.derived ?? {}), ...d };
    } else if (result.type === "audio" && result.audio) {
      const d = deriveFromAudio(result.audio.duration, result.audio.lossless, result.audio.sampleRate, result.audio.bitrate);
      result.derived = { ...(result.derived ?? {}), ...d };
    } else if (result.type === "image" && result.image) {
      const d = deriveFromVideo(result.image.width, result.image.height, undefined, undefined, undefined);
      result.derived = { ...(result.derived ?? {}), ...d };
    }
  } catch {}
  return result;
}

function stripForFastMode(result: any, options: ReadOptions): any {
  if (options.includeArtwork === false) result.artwork = [];
  if (!options.includeChapters) result.chapters = [];
  if (!options.includeStreams && result.streams) {
    // keep empty for fast
    result.streams = [];
    if (result.streamsByType) result.streamsByType = { video: [], audio: [], subtitle: [] };
  }
  // keep raw only if explicitly requested
  if (options.includeRaw === false) delete result.raw;
  return result;
}

// Convenience exported for scan
export async function readMany(
  uris: string[],
  options: ReadOptions & { concurrency?: number; onProgress?: (done: number, total: number, result?: any) => void; onError?: (uri: string, error: any) => void } = {}
): Promise<{ results: MetadataResult[]; errors: { uri: string; error: any }[] }> {
  const concurrency = options.concurrency ?? 4;
  const results: MetadataResult[] = [];
  const errors: { uri: string; error: any }[] = [];
  let done = 0;
  const queue = [...uris];
  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    while (queue.length) {
      const uri = queue.shift()!;
      try {
        const r = await read(uri, options);
        results.push(r);
        done++;
        options.onProgress?.(done, uris.length, r);
      } catch (e) {
        errors.push({ uri, error: e });
        done++;
        options.onError?.(uri, e);
        options.onProgress?.(done, uris.length, undefined);
      }
    }
  });
  await Promise.all(workers);
  return { results, errors };
}
