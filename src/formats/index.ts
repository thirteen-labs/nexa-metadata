import { MetadataRegistry } from "../core/MetadataRegistry";
import { ID3Parser } from "./audio/id3/parser";
import { FlacParser } from "./audio/flac/parser";
import { VorbisParser } from "./audio/vorbis/parser";
import { MP4Parser } from "./audio/mp4/parser";
import { APEParser } from "./audio/ape/parser";
import { VideoParser } from "./video/parser";
import { ImageParser } from "./image/parser";
import { DocumentParser } from "./document/parser";

let registered = false;

export function registerDefaultParsers(): void {
  if (registered) return;
  MetadataRegistry.register(ID3Parser);
  MetadataRegistry.register(FlacParser);
  MetadataRegistry.register(VorbisParser);
  MetadataRegistry.register(MP4Parser);
  MetadataRegistry.register(APEParser);
  MetadataRegistry.register(VideoParser);
  MetadataRegistry.register(ImageParser);
  MetadataRegistry.register(DocumentParser);
  registered = true;
}
