import { describe, expect, it } from "vitest";

import { pngHeader, webpFile } from "./image-fixtures.test-support.js";
import { pngDimensions, webpDimensions } from "./image-header.js";
import { LandingPicturesError } from "./landing-pictures-error.js";

describe("pngDimensions", () => {
  it("reads the size of a screenshot at twice the density from the PNG header", () => {
    expect(pngDimensions(pngHeader({ width: 3840, height: 2160 }))).toEqual({
      width: 3840,
      height: 2160,
    });
  });

  it("refuses bytes that are not a PNG file", () => {
    expect(() => pngDimensions(new Uint8Array(40))).toThrow(LandingPicturesError);
  });

  it("refuses a file that ends inside the header", () => {
    expect(() => pngDimensions(pngHeader({ width: 5, height: 5 }).subarray(0, 20))).toThrow(
      LandingPicturesError,
    );
  });

  it("refuses a header with a zero side", () => {
    expect(() => pngDimensions(pngHeader({ width: 0, height: 5 }))).toThrow(LandingPicturesError);
  });
});

describe("webpDimensions", () => {
  it.each(["lossy", "lossless", "extended"] as const)(
    "reads the size of a %s WebP file from its header",
    (kind) => {
      expect(webpDimensions(webpFile(kind, { width: 1800, height: 1125 }))).toEqual({
        width: 1800,
        height: 1125,
      });
    },
  );

  it.each(["lossy", "lossless", "extended"] as const)(
    "reads the smallest and the largest size of a %s WebP file",
    (kind) => {
      expect(webpDimensions(webpFile(kind, { width: 1, height: 1 }))).toEqual({
        width: 1,
        height: 1,
      });
      expect(webpDimensions(webpFile(kind, { width: 16_383, height: 16_000 }))).toEqual({
        width: 16_383,
        height: 16_000,
      });
    },
  );

  it("refuses bytes that are not a WebP file", () => {
    expect(() => webpDimensions(pngHeader({ width: 5, height: 5 }))).toThrow(LandingPicturesError);
  });

  it("refuses a RIFF file with an unknown first chunk", () => {
    const bytes = webpFile("lossy", { width: 4, height: 4 });
    bytes.set(
      Array.from("ABCD", (character) => character.charCodeAt(0)),
      12,
    );
    expect(() => webpDimensions(bytes)).toThrow(/unknown chunk "ABCD"/u);
  });

  it("refuses a lossy file without the frame start code", () => {
    const bytes = webpFile("lossy", { width: 4, height: 4 });
    bytes[23] = 0;
    expect(() => webpDimensions(bytes)).toThrow(LandingPicturesError);
  });

  it("refuses a lossless file without its signature", () => {
    const bytes = webpFile("lossless", { width: 4, height: 4 });
    bytes[20] = 0;
    expect(() => webpDimensions(bytes)).toThrow(LandingPicturesError);
  });
});
