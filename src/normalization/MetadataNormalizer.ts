/**
 * §24 Normalization engine.
 * Format-specific → normalized CommonMetadata.
 * This is the single most important piece of the package.
 */

import type { CommonMetadata } from "../models/CommonMetadata";
import type { LoudnessMetadata } from "../models/Loudness";
import type { IdentifierMetadata } from "../models/Identifiers";
import type { LyricsMetadata } from "../models/Lyrics";

function get(raw: Record<string, any>, ...keys: string[]): string | undefined {
  for (const k of keys) {
    const v = raw[k] ?? raw[k.toLowerCase()] ?? raw[k.toUpperCase()] ?? raw[k.toLowerCase().replace(/[^a-z0-9]/g, "")];
    if (v != null && String(v).trim() !== "") return String(v);
  }
  return undefined;
}

function parseTrack(v?: string) {
  if (!v) return {};
  const p = String(v).split("/").map(s => parseInt(s.trim(), 10));
  return { track: isNaN(p[0]) ? undefined : p[0], trackOf: isNaN(p[1]) ? undefined : p[1] };
}
function parseDisc(v?: string) {
  if (!v) return {};
  const p = String(v).split("/").map(s => parseInt(s.trim(), 10));
  return { disc: isNaN(p[0]) ? undefined : p[0], discOf: isNaN(p[1]) ? undefined : p[1] };
}

export function normalizeCommon(raw: Record<string, any>): CommonMetadata {
  const trackRaw = get(raw, "TRCK", "trkn", "TRACKNUMBER", "track", "trackNumber");
  const discRaw = get(raw, "TPOS", "disk", "DISCNUMBER", "disc", "discNumber");
  const yearRaw = get(raw, "TYER", "TDRC", "day", "DATE", "year", "date", "©day");
  let year: number | undefined;
  if (yearRaw) {
    const y = parseInt(String(yearRaw).slice(0, 4), 10);
    if (!isNaN(y) && y > 1000 && y < 3000) year = y;
  }
  return {
    title: get(raw, "TIT2", "©nam", "TITLE", "title"),
    artist: get(raw, "TPE1", "©ART", "ARTIST", "artist", "Author"),
    album: get(raw, "TALB", "©alb", "ALBUM", "album"),
    albumArtist: get(raw, "TPE2", "aART", "ALBUMARTIST", "albumArtist", "album_artist"),
    composer: get(raw, "TCOM", "©wrt", "COMPOSER", "composer"),
    conductor: get(raw, "TPE3", "CONDUCTOR", "conductor"),
    lyricist: get(raw, "TEXT", "LYRICIST", "lyricist"),
    genre: get(raw, "TCON", "©gen", "gnre", "GENRE", "genre"),
    grouping: get(raw, "TIT1", "©grp", "GROUPING", "grouping"),
    year,
    date: get(raw, "TDRC", "DATE", "date", "creationDate"),
    originalDate: get(raw, "TORY", "ORIGINALDATE", "originalDate"),
    releaseDate: get(raw, "TDRL", "RELEASEDATE"),
    language: get(raw, "TLAN", "LANGUAGE", "language"),
    publisher: get(raw, "TPUB", "PUBLISHER", "publisher"),
    label: get(raw, "TPUB", "LABEL", "label"),
    copyright: get(raw, "TCOP", "cprt", "COPYRIGHT", "copyright"),
    encoder: get(raw, "TENC", "ENCODER", "encoder"),
    ...parseTrack(trackRaw),
    ...parseDisc(discRaw),
    comment: get(raw, "COMM", "©cmt", "COMMENT", "comment", "description"),
    bpm: (() => { const v = get(raw, "TBPM", "BPM", "bpm"); return v ? parseInt(v, 10) || undefined : undefined; })(),
  };
}

export function normalizeLoudness(raw: Record<string, any>): LoudnessMetadata | undefined {
  const pick = (...keys: string[]) => get(raw, ...keys);
  const num = (v?: string) => {
    if (!v) return undefined;
    // " -6.42 dB" or "-6.42"
    const m = String(v).match(/-?\d+(\.\d+)?/);
    return m ? parseFloat(m[0]) : undefined;
  };
  const loudness: LoudnessMetadata = {
    trackGain: num(pick("REPLAYGAIN_TRACK_GAIN", "replaygain_track_gain")),
    trackPeak: num(pick("REPLAYGAIN_TRACK_PEAK", "replaygain_track_peak")),
    albumGain: num(pick("REPLAYGAIN_ALBUM_GAIN", "replaygain_album_gain")),
    albumPeak: num(pick("REPLAYGAIN_ALBUM_PEAK", "replaygain_album_peak")),
    r128TrackGain: num(pick("R128_TRACK_GAIN", "r128_track_gain")),
    r128AlbumGain: num(pick("R128_ALBUM_GAIN", "r128_album_gain")),
  };
  const has = Object.values(loudness).some(v => v !== undefined);
  return has ? { ...loudness, raw: Object.fromEntries(Object.entries(raw).filter(([k]) => k.toLowerCase().includes("replaygain") || k.toLowerCase().includes("r128"))) } : undefined;
}

export function normalizeIdentifiers(raw: Record<string, any>): IdentifierMetadata | undefined {
  const id: IdentifierMetadata = {
    isrc: get(raw, "TSRC", "ISRC", "isrc"),
    musicbrainzRecordingId: get(raw, "UFID:musicbrainz", "MUSICBRAINZ_TRACKID", "musicbrainz_recording_id"),
    musicbrainzReleaseId: get(raw, "MUSICBRAINZ_ALBUMID", "musicbrainz_release_id"),
    musicbrainzReleaseGroupId: get(raw, "MUSICBRAINZ_RELEASEGROUPID"),
    musicbrainzArtistId: get(raw, "MUSICBRAINZ_ARTISTID", "musicbrainz_artist_id"),
    acoustId: get(raw, "Acoustid Id", "ACOUSTID_ID"),
    catalogNumber: get(raw, "CATALOGNUMBER", "catalogNumber"),
    barcode: get(raw, "BARCODE", "barcode"),
    asin: get(raw, "ASIN", "asin"),
  };
  const has = Object.values(id).some(Boolean);
  return has ? id : undefined;
}

export function normalizeLyrics(raw: Record<string, any>): LyricsMetadata | undefined {
  const text = get(raw, "USLT", "LYRICS", "lyrics", "unsyncedlyrics", "©lyr");
  const sylt = raw["SYLT"] ?? raw["sylt"];
  if (!text && !sylt) return undefined;
  if (sylt && Array.isArray(sylt)) {
    const toLine = (l: any) => {
      if (l && typeof l === "object") {
        return { time: Number(l.time ?? l.timestamp ?? 0) / 1000, text: String(l.text ?? "") };
      }
      const str = String(l ?? "");
      const m = str.match(/^\[(\d+):(\d+)(?:\.(\d+))?\](.*)$/);
      if (m) {
        const fraction = m[3] ? parseInt(m[3], 10) / Math.pow(10, m[3].length) : 0;
        return { time: parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + fraction, text: m[4].trim() };
      }
      return { time: 0, text: str };
    };
    const lines = sylt.map(toLine);
    return {
      text: text ?? lines.map((l) => l.text).join("\n"),
      synchronized: true,
      lines,
      source: "SYLT",
      raw,
    };
  }
  // SYLT may be serialized as string with timestamps [mm:ss.xx] — best-effort parse
  if (typeof sylt === "string" && sylt.includes("[")) {
    const lines = [...sylt.matchAll(/\[(\d+):(\d+)(?:\.(\d+))?\]([^\n]+)/g)].map(m => {
      const fraction = m[3] ? parseInt(m[3], 10) / Math.pow(10, m[3].length) : 0;
      return {
        time: parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + fraction,
        text: m[4].trim(),
      };
    });
    if (lines.length) return { text, synchronized: true, lines, source: "SYLT", raw };
  }
  return { text, synchronized: false, source: text ? "USLT" : "unknown", raw };
}
