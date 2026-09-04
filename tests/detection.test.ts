import { detectByMagicBytes, MAGIC_TABLE } from '../src/utils/magic';
import { extensionToDetection } from '../src/utils/mime';
import { getExtension } from '../src/utils/file';

describe('§1 Identify — magic + extension', () => {
  test('MAGIC_TABLE covers audio/video/image/document', () => {
    const types = new Set(MAGIC_TABLE.map(m => m.type));
    expect(types.has('audio')).toBe(true);
    expect(types.has('video')).toBe(true);
    expect(types.has('image')).toBe(true);
    expect(types.has('document')).toBe(true);
  });

  test('detects FLAC mislabeled as mp3 via magic (song.mp3 → fLaC)', () => {
    const header = new Uint8Array([0x66, 0x4c, 0x61, 0x43, 0x00, 0x00, 0x00, 0x22]);
    const res = detectByMagicBytes(header, 'mp3');
    expect(res).not.toBeNull();
    expect(res!.format).toBe('flac');
    expect(res!.confidence).toBe(1);
    expect(res!.method).toBe('magic');
  });

  test('falls back to extension when magic unknown', () => {
    const header = new Uint8Array(32).fill(0);
    const res = detectByMagicBytes(header, 'mp3');
    expect(res).toBeNull();
    const fallback = extensionToDetection('mp3');
    expect(fallback!.mimeType).toBe('audio/mpeg');
  });

  test('getExtension handles content:// and query strings', () => {
    expect(getExtension('file:///a/b/song.flac')).toBe('flac');
    expect(getExtension('content://media/external/audio/media/123')).toBe('');
    expect(getExtension('file:///a/track.MP3?foo=1')).toBe('mp3');
  });
});
