import { describe, expect, it } from "vitest";

import { FRAMED_PICTURE_SIZES, deviceSizes } from "./picture-sizes.js";

/** The side margin of the centred column below `--split`, as the frame of the page draws it. */
const MARGIN = "clamp(16px, calc(100vw * 4 / 15 - 80px), 24px)";

describe("the sizes of the pictures", () => {
  it("LL-29 a view picture has the width of the picture column at both layouts, less the 1 px edge of its frame: two entries, the wide one from 1100 px", () => {
    expect(FRAMED_PICTURE_SIZES).toBe(
      `(min-width: 1100px) calc(calc((min(100vw, 1392px) - 256px) / 2) - 2px), calc(min(calc(100vw - 2 * ${MARGIN}), 440px) - 2px)`,
    );
  });

  it("LL-29 a device picture is as wide as the column or as the height of its box allows: 400 px high from 1100 px, 300 px below", () => {
    expect(deviceSizes(1.5)).toBe(
      `(min-width: 1100px) min(calc((min(100vw, 1392px) - 256px) / 2), 600px), min(min(calc(100vw - 2 * ${MARGIN}), 440px), 450px)`,
    );
  });

  it("LL-29 a wider device is allowed more width by the same height", () => {
    expect(deviceSizes(2)).toContain("800px");
    expect(deviceSizes(2)).toContain("600px");
  });

  it("LL-29 the phone column is at most the 440 px of the first screen and the wide frame at most 1392 px with 96 px of padding and a 64 px gap", () => {
    expect(FRAMED_PICTURE_SIZES).toContain("440px");
    expect(FRAMED_PICTURE_SIZES).toContain("1392px");
    // 2 x 96 px of padding and the 64 px gap of the two columns.
    expect(FRAMED_PICTURE_SIZES).toContain("- 256px) / 2");
  });
});
