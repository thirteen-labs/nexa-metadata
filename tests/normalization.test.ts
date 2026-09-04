import { normalizeCommon, normalizeLoudness, normalizeIdentifiers, normalizeLyrics } from '../src/normalization/MetadataNormalizer';

describe('§24 Normalization engine', () => {
  test('TPE1/ARTIST/©ART → artist', () => {
    expect(normalizeCommon({ TPE1: 'NF' }).artist).toBe('NF');
    expect(normalizeCommon({ ARTIST: 'NF' }).artist).toBe('NF');
    expect(normalizeCommon({ '©ART': 'NF' }).artist).toBe('NF');
  });
  test('TRCK/TACKNUMBER with total', () => {
    expect(normalizeCommon({ TRCK: '3/12' }).track).toBe(3);
    expect(normalizeCommon({ TRCK: '3/12' }).trackOf).toBe(12);
  });
  test('loudness §5', () => {
    const l = normalizeLoudness({ REPLAYGAIN_TRACK_GAIN: '-6.42 dB', 'R128_TRACK_GAIN': '-9 LUFS' });
    expect(l!.trackGain).toBe(-6.42);
    expect(l!.r128TrackGain).toBe(-9);
  });
  test('identifiers §3', () => {
    const id = normalizeIdentifiers({ TSRC: 'US-AAA-12-12345', MUSICBRAINZ_TRACKID: 'abc-123' });
    expect(id!.isrc).toBe('US-AAA-12-12345');
    expect(id!.musicbrainzRecordingId).toBe('abc-123');
  });
  test('lyrics §7 USLT vs SYLT', () => {
    const uslt = normalizeLyrics({ USLT: 'hello' });
    expect(uslt!.synchronized).toBe(false);
    expect(uslt!.text).toBe('hello');
    const sylt = normalizeLyrics({ SYLT: [{ time: 1000, text: 'hi' }] });
    expect(sylt!.synchronized).toBe(true);
    expect(sylt!.lines![0].time).toBe(1);
  });
});
