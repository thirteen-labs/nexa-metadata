/**
 * §26 Derived metadata — calculated, not stored.
 */
import type { DerivedMetadata } from "../models/Derived";

export function deriveFromVideo(width?: number, height?: number, bitrate?: number, lossless?: boolean, hdr?: string): DerivedMetadata {
  const d: DerivedMetadata = {};
  if (width && height) {
    d.aspectRatio = +(width / height).toFixed(4);
    d.orientationClass = width > height ? "landscape" : height > width ? "portrait" : "square";
    const pixels = width * height;
    if (pixels >= 7680 * 4320) d.resolutionClass = "8K";
    else if (pixels >= 3840 * 2160) d.resolutionClass = "4K";
    else if (pixels >= 2560 * 1440) d.resolutionClass = "2K";
    else if (pixels >= 1920 * 1080) d.resolutionClass = "FullHD";
    else if (pixels >= 1280 * 720) d.resolutionClass = "HD";
    else d.resolutionClass = "SD";
  }
  if (hdr && hdr !== "SDR") d.isHDR = true;
  if (lossless !== undefined) d.isLossless = lossless;
  if (bitrate) {
    if (lossless || bitrate > 8000000) d.quality = "lossless";
    else if (bitrate > 5000000) d.quality = "high";
    else if (bitrate > 2000000) d.quality = "medium";
    else d.quality = "low";
  }
  return d;
}

export function deriveFromAudio(duration?: number, lossless?: boolean, sampleRate?: number, bitrate?: number): DerivedMetadata {
  const d: DerivedMetadata = {};
  if (lossless !== undefined) d.isLossless = lossless;
  if (duration) {
    if (duration < 180) d.durationClass = "short";
    else if (duration < 600) d.durationClass = "medium";
    else d.durationClass = "long";
  }
  if (lossless) d.quality = "lossless";
  else if (sampleRate && sampleRate >= 96000) d.quality = "high";
  else if (bitrate && bitrate >= 256000) d.quality = "high";
  else if (bitrate && bitrate >= 128000) d.quality = "medium";
  else d.quality = "low";
  return d;
}

export function deriveQualityScore(args: { duration?: number; bitrate?: number; sampleRate?: number; width?: number; height?: number; lossless?: boolean }): number {
  let score = 50;
  if (args.lossless) score += 30;
  if ((args.bitrate ?? 0) > 320000) score += 10;
  if ((args.sampleRate ?? 0) >= 48000) score += 5;
  if ((args.width ?? 0) >= 1920) score += 10;
  return Math.min(100, Math.max(0, score));
}
