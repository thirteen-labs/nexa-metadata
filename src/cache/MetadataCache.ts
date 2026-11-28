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
    // Refresh recency — make eviction a real LRU, not FIFO.
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value as T;
  }

  set<T>(uri: string, value: T, mtime?: string | number, size?: number): void {
    const key = this.makeKey(uri, mtime, size);
    // Re-insert so updates count as recently used and cannot evict another entry.
    if (this.map.has(key)) this.map.delete(key);
    if (this.map.size >= this.maxEntries) {
      const first = this.map.keys().next().value;
      if (first) this.map.delete(first);
    }
    this.map.set(key, { value, key, expiresAt: Date.now() + this.ttlMs });
  }

  invalidate(uri?: string): void {
    if (!uri) {
      this.map.clear();
      return;
    }
    const prefix = `${uri}::`;
    for (const k of [...this.map.keys()]) {
      if (k === uri || k.startsWith(prefix)) this.map.delete(k);
    }
  }
}

export const metadataCache = new MemoryMetadataCache();
