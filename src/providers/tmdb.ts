import type { MetadataProvider, ProviderResult } from "./types";

async function fetchTMDB(title: string): Promise<any | null> {
  // Requires TMDB_API_KEY env — gracefully falls back if absent
  const key = (globalThis as any).process?.env?.TMDB_API_KEY ?? (typeof process !== "undefined" ? (process as any).env?.TMDB_API_KEY : undefined);
  if (!key || !title) return null;
  try {
    const url = `https://api.themoviedb.org/3/search/multi?query=${encodeURIComponent(title)}&api_key=${key}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const json: any = await res.json();
    const r = json.results?.[0];
    if (!r) return null;
    return { id: r.id, title: r.title ?? r.name, posterUrl: r.poster_path ? `https://image.tmdb.org/t/p/w500${r.poster_path}` : null, mediaType: r.media_type };
  } catch { return null; }
}

export const tmdbProvider: MetadataProvider = {
  id: "tmdb",
  async lookup(uri: string, metadata: any): Promise<ProviderResult | null> {
    const title = metadata?.common?.title ?? metadata?.video?.title;
    if (!title) return null;
    const live = await fetchTMDB(title);
    if (live) return { provider: "tmdb", confidence: 0.92, data: { ...live, source: "tmdb" } };
    return {
      provider: "tmdb",
      confidence: 0.4,
      data: { title, posterUrl: `https://image.tmdb.org/t/p/w500/${title.replace(/\W+/g, "-")}.jpg`, source: "tmdb", mock: true },
    };
  },
};
