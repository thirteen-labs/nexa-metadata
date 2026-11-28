/**
 * MetadataRegistry — strategy pattern for format-specific parsers.
 *
 * Each parser implements `Parser` and is registered for one or more
 * formats. `Metadata.read()` picks the best parser via `detect()`.
 */

import type { DetectionResult } from "../models/DetectionResult";
import type { MetadataResult, ReadOptions } from "../models/MetadataResult";

export interface Parser {
  /** Unique id, e.g. "id3", "flac", "mp4", "vorbis" */
  id: string;
  /** Formats this parser handles */
  formats: string[];
  /** Media types this parser handles */
  types: DetectionResult["type"][];
  /** Quick check if parser can handle detection result */
  canHandle(detection: DetectionResult): boolean;
  /** Parse file at uri */
  read(uri: string, detection: DetectionResult, options?: ReadOptions): Promise<MetadataResult>;
  /** Optional: does parser support writing? */
  supportsWrite?: boolean;
  write?(uri: string, data: Record<string, any>): Promise<void>;
}

class Registry {
  private parsers: Parser[] = [];

  register(parser: Parser): void {
    this.parsers.push(parser);
  }

  unregister(id: string): void {
    this.parsers = this.parsers.filter((p) => p.id !== id);
  }

  find(detection: DetectionResult): Parser | null {
    // Most recently registered parser wins, so custom parsers can override built-ins.
    for (let i = this.parsers.length - 1; i >= 0; i--) {
      if (this.parsers[i].canHandle(detection)) return this.parsers[i];
    }
    // Fallback: only parsers declaring the detected format for this media type.
    for (let i = this.parsers.length - 1; i >= 0; i--) {
      const p = this.parsers[i];
      if (p.types.includes(detection.type) && p.formats.includes(detection.format)) return p;
    }
    return null;
  }

  list(): Parser[] {
    return [...this.parsers];
  }

  clear(): void {
    this.parsers = [];
  }
}

export const MetadataRegistry = new Registry();
