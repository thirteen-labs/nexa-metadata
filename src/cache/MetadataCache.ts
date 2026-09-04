/**
 * §37 Caching — URI + mtime + size key.
 */
export interface CacheEntry<T = any> {
  value: T;
  expiresAt: number;
  key: string;
}

export class MemoryMetadataCache {
  private map = new Map<string, CacheEntry>();
  constructor(private ttlMs = 5 * 60 * 1000, private maxEntries = 500) {}

  private makeKey(uri: string, mtime?: string | number, size?: number): string {
    return `${uri}::${mtime ?? ""}::${size ?? ""}`;
  }

  get<T>(uri: string, mtime?: string | number, size?: number): T | undefined {
    const key = this.makeKey(uri, mtime, size);
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.map.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(uri: string, value: T, mtime?: string | number, size?: number): void {
    if (this.map.size >= this.maxEntries) {
      const first = this.map.keys().next().value;
      if (first) this.map.delete(first);
    }
    const key = this.makeKey(uri, mtime, size);
    this.map.set(key, { value, key, expiresAt: Date.now() + this.ttlMs });
  }

  invalidate(uri?: string): void {
    if (!uri) this.map.clear();
    else for (const k of [...this.map.keys()]) if (k.startsWith(uri)) this.map.delete(k);
  }
}

export const metadataCache = new MemoryMetadataCache();
