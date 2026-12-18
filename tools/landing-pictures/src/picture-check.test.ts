import { describe, expect, it } from "vitest";

import { webpFile } from "./image-fixtures.test-support.js";
import { LandingPicturesError } from "./landing-pictures-error.js";
import { checkPicture, describeBytes } from "./picture-check.js";
import { devicePictures, viewPictures } from "./picture-set.js";

import type { DevicePictureSpec, ViewPictureSpec } from "./picture-set.js";

function viewSpec(width: number): ViewPictureSpec {
  const spec = viewPictures("panel-patient").find((candidate) => candidate.width === width);
  if (spec === undefined) {
    throw new Error("no such width");
  }
  return spec;
}

function deviceSpec(width: number): DevicePictureSpec {
  const spec = devicePictures("l15").find((candidate) => candidate.width === width);
  if (spec === undefined) {
    throw new Error("no such width");
  }
  return spec;
}

describe("checkPicture", () => {
  it("accepts a view of 1800 x 1125 pixels and 160 kB and reports its facts", () => {
    expect(
      checkPicture(viewSpec(1800), webpFile("lossy", { width: 1800, height: 1125 }, 160_000)),
    ).toEqual({
      fileName: "panel-patient-light-en-1800.webp",
      bytes: 160_000,
      width: 1800,
      height: 1125,
      alpha: false,
    });
  });

  it.each([
    [640, 400, 35_000],
    [1280, 800, 90_000],
    [1800, 1125, 160_000],
  ])(
    "a view of %i px takes exactly %i px of height and %i bytes, one byte more is refused",
    (width, height, limit) => {
      const size = { width, height };
      expect(checkPicture(viewSpec(width), webpFile("lossy", size, limit)).bytes).toBe(limit);
      expect(() => checkPicture(viewSpec(width), webpFile("lossy", size, limit + 1))).toThrow(
        `is ${String(limit + 1)} bytes, the limit is ${String(limit)}`,
      );
    },
  );

  it("refuses a view of the wrong width or height, by one pixel", () => {
    expect(() =>
      checkPicture(viewSpec(640), webpFile("lossy", { width: 641, height: 400 })),
    ).toThrow(/641 px wide, it must be 640/u);
    expect(() =>
      checkPicture(viewSpec(640), webpFile("lossy", { width: 640, height: 401 })),
    ).toThrow(/401 px high, it must be 400/u);
    expect(() =>
      checkPicture(viewSpec(640), webpFile("lossy", { width: 640, height: 399 })),
    ).toThrow(LandingPicturesError);
  });

  it.each([
    [640, 60_000],
    [1280, 120_000],
  ])(
    "a device front of %i px takes any height and %i bytes, one byte more is refused",
    (width, limit) => {
      const size = { width, height: 777 };
      expect(checkPicture(deviceSpec(width), webpFile("extended", size, limit, true)).height).toBe(
        777,
      );
      expect(() =>
        checkPicture(deviceSpec(width), webpFile("extended", size, limit + 1, true)),
      ).toThrow(LandingPicturesError);
      expect(() =>
        checkPicture(deviceSpec(width), webpFile("extended", { width: width - 1, height: 5 })),
      ).toThrow(/it must be/u);
    },
  );

  it("the picture of a screen device has the exact 16 to 9 height of its width, one pixel more or less is refused", () => {
    const screen = devicePictures("g1").find((candidate) => candidate.width === 640);
    expect(screen?.height).toBe(360);
    if (screen === undefined) {
      throw new Error("no such width");
    }
    expect(checkPicture(screen, webpFile("lossy", { width: 640, height: 360 })).height).toBe(360);
    expect(() => checkPicture(screen, webpFile("lossy", { width: 640, height: 361 }))).toThrow(
      /361 px high, it must be 360/u,
    );
    expect(() => checkPicture(screen, webpFile("lossy", { width: 640, height: 359 }))).toThrow(
      LandingPicturesError,
    );
  });

  it("tells whether a file has an alpha channel", () => {
    expect(
      describeBytes("a.webp", webpFile("extended", { width: 8, height: 8 }, 64, true)).alpha,
    ).toBe(true);
    expect(
      describeBytes("a.webp", webpFile("extended", { width: 8, height: 8 }, 64, false)).alpha,
    ).toBe(false);
    expect(describeBytes("a.webp", webpFile("lossy", { width: 8, height: 8 })).alpha).toBe(false);
  });

  it("refuses bytes that are not WebP", () => {
    expect(() => checkPicture(viewSpec(640), new Uint8Array(100))).toThrow(LandingPicturesError);
  });
});
