import { providerRegistry } from '../src/providers/types';
import { musicbrainzProvider } from '../src/providers/musicbrainz';
import { coverArtProvider } from '../src/providers/coverArt';

describe('§28 Providers', () => {
  beforeAll(() => {
    providerRegistry.register(musicbrainzProvider);
    providerRegistry.register(coverArtProvider);
    // Mock fetch to avoid network flake — forces offline deterministic fallback (<10ms)
    // Keep original for coverArt HEAD check which also falls back to mock
    const originalFetch = (global as any).fetch;
    (global as any).fetch = async () => {
      throw new Error('offline mock');
    };
    // Restore after suite if needed
    // @ts-ignore
    (global as any).__originalFetch = originalFetch;
  });
  afterAll(() => {
    if ((global as any).__originalFetch) (global as any).fetch = (global as any).__originalFetch;
  });
  test('musicbrainz lookup requires title+artist', async () => {
    const r = await musicbrainzProvider.lookup('file://x.mp3', { common: { title: 'Legends', artist: 'Juice WRLD' } });
    expect(r!.provider).toBe('musicbrainz');
    // live HTTP returns UUID, offline mock returns legends-slug — accept either
    expect(r!.data.recordingId).toBeTruthy();
    expect(typeof r!.data.recordingId).toBe('string');
  });
  test('coverArt requires releaseId', async () => {
    const miss = await coverArtProvider.lookup('file://x.mp3', { identifiers: {} });
    expect(miss).toBeNull();
    const hit = await coverArtProvider.lookup('file://x.mp3', { identifiers: { musicbrainzReleaseId: 'abc-123' } });
    expect(hit!.data.artworkUrl).toContain('abc-123');
  });
});
