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

export function wrapError(e: unknown, code: MetadataErrorCode = "UNKNOWN", uri?: string): MetadataError {
  if (e instanceof MetadataError) return e;
  const msg = e instanceof Error ? e.message : String(e);
  return new MetadataError({ code, message: msg, recoverable: code !== "FILE_NOT_FOUND" && code !== "INVALID_URI", uri, cause: e });
}
