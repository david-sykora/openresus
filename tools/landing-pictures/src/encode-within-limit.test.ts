import { describe, expect, it } from "vitest";

import { encodeWithinLimit, qualityLadder } from "./encode-within-limit.js";
import { LandingPicturesError } from "./landing-pictures-error.js";

/** An encoder whose file shrinks with the quality: `bytes = quality * 100000`. */
function sizedEncoder(tries: number[]): (quality: number) => Promise<Uint8Array> {
  return (quality) => {
    tries.push(quality);
    return Promise.resolve(new Uint8Array(Math.round(quality * 100_000)));
  };
}

describe("encodeWithinLimit", () => {
  it("the ladder goes from 0.85 down to 0.75 in steps of 0.025", () => {
    expect(qualityLadder()).toEqual([0.85, 0.825, 0.8, 0.775, 0.75]);
  });

  it("a file that fits at 0.85 is taken at 0.85 and nothing else is tried", async () => {
    const tries: number[] = [];
    const result = await encodeWithinLimit(sizedEncoder(tries), 85_000, "a.webp");
    expect(result.quality).toBe(0.85);
    expect(tries).toEqual([0.85]);
  });

  it("goes down until the file fits and takes the highest quality that does", async () => {
    const tries: number[] = [];
    const result = await encodeWithinLimit(sizedEncoder(tries), 78_000, "a.webp");
    expect(result.quality).toBe(0.775);
    expect(tries).toEqual([0.85, 0.825, 0.8, 0.775]);
  });

  it("a file that fits only at 0.75 is taken at 0.75", async () => {
    const result = await encodeWithinLimit(sizedEncoder([]), 75_000, "a.webp");
    expect(result.quality).toBe(0.75);
  });

  it("a file that is too large at 0.75 fails with the size and the limit, the limit is not relaxed", async () => {
    await expect(encodeWithinLimit(sizedEncoder([]), 74_999, "a.webp")).rejects.toThrow(
      /a\.webp is 75000 bytes at the quality 0\.75, the limit is 74999/u,
    );
    await expect(encodeWithinLimit(sizedEncoder([]), 1, "a.webp")).rejects.toThrow(
      LandingPicturesError,
    );
  });
});
