import { describe, expect, it } from "vitest";

import { fullBounds, opaqueBounds } from "./crop-bounds.js";
import { LandingPicturesError } from "./landing-pictures-error.js";

import type { AlphaMask, PixelBounds } from "./crop-bounds.js";

/** A mask of `width` x `height` pixels, transparent except for the rectangle `drawn`. */
function maskWith(width: number, height: number, drawn: PixelBounds, alpha = 255): AlphaMask {
  const values = new Uint8Array(width * height);
  for (let y = drawn.top; y < drawn.top + drawn.height; y += 1) {
    for (let x = drawn.left; x < drawn.left + drawn.width; x += 1) {
      values[y * width + x] = alpha;
    }
  }
  return { width, height, alpha: values };
}

describe("opaqueBounds", () => {
  it("a drawn rectangle inside a transparent margin gives exactly that rectangle", () => {
    const mask = maskWith(20, 10, { left: 3, top: 2, width: 9, height: 5 });
    expect(opaqueBounds(mask)).toEqual({ left: 3, top: 2, width: 9, height: 5 });
  });

  it("a picture that fills the image is not cut", () => {
    const mask = maskWith(8, 6, { left: 0, top: 0, width: 8, height: 6 });
    expect(opaqueBounds(mask)).toEqual({ left: 0, top: 0, width: 8, height: 6 });
  });

  it("a single drawn pixel in the last row and column gives a 1 x 1 rectangle there", () => {
    const mask = maskWith(5, 4, { left: 4, top: 3, width: 1, height: 1 });
    expect(opaqueBounds(mask)).toEqual({ left: 4, top: 3, width: 1, height: 1 });
  });

  it("a one pixel wide image is handled", () => {
    const mask = maskWith(1, 4, { left: 0, top: 1, width: 1, height: 2 });
    expect(opaqueBounds(mask)).toEqual({ left: 0, top: 1, width: 1, height: 2 });
  });

  it("the bounds cover separate drawn areas, such as a device and its shadow", () => {
    const values = new Uint8Array(10 * 10);
    values[1 * 10 + 2] = 255;
    values[8 * 10 + 7] = 255;
    expect(opaqueBounds({ width: 10, height: 10, alpha: values })).toEqual({
      left: 2,
      top: 1,
      width: 6,
      height: 8,
    });
  });

  it("a fully transparent image has no bounds", () => {
    expect(opaqueBounds(maskWith(4, 4, { left: 0, top: 0, width: 0, height: 0 }))).toBeUndefined();
  });

  it("pixels below the threshold count as transparent, at the threshold as drawn", () => {
    const faint = maskWith(6, 6, { left: 1, top: 1, width: 2, height: 2 }, 7);
    expect(opaqueBounds(faint, 8)).toBeUndefined();
    expect(opaqueBounds(faint, 7)).toEqual({ left: 1, top: 1, width: 2, height: 2 });
    expect(opaqueBounds(faint)).toEqual({ left: 1, top: 1, width: 2, height: 2 });
  });

  it("a mask whose length is not width times height is refused", () => {
    expect(() => opaqueBounds({ width: 3, height: 3, alpha: new Uint8Array(8) })).toThrow(
      LandingPicturesError,
    );
  });

  it("a mask without pixels is refused", () => {
    expect(() => opaqueBounds({ width: 0, height: 0, alpha: new Uint8Array(0) })).toThrow(
      LandingPicturesError,
    );
  });
});

describe("fullBounds", () => {
  it("covers the whole image from its top left corner", () => {
    expect(fullBounds(1440, 900)).toEqual({ left: 0, top: 0, width: 1440, height: 900 });
  });
});
