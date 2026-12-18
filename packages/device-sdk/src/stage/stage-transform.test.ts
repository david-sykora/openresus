import { describe, expect, it } from "vitest";

import { StageError } from "./stage-error.js";
import {
  STAGE_HEIGHT,
  STAGE_WIDTH,
  chooseStageOrientation,
  computeReservedStageTransform,
  computeStageTransform,
  fixedStageSize,
  normaliseStageReserve,
  roundStageOffset,
} from "./stage-transform.js";

import type { StageErrorCode } from "./stage-error.js";

function codeOf(action: () => unknown): StageErrorCode | "not a StageError" | undefined {
  try {
    action();
  } catch (error: unknown) {
    // The test inspects the thrown error; anything but a StageError is reported as such.
    return error instanceof StageError ? error.code : "not a StageError";
  }
  return undefined;
}

describe("fixedStageSize", () => {
  it("is 1920 by 1080 stage pixels", () => {
    expect(STAGE_WIDTH).toBe(1920);
    expect(STAGE_HEIGHT).toBe(1080);
    expect(fixedStageSize).toEqual({ width: 1920, height: 1080 });
  });
});

describe("computeStageTransform", () => {
  it("uses scale 1 and no offset for a viewport that equals the stage", () => {
    expect(computeStageTransform({ width: 1920, height: 1080 })).toEqual({
      scale: 1,
      offsetX: 0,
      offsetY: 0,
    });
  });

  it("letterboxes vertically when the viewport is taller than 16:9", () => {
    // 960x960: width limits, scale 0.5, stage is 540 px high, 210 px bars above and below.
    expect(computeStageTransform({ width: 960, height: 960 })).toEqual({
      scale: 0.5,
      offsetX: 0,
      offsetY: 210,
    });
  });

  it("letterboxes horizontally when the viewport is wider than 16:9", () => {
    // 2560x1080: height limits, scale 1, stage is 1920 px wide, 320 px bars left and right.
    expect(computeStageTransform({ width: 2560, height: 1080 })).toEqual({
      scale: 1,
      offsetX: 320,
      offsetY: 0,
    });
  });

  it("scales up on a large viewport", () => {
    expect(computeStageTransform({ width: 3840, height: 2160 })).toEqual({
      scale: 2,
      offsetX: 0,
      offsetY: 0,
    });
  });

  it("takes the smaller of the two ratios as the scale", () => {
    const transform = computeStageTransform({ width: 1000, height: 1000 });
    expect(transform.scale).toBeCloseTo(1000 / 1920, 12);
    expect(transform.offsetX).toBeCloseTo(0, 9);
    expect(transform.offsetY).toBeCloseTo((1000 - 1080 * (1000 / 1920)) / 2, 9);
  });

  it("accepts another stage size", () => {
    expect(computeStageTransform({ width: 800, height: 400 }, { width: 400, height: 400 })).toEqual(
      { scale: 1, offsetX: 200, offsetY: 0 },
    );
  });

  it("gives scale 0 for an empty viewport", () => {
    expect(computeStageTransform({ width: 0, height: 0 })).toEqual({
      scale: 0,
      offsetX: 0,
      offsetY: 0,
    });
  });

  it("rejects a negative or non-finite viewport", () => {
    expect(codeOf(() => computeStageTransform({ width: -1, height: 100 }))).toBe(
      "INVALID_VIEWPORT",
    );
    expect(codeOf(() => computeStageTransform({ width: 100, height: -0.5 }))).toBe(
      "INVALID_VIEWPORT",
    );
    expect(codeOf(() => computeStageTransform({ width: Number.NaN, height: 100 }))).toBe(
      "INVALID_VIEWPORT",
    );
    expect(codeOf(() => computeStageTransform({ width: 100, height: Infinity }))).toBe(
      "INVALID_VIEWPORT",
    );
  });

  it("rejects a stage without positive finite size", () => {
    expect(
      codeOf(() => computeStageTransform({ width: 100, height: 100 }, { width: 0, height: 1 })),
    ).toBe("INVALID_STAGE_SIZE");
    expect(
      codeOf(() => computeStageTransform({ width: 100, height: 100 }, { width: 1, height: -1 })),
    ).toBe("INVALID_STAGE_SIZE");
    expect(
      codeOf(() =>
        computeStageTransform({ width: 100, height: 100 }, { width: Infinity, height: 1 }),
      ),
    ).toBe("INVALID_STAGE_SIZE");
  });
});

describe("roundStageOffset", () => {
  it("puts the offsets of the four art rectangles at 1920 px on whole px", () => {
    const offsetOf = (width: number): number =>
      computeStageTransform({ width: 1920, height: 1080 }, { width, height: 1080 }).offsetX;
    expect(roundStageOffset(offsetOf(1744.17))).toBe(88);
    expect(roundStageOffset(offsetOf(1521.35))).toBe(199);
    expect(roundStageOffset(offsetOf(1153.85))).toBe(383);
    expect(roundStageOffset(offsetOf(1301.2))).toBe(309);
  });

  it("keeps whole offsets and rounds the rest, halves up, never to a negative zero", () => {
    expect(roundStageOffset(0)).toBe(0);
    expect(Object.is(roundStageOffset(-1e-14), 0)).toBe(true);
    expect(roundStageOffset(210)).toBe(210);
    expect(roundStageOffset(12.5)).toBe(13);
    expect(roundStageOffset(12.49)).toBe(12);
    expect(roundStageOffset(0.3)).toBe(0);
  });
});

describe("chooseStageOrientation", () => {
  it("G1-STG-003 is landscape for 1280 x 720", () => {
    expect(chooseStageOrientation({ width: 1280, height: 720 })).toBe("landscape");
  });

  it("G1-STG-003 is portrait for 390 x 844", () => {
    expect(chooseStageOrientation({ width: 390, height: 844 })).toBe("portrait");
  });

  it("G1-STG-003 is landscape for the square 800 x 800", () => {
    expect(chooseStageOrientation({ width: 800, height: 800 })).toBe("landscape");
  });

  it("G1-STG-003 is landscape for 0 x 0", () => {
    expect(chooseStageOrientation({ width: 0, height: 0 })).toBe("landscape");
  });

  it("changes at the square by one pixel: 800 x 801 is portrait, 801 x 800 is landscape", () => {
    expect(chooseStageOrientation({ width: 800, height: 801 })).toBe("portrait");
    expect(chooseStageOrientation({ width: 801, height: 800 })).toBe("landscape");
  });

  it("is portrait for a host with a width of 0 and a height", () => {
    expect(chooseStageOrientation({ width: 0, height: 1 })).toBe("portrait");
  });
});

describe("computeReservedStageTransform", () => {
  const PORTRAIT = { width: 390, height: 844 };

  it("DM-20 fits 390 x 844 into 390 x 776 above a 68 px bar: scale 776 / 844, centred on whole px", () => {
    const transform = computeReservedStageTransform({ width: 390, height: 844 }, PORTRAIT, 68);
    expect(transform.scale).toBe(776 / 844);
    // (390 - 390 * 776 / 844) / 2 = 15.7 px, rounded; the stage touches the top of the area.
    expect(transform.offsetX).toBe(16);
    expect(transform.offsetY).toBe(0);
  });

  it("DM-24 gives scale 1 and no offset at 390 x 912, where the bar leaves exactly the stage", () => {
    expect(computeReservedStageTransform({ width: 390, height: 912 }, PORTRAIT, 68)).toEqual({
      scale: 1,
      offsetX: 0,
      offsetY: 0,
    });
  });

  it("DM-20 centres the stage in the area above the bar when the width limits the scale", () => {
    // The area is 1000 x 932: 1000 / 390 is 2.56 and 932 / 844 is 1.104, so the height limits.
    const wide = computeReservedStageTransform({ width: 1000, height: 1000 }, PORTRAIT, 68);
    expect(wide.scale).toBe(932 / 844);
    const narrow = computeReservedStageTransform({ width: 195, height: 2000 }, PORTRAIT, 68);
    expect(narrow.scale).toBe(0.5);
    // The 422 px high stage sits in the middle of the 1932 px area: (1932 - 422) / 2 = 755.
    expect(narrow.offsetY).toBe(755);
    expect(narrow.offsetX).toBe(0);
  });

  it("DM-20 gives the scale of an area of height 0 for a host that is lower than the bar", () => {
    const transform = computeReservedStageTransform({ width: 390, height: 50 }, PORTRAIT, 68);
    expect(transform).toEqual({ scale: 0, offsetX: 195, offsetY: 0 });
    expect(computeReservedStageTransform({ width: 0, height: 0 }, PORTRAIT, 68).scale).toBe(0);
  });

  it.each([
    ["negative", -20],
    ["not a number", Number.NaN],
    ["infinite", Number.POSITIVE_INFINITY],
    ["zero", 0],
  ] as const)("DM-20 treats a %s reserve as 0", (_name, reserve) => {
    const transform = computeReservedStageTransform({ width: 390, height: 844 }, PORTRAIT, reserve);
    expect(transform).toEqual({ scale: 1, offsetX: 0, offsetY: 0 });
  });

  it("DM-20 rejects an unusable viewport or stage like computeStageTransform", () => {
    expect(
      codeOf(() => computeReservedStageTransform({ width: -1, height: 10 }, PORTRAIT, 68)),
    ).toBe("INVALID_VIEWPORT");
    expect(
      codeOf(() =>
        computeReservedStageTransform({ width: 10, height: 10 }, { width: 0, height: 5 }, 68),
      ),
    ).toBe("INVALID_STAGE_SIZE");
  });
});

describe("normaliseStageReserve", () => {
  it("DM-20 keeps a finite number of at least 0 and turns everything else into 0", () => {
    expect(normaliseStageReserve(68)).toBe(68);
    expect(normaliseStageReserve(0.5)).toBe(0.5);
    expect(normaliseStageReserve(undefined)).toBe(0);
    expect(normaliseStageReserve(-1)).toBe(0);
    expect(normaliseStageReserve(Number.NaN)).toBe(0);
    expect(normaliseStageReserve(Number.NEGATIVE_INFINITY)).toBe(0);
  });
});
