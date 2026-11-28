/**
 * §38 Error model — never crash a library scan.
 */
export type MetadataErrorCode =
  | "INVALID_URI"
  | "FILE_NOT_FOUND"
  | "PERMISSION_DENIED"
  | "UNSUPPORTED_FORMAT"
  | "CORRUPTED_FILE"
  | "INVALID_METADATA"
  | "PARSER_ERROR"
  | "WRITE_FAILED"
  | "READ_FAILED"
  | "TIMEOUT"
  | "CANCELLED"
  | "UNKNOWN";

export interface MetadataErrorDetail {
  code: MetadataErrorCode;
  message: string;
  recoverable: boolean;
  uri?: string;
  cause?: unknown;
}

export class MetadataError extends Error {
  code: MetadataErrorCode;
  recoverable: boolean;
  uri?: string;
  cause?: unknown;

  constructor(detail: MetadataErrorDetail) {
    super(detail.message);
    this.name = "MetadataError";
    this.code = detail.code;
    this.recoverable = detail.recoverable;
    this.uri = detail.uri;
    this.cause = detail.cause;
  }

  toJSON(): MetadataErrorDetail {
    return { code: this.code, message: this.message, recoverable: this.recoverable, uri: this.uri };
  }
}

/**
 * Best-effort classification of native/JS errors into the documented §38 codes.
 * Native implementations use inconsistent names (`InvalidURI`, `NoArtwork`, ...),
 * so both the name and the message are inspected.
 */
export function classifyErrorCode(e: unknown, fallback: MetadataErrorCode = "UNKNOWN"): MetadataErrorCode {
  if (e instanceof MetadataError) return e.code;
  const name = e && typeof e === "object" && "name" in e ? String((e as any).name) : "";
  const msg = e instanceof Error ? e.message : String(e ?? "");
  const text = `${name} ${msg}`.toLowerCase();

  if (/cancel|abort/.test(text)) return "CANCELLED";
  if (/timeout|timed out|etimedout/.test(text)) return "TIMEOUT";
  if (/permission|unauthori[sz]ed|forbidden|eacces| security /.test(text)) return "PERMISSION_DENIED";
  if (/not found|no such file|enoent|missing file/.test(text)) return "FILE_NOT_FOUND";
  if (/invalid.?uri|unsupported uri|invalid scheme|bad uri/.test(text)) return "INVALID_URI";
  if (/not supported|unsupported|no parser|no artwork|no native module/.test(text)) return "UNSUPPORTED_FORMAT";
  if (/corrupt|malformed|bad header/.test(text)) return "CORRUPTED_FILE";
  if (/invalid metadata|invalid tag/.test(text)) return "INVALID_METADATA";
  if (/write|atomic|backup/.test(text)) return "WRITE_FAILED";
  if (/parse|parser/.test(text)) return "PARSER_ERROR";
  if (/read|fetch|detect/.test(text)) return "READ_FAILED";
  return fallback;
}

const NON_RECOVERABLE_CODES = new Set<MetadataErrorCode>([
  "FILE_NOT_FOUND",
  "INVALID_URI",
  "PERMISSION_DENIED",
  "UNSUPPORTED_FORMAT",
  "INVALID_METADATA",
  "CANCELLED",
]);

export function wrapError(e: unknown, code: MetadataErrorCode = "UNKNOWN", uri?: string): MetadataError {
  if (e instanceof MetadataError) return e;
  const resolved = code === "UNKNOWN" ? classifyErrorCode(e) : code;
  const msg = e instanceof Error ? e.message : String(e);
  return new MetadataError({
    code: resolved,
    message: msg,
    recoverable: !NON_RECOVERABLE_CODES.has(resolved),
    uri,
    cause: e,
  });
}

/** Invoke a user callback without letting its exception corrupt batch results. */
export function safeCallback(fn?: (...args: any[]) => void, ...args: any[]): void {
  if (!fn) return;
  try {
    fn(...args);
  } catch {
    // Callbacks are diagnostics only — never fail the underlying operation.
  }
}
