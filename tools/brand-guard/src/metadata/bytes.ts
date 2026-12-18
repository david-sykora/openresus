import { inflateSync } from "node:zlib";

import { MetadataFormatError } from "../errors.js";

/** Text encodings that occur in the metadata of the supported formats. */
export type TextEncodingLabel = "latin1" | "utf-8" | "utf-16le" | "utf-16be";

/** A byte range split at its first NUL byte. */
export interface NulSplit {
  readonly head: Uint8Array;
  readonly rest: Uint8Array;
}

/** Upper bound of one inflated metadata payload, so a crafted file cannot exhaust memory. */
const MAX_INFLATED_BYTES = 16 * 1024 * 1024;
const NUL = 0;
const UTF16_BOM_BIG_ENDIAN = 0xfeff;

function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** Throws a {@link MetadataFormatError} unless `length` bytes from `offset` lie inside `bytes`. */
export function requireRange(bytes: Uint8Array, offset: number, length: number): void {
  if (offset < 0 || length < 0 || offset + length > bytes.length) {
    throw new MetadataFormatError(
      `truncated data: ${String(length)} byte(s) at offset ${String(offset)} of ${String(bytes.length)}`,
    );
  }
}

/** The `length` bytes from `offset`, checked against the end of the data. */
export function slice(bytes: Uint8Array, offset: number, length: number): Uint8Array {
  requireRange(bytes, offset, length);
  return bytes.subarray(offset, offset + length);
}

/** One unsigned byte. */
export function uint8(bytes: Uint8Array, offset: number): number {
  requireRange(bytes, offset, 1);
  return viewOf(bytes).getUint8(offset);
}

/** An unsigned 16-bit big-endian integer. */
export function uint16BE(bytes: Uint8Array, offset: number): number {
  requireRange(bytes, offset, 2);
  return viewOf(bytes).getUint16(offset, false);
}

/** An unsigned 32-bit integer, big-endian unless `littleEndian` is set. */
export function uint32(bytes: Uint8Array, offset: number, littleEndian = false): number {
  requireRange(bytes, offset, 4);
  return viewOf(bytes).getUint32(offset, littleEndian);
}

/** `length` bytes from `offset` read as ASCII (four-character codes, frame ids). */
export function ascii(bytes: Uint8Array, offset: number, length: number): string {
  return decodeText(slice(bytes, offset, length), "latin1");
}

/** True if `bytes` holds the ASCII text `prefix` at `offset`. */
export function hasAscii(bytes: Uint8Array, offset: number, prefix: string): boolean {
  return offset + prefix.length <= bytes.length && ascii(bytes, offset, prefix.length) === prefix;
}

/** Decodes bytes in one of the metadata encodings. */
export function decodeText(bytes: Uint8Array, encoding: TextEncodingLabel): string {
  return new TextDecoder(encoding).decode(bytes);
}

/** Decodes UTF-16 that starts with a byte order mark (little-endian without one). */
export function decodeUtf16WithBom(bytes: Uint8Array): string {
  const bigEndian = bytes.length >= 2 && uint16BE(bytes, 0) === UTF16_BOM_BIG_ENDIAN;
  return decodeText(bytes, bigEndian ? "utf-16be" : "utf-16le");
}

/** Splits at the first NUL byte; without one the whole range is the head. */
export function splitAtNul(bytes: Uint8Array): NulSplit {
  const index = bytes.indexOf(NUL);
  if (index < 0) {
    return { head: bytes, rest: new Uint8Array() };
  }
  return { head: bytes.subarray(0, index), rest: bytes.subarray(index + 1) };
}

/** Inflates zlib data (PNG zTXt, iTXt and iCCP payloads). */
export function inflate(bytes: Uint8Array): Uint8Array {
  try {
    return inflateSync(bytes, { maxOutputLength: MAX_INFLATED_BYTES });
  } catch (error: unknown) {
    // Broken or oversized compressed metadata cannot be checked: it becomes a format error,
    // which the scanner reports as an unreadable file.
    if (error instanceof Error) {
      throw new MetadataFormatError(`compressed metadata cannot be inflated: ${error.message}`);
    }
    throw error;
  }
}
