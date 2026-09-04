/**
 * §32 Merge metadata — primary wins, secondary fills gaps.
 */
export function merge(primary: Record<string, any>, secondary: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = { ...primary };
  for (const [k, v] of Object.entries(secondary)) {
    if (out[k] == null || out[k] === "" || (Array.isArray(out[k]) && out[k].length === 0)) {
      out[k] = v;
    } else if (typeof out[k] === "object" && typeof v === "object" && !Array.isArray(out[k])) {
      out[k] = merge(out[k], v as any);
    }
  }
  return out;
}

export function mergeMetadata(primary: any, secondary: any): any {
  // Merge at top-level but also inside common/audio/video
  const result = { ...primary };
  for (const section of ["common", "audio", "video", "image", "document", "exif", "file"]) {
    if (primary[section] || secondary[section]) {
      result[section] = merge(primary[section] ?? {}, secondary[section] ?? {});
    }
  }
  // artwork concat unique
  if (secondary.artwork?.length) {
    const existing = new Set((primary.artwork ?? []).map((a: any) => a.uri ?? a.data));
    result.artwork = [...(primary.artwork ?? []), ...secondary.artwork.filter((a: any) => !existing.has(a.uri ?? a.data))];
  }
  // identifiers, loudness, lyrics Fill
  for (const k of ["identifiers", "loudness", "lyrics"]) {
    if (!result[k] && secondary[k]) result[k] = secondary[k];
  }
  return result;
}
