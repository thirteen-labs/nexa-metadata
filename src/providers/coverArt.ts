import type { MetadataProvider, ProviderResult } from "./types";

async function fetchCoverArt(releaseId: string): Promise<string | null> {
  try {
    const url = `https://coverartarchive.org/release/${releaseId}/front-250`;
    const res = await fetch(url, { method: "HEAD" } as any);
    if (res.ok || res.status === 302) return `https://coverartarchive.org/release/${releaseId}/front-500`;
    return null;
  } catch { return null; }
}

export const coverArtProvider: MetadataProvider = {
  id: "coverart",
  async lookup(uri: string, metadata: any): Promise<ProviderResult | null> {
    const releaseId = metadata?.identifiers?.musicbrainzReleaseId ?? metadata?.musicbrainzReleaseId;
    if (!releaseId) return null;
    const liveUrl = await fetchCoverArt(releaseId);
    return {
      provider: "coverart",
      confidence: liveUrl ? 0.95 : 0.4,
      data: {
        releaseId,
        artworkUrl: liveUrl ?? `https://coverartarchive.org/release/${releaseId}/front-500`,
        source: "coverartarchive",
        mock: !liveUrl,
      },
    };
  },
};
