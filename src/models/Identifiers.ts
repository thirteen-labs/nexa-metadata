/**
 * §3 Identifiers — provider/format-dependent, never mandatory.
 */
export interface IdentifierMetadata {
  isrc?: string;
  musicbrainzRecordingId?: string;
  musicbrainzReleaseId?: string;
  musicbrainzReleaseGroupId?: string;
  musicbrainzArtistId?: string;
  musicbrainzWorkId?: string;
  acoustId?: string;
  discId?: string;
  catalogNumber?: string;
  barcode?: string;
  asin?: string; // Amazon ID
  upc?: string;
  ean?: string;
  /** Catch-all for future provider ids */
  [key: string]: string | undefined;
}
