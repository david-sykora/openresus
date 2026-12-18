import { describe, expect, it } from "vitest";

import { scaleToWidth } from "./dimensions.js";
import { LandingPicturesError } from "./landing-pictures-error.js";

describe("scaleToWidth", () => {
  it("keeps the proportions and rounds the height: 1850 x 1096 at 640 is 640 x 379", () => {
    expect(scaleToWidth({ width: 1850, height: 1096 }, 640)).toEqual({ width: 640, height: 379 });
    expect(scaleToWidth({ width: 1850, height: 1096 }, 1280)).toEqual({ width: 1280, height: 758 });
  });

  it("a picture of exactly the width is returned as it is, a narrower one is refused", () => {
    expect(scaleToWidth({ width: 640, height: 447 }, 640)).toEqual({ width: 640, height: 447 });
    expect(() => scaleToWidth({ width: 639, height: 447 }, 640)).toThrow(
      "A picture of 639 px cannot be scaled up to 640 px.",
    );
  });

  it("the height is at least 1 pixel", () => {
    expect(scaleToWidth({ width: 4000, height: 1 }, 640).height).toBe(1);
  });

  it.each([
    [{ width: 0, height: 10 }, 640],
    [{ width: 1000, height: 1.5 }, 640],
    [{ width: 1000, height: 10 }, 0],
  ])("refuses a size that is not a whole number of at least 1 pixel", (size, width) => {
    expect(() => scaleToWidth(size, width)).toThrow(LandingPicturesError);
  });
});
