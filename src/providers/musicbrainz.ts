/**
 * §28 MusicBrainz provider — offline-first, opt-in. Real HTTP with offline fallback.
 */
import type { MetadataProvider, ProviderResult } from "./types";

async function fetchMusicBrainz(query: string): Promise<any | null> {
  try {
    const url = `https://musicbrainz.org/ws/2/recording?query=${encodeURIComponent(query)}&fmt=json&limit=1`;
    const res = await fetch(url, { headers: { "User-Agent": "NexaMetadata/1.0 (obsidian-north)" } } as any);
    if (!res.ok) return null;
    const json: any = await res.json();
    const rec = json.recordings?.[0];
    if (!rec) return null;
    return {
      recordingId: rec.id,
      title: rec.title,
      artistId: rec["artist-credit"]?.[0]?.artist?.id,
      releaseId: rec.releases?.[0]?.id,
      score: rec.score,
    };
  } catch { return null; }
}

export const musicbrainzProvider: MetadataProvider = {
  id: "musicbrainz",
  async lookup(uri: string, metadata: any): Promise<ProviderResult | null> {
    const title = metadata?.common?.title ?? metadata?.title;
    const artist = metadata?.common?.artist ?? metadata?.artist;
    if (!title || !artist) return null;
    const query = `${artist} - ${title}`;
    const live = await fetchMusicBrainz(query);
    if (live) {
      return { provider: "musicbrainz", confidence: 0.95, data: { ...live, source: "musicbrainz", query } };
    }
    // Offline deterministic mock — clearly marked so apps never present it as authoritative.
    return {
      provider: "musicbrainz",
      confidence: 0.45,
      data: {
        recordingId: `mb-rec-${title.toLowerCase().replace(/\W+/g, "-")}`,
        artistId: `mb-art-${artist.toLowerCase().replace(/\W+/g, "-")}`,
        source: "musicbrainz",
        query,
        mock: true,
      },
    };
  },
  async search(query: string): Promise<ProviderResult[]> {
    const live = await fetchMusicBrainz(query);
    if (live) return [{ provider: "musicbrainz", confidence: 0.95, data: live }];
    return [{ provider: "musicbrainz", confidence: 0.4, data: { query, recordingId: `mb-search-${query.replace(/\W+/g, "-")}`, mock: true } }];
  },
};
