import type { Dimensions } from "./dimensions.js";

const BYTE = 256;

function ascii(text: string): number[] {
  return Array.from(text, (character) => character.charCodeAt(0));
}

function uint32Le(value: number): number[] {
  return [0, 1, 2, 3].map((index) => Math.floor(value / BYTE ** index) % BYTE);
}

/** The first bytes of a PNG file of this size: signature and the `IHDR` chunk (for tests). */
export function pngHeader(size: Dimensions): Uint8Array {
  const big = (value: number): number[] => uint32Le(value).reverse();
  return Uint8Array.from([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...big(13),
    ...ascii("IHDR"),
    ...big(size.width),
    ...big(size.height),
  ]);
}

/** The kinds of WebP file a header can be built for. */
export type WebpKind = "lossy" | "lossless" | "extended";

/** A WebP file of this size and length: a real header followed by zero bytes (for tests). */
export function webpFile(
  kind: WebpKind,
  size: Dimensions,
  totalBytes = 64,
  alpha = false,
): Uint8Array {
  let chunk: number[];
  if (kind === "lossy") {
    chunk = [
      ...ascii("VP8 "),
      ...uint32Le(10),
      0,
      0,
      0,
      0x9d,
      0x01,
      0x2a,
      size.width % BYTE,
      Math.floor(size.width / BYTE),
      size.height % BYTE,
      Math.floor(size.height / BYTE),
    ];
  } else if (kind === "lossless") {
    const packed = size.width - 1 + (size.height - 1) * 2 ** 14;
    chunk = [...ascii("VP8L"), ...uint32Le(5), 0x2f, ...uint32Le(packed).slice(0, 4)];
  } else {
    chunk = [
      ...ascii("VP8X"),
      ...uint32Le(10),
      alpha ? 0x10 : 0,
      0,
      0,
      0,
      ...uint32Le(size.width - 1).slice(0, 3),
      ...uint32Le(size.height - 1).slice(0, 3),
    ];
  }
  const header = [...ascii("RIFF"), ...uint32Le(totalBytes - 8), ...ascii("WEBP"), ...chunk];
  const bytes = new Uint8Array(Math.max(totalBytes, header.length));
  bytes.set(header);
  return bytes;
}
