export * from "./types";
export { musicbrainzProvider } from "./musicbrainz";
export { coverArtProvider } from "./coverArt";
export { tmdbProvider } from "./tmdb";

import { providerRegistry } from "./types";
import { musicbrainzProvider } from "./musicbrainz";
import { coverArtProvider } from "./coverArt";
import { tmdbProvider } from "./tmdb";

// Auto-register well-known providers — app can unregister if not needed
let registered = false;
export function registerDefaultProviders(): void {
  if (registered) return;
  providerRegistry.register(musicbrainzProvider);
  providerRegistry.register(coverArtProvider);
  providerRegistry.register(tmdbProvider);
  registered = true;
}
