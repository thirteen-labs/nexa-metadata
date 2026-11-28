export function getExtension(uri: string): string {
  // strip query / fragment, handle content:// and file://
  const clean = uri.split("?")[0].split("#")[0];
  const lastSegment = clean.split("/").pop() ?? "";
  const dot = lastSegment.lastIndexOf(".");
  if (dot === -1) return "";
  return lastSegment.slice(dot + 1).toLowerCase();
}

export function getFileName(uri: string): string {
  const clean = uri.split("?")[0].split("#")[0];
  const seg = clean.split("/").pop() ?? "";
  // content://media/.../123 has only an opaque MediaStore id, not a filename.
  if (!seg || seg.includes(":") || /^\d+$/.test(seg)) return "unknown";
  try {
    return decodeURIComponent(seg);
  } catch {
    return seg;
  }
}

export function isContentUri(uri: string): boolean {
  return uri.startsWith("content://");
}

export function isFileUri(uri: string): boolean {
  return uri.startsWith("file://");
}

export function isAssetUri(uri: string): boolean {
  return uri.startsWith("asset://") || uri.startsWith("ph://");
}

export function stripScheme(uri: string): string {
  return uri.replace(/^[a-zA-Z]+:\/\//, "");
}
