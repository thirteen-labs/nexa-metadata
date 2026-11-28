import { getFileName, getExtension } from "../utils/file";
import { extensionToDetection } from "../utils/mime";
import { detectByMagicBytes, readHeaderBytes, reconcileDetection } from "../utils/magic";
import type { DetectionResult } from "../models/DetectionResult";
import type { MetadataResult, ReadOptions } from "../models/MetadataResult";
import { getNativeModule, isNativeAvailable } from "./NativeBridge";
import { MetadataRegistry } from "./MetadataRegistry";
import { metadataCache } from "../cache/MetadataCache";
import { deriveFromAudio, deriveFromVideo } from "../analysis/DerivedAnalyzer";
import { normalizeCommon, normalizeIdentifiers, normalizeLoudness, normalizeLyrics } from "../normalization/MetadataNormalizer";
import { MetadataError, classifyErrorCode, safeCallback, wrapError } from "../errors/MetadataError";

const FATAL_READ_CODES = new Set(["FILE_NOT_FOUND", "INVALID_URI", "PERMISSION_DENIED"]);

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
    } catch {
      // Fall through to JS detection.
    }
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
 * 1) cache check (option-aware key)
 * 2) detect
 * 3) native (full) with mode fast|complete
 * 4) registry parsers
 * 5) minimal stub + derived enrichment
 */
export async function read(uri: string, options: ReadOptions = {}): Promise<MetadataResult> {
  const mode = options.mode ?? "complete";
  const useCache = options.useCache ?? true;
  const cacheKeyUri = readCacheKey(uri, { ...options, mode });
  if (useCache) {
    const cached = metadataCache.get<MetadataResult>(cacheKeyUri);
    if (cached) return cached;
  }

  const warnings: string[] = [];
  const detection = await detect(uri);
  let resolved: any = null;

  // Native path — options are normalized here too (native may ignore some flags).
  if (isNativeAvailable()) {
    try {
      const native = getNativeModule()!;
      const result = await native.read(uri, options);
      if (result) resolved = result;
    } catch (e) {
      const code = classifyErrorCode(e);
      if (FATAL_READ_CODES.has(code)) throw wrapError(e, code, uri);
      warnings.push(`native read failed: ${errorText(e)}`);
    }
  }

  // Registry parsers — JS fallback for Expo Go / Web.
  if (!resolved) {
    const parser = MetadataRegistry.find(detection);
    if (parser) {
      try {
        resolved = await parser.read(uri, detection, options);
        if (!resolved) warnings.push(`parser ${parser.id} returned no result`);
      } catch (e) {
        const code = classifyErrorCode(e);
        if (FATAL_READ_CODES.has(code)) throw wrapError(e, code, uri);
        warnings.push(`parser ${parser.id} failed: ${errorText(e)}`);
      }
    }
  }

  if (!resolved) {
    resolved = {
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
      raw: { _fallback: true, detection },
    };
    if (!warnings.length) warnings.push("fallback stub — no native module or parser available");
  }

  const enriched = enrichWithDerived(shallowClone(resolved), options);
  if (warnings.length) enriched.warnings = [...(Array.isArray(enriched.warnings) ? enriched.warnings : []), ...warnings];
  const finalResult = applyReadOptions(enriched, { ...options, mode });
  if (useCache) metadataCache.set(cacheKeyUri, finalResult);
  return finalResult as MetadataResult;
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function shallowClone<T>(value: T): T {
  if (Array.isArray(value)) return [...value] as unknown as T;
  if (value && typeof value === "object") return { ...(value as any) } as T;
  return value;
}

/** Cache key must include every option that changes the returned shape. */
export function readCacheKey(uri: string, options: ReadOptions = {}): string {
  const mode = options.mode ?? "complete";
  const flags = [
    `raw=${options.includeRaw !== false}`,
    `art=${options.includeArtwork !== false}`,
    `max=${options.maxArtwork ?? -1}`,
    `chap=${options.includeChapters === true}`,
    `streams=${options.includeStreams === true}`,
    `subs=${options.includeSubtitles !== false}`,
    `derived=${options.includeDerived !== false}`,
    `hashes=${options.includeHashes === true}`,
  ].join(",");
  return `${uri}::${mode}::${flags}`;
}

/**
 * Single source of truth for read-shape filtering. Applied to native results,
 * parser results and the fallback stub so `includeRaw:false` / `maxArtwork`
 * behave identically everywhere.
 */
export function applyReadOptions(result: any, options: ReadOptions): any {
  const out = shallowClone(result) ?? {};
  const fast = (options.mode ?? "complete") === "fast";
  const wants = (key: "includeRaw" | "includeArtwork" | "includeChapters" | "includeStreams") =>
    options[key] === true || (!fast && options[key] !== false);

  if (!wants("includeArtwork") || !Array.isArray(out.artwork)) out.artwork = [];
  if (Number.isFinite(options.maxArtwork)) {
    out.artwork = out.artwork.slice(0, Math.max(0, Math.floor(options.maxArtwork!)));
  }
  if (!wants("includeRaw")) delete out.raw;

  if (!wants("includeChapters") || !Array.isArray(out.chapters)) out.chapters = [];
  // Some native/parser results only provide streamsByType; flatten it into the
  // canonical array before honoring includeStreams/includeSubtitles.
  if (!Array.isArray(out.streams)) {
    const byType = out.streamsByType ?? out.streams;
    out.streams = byType && typeof byType === "object"
      ? [...(byType.video ?? []), ...(byType.audio ?? []), ...(byType.subtitle ?? [])]
      : [];
  }
  if (!wants("includeStreams")) {
    out.streams = [];
    if (out.streamsByType) out.streamsByType = { video: [], audio: [], subtitle: [] };
  }
  if (options.includeSubtitles === false) {
    if (out.streamsByType) out.streamsByType.subtitle = [];
    out.streams = out.streams.filter((s: any) => s?.type !== "subtitle");
  }
  if (options.includeDerived === false) out.derived = {};
  if (!options.includeHashes && out.identity) {
    const identity = { ...out.identity };
    delete identity.hash;
    delete identity.md5;
    delete identity.sha1;
    delete identity.sha256;
    delete identity.sha512;
    out.identity = identity;
  }
  return out;
}

function enrichWithDerived(result: any, options: ReadOptions): any {
  if (!result) return result;

  // §3/§5/§7/§24 — fill normalized fields from raw tags when the platform
  // parser did not already provide them. Existing values always win.
  if (result.raw && typeof result.raw === "object") {
    const raw = result.raw as Record<string, any>;
    const fill = (target: any, values: Record<string, any>) => {
      for (const [key, value] of Object.entries(values)) {
        if (value != null && value !== "" && (target[key] == null || target[key] === "")) target[key] = value;
      }
    };
    const normalizedCommon = normalizeCommon(raw);
    if (!result.common || typeof result.common !== "object") result.common = {};
    fill(result.common, normalizedCommon);
    if (result.type === "audio") {
      const loudness = normalizeLoudness(raw);
      const identifiers = normalizeIdentifiers(raw);
      // §5/§3 live at the top level on AudioMetadata (§43 envelope), not inside audio.
      if (loudness && !result.loudness) result.loudness = loudness;
      if (identifiers && !result.identifiers) result.identifiers = identifiers;
    }
    if (!result.lyrics) {
      const lyrics = normalizeLyrics(raw);
      if (lyrics) result.lyrics = lyrics;
    }
  }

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
  } catch {
    // Derived values are best-effort.
  }
  return result;
}

// Convenience exported for scan — never throws per file (§38).
export async function readMany(
  uris: string[],
  options: ReadOptions & {
    concurrency?: number;
    onProgress?: (done: number, total: number, result?: any) => void;
    onError?: (uri: string, error: any) => void;
    signal?: AbortSignal;
  } = {}
): Promise<{ results: MetadataResult[]; errors: { uri: string; error: any }[] }> {
  const concurrency = Math.max(1, Math.min(Math.floor(options.concurrency ?? 4), Math.max(1, uris.length)));
  const results: MetadataResult[] = [];
  const errors: { uri: string; error: any }[] = [];
  let done = 0;
  let aborted = false;
  const queue = [...uris];

  const record = (uri: string, error?: any) => {
    done++;
    if (error) {
      errors.push({ uri, error });
      safeCallback(options.onError, uri, error);
    }
    safeCallback(options.onProgress, done, uris.length, error ? undefined : results[results.length - 1]);
  };
  const cancelled = (uri: string) =>
    new MetadataError({ code: "CANCELLED", message: "[nexa-metadata] scan cancelled", recoverable: false, uri });

  const workers = Array.from({ length: concurrency }, async () => {
    while (queue.length && !aborted) {
      if (options.signal?.aborted) {
        aborted = true;
        while (queue.length) {
          const remaining = queue.shift()!;
          record(remaining, cancelled(remaining));
        }
        break;
      }
      const uri = queue.shift()!;
      try {
        if (options.signal?.aborted) throw cancelled(uri);
        const r = await read(uri, options);
        results.push(r);
        record(uri);
      } catch (e) {
        record(uri, wrapError(e, classifyErrorCode(e, "READ_FAILED"), uri));
      }
    }
  });
  await Promise.all(workers);
  return { results, errors };
}
