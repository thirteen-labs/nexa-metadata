export * from "../models/Lyrics";
export { normalizeLyrics } from "../normalization/MetadataNormalizer";

import { read } from "../core/MetadataReader";
import type { LyricsMetadata } from "../models/Lyrics";

export async function getLyrics(uri: string): Promise<LyricsMetadata | null> {
  const r: any = await read(uri);
  return r.lyrics ?? null;
}
