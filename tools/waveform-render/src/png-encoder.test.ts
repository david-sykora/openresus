import { crc32, inflateSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import { encodePng } from "./png-encoder.js";

import type { GrayImage } from "./png-encoder.js";

interface Chunk {
  readonly type: string;
  readonly data: Uint8Array;
  readonly crc: number;
}

function readChunks(bytes: Uint8Array): readonly Chunk[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks: Chunk[] = [];
  let offset = 8;
  while (offset < bytes.length) {
    const length = view.getUint32(offset);
    const type = new TextDecoder().decode(bytes.subarray(offset + 4, offset + 8));
    chunks.push({
      type,
      data: bytes.subarray(offset + 8, offset + 8 + length),
      crc: view.getUint32(offset + 8 + length),
    });
    offset += 12 + length;
  }
  return chunks;
}

const IMAGE: GrayImage = {
  width: 5,
  height: 3,
  pixels: Uint8Array.from([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 255]),
};

describe("png encoder", () => {
  it("starts with the PNG signature", () => {
    expect(Array.from(encodePng(IMAGE).subarray(0, 8))).toEqual([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
  });

  it("writes only the header, the image data and the end chunk", () => {
    expect(readChunks(encodePng(IMAGE)).map((chunk) => chunk.type)).toEqual([
      "IHDR",
      "IDAT",
      "IEND",
    ]);
  });

  it("describes an 8-bit grayscale image of the given size", () => {
    const header = readChunks(encodePng(IMAGE)).at(0)?.data ?? new Uint8Array(0);
    const view = new DataView(header.buffer, header.byteOffset, header.byteLength);

    expect(view.getUint32(0)).toBe(5);
    expect(view.getUint32(4)).toBe(3);
    expect(Array.from(header.subarray(8))).toEqual([8, 0, 0, 0, 0]);
  });

  it("gives every chunk a valid checksum", () => {
    for (const chunk of readChunks(encodePng(IMAGE))) {
      const body = Uint8Array.from([...new TextEncoder().encode(chunk.type), ...chunk.data]);

      expect(chunk.crc).toBe(crc32(body));
    }
  });

  it("stores the pixels row by row after a filter byte of 0", () => {
    const data = readChunks(encodePng(IMAGE)).at(1)?.data ?? new Uint8Array(0);
    const raw = inflateSync(data);

    expect(raw).toHaveLength(3 * (5 + 1));
    expect(Array.from(raw.subarray(0, 6))).toEqual([0, 0, 10, 20, 30, 40]);
    expect(Array.from(raw.subarray(12, 18))).toEqual([0, 100, 110, 120, 130, 255]);
  });

  it("compresses a flat image to almost nothing", () => {
    const flat: GrayImage = { width: 400, height: 400, pixels: new Uint8Array(160_000).fill(255) };

    expect(encodePng(flat).length).toBeLessThan(1000);
  });
});
