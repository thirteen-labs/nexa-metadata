import { getNativeModule, isNativeAvailable } from "./NativeBridge";
import type { WriteOptions, WriteConfig } from "../models/MetadataResult";
import { MetadataRegistry } from "./MetadataRegistry";
import { detect } from "./MetadataReader";
import type { SanitizeOptions } from "../management/sanitize";
import { metadataCache } from "../cache/MetadataCache";
import { classifyErrorCode, MetadataError, safeCallback, wrapError } from "../errors/MetadataError";

function unsupported(message: string, uri?: string): MetadataError {
  return new MetadataError({
    code: "UNSUPPORTED_FORMAT",
    message: `[nexa-metadata] ${message}`,
    recoverable: false,
    uri,
  });
}

export async function write(uri: string, metadata: WriteOptions, config?: WriteConfig): Promise<void> {
  try {
    if (isNativeAvailable()) {
      const native = getNativeModule()!;
      // Atomic + backup safety (§29)
      await native.write(uri, metadata, config);
      metadataCache.invalidate(uri);
      return;
    }
    const detection = await detect(uri);
    const parser = MetadataRegistry.find(detection);
    if (parser?.supportsWrite && parser.write) {
      await parser.write(uri, metadata);
      metadataCache.invalidate(uri);
      return;
    }
    throw unsupported(`write not supported for ${detection.format} in JS fallback. Build with native module (Expo dev-client).`, uri);
  } catch (e) {
    throw wrapError(e, classifyErrorCode(e, "WRITE_FAILED"), uri);
  }
}

export async function remove(uri: string, fields: string[]): Promise<void> {
  try {
    if (isNativeAvailable()) {
      const native = getNativeModule()!;
      await native.remove(uri, fields);
      metadataCache.invalidate(uri);
      return;
    }
    throw unsupported("remove() requires native module.", uri);
  } catch (e) {
    throw wrapError(e, classifyErrorCode(e, "WRITE_FAILED"), uri);
  }
}

export async function writeArtwork(uri: string, artworkUri: string): Promise<void> {
  try {
    if (isNativeAvailable()) {
      const native = getNativeModule()!;
      await native.writeArtwork(uri, artworkUri);
      metadataCache.invalidate(uri);
      return;
    }
    throw unsupported("writeArtwork() requires native module.", uri);
  } catch (e) {
    throw wrapError(e, classifyErrorCode(e, "WRITE_FAILED"), uri);
  }
}

export async function sanitize(uri: string, options: SanitizeOptions): Promise<void> {
  const mod = await import("../management/sanitize");
  await mod.sanitize(uri, options);
  metadataCache.invalidate(uri);
}

// §33 Batch processing — first-class with progress/cancel/errors (§34 performance)
export type BatchOperation = "read" | "write" | "sanitize" | "hash" | "remove" | "extractArtwork";

export interface BatchOptions extends WriteConfig {
  concurrency?: number;
  operation?: BatchOperation;
  onProgress?: (done: number, total: number, currentUri?: string) => void;
  onError?: (uri: string, error: any) => void;
  signal?: AbortSignal;
}

function cancelled(uri: string): MetadataError {
  return new MetadataError({
    code: "CANCELLED",
    message: "[nexa-metadata] batch cancelled",
    recoverable: false,
    uri,
  });
}

export async function batch(
  uris: string[],
  mapper: (uri: string, index: number) => WriteOptions | Promise<WriteOptions>,
  config?: BatchOptions
): Promise<{ succeeded: string[]; failed: { uri: string; error: any }[] }> {
  const concurrency = Math.max(1, Math.min(Math.floor(config?.concurrency ?? 4), Math.max(1, uris.length)));
  const succeeded: string[] = [];
  const failed: { uri: string; error: any }[] = [];
  let done = 0;
  let aborted = false;
  const queue = uris.map((u, i) => ({ uri: u, idx: i }));

  const record = (uri: string, error?: any) => {
    done++;
    if (error) {
      failed.push({ uri, error });
      safeCallback(config?.onError, uri, error);
    }
    safeCallback(config?.onProgress, done, uris.length, uri);
  };

  const workers = Array.from({ length: concurrency }, async () => {
    while (queue.length && !aborted) {
      if (config?.signal?.aborted) {
        aborted = true;
        while (queue.length) {
          const remaining = queue.shift()!;
          record(remaining.uri, cancelled(remaining.uri));
        }
        break;
      }
      const next = queue.shift()!;
      try {
        if (config?.signal?.aborted) throw cancelled(next.uri);
        const patch = await mapper(next.uri, next.idx);
        await write(next.uri, patch, config);
        succeeded.push(next.uri);
        record(next.uri);
      } catch (e) {
        const err = e instanceof MetadataError ? e : wrapError(e, classifyErrorCode(e, "WRITE_FAILED"), next.uri);
        record(next.uri, err);
      }
    }
  });

  await Promise.all(workers);
  return { succeeded, failed };
}

// Generic scan/batch read that never throws per-file (§38)
export async function batchRead(
  uris: string[],
  options: BatchOptions & { readOptions?: import("../models/MetadataResult").ReadOptions } = {}
): Promise<{ results: any[]; errors: { uri: string; error: any }[] }> {
  const { readMany } = await import("./MetadataReader");
  return readMany(uris, {
    ...options.readOptions,
    concurrency: options.concurrency,
    onProgress: options.onProgress as any,
    onError: options.onError,
    signal: options.signal,
  });
}
