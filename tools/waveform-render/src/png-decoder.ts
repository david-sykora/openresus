import { createHash } from "node:crypto";
import { crc32, inflateSync } from "node:zlib";

import type { GrayImage } from "./png-encoder.js";

const PNG_SIGNATURE: readonly number[] = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Bytes of the length, the type and the checksum around the data of a chunk. */
const LENGTH_BYTES = 4;
const TYPE_BYTES = 4;
const CRC_BYTES = 4;

/** Bytes of the data of the header chunk. */
const HEADER_BYTES = 13;

/** The header fields the encoder writes: 8 bits, grayscale, deflate, adaptive filtering, no interlace. */
const EXPECTED_HEADER_FIELDS: readonly number[] = [8, 0, 0, 0, 0];

/** Row filter 0 (none), the only one the encoder writes. */
const FILTER_NONE = 0;

/** One chunk of a PNG file. */
interface Chunk {
  readonly type: string;
  readonly data: Uint8Array;
}

function chunksOf(bytes: Uint8Array): readonly Chunk[] {
  if (PNG_SIGNATURE.some((value, index) => bytes.at(index) !== value)) {
    throw new Error("not a PNG file: the signature is missing");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks: Chunk[] = [];
  let offset = PNG_SIGNATURE.length;
  while (offset < bytes.length) {
    if (offset + LENGTH_BYTES + TYPE_BYTES + CRC_BYTES > bytes.length) {
      throw new Error("not a PNG file: a chunk is cut off");
    }
    const length = view.getUint32(offset);
    const body = bytes.subarray(offset + LENGTH_BYTES, offset + LENGTH_BYTES + TYPE_BYTES + length);
    const crcOffset = offset + LENGTH_BYTES + TYPE_BYTES + length;
    if (crcOffset + CRC_BYTES > bytes.length) {
      throw new Error("not a PNG file: a chunk is cut off");
    }
    if (view.getUint32(crcOffset) !== crc32(body)) {
      throw new Error("not a PNG file: a chunk checksum does not match");
    }
    chunks.push({
      type: new TextDecoder().decode(body.subarray(0, TYPE_BYTES)),
      data: body.subarray(TYPE_BYTES),
    });
    offset = crcOffset + CRC_BYTES;
  }
  return chunks;
}

/** The width and height of the header, which must describe an image the encoder writes. */
interface ImageSize {
  readonly width: number;
  readonly height: number;
}

function sizeOf(header: Chunk | undefined): ImageSize {
  if (header?.type !== "IHDR" || header.data.length !== HEADER_BYTES) {
    throw new Error("not a PNG file: the header chunk does not come first");
  }
  const view = new DataView(header.data.buffer, header.data.byteOffset, header.data.byteLength);
  const fields = Array.from(header.data.subarray(8));
  if (fields.some((value, index) => value !== EXPECTED_HEADER_FIELDS.at(index))) {
    throw new Error("unsupported PNG: only 8-bit grayscale without interlacing is read");
  }
  return { width: view.getUint32(0), height: view.getUint32(4) };
}

function joined(parts: readonly Uint8Array[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    all.set(part, offset);
    offset += part.length;
  }
  return all;
}

/**
 * Decodes a PNG file as the encoder writes it (8-bit grayscale, no interlacing, every row with
 * filter 0) back into its pixels. The compressed bytes depend on the zlib build of the machine,
 * the pixels do not, so figures are compared by their decoded pixels.
 *
 * @param bytes - The bytes of the file.
 * @returns The image.
 * @throws {Error} When the bytes are not such a PNG file.
 */
export function decodePng(bytes: Uint8Array): GrayImage {
  const chunks = chunksOf(bytes);
  const { width, height } = sizeOf(chunks.at(0));
  if (chunks.at(-1)?.type !== "IEND") {
    throw new Error("not a PNG file: the end chunk is missing");
  }
  const raw = inflateSync(
    joined(chunks.filter((chunk) => chunk.type === "IDAT").map((chunk) => chunk.data)),
  );
  if (raw.length !== height * (width + 1)) {
    throw new Error("not a PNG file: the image data does not fit the size of the header");
  }
  const pixels = new Uint8Array(width * height);
  for (let row = 0; row < height; row += 1) {
    const start = row * (width + 1);
    if (raw.at(start) !== FILTER_NONE) {
      throw new Error(`unsupported PNG: row ${String(row)} uses a filter other than none`);
    }
    pixels.set(raw.subarray(start + 1, start + 1 + width), row * width);
  }
  return { width, height, pixels };
}

/**
 * A short fingerprint of an image: its size and the SHA-256 of its pixels. Two images with the
 * same fingerprint have the same pixels.
 *
 * @param image - The image.
 * @returns For example `1000x450 sha256:4f2a...`.
 */
export function imageFingerprint(image: GrayImage): string {
  const hash = createHash("sha256").update(image.pixels).digest("hex");
  return `${String(image.width)}x${String(image.height)} sha256:${hash}`;
}
