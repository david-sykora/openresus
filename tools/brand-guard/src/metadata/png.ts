import { MetadataFormatError } from "../errors.js";
import { decodeText, inflate, slice, splitAtNul, uint32, uint8, ascii } from "./bytes.js";
import { printableRuns } from "./printable-runs.js";

/** The eight bytes every PNG file starts with. */
const PNG_SIGNATURE = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** Length, type and CRC around the data of a chunk. */
const CHUNK_HEADER_BYTES = 8;
const CHUNK_CRC_BYTES = 4;
const COMPRESSED = 1;

/** True if the bytes start with the PNG signature. */
export function isPng(bytes: Uint8Array): boolean {
  return (
    bytes.length >= PNG_SIGNATURE.length &&
    PNG_SIGNATURE.every((value, index) => bytes.at(index) === value)
  );
}

function textChunk(data: Uint8Array): string {
  const { head, rest } = splitAtNul(data);
  return `tEXt ${decodeText(head, "latin1")}: ${decodeText(rest, "latin1")}`;
}

function compressedTextChunk(data: Uint8Array): string {
  const { head, rest } = splitAtNul(data);
  // One byte of compression method precedes the zlib stream.
  const text = inflate(rest.subarray(1));
  return `zTXt ${decodeText(head, "latin1")}: ${decodeText(text, "latin1")}`;
}

function internationalTextChunk(data: Uint8Array): string {
  const keyword = splitAtNul(data);
  const compressed = uint8(keyword.rest, 0) === COMPRESSED;
  const language = splitAtNul(keyword.rest.subarray(2));
  const translated = splitAtNul(language.rest);
  const text = compressed ? inflate(translated.rest) : translated.rest;
  const label = [
    decodeText(keyword.head, "latin1"),
    decodeText(language.head, "latin1"),
    decodeText(translated.head, "utf-8"),
  ].join(" ");
  return `iTXt ${label}: ${decodeText(text, "utf-8")}`;
}

function iccProfileChunk(data: Uint8Array): readonly string[] {
  const { head, rest } = splitAtNul(data);
  const name = decodeText(head, "latin1");
  return [`iCCP ${name}`, ...printableRuns(inflate(rest.subarray(1))).map((run) => `iCCP: ${run}`)];
}

function chunkText(type: string, data: Uint8Array): readonly string[] {
  switch (type) {
    case "tEXt":
      return [textChunk(data)];
    case "zTXt":
      return [compressedTextChunk(data)];
    case "iTXt":
      return [internationalTextChunk(data)];
    case "eXIf":
      return printableRuns(data).map((run) => `eXIf: ${run}`);
    case "iCCP":
      return iccProfileChunk(data);
    default:
      return [];
  }
}

/**
 * The texts of a PNG file: tEXt, zTXt and iTXt entries (keyword and text), and the printable
 * runs of the eXIf and iCCP payloads. Image data is not read; chunk CRCs are not checked.
 */
export function readPngMetadata(bytes: Uint8Array): readonly string[] {
  const lines: string[] = [];
  let offset = PNG_SIGNATURE.length;
  while (offset < bytes.length) {
    const length = uint32(bytes, offset);
    const type = ascii(bytes, offset + 4, 4);
    lines.push(...chunkText(type, slice(bytes, offset + CHUNK_HEADER_BYTES, length)));
    if (type === "IEND") {
      return lines;
    }
    offset += CHUNK_HEADER_BYTES + length + CHUNK_CRC_BYTES;
  }
  throw new MetadataFormatError("PNG without IEND chunk");
}
