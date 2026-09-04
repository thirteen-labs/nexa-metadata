/**
 * Generic file layer — §21 of audit.
 * Present for every file regardless of family.
 */
export interface FileInfo {
  uri: string;
  name: string;
  path?: string;
  extension: string;
  mimeType: string;
  size: number; // bytes, -1 if unavailable (content:// without column)
  created?: string; // ISO
  modified?: string;
  accessed?: string;
  hidden?: boolean;
  readable?: boolean;
  writable?: boolean;
}
