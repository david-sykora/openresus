import { describe, expect, it } from "vitest";

import { computeBackingSize } from "./backing-size.js";
import { SweepError } from "./sweep-error.js";

import type { StageSize } from "../stage/stage-transform.js";
import type { BackingFactors } from "./backing-size.js";

const LOGICAL = { width: 400, height: 100 } as const;
const ONE: BackingFactors = { stageScale: 1, subStageScale: 1, devicePixelRatio: 1 };

function codeOf(logical: StageSize, factors: BackingFactors): string | undefined {
  try {
    computeBackingSize(logical, factors);
  } catch (error: unknown) {
    // The test only needs the error code; anything that is not a SweepError is a failure.
    return error instanceof SweepError ? error.code : "NOT_A_SWEEP_ERROR";
  }
  return undefined;
}

describe("canvas backing size", () => {
  it("is the logical size when all factors are 1", () => {
    expect(computeBackingSize(LOGICAL, ONE)).toEqual({
      width: 400,
      height: 100,
      scaleX: 1,
      scaleY: 1,
    });
  });

  it("multiplies the logical size by stage scale, sub-stage scale and device pixel ratio", () => {
    const size = computeBackingSize(LOGICAL, {
      stageScale: 0.5,
      subStageScale: 1.5,
      devicePixelRatio: 2,
    });
    expect(size).toEqual({ width: 600, height: 150, scaleX: 1.5, scaleY: 1.5 });
  });

  it("L15-SCR-061 sizes the backing store by physical pixels, not by the window: stage scale 0.5 on a 2x display keeps the logical size", () => {
    // Stage scale 0.5 x device pixel ratio 2 is one backing px per stage px.
    const size = computeBackingSize(LOGICAL, {
      stageScale: 0.5,
      subStageScale: 1,
      devicePixelRatio: 2,
    });
    expect(size.width).toBe(400);
  });

  it("changes when any single factor changes", () => {
    const base = computeBackingSize(LOGICAL, ONE);
    expect(computeBackingSize(LOGICAL, { ...ONE, stageScale: 2 }).width).not.toBe(base.width);
    expect(computeBackingSize(LOGICAL, { ...ONE, subStageScale: 2 }).width).not.toBe(base.width);
    expect(computeBackingSize(LOGICAL, { ...ONE, devicePixelRatio: 2 }).width).not.toBe(base.width);
  });

  it("rounds to whole pixels and reports the exact scale of the rounded size", () => {
    const size = computeBackingSize({ width: 200, height: 60 }, { ...ONE, stageScale: 1.2345 });
    expect(size.width).toBe(247);
    expect(size.height).toBe(74);
    expect(size.scaleX).toBe(247 / 200);
    expect(size.scaleY).toBe(74 / 60);
  });

  it("rounds half up at the boundary and keeps at least one pixel", () => {
    expect(computeBackingSize({ width: 10, height: 10 }, { ...ONE, stageScale: 0.15 }).width).toBe(
      2,
    );
    expect(computeBackingSize({ width: 10, height: 10 }, { ...ONE, stageScale: 0.149 }).width).toBe(
      1,
    );
    expect(computeBackingSize({ width: 10, height: 10 }, { ...ONE, stageScale: 0.001 }).width).toBe(
      1,
    );
  });

  it("rejects a size or a factor that is not positive and finite", () => {
    expect(codeOf({ width: 0, height: 100 }, ONE)).toBe("INVALID_SCALE");
    expect(codeOf({ width: 400, height: Number.NaN }, ONE)).toBe("INVALID_SCALE");
    expect(codeOf(LOGICAL, { ...ONE, stageScale: 0 })).toBe("INVALID_SCALE");
    expect(codeOf(LOGICAL, { ...ONE, subStageScale: -1 })).toBe("INVALID_SCALE");
    expect(codeOf(LOGICAL, { ...ONE, devicePixelRatio: Infinity })).toBe("INVALID_SCALE");
    expect(codeOf(LOGICAL, ONE)).toBe(undefined);
  });
});
