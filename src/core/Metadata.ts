/**
 * Nexa Metadata — §42 API Surface
 * Offline-first, native-backed, format-aware, normalized, extensible.
 */

import { detect as detectImpl, read as readImpl, readMany } from "./MetadataReader";
import { write as writeImpl, remove as removeImpl, batch as batchImpl, writeArtwork as writeArtworkImpl, batchRead, sanitize as sanitizeImpl } from "./MetadataWriter";
import { getArtwork, extractArtwork, getPrimaryArtwork, saveArtwork, replaceArtwork, removeArtwork } from "../artwork/ArtworkManager";
import type { DetectionResult } from "../models/DetectionResult";
import type { MetadataResult, ReadOptions, WriteOptions, WriteConfig } from "../models/MetadataResult";
import type { Artwork, ArtworkOptions } from "../models/Artwork";
import type { AudioMetadata } from "../models/AudioMetadata";
import type { VideoMetadata } from "../models/VideoMetadata";
import type { ImageMetadata } from "../models/ImageMetadata";
import type { DocumentMetadata } from "../models/DocumentMetadata";
import type { LyricsMetadata } from "../models/Lyrics";
import type { HashOptions } from "../models/FileIdentity";
import type { SanitizeOptions } from "../management/sanitize";
import { registerDefaultParsers } from "../formats";
import { getCapabilities } from "../capabilities/Capabilities";
import { compareMetadata } from "../management/compare";
import { mergeMetadata } from "../management/merge";
import { providerRegistry, lookupWithProvider } from "../providers/types";
import { registerDefaultProviders } from "../providers";
import { metadataCache } from "../cache/MetadataCache";
import type { StreamMetadata } from "../models/StreamMetadata";
import type { ChapterMetadata } from "../models/ChapterMetadata";
import type { DerivedMetadata } from "../models/Derived";

registerDefaultParsers();
// §28 well-known providers are usable out of the box; apps may unregister any of them.
registerDefaultProviders();

export const Metadata = {
  // ── Identify (§1) ──────────────────────────────────────────────
  detect(uri: string): Promise<DetectionResult> {
    return detectImpl(uri);
  },

  /** Alias for detect — §42 identify */
  identify(uri: string): Promise<DetectionResult> {
    return detectImpl(uri);
  },

  // ── Extract / Normalize (§1, §24) ─────────────────────────────
  read(uri: string, options?: ReadOptions): Promise<MetadataResult> {
    return readImpl(uri, options);
  },

  /** Raw escape hatch — §23 */
  async raw(uri: string, options?: ReadOptions): Promise<Record<string, any>> {
    // Bypass cache: a previous shape-reduced read must never hide raw tags.
    const r: any = await readImpl(uri, { ...options, includeRaw: true, useCache: false });
    return r.raw ?? {};
  },

  /** Streams — §9 / §42 */
  async streams(uri: string, options?: ReadOptions): Promise<StreamMetadata[]> {
    const r: any = await readImpl(uri, options);
    if (Array.isArray(r.streams)) return r.streams;
    if (r.streamsByType) {
      return [...(r.streamsByType.video ?? []), ...(r.streamsByType.audio ?? []), ...(r.streamsByType.subtitle ?? [])];
    }
    if (r.streams && typeof r.streams === "object") {
      return [...(r.streams.video ?? []), ...(r.streams.audio ?? []), ...(r.streams.subtitle ?? [])];
    }
    return [];
  },

  /** Chapters — §12 */
  async chapters(uri: string, options?: ReadOptions): Promise<ChapterMetadata[]> {
    const r: any = await readImpl(uri, options);
    return r.chapters ?? [];
  },

  /** Analyze — §26 derived (§42 analyze) */
  async analyze(uri: string, options?: ReadOptions): Promise<DerivedMetadata> {
    const r: any = await readImpl(uri, { ...options, includeDerived: true });
    return r.derived ?? {};
  },

  // ── Performance: scan / fast vs complete (§35, §36) ──────────
  /**
   * §36 Scan mode — lightweight library scan (fast), then full read on open.
   * Returns { results, errors } never throws per-file (§38).
   */
  scan(
    uris: string[],
    options?: ReadOptions & {
      concurrency?: number;
      onProgress?: (done: number, total: number, result?: any) => void;
      onError?: (uri: string, error: any) => void;
      signal?: AbortSignal;
    }
  ): Promise<{ results: MetadataResult[]; errors: { uri: string; error: any }[] }> {
    return readMany(uris, { mode: "fast", useCache: true, ...options });
  },

  // ── Artwork (§6) ───────────────────────────────────────────────
  getArtwork(uri: string, options?: ArtworkOptions): Promise<Artwork[]> {
    return getArtwork(uri, options);
  },
  artwork(uri: string, options?: ArtworkOptions): Promise<Artwork[]> {
    return getArtwork(uri, options);
  },
  extractArtwork(uri: string, options?: ArtworkOptions): Promise<string> {
    return extractArtwork(uri, options);
  },
  writeArtwork(uri: string, artworkUri: string): Promise<void> {
    return writeArtworkImpl(uri, artworkUri);
  },
  getPrimaryArtwork(uri: string): Promise<Artwork | null> {
    return getPrimaryArtwork(uri);
  },
  saveArtwork(uri: string, outUri: string, options?: ArtworkOptions): Promise<string> {
    return saveArtwork(uri, outUri, options);
  },
  replaceArtwork(uri: string, artworkUri: string): Promise<void> {
    return replaceArtwork(uri, artworkUri);
  },
  removeArtwork(uri: string): Promise<void> {
    return removeArtwork(uri);
  },

  // ── Lyrics (§7) ────────────────────────────────────────────────
  async lyrics(uri: string): Promise<LyricsMetadata | null> {
    const { getLyrics } = await import("../lyrics");
    return getLyrics(uri);
  },

  // ── Media shortcuts (§42 typed) ────────────────────────────────
  async audio(uri: string, options?: ReadOptions): Promise<AudioMetadata> {
    const r = await readImpl(uri, options);
    if (r.type !== "audio") throw new Error(`[nexa-metadata] Expected audio, got ${r.type} for ${uri}`);
    return r as AudioMetadata;
  },
  async video(uri: string, options?: ReadOptions): Promise<VideoMetadata> {
    const r = await readImpl(uri, options);
    if (r.type !== "video") throw new Error(`[nexa-metadata] Expected video, got ${r.type} for ${uri}`);
    return r as VideoMetadata;
  },
  async image(uri: string, options?: ReadOptions): Promise<ImageMetadata> {
    const r = await readImpl(uri, options);
    if (r.type !== "image") throw new Error(`[nexa-metadata] Expected image, got ${r.type} for ${uri}`);
    return r as ImageMetadata;
  },
  async document(uri: string, options?: ReadOptions): Promise<DocumentMetadata> {
    const r = await readImpl(uri, options);
    if (r.type !== "document") throw new Error(`[nexa-metadata] Expected document, got ${r.type} for ${uri}`);
    return r as DocumentMetadata;
  },

  // ── Write / Manage (§29, §30) ─────────────────────────────────
  write(uri: string, metadata: WriteOptions, config?: WriteConfig): Promise<void> {
    return writeImpl(uri, metadata, config);
  },
  remove(uri: string, fields: string[]): Promise<void> {
    return removeImpl(uri, fields);
  },
  sanitize(uri: string, options: SanitizeOptions): Promise<void> {
    return sanitizeImpl(uri, options);
  },
  batch(
    uris: string[],
    mapper: (uri: string, idx: number) => WriteOptions | Promise<WriteOptions>,
    config?: WriteConfig & { concurrency?: number; onProgress?: (done: number, total: number, uri?: string) => void; onError?: (uri: string, e: any) => void; signal?: AbortSignal }
  ): Promise<{ succeeded: string[]; failed: { uri: string; error: any }[] }> {
    return batchImpl(uris, mapper, config);
  },

  /** Batch read — §33 with progress/cancel/errors/partial results */
  batchRead(
    uris: string[],
    options?: ReadOptions & {
      concurrency?: number;
      onProgress?: (done: number, total: number, result?: any) => void;
      onError?: (uri: string, error: any) => void;
      signal?: AbortSignal;
    }
  ): Promise<{ results: MetadataResult[]; errors: { uri: string; error: any }[] }> {
    return batchRead(uris, {
      readOptions: options,
      concurrency: options?.concurrency,
      onProgress: options?.onProgress as any,
      onError: options?.onError,
      signal: options?.signal,
    });
  },

  // ── Hash / Identity (§22) ──────────────────────────────────────
  async hash(uri: string, options: HashOptions = { algorithm: "sha256" }): Promise<string> {
    const { hash } = await import("../hashing");
    return hash(uri, options);
  },
  async fingerprint(uri: string): Promise<string> {
    const { fingerprint } = await import("../hashing");
    return fingerprint(uri);
  },

  // ── Compare / Merge (§31, §32) ─────────────────────────────────
  compare(a: any, b: any): ReturnType<typeof compareMetadata> {
    return compareMetadata(a, b);
  },
  merge(primary: any, secondary: any): any {
    return mergeMetadata(primary, secondary);
  },
  /** Compare two files by URI — convenience */
  async compareFiles(uriA: string, uriB: string): Promise<ReturnType<typeof compareMetadata>> {
    const [a, b] = await Promise.all([readImpl(uriA), readImpl(uriB)]);
    return compareMetadata(a as any, b as any);
  },

  // ── Capabilities (§39) ─────────────────────────────────────────
  capabilities(): ReturnType<typeof getCapabilities> {
    return getCapabilities();
  },

  // ── Providers (§28) ────────────────────────────────────────────
  providers: providerRegistry,
  lookup(uri: string, providerId: string, metadata?: any): Promise<any> {
    return lookupWithProvider(uri, providerId, metadata);
  },

  // ── Cache (§37) ────────────────────────────────────────────────
  cache: metadataCache,
  clearCache(uri?: string): void {
    metadataCache.invalidate(uri);
  },
};

export default Metadata;
