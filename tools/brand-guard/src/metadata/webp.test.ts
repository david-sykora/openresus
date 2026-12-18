import { describe, expect, it } from "vitest";

import { MetadataFormatError } from "../errors.js";
import { bytesOf, latin1, u32, utf8, webpFile } from "./metadata-fixtures.test-support.js";
import { isWebp, readWebpMetadata } from "./webp.js";

describe("isWebp", () => {
  it("recognises a RIFF container of type WEBP only", () => {
    expect(isWebp(webpFile([]))).toBe(true);
    expect(isWebp(bytesOf(latin1("RIFF"), u32(4, true), latin1("WAVE")))).toBe(false);
    expect(isWebp(latin1("RIFF"))).toBe(false);
  });
});

describe("readWebpMetadata", () => {
  it("reads the XMP packet and the runs of the EXIF and ICC chunks, across odd padding", () => {
    const file = webpFile([
      { type: "VP8X", data: new Uint8Array(10) },
      { type: "ICCP", data: bytesOf([0, 0], latin1("Gizmo sRGB"), [0]) },
      { type: "EXIF", data: bytesOf(latin1("II*"), [0], latin1("Gizmo Lens")) },
      { type: "XMP ", data: utf8("<x:xmpmeta>gizmo</x:xmpmeta>") },
      { type: "VP8 ", data: latin1("Gizmo") },
    ]);
    expect(readWebpMetadata(file)).toEqual([
      "ICCP: Gizmo sRGB",
      "EXIF: Gizmo Lens",
      "XMP: <x:xmpmeta>gizmo</x:xmpmeta>",
    ]);
  });

  it("fails when the RIFF size or a chunk size runs past the end", () => {
    const file = webpFile([{ type: "XMP ", data: utf8("gizmo") }]);
    expect(() => readWebpMetadata(file.subarray(0, file.length - 2))).toThrow(MetadataFormatError);
    const chunkTooLong = bytesOf(
      latin1("RIFF"),
      u32(16, true),
      latin1("WEBP"),
      latin1("XMP "),
      u32(99, true),
    );
    expect(() => readWebpMetadata(chunkTooLong)).toThrow(MetadataFormatError);
  });
});
