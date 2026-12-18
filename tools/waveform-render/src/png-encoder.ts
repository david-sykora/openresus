import { crc32, deflateSync } from "node:zlib";

/** An 8-bit grayscale image, row by row from the top. */
export interface GrayImage {
  readonly width: number;
  readonly height: number;
  /** `width * height` values, 0 black to 255 white. */
  readonly pixels: Uint8Array;
}

const PNG_SIGNATURE: readonly number[] = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Colour type 0 (grayscale) of the PNG header. */
const COLOUR_TYPE_GRAYSCALE = 0;

/** Bits per sample of the PNG header. */
const BIT_DEPTH = 8;

/** Row filter 0 (none): the compressor finds the repeats of the grid on its own. */
const FILTER_NONE = 0;

/** Largest compression level of zlib. */
const MAX_COMPRESSION_LEVEL = 9;

function uint32(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);
  return bytes;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = new TextEncoder().encode(type);
  const body = new Uint8Array(typeBytes.length + data.length);
  body.set(typeBytes, 0);
  body.set(data, typeBytes.length);
  return Uint8Array.from([...uint32(data.length), ...body, ...uint32(crc32(body))]);
}

function header(image: GrayImage): Uint8Array {
  return Uint8Array.from([
    ...uint32(image.width),
    ...uint32(image.height),
    BIT_DEPTH,
    COLOUR_TYPE_GRAYSCALE,
    0, // compression method: deflate
    0, // filter method: adaptive
    0, // interlace: none
  ]);
}

function scanlines(image: GrayImage): Uint8Array {
  const raw = new Uint8Array(image.height * (image.width + 1));
  for (let row = 0; row < image.height; row += 1) {
    const target = row * (image.width + 1);
    raw.fill(FILTER_NONE, target, target + 1);
    raw.set(image.pixels.subarray(row * image.width, (row + 1) * image.width), target + 1);
  }
  return raw;
}

/**
 * Encodes a grayscale image as a PNG file: only the header, the image data and
 * the end chunk (no text, time or colour space chunks, so no metadata).
 *
 * @param image - The image.
 * @returns The bytes of the PNG file.
 */
export function encodePng(image: GrayImage): Uint8Array {
  const compressed = deflateSync(scanlines(image), { level: MAX_COMPRESSION_LEVEL });
  return Uint8Array.from([
    ...PNG_SIGNATURE,
    ...chunk("IHDR", header(image)),
    ...chunk("IDAT", compressed),
    ...chunk("IEND", new Uint8Array(0)),
  ]);
}
