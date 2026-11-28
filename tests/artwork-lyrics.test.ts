import { deriveFromAudio, deriveFromVideo } from '../src/analysis/DerivedAnalyzer';
import { getCapabilities } from '../src/capabilities/Capabilities';
import { compareMetadata } from '../src/management/compare';
import { mergeMetadata } from '../src/management/merge';
import { resolveSanitizeFields, fieldsToTagKeys } from '../src/management/sanitize';

describe('§6 artwork / §7 lyrics / §26 derived / §39 capabilities', () => {
  test('derived video 4K landscape', () => {
    const d = deriveFromVideo(3840, 2160);
    expect(d.aspectRatio).toBeCloseTo(1.7778, 3);
    expect(d.resolutionClass).toBe('4K');
    expect(d.orientationClass).toBe('landscape');
  });
  test('derived audio lossless', () => {
    expect(deriveFromAudio(213, true, 44100, 1411000).isLossless).toBe(true);
    expect(deriveFromAudio(213, true).quality).toBe('lossless');
  });
  test('capabilities §39 gates write support on the runtime', () => {
    const caps = getCapabilities();
    expect(caps.audio.mp3.read).toBe(true);
    expect(caps.audio.mp3.artwork).toBe(true);
    expect(caps.audio.mp3.lyrics).toBe(true);
    expect(caps.audio.mp3.write).toBe(caps.runtime.native || false);
    expect(caps.image.jpeg.exif).toBe(true);
  });
  test('compare §31 + merge §32', () => {
    const a = { common: { title: 'Legends', artist: 'Juice' }, audio: { codec: 'mp3' }, artwork: [] };
    const b = { common: { title: 'Legends', artist: 'XX' }, audio: { codec: 'flac' }, artwork: [{ uri: 'file://x.jpg', type: 'front', mimeType: 'image/jpeg' }] };
    const cmp = compareMetadata(a, b);
    expect(cmp.same).toBe(false);
    const merged = mergeMetadata(a, b);
    expect(merged.common.artist).toBe('Juice'); // primary wins
    expect(merged.artwork.length).toBe(1); // fills gap
  });
  test('sanitize §30 presets', () => {
    expect(resolveSanitizeFields({ preset: 'privacy' })).toEqual(expect.arrayContaining(['gps']));
    expect(fieldsToTagKeys(['gps']).join()).toMatch(/GPS/);
  });
});
