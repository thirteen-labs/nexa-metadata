/**
 * §21-22 File identity & fingerprint.
 */
export interface FileIdentity {
  hash?: string; // default hash if computed
  md5?: string;
  sha1?: string;
  sha256?: string;
  sha512?: string;
  mime: string;
  extension: string;
  detectedFormat: string;
  signature?: string; // hex of magic bytes
  fingerprint?: string; // perceptual / content fingerprint when available
}

export interface HashOptions {
  algorithm?: "md5" | "sha1" | "sha256" | "sha512";
  /** Only hash first N bytes for large files */
  limitBytes?: number;
}
