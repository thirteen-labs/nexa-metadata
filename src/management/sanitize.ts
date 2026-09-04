/**
 * §30 Metadata sanitization + §16 GPS privacy.
 */
export type SanitizePreset = "privacy" | "social" | "web" | "clean" | "minimal";
export type SanitizeField = "gps" | "device" | "software" | "author" | "location" | "camera" | "all";

const PRESETS: Record<SanitizePreset, SanitizeField[]> = {
  privacy: ["gps", "location", "device", "camera"],
  social: ["gps", "location"],
  web: ["gps", "device", "software"],
  clean: ["gps", "device", "software", "author", "location", "camera"],
  minimal: ["all"],
};

export interface SanitizeOptions {
  remove?: SanitizeField[];
  preset?: SanitizePreset;
}

export function resolveSanitizeFields(options: SanitizeOptions): string[] {
  const fields = new Set<string>();
  if (options.preset) (PRESETS[options.preset] ?? []).forEach(f => fields.add(f));
  (options.remove ?? []).forEach(f => fields.add(f));
  return [...fields];
}

// Returns list of tag keys to delete for each field alias
export function fieldsToTagKeys(fields: string[]): string[] {
  const map: Record<string, string[]> = {
    gps: ["GPSLatitude", "GPSLongitude", "GPSAltitude", "GPS*", "location", "Location", "GPS"],
    device: ["Make", "Model", "LensModel", "HostComputer", "Software", "CreatorTool"],
    software: ["Software", "CreatorTool", "History", "Producer", "Creator"],
    author: ["Author", "Creator", "Artist", "By-line", "CreatorTool"],
    location: ["GPS*", "Location", "City", "State", "Country", "location"],
    camera: ["Make", "Model", "Lens", "ExposureTime", "FNumber", "ISOSpeedRatings"],
    all: ["*"],
  };
  const keys: string[] = [];
  for (const f of fields) keys.push(...(map[f] ?? [f]));
  return keys;
}

export async function sanitize(uri: string, options: SanitizeOptions): Promise<void> {
  const { getNativeModule, isNativeAvailable } = await import("../core/NativeBridge");
  if (isNativeAvailable()) {
    const native: any = getNativeModule();
    if (native?.sanitize) return native.sanitize(uri, options);
  }
  // JS fallback delegates to remove()
  const { remove } = await import("../core/MetadataWriter");
  const keys = fieldsToTagKeys(resolveSanitizeFields(options));
  if (keys.length) await remove(uri, keys);
}
