/**
 * §12 Chapters
 */
export interface ChapterMetadata {
  id?: string | number;
  title: string;
  start: number; // seconds
  end?: number;
  language?: string;
}
