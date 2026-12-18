import { describe, expect, it } from "vitest";

import { PICKER_BAND_SIZES } from "./picker-picture.js";

describe("the sizes of the band of a picker card (MP-31)", () => {
  it("MP-31 gives the picture 372 px from the split: a card of 432 px, less its 4 px frame and the 56 px of side padding of the band", () => {
    expect(PICKER_BAND_SIZES.startsWith("(min-width: 1100px) 372px, ")).toBe(true);
    expect((880 - 16) / 2 - 4 - 2 * 28).toBe(372);
  });

  it("MP-31 gives the picture on a phone the column of at most 440 px, less the frame and the 40 px of side padding, in the margins of the frame of the page", () => {
    const phone = PICKER_BAND_SIZES.split(", ").slice(1).join(", ");
    expect(phone).toContain("440px");
    expect(phone).toContain("clamp(16px, calc(100vw * 4 / 15 - 80px), 24px)");
    expect(phone.endsWith(" - 44px)")).toBe(true);
  });

  it("MP-31 names no 1800 px file width and no more than the two breakpoints it needs", () => {
    expect(PICKER_BAND_SIZES).not.toContain("1800");
    expect(PICKER_BAND_SIZES.match(/min-width/gu)).toHaveLength(1);
  });
});
