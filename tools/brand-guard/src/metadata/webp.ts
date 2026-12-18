import { decodeText, hasAscii, requireRange, slice, uint32, ascii } from "./bytes.js";
import { printableRuns } from "./printable-runs.js";

/** "RIFF", the size of the rest, "WEBP". */
const RIFF_HEADER_BYTES = 12;
/** Bytes of the RIFF tag and its size field that the size does not count. */
const RIFF_SIZE_OFFSET = 8;
const CHUNK_HEADER_BYTES = 8;

/** True if the bytes are a RIFF container of type WEBP. */
export function isWebp(bytes: Uint8Array): boolean {
  return hasAscii(bytes, 0, "RIFF") && hasAscii(bytes, RIFF_SIZE_OFFSET, "WEBP");
}

function chunkText(type: string, data: Uint8Array): readonly string[] {
  switch (type) {
    case "EXIF":
      return printableRuns(data).map((run) => `EXIF: ${run}`);
    case "XMP ":
      return [`XMP: ${decodeText(data, "utf-8")}`];
    case "ICCP":
      return printableRuns(data).map((run) => `ICCP: ${run}`);
    default:
      return [];
  }
}

/**
 * The texts of a WebP file: the XMP packet and the printable runs of the EXIF and ICC profile
 * chunks. Image chunks are not read.
 */
export function readWebpMetadata(bytes: Uint8Array): readonly string[] {
  const end = RIFF_SIZE_OFFSET + uint32(bytes, 4, true);
  requireRange(bytes, 0, end);
  const lines: string[] = [];
  let offset = RIFF_HEADER_BYTES;
  while (offset + CHUNK_HEADER_BYTES <= end) {
    const type = ascii(bytes, offset, 4);
    const size = uint32(bytes, offset + 4, true);
    lines.push(...chunkText(type, slice(bytes, offset + CHUNK_HEADER_BYTES, size)));
    // Chunks are padded to an even size.
    offset += CHUNK_HEADER_BYTES + size + (size % 2);
  }
  return lines;
}
