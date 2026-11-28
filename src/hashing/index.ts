/**
 * §22 File identity hashing — §21 file identity.
 * JS fallback uses Range requests + SubtleCrypto when available; native streams the file.
 */
import { getNativeModule, isNativeAvailable } from "../core/NativeBridge";
import type { HashOptions } from "../models/FileIdentity";
import { MetadataError, classifyErrorCode, wrapError } from "../errors/MetadataError";

const WEB_CRYPTO_ALGO: Record<Exclude<NonNullable<HashOptions["algorithm"]>, "md5">, string> = {
  sha1: "SHA-1",
  sha256: "SHA-256",
  sha512: "SHA-512",
};

function unsupported(message: string): MetadataError {
  return new MetadataError({ code: "UNSUPPORTED_FORMAT", message: `[nexa-metadata] ${message}`, recoverable: false });
}

export async function hash(uri: string, options: HashOptions = {}): Promise<string> {
  const algorithm = options.algorithm ?? "sha256";
  if (algorithm !== "md5" && !(algorithm in WEB_CRYPTO_ALGO)) {
    throw new MetadataError({ code: "INVALID_METADATA", message: `[nexa-metadata] Unsupported hash algorithm: ${algorithm}`, recoverable: false, uri });
  }
  const limitBytes = Number.isFinite(options.limitBytes) && options.limitBytes! > 0 ? Math.floor(options.limitBytes!) : undefined;
  const normalized: HashOptions = { algorithm, ...(limitBytes ? { limitBytes } : {}) };

  if (isNativeAvailable()) {
    try {
      const native: any = getNativeModule();
      if (typeof native?.hash === "function") return await native.hash(uri, normalized);
    } catch (e) {
      const code = classifyErrorCode(e);
      if (code !== "UNSUPPORTED_FORMAT" && code !== "UNKNOWN") throw wrapError(e, code, uri);
      // Older native builds without hash() fall through to the JS path.
    }
  }

  if (algorithm === "md5") throw unsupported("MD5 requires the native module — WebCrypto does not expose it");

  const subtle = (globalThis as any).crypto?.subtle;
  if (!subtle) throw unsupported("hash() requires WebCrypto or the native module in this runtime");

  try {
    const isRemote = /^https?:\/\//i.test(uri);
    const res = await fetch(uri, isRemote && limitBytes ? { headers: { Range: `bytes=0-${limitBytes - 1}` } } : undefined);
    if (!res.ok) {
      const code = res.status === 404 ? "FILE_NOT_FOUND" : res.status === 403 || res.status === 401 ? "PERMISSION_DENIED" : "READ_FAILED";
      throw new MetadataError({ code, message: `[nexa-metadata] hash failed for ${uri} (HTTP ${res.status})`, recoverable: false, uri });
    }
    let buf = await res.arrayBuffer();
    if (limitBytes && buf.byteLength > limitBytes) buf = buf.slice(0, limitBytes);
    const digest = await subtle.digest(WEB_CRYPTO_ALGO[algorithm], buf);
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch (e) {
    throw wrapError(e, classifyErrorCode(e, "READ_FAILED"), uri);
  }
}

export async function fingerprint(uri: string): Promise<string> {
  // Content fingerprint — SHA-256 over the first 1 MiB, native streams when available.
  return hash(uri, { algorithm: "sha256", limitBytes: 1024 * 1024 });
}
