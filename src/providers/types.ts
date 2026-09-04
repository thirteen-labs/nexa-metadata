/**
 * §28 External metadata providers — kept out of core, provider architecture.
 */

export interface ProviderResult {
  provider: string;
  data: Record<string, any>;
  confidence: number;
}

export interface MetadataProvider {
  id: string; // musicbrainz, coverart, tmdb, opensubtitles, custom
  lookup(uri: string, metadata: any): Promise<ProviderResult | null>;
  search?(query: string): Promise<ProviderResult[]>;
}

export class ProviderRegistry {
  private providers = new Map<string, MetadataProvider>();
  register(p: MetadataProvider): void { this.providers.set(p.id, p); }
  unregister(id: string): void { this.providers.delete(id); }
  get(id: string): MetadataProvider | undefined { return this.providers.get(id); }
  list(): MetadataProvider[] { return [...this.providers.values()]; }
}

export const providerRegistry = new ProviderRegistry();

// Convenience — offline-first, so lookup throws if no provider registered
export async function lookupWithProvider(uri: string, providerId: string, metadata: any): Promise<ProviderResult | null> {
  const p = providerRegistry.get(providerId);
  if (!p) throw new Error(`[nexa-metadata] Provider not registered: ${providerId}`);
  return p.lookup(uri, metadata);
}
