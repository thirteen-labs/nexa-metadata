import { getNativeModule, isNativeAvailable } from "./NativeBridge";
import type { WriteOptions, WriteConfig } from "../models/MetadataResult";
import { MetadataRegistry } from "./MetadataRegistry";
import { detect } from "./MetadataReader";
import type { SanitizeOptions } from "../management/sanitize";

export async function write(uri: string, metadata: WriteOptions, config?: WriteConfig): Promise<void> {
  if (isNativeAvailable()) {
    const native = getNativeModule()!;
    // Atomic + backup safety (§29)
    return native.write(uri, metadata, config);
  }
  const detection = await detect(uri);
  const parser = MetadataRegistry.find(detection);
  if (parser?.supportsWrite && parser.write) return parser.write(uri, metadata);
  throw new Error(`[nexa-metadata] write not supported for ${detection.format} in JS fallback. Build with native module (Expo dev-client).`);
}

export async function remove(uri: string, fields: string[]): Promise<void> {
  if (isNativeAvailable()) {
    const native = getNativeModule()!;
    return native.remove(uri, fields);
  }
  throw new Error("[nexa-metadata] remove() requires native module.");
}

export async function writeArtwork(uri: string, artworkUri: string): Promise<void> {
  if (isNativeAvailable()) {
    const native = getNativeModule()!;
    return native.writeArtwork(uri, artworkUri);
  }
  throw new Error("[nexa-metadata] writeArtwork() requires native module.");
}

export async function sanitize(uri: string, options: SanitizeOptions): Promise<void> {
  const mod = await import("../management/sanitize");
  return mod.sanitize(uri, options);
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

export async function batch(
  uris: string[],
  mapper: (uri: string, index: number) => WriteOptions | Promise<WriteOptions>,
  config?: BatchOptions
): Promise<{ succeeded: string[]; failed: { uri: string; error: any }[] }> {
  const concurrency = config?.concurrency ?? 4;
  const succeeded: string[] = [];
  const failed: { uri: string; error: any }[] = [];
  let done = 0;
  const queue = uris.map((u, i) => ({ uri: u, idx: i }));

  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    while (queue.length) {
      if (config?.signal?.aborted) throw new Error("CANCELLED");
      const next = queue.shift()!;
      try {
        const patch = await mapper(next.uri, next.idx);
        await write(next.uri, patch, config);
        succeeded.push(next.uri);
      } catch (e) {
        failed.push({ uri: next.uri, error: e });
        config?.onError?.(next.uri, e);
      }
      done++;
      config?.onProgress?.(done, uris.length, next.uri);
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
  });
}
