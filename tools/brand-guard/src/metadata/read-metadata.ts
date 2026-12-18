import { MetadataFormatError } from "../errors.js";
import { isMp3, readMp3Metadata } from "./id3.js";
import { isPng, readPngMetadata } from "./png.js";
import { isFont, readFontMetadata } from "./sfnt.js";
import { svgEmbeddedImages, svgTextElements } from "./svg.js";
import { isWebp, readWebpMetadata } from "./webp.js";

/** The metadata texts of a file, one entry per line. */
export interface MetadataText {
  readonly kind: "text";
  readonly text: string;
}

/** A file whose metadata cannot be read: an unsupported binary format or a broken file. */
export interface MetadataUnreadable {
  readonly kind: "unreadable";
  readonly reason: string;
}

/** Result of reading the metadata of one file. */
export type MetadataResult = MetadataText | MetadataUnreadable;

/** One binary format the brand guard reads. */
interface BinaryFormat {
  readonly name: string;
  readonly matches: (bytes: Uint8Array) => boolean;
  readonly read: (bytes: Uint8Array) => readonly string[];
}

const BINARY_FORMATS: readonly BinaryFormat[] = [
  { name: "PNG", matches: isPng, read: readPngMetadata },
  { name: "WebP", matches: isWebp, read: readWebpMetadata },
  { name: "MP3", matches: isMp3, read: readMp3Metadata },
  { name: "font", matches: isFont, read: readFontMetadata },
];

/** Names of the binary formats, for messages. */
export const SUPPORTED_BINARY_FORMATS = "PNG, WebP, MP3, TrueType and OpenType";

function readFormat(format: BinaryFormat, bytes: Uint8Array): MetadataResult {
  try {
    return { kind: "text", text: format.read(bytes).join("\n") };
  } catch (error: unknown) {
    // A broken file of a known format cannot be checked; it is reported as unreadable instead of
    // being skipped. Any other error is a bug and is rethrown.
    if (error instanceof MetadataFormatError) {
      return { kind: "unreadable", reason: `broken ${format.name} file: ${error.message}` };
    }
    throw error;
  }
}

/**
 * Reads the metadata texts of a binary file, recognised by its content. A binary file of
 * another format is unreadable: the brand guard fails closed rather than skip it.
 */
export function readBinaryMetadata(bytes: Uint8Array): MetadataResult {
  const format = BINARY_FORMATS.find((candidate) => candidate.matches(bytes));
  if (format === undefined) {
    return {
      kind: "unreadable",
      reason: `unsupported binary format (the brand guard reads ${SUPPORTED_BINARY_FORMATS})`,
    };
  }
  return readFormat(format, bytes);
}

/** Reads the metadata texts of an SVG file, including the metadata of its embedded images. */
export function readSvgMetadata(text: string): MetadataResult {
  const lines = [...svgTextElements(text)];
  for (const image of svgEmbeddedImages(text)) {
    const result = readBinaryMetadata(image);
    if (result.kind === "unreadable") {
      return { kind: "unreadable", reason: `embedded image: ${result.reason}` };
    }
    lines.push(result.text);
  }
  return { kind: "text", text: lines.join("\n") };
}
