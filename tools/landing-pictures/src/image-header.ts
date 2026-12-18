import { LandingPicturesError } from "./landing-pictures-error.js";

import type { Dimensions } from "./dimensions.js";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const PNG_HEADER_LENGTH = 24;
const PNG_WIDTH_OFFSET = 16;
const PNG_HEIGHT_OFFSET = 20;

const RIFF_HEADER_LENGTH = 30;
const WEBP_FORMAT_OFFSET = 8;
const WEBP_CHUNK_OFFSET = 12;
const WEBP_PAYLOAD_OFFSET = 20;

const BITS_PER_BYTE = 8;
const VP8_DIMENSION_MASK = 0x3fff;
const VP8L_SIGNATURE = 0x2f;
const VP8L_WIDTH_MASK = 0x3f;
const VP8L_HEIGHT_HIGH_MASK = 0x0f;
const VP8L_WIDTH_HIGH_BITS = 6;
const VP8L_HEIGHT_LOW_SHIFT = 2;
const VP8L_HEIGHT_HIGH_SHIFT = 10;
const VP8_START_CODE = [0x9d, 0x01, 0x2a] as const;

function byteAt(bytes: Uint8Array, offset: number): number {
  const value = bytes.at(offset);
  if (value === undefined) {
    throw new LandingPicturesError("The image file ends inside its header.");
  }
  return value;
}

function text(bytes: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(offset, offset + length));
}

function readUint32Be(bytes: Uint8Array, offset: number): number {
  return (
    byteAt(bytes, offset) * 2 ** 24 +
    (byteAt(bytes, offset + 1) << 16) +
    (byteAt(bytes, offset + 2) << BITS_PER_BYTE) +
    byteAt(bytes, offset + 3)
  );
}

function readUint16Le(bytes: Uint8Array, offset: number): number {
  return byteAt(bytes, offset) | (byteAt(bytes, offset + 1) << BITS_PER_BYTE);
}

function readUint24Le(bytes: Uint8Array, offset: number): number {
  return readUint16Le(bytes, offset) | (byteAt(bytes, offset + 2) << (2 * BITS_PER_BYTE));
}

/**
 * The size of a PNG image, read from its header (the screenshots of the tool).
 *
 * @throws {LandingPicturesError} When the bytes are not a PNG file or the size is zero.
 */
export function pngDimensions(bytes: Uint8Array): Dimensions {
  if (
    bytes.length < PNG_HEADER_LENGTH ||
    PNG_SIGNATURE.some((expected, index) => bytes.at(index) !== expected)
  ) {
    throw new LandingPicturesError("The screenshot is not a PNG file.");
  }
  const width = readUint32Be(bytes, PNG_WIDTH_OFFSET);
  const height = readUint32Be(bytes, PNG_HEIGHT_OFFSET);
  if (width < 1 || height < 1) {
    throw new LandingPicturesError("The screenshot has no pixels.");
  }
  return { width, height };
}

/** The size of the picture in a lossy WebP file (`VP8 ` chunk). */
function lossySize(bytes: Uint8Array): Dimensions {
  const start = WEBP_PAYLOAD_OFFSET + 3;
  if (VP8_START_CODE.some((expected, index) => byteAt(bytes, start + index) !== expected)) {
    throw new LandingPicturesError("The lossy WebP frame has no start code.");
  }
  return {
    width: readUint16Le(bytes, start + 3) & VP8_DIMENSION_MASK,
    height: readUint16Le(bytes, start + 5) & VP8_DIMENSION_MASK,
  };
}

/** The size of the picture in a lossless WebP file (`VP8L` chunk). */
function losslessSize(bytes: Uint8Array): Dimensions {
  if (byteAt(bytes, WEBP_PAYLOAD_OFFSET) !== VP8L_SIGNATURE) {
    throw new LandingPicturesError("The lossless WebP chunk has no signature.");
  }
  const b1 = byteAt(bytes, WEBP_PAYLOAD_OFFSET + 1);
  const b2 = byteAt(bytes, WEBP_PAYLOAD_OFFSET + 2);
  const b3 = byteAt(bytes, WEBP_PAYLOAD_OFFSET + 3);
  const b4 = byteAt(bytes, WEBP_PAYLOAD_OFFSET + 4);
  return {
    width: 1 + (((b2 & VP8L_WIDTH_MASK) << BITS_PER_BYTE) | b1),
    height:
      1 +
      (((b4 & VP8L_HEIGHT_HIGH_MASK) << VP8L_HEIGHT_HIGH_SHIFT) |
        (b3 << VP8L_HEIGHT_LOW_SHIFT) |
        (b2 >> VP8L_WIDTH_HIGH_BITS)),
  };
}

/** The size of the canvas in an extended WebP file (`VP8X` chunk, for example with an alpha channel). */
function extendedSize(bytes: Uint8Array): Dimensions {
  const canvasOffset = WEBP_PAYLOAD_OFFSET + 4;
  return {
    width: 1 + readUint24Le(bytes, canvasOffset),
    height: 1 + readUint24Le(bytes, canvasOffset + 3),
  };
}

/**
 * The size of a WebP image, read from its header (lossy, lossless and extended files).
 *
 * @throws {LandingPicturesError} When the bytes are not a WebP file.
 */
export function webpDimensions(bytes: Uint8Array): Dimensions {
  if (
    bytes.length < RIFF_HEADER_LENGTH ||
    text(bytes, 0, 4) !== "RIFF" ||
    text(bytes, WEBP_FORMAT_OFFSET, 4) !== "WEBP"
  ) {
    throw new LandingPicturesError("The file is not a WebP image.");
  }
  const chunk = text(bytes, WEBP_CHUNK_OFFSET, 4);
  switch (chunk) {
    case "VP8 ":
      return lossySize(bytes);
    case "VP8L":
      return losslessSize(bytes);
    case "VP8X":
      return extendedSize(bytes);
    default:
      throw new LandingPicturesError(`The WebP file starts with the unknown chunk "${chunk}".`);
  }
}

/** The `VP8X` flag that says the file has an alpha channel. */
const VP8X_ALPHA_FLAG = 0x10;

/**
 * Whether a WebP file has an alpha channel: an extended file (`VP8X`) with the alpha flag.
 *
 * @throws {LandingPicturesError} When the bytes are not a WebP file.
 */
export function webpHasAlpha(bytes: Uint8Array): boolean {
  webpDimensions(bytes);
  return (
    text(bytes, WEBP_CHUNK_OFFSET, 4) === "VP8X" &&
    (byteAt(bytes, WEBP_PAYLOAD_OFFSET) & VP8X_ALPHA_FLAG) !== 0
  );
}
