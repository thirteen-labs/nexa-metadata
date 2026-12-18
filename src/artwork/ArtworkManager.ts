import { getNativeModule, isNativeAvailable } from "../core/NativeBridge";
import type { Artwork, ArtworkOptions } from "../models/Artwork";
import { MetadataError, wrapError } from "../errors/MetadataError";

/**
 * Artwork subsystem — §6
 * Pipeline: Embedded artwork -> Decode -> Normalize -> Resize -> Cache -> Return URI
 */

function unsupported(message: string): MetadataError {
  return new MetadataError({ code: "UNSUPPORTED_FORMAT", message: `[nexa-metadata] ${message}`, recoverable: false });
}

function normalizeArtworks(value: unknown, options?: ArtworkOptions): Artwork[] {
  if (!Array.isArray(value)) return [];
  const arts = value.filter((a): a is Artwork => !!a && typeof a === "object");
  return options?.type ? arts.filter((a) => a.type === options.type) : arts;
}

export async function getArtwork(uri: string, options?: ArtworkOptions): Promise<Artwork[]> {
  if (isNativeAvailable()) {
    try {
      const native = getNativeModule()!;
      const result = await native.getArtwork(uri, options);
      // An empty or fully filtered native result is final; do not pay for a second full read.
      if (Array.isArray(result)) return normalizeArtworks(result, options);
    } catch (e) {
      // Fall back to metadata read below.
    }
  }
  const { read } = await import("../core/MetadataReader");
  const result: any = await read(uri);
  return normalizeArtworks(result.artwork, options);
}

/** Always returns a file:// URI — base64-only JS fallback results are rejected. */
export async function extractArtwork(uri: string, options?: ArtworkOptions): Promise<string> {
  if (isNativeAvailable()) {
    try {
      const native = getNativeModule()!;
      const result = await native.extractArtwork(uri, options);
      if (typeof result === "string" && result) return result;
    } catch (e) {
      throw wrapError(e, "READ_FAILED", uri);
    }
  }
  const arts = await getArtwork(uri, { ...options, returnBase64: true });
  if (!arts.length) throw unsupported(`No artwork found for ${uri}`);
  const first = arts[0];
  if (first.uri && first.uri.startsWith("file://")) return first.uri;
  if (first.data) throw unsupported("extractArtwork() cannot materialize base64 artwork without the native module");
  if (first.uri) return first.uri;
  throw unsupported(`Artwork has no data or uri for ${uri}`);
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
  if (isNativeAvailable()) {
    const native: any = getNativeModule();
    if (typeof native?.saveArtwork === "function") return native.saveArtwork(uri, outUri, options);
  }
  const fileUri = await extractArtwork(uri, options);
  if (outUri && outUri !== fileUri) {
    throw unsupported(`saveArtwork() cannot copy to ${outUri} without the native module`);
  }
  return fileUri;
}

export async function replaceArtwork(uri: string, artworkUri: string): Promise<void> {
  try {
    await removeArtwork(uri);
  } catch (e) {
    throw wrapError(e, "WRITE_FAILED", uri);
  }
  return writeArtwork(uri, artworkUri);
}

export async function removeArtwork(uri: string): Promise<void> {
  if (isNativeAvailable()) {
    const native = getNativeModule()!;
    if (typeof native.removeArtwork === "function") {
      await native.removeArtwork(uri);
      return;
    }
  }
  const { remove } = await import("../core/MetadataWriter");
  return remove(uri, ["artwork"]);
}
