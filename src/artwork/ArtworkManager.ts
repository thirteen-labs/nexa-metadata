import { getNativeModule, isNativeAvailable } from "../core/NativeBridge";
import type { Artwork, ArtworkOptions } from "../models/Artwork";

/**
 * Artwork subsystem — §6
 * Pipeline: Embedded artwork -> Decode -> Normalize -> Resize -> Cache -> Return URI
 */

export async function getArtwork(uri: string, options?: ArtworkOptions): Promise<Artwork[]> {
  if (isNativeAvailable()) {
    try {
      const native = getNativeModule()!;
      return await native.getArtwork(uri, options);
    } catch (e) {
      console.warn("[nexa-metadata] getArtwork native failed:", e);
    }
  }
  const { read } = await import("../core/MetadataReader");
  const result: any = await read(uri);
  let arts: Artwork[] = result.artwork ?? [];
  if (options?.type) arts = arts.filter((a: Artwork) => a.type === options.type);
  return arts;
}

export async function extractArtwork(uri: string, options?: ArtworkOptions): Promise<string> {
  if (isNativeAvailable()) {
    const native = getNativeModule()!;
    return native.extractArtwork(uri, options);
  }
  const arts = await getArtwork(uri, { ...options, returnBase64: true });
  if (arts.length === 0) throw new Error("[nexa-metadata] No artwork found");
  const first = arts[0];
  if (first.data) return first.data;
  if (first.uri) return first.uri;
  throw new Error("[nexa-metadata] Artwork has no data or uri");
}

export async function writeArtwork(uri: string, artworkUri: string): Promise<void> {
  const { writeArtwork: nativeWrite } = await import("../core/MetadataWriter");
  return nativeWrite(uri, artworkUri);
}

// §6 additional helpers
export async function getPrimaryArtwork(uri: string): Promise<Artwork | null> {
  const arts = await getArtwork(uri, { type: "front" });
  if (arts.length) return arts[0];
  const all = await getArtwork(uri);
  return all[0] ?? null;
}

export async function saveArtwork(uri: string, outUri: string, options?: ArtworkOptions): Promise<string> {
  const fileUri = await extractArtwork(uri, options);
  // native copy? For JS fallback just return fileUri
  if (fileUri.startsWith("file://") && outUri !== fileUri) {
    // In native, would copy file. JS fallback can't copy content:// easily.
  }
  return fileUri;
}

export async function replaceArtwork(uri: string, artworkUri: string): Promise<void> {
  const { remove } = await import("../core/MetadataWriter");
  try { await remove(uri, ["artwork"]); } catch {}
  return writeArtwork(uri, artworkUri);
}

export async function removeArtwork(uri: string): Promise<void> {
  const { remove } = await import("../core/MetadataWriter");
  return remove(uri, ["artwork"]);
}
