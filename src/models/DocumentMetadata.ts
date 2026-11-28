import type { FileInfo } from "./FileInfo";
import type { MetadataEnvelopeFields } from "./MetadataEnvelope";

export interface DocumentMetadata extends MetadataEnvelopeFields {
  type: "document";
  file: FileInfo;
  document: {
    title?: string;
    author?: string;
    subject?: string;
    keywords?: string[];
    creator?: string;
    producer?: string;
    publisher?: string;
    language?: string;
    identifier?: string;
    description?: string;
    creationDate?: string;
    modificationDate?: string;
    pageCount?: number;
    version?: string;
    encrypted?: boolean;
    coverArtwork?: string; // uri for EPUB cover
    subjects?: string[];
  };
  raw?: Record<string, any>;
}
