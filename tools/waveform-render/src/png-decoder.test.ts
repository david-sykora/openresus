import { crc32, deflateSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import { decodePng, imageFingerprint } from "./png-decoder.js";
import { encodePng } from "./png-encoder.js";

import type { GrayImage } from "./png-encoder.js";

const IMAGE: GrayImage = {
  width: 5,
  height: 3,
  pixels: Uint8Array.from([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 255]),
};

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function uint32(value: number): number[] {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);
  return Array.from(bytes);
}

function chunk(type: string, data: readonly number[]): number[] {
  const body = Uint8Array.from([...new TextEncoder().encode(type), ...data]);
  return [...uint32(data.length), ...body, ...uint32(crc32(body))];
}

/** The header fields after the size: bit depth, colour type, compression, filter, interlace. */
interface HeaderFields {
  readonly width: number;
  readonly height: number;
  readonly fields: readonly number[];
}

function header({ width, height, fields }: HeaderFields): number[] {
  return chunk("IHDR", [...uint32(width), ...uint32(height), ...fields]);
}

/** A PNG file of the given scanlines (each with its filter byte), compressed at `level`. */
function pngOf(size: HeaderFields, scanlines: readonly number[], level = 6): Uint8Array {
  return Uint8Array.from([
    ...SIGNATURE,
    ...header(size),
    ...chunk("IDAT", Array.from(deflateSync(Uint8Array.from(scanlines), { level }))),
    ...chunk("IEND", []),
  ]);
}

const GRAY_2X2: HeaderFields = { width: 2, height: 2, fields: [8, 0, 0, 0, 0] };

describe("png decoder", () => {
  it("gives back the pixels of an encoded image", () => {
    const decoded = decodePng(encodePng(IMAGE));

    expect(decoded.width).toBe(5);
    expect(decoded.height).toBe(3);
    expect(Array.from(decoded.pixels)).toEqual(Array.from(IMAGE.pixels));
  });

  it("gives the same pixels whatever the compression, so files of another zlib build compare equal", () => {
    const scanlines = [0, 1, 2, 0, 3, 4];
    const fast = pngOf(GRAY_2X2, scanlines, 1);
    const best = pngOf(GRAY_2X2, scanlines, 9);
    const stored = pngOf(GRAY_2X2, scanlines, 0);

    expect(Array.from(fast)).not.toEqual(Array.from(stored));
    expect(imageFingerprint(decodePng(fast))).toBe(imageFingerprint(decodePng(best)));
    expect(imageFingerprint(decodePng(stored))).toBe(imageFingerprint(decodePng(best)));
    expect(Array.from(decodePng(best).pixels)).toEqual([1, 2, 3, 4]);
  });

  it("joins image data split over several chunks and skips other chunks", () => {
    const compressed = Array.from(deflateSync(Uint8Array.from([0, 1, 2, 0, 3, 4])));
    const bytes = Uint8Array.from([
      ...SIGNATURE,
      ...header(GRAY_2X2),
      ...chunk("tEXt", Array.from(new TextEncoder().encode("note"))),
      ...chunk("IDAT", compressed.slice(0, 3)),
      ...chunk("IDAT", compressed.slice(3)),
      ...chunk("IEND", []),
    ]);

    expect(Array.from(decodePng(bytes).pixels)).toEqual([1, 2, 3, 4]);
  });

  it.each([
    ["no signature", Uint8Array.from([1, 2, 3]), "the signature is missing"],
    ["a cut length", Uint8Array.from([...SIGNATURE, 0, 0]), "a chunk is cut off"],
    [
      "a cut chunk",
      Uint8Array.from([...SIGNATURE, ...header(GRAY_2X2)].slice(0, 20)),
      "a chunk is cut off",
    ],
    [
      "a wrong checksum",
      Uint8Array.from([...SIGNATURE, ...header(GRAY_2X2).slice(0, -1), 0]),
      "a chunk checksum does not match",
    ],
    [
      "no header first",
      Uint8Array.from([...SIGNATURE, ...chunk("IEND", [])]),
      "the header chunk does not come first",
    ],
    [
      "a colour image",
      pngOf({ width: 2, height: 2, fields: [8, 2, 0, 0, 0] }, [0, 1, 2, 0, 3, 4]),
      "only 8-bit grayscale without interlacing",
    ],
    [
      "an interlaced image",
      pngOf({ width: 2, height: 2, fields: [8, 0, 0, 0, 1] }, [0, 1, 2, 0, 3, 4]),
      "only 8-bit grayscale without interlacing",
    ],
    [
      "no end chunk",
      Uint8Array.from([...SIGNATURE, ...header(GRAY_2X2)]),
      "the end chunk is missing",
    ],
    [
      "too little image data",
      pngOf(GRAY_2X2, [0, 1, 2]),
      "the image data does not fit the size of the header",
    ],
    ["a row filter", pngOf(GRAY_2X2, [0, 1, 2, 1, 3, 4]), "row 1 uses a filter other than none"],
  ])("refuses a file with %s", (_name, bytes, message) => {
    expect(() => decodePng(bytes)).toThrow(message);
  });
});

describe("image fingerprint", () => {
  it("is the size and the SHA-256 of the pixels", () => {
    expect(imageFingerprint({ width: 1, height: 1, pixels: Uint8Array.from([0]) })).toBe(
      "1x1 sha256:6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d",
    );
  });

  it("differs for one other pixel and for another size of the same pixels", () => {
    const base = imageFingerprint(IMAGE);
    const pixels = Uint8Array.from(IMAGE.pixels);
    pixels.set([11], 1);

    expect(imageFingerprint({ ...IMAGE, pixels })).not.toBe(base);
    expect(imageFingerprint({ ...IMAGE, width: 3, height: 5 })).not.toBe(base);
  });
});
