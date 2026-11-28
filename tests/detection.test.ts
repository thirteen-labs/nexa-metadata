import { detectByMagicBytes, MAGIC_TABLE } from '../src/utils/magic';
import { extensionToDetection } from '../src/utils/mime';
import { getExtension, getFileName } from '../src/utils/file';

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

  test('ftyp brands refine image/audio/video without confusing fLaC', () => {
    const heic = new Uint8Array([
      0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63,
    ]);
    expect(detectByMagicBytes(heic, 'heic')).toMatchObject({ type: 'image', format: 'heic', confidence: 1 });

    const m4a = new Uint8Array([
      0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20,
    ]);
    expect(detectByMagicBytes(m4a, 'bin')).toMatchObject({ type: 'audio', format: 'm4a', method: 'magic' });

    // fLaC starts with 0x66 but is not an ftyp box.
    const flac = new Uint8Array([0x66, 0x4c, 0x61, 0x43, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    expect(detectByMagicBytes(flac, 'mp3')!.format).toBe('flac');
  });

  test('detects raw MP3 frame sync without ID3', () => {
    const header = new Uint8Array([0xff, 0xfb, 0x90, 0x64]);
    expect(detectByMagicBytes(header, 'unknown')).toMatchObject({ type: 'audio', format: 'mp3' });
  });

  test('getExtension handles content:// and query strings', () => {
    expect(getExtension('file:///a/b/song.flac')).toBe('flac');
    expect(getExtension('content://media/external/audio/media/123')).toBe('');
    expect(getExtension('file:///a/track.MP3?foo=1')).toBe('mp3');
  });

  test('getFileName does not treat MediaStore ids as filenames', () => {
    expect(getFileName('file:///a/b/song.flac?foo=1')).toBe('song.flac');
    expect(getFileName('content://media/external/audio/media/123')).toBe('unknown');
  });
});
