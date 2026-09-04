import type { CommonMetadata } from "../models/CommonMetadata";

/**
 * Normalize raw tag keys from various formats into CommonMetadata.
 * ID3: TIT2, TPE1, TALB, TCON, TYER, TRCK, TPOS
 * Vorbis: TITLE, ARTIST, ALBUM, GENRE, DATE, TRACKNUMBER...
 * MP4: ©nam, ©ART, ©alb, gnre, day, trkn, disk...
 */
export function normalizeCommon(raw: Record<string, any>): CommonMetadata {
  const get = (...keys: string[]): string | undefined => {
    for (const k of keys) {
      const v = raw[k] ?? raw[k.toLowerCase()] ?? raw[k.toUpperCase()];
      if (v !== undefined && v !== null && String(v).trim() !== "") return String(v);
    }
    return undefined;
  };

  const parseTrack = (v?: string) => {
    if (!v) return {};
    const parts = String(v).split("/").map((s) => parseInt(s.trim(), 10));
    return { track: isNaN(parts[0]) ? undefined : parts[0], trackOf: isNaN(parts[1]) ? undefined : parts[1] };
  };

  const parseDisc = (v?: string) => {
    if (!v) return {};
    const parts = String(v).split("/").map((s) => parseInt(s.trim(), 10));
    return { disc: isNaN(parts[0]) ? undefined : parts[0], discOf: isNaN(parts[1]) ? undefined : parts[1] };
  };

  const trackRaw = get("TRCK", "trkn", "TRACKNUMBER", "track", "trackNumber");
  const discRaw = get("TPOS", "disk", "DISCNUMBER", "disc", "discNumber");
  const yearRaw = get("TYER", "TDRC", "day", "DATE", "year", "date");

  let year: number | undefined;
  if (yearRaw) {
    const y = parseInt(String(yearRaw).slice(0, 4), 10);
    if (!isNaN(y) && y > 1000 && y < 3000) year = y;
  }

  return {
    title: get("TIT2", "©nam", "TITLE", "title"),
    artist: get("TPE1", "©ART", "ARTIST", "artist"),
    album: get("TALB", "©alb", "ALBUM", "album"),
    albumArtist: get("TPE2", "aART", "ALBUMARTIST", "albumArtist", "album_artist"),
    genre: get("TCON", "©gen", "gnre", "GENRE", "genre"),
    year,
    ...parseTrack(trackRaw),
    ...parseDisc(discRaw),
    comment: get("COMM", "©cmt", "COMMENT", "comment", "description"),
    composer: get("TCOM", "©wrt", "COMPOSER", "composer"),
    grouping: get("TIT1", "©grp", "GROUPING", "grouping"),
    copyright: get("TCOP", "cprt", "COPYRIGHT", "copyright"),
    encoder: get("TENC", "©enc", "ENCODEDBY", "encodedby"),
  } as CommonMetadata;
}

export function normalizeYear(value: unknown): number | undefined {
  if (value == null) return undefined;
  const n = typeof value === "number" ? value : parseInt(String(value).slice(0, 4), 10);
  return isNaN(n) || n < 1000 || n > 3000 ? undefined : n;
}
