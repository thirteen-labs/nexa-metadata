/**
 * §26 Derived metadata — calculated, not stored in file.
 */
export interface DerivedMetadata {
  aspectRatio?: number; // 1.777...
  resolutionClass?: "SD" | "HD" | "FullHD" | "2K" | "4K" | "8K" | string;
  mediaCategory?: "movie" | "series" | "music" | "podcast" | "audiobook" | "photo" | "document" | string;
  quality?: "low" | "medium" | "high" | "lossless" | string;
  isLossless?: boolean;
  isHDR?: boolean;
  orientationClass?: "landscape" | "portrait" | "square";
  durationClass?: "short" | "medium" | "long";
  estimatedQualityScore?: number; // 0..100
}
