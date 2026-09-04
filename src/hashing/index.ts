/**
 * §22 File identity hashing — §21 file identity.
 * JS fallback uses SubtleCrypto when available; native does fast file hashing.
 */
import { getNativeModule, isNativeAvailable } from "../core/NativeBridge";
import type { HashOptions } from "../models/FileIdentity";

export async function hash(uri: string, options: HashOptions): Promise<string> {
  if (isNativeAvailable()) {
    try {
      const native: any = getNativeModule();
      if (native?.hash) return await native.hash(uri, options);
    } catch {}
  }
  // JS fallback: fetch + SubtleCrypto
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const res = await fetch(uri);
    const buf = await res.arrayBuffer();
    const slice = options.limitBytes ? buf.slice(0, options.limitBytes) : buf;
    const algo = options.algorithm === "sha1" ? "SHA-1" : options.algorithm === "sha256" ? "SHA-256" : options.algorithm === "sha512" ? "SHA-512" : "SHA-256";
    if (options.algorithm === "md5") throw new Error("MD5 not available in WebCrypto — use native module");
    const digest = await crypto.subtle.digest(algo, slice);
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  throw new Error("[nexa-metadata] hash() requires native module outside browser");
}

export async function fingerprint(uri: string): Promise<string> {
  // Content fingerprint — for now delegate to sha256 of header+size
  return hash(uri, { algorithm: "sha256", limitBytes: 1024 * 1024 });
}
