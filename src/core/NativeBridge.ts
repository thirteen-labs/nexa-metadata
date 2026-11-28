/**
 * Native bridge — thin wrapper over Expo NativeModules.
 * Falls back to JS implementation when native module is unavailable
 * (web, Expo Go without dev-client, Jest).
 */
import type { DetectionResult } from "../models/DetectionResult";
import type { MetadataResult, ReadOptions, WriteOptions, WriteConfig } from "../models/MetadataResult";
import type { ArtworkOptions, Artwork } from "../models/Artwork";

declare const require: any;

export interface NativeMetadataModule {
  detect(uri: string): Promise<DetectionResult>;
  read(uri: string, options?: ReadOptions): Promise<MetadataResult>;
  write(uri: string, metadata: WriteOptions, config?: WriteConfig): Promise<void>;
  remove(uri: string, fields: string[]): Promise<void>;
  getArtwork(uri: string, options?: ArtworkOptions): Promise<Artwork[]>;
  extractArtwork(uri: string, options?: ArtworkOptions): Promise<string>; // returns file uri
  writeArtwork(uri: string, artworkUri: string): Promise<void>;
  saveArtwork?(uri: string, outUri: string, options?: ArtworkOptions): Promise<string>;
  removeArtwork?(uri: string): Promise<void>;
  hash?(uri: string, options?: { algorithm?: string; limitBytes?: number }): Promise<string>;
  sanitize?(uri: string, options?: { preset?: string; remove?: string[] }): Promise<void>;
}

let cached: NativeMetadataModule | null | undefined;

const REQUIRED_METHODS: (keyof NativeMetadataModule)[] = [
  "detect",
  "read",
  "write",
  "remove",
  "getArtwork",
  "extractArtwork",
  "writeArtwork",
];

function validModule(mod: any): mod is NativeMetadataModule {
  return !!mod && REQUIRED_METHODS.every((name) => typeof mod[name] === "function");
}

function getExpoNativeModule(): NativeMetadataModule | null {
  if (cached !== undefined) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { NativeModules } = require("react-native");
    const mod = NativeModules?.NexaMetadata;
    if (validModule(mod)) {
      cached = mod;
      return cached;
    }
  } catch {}
  // Try expo-modules-core
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireNativeModule } = require("expo-modules-core");
    const mod = requireNativeModule("NexaMetadata");
    if (validModule(mod)) {
      cached = mod;
      return cached;
    }
  } catch {}
  cached = null;
  return cached;
}

export function isNativeAvailable(): boolean {
  return getExpoNativeModule() !== null;
}

export function getNativeModule(): NativeMetadataModule | null {
  return getExpoNativeModule();
}
