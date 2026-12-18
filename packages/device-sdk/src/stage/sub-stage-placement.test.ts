import { describe, expect, it } from "vitest";

import { StageError } from "./stage-error.js";
import { computeSubStagePlacement, surfacePointOf } from "./sub-stage-placement.js";

import type { StageErrorCode } from "./stage-error.js";

const SURFACE = { width: 640, height: 480 } as const;

function codeOf(action: () => unknown): StageErrorCode | "not a StageError" | undefined {
  try {
    action();
  } catch (error: unknown) {
    // The test inspects the thrown error; anything but a StageError is reported as such.
    return error instanceof StageError ? error.code : "not a StageError";
  }
  return undefined;
}

describe("computeSubStagePlacement", () => {
  it("fills an area with the same aspect ratio without bars", () => {
    expect(computeSubStagePlacement(SURFACE, { x: 100, y: 50, width: 1280, height: 960 })).toEqual({
      x: 100,
      y: 50,
      scale: 2,
      scaleX: 2,
      scaleY: 2,
    });
  });

  it("centres the surface horizontally when the area is wider", () => {
    // Height limits: scale 1, 640 px wide inside 800 px leaves 80 px each side.
    expect(computeSubStagePlacement(SURFACE, { x: 10, y: 20, width: 800, height: 480 })).toEqual({
      x: 90,
      y: 20,
      scale: 1,
      scaleX: 1,
      scaleY: 1,
    });
  });

  it("centres the surface vertically when the area is taller", () => {
    // Width limits: scale 1, 480 px high inside 600 px leaves 60 px above and below.
    expect(computeSubStagePlacement(SURFACE, { x: 10, y: 20, width: 640, height: 600 })).toEqual({
      x: 10,
      y: 80,
      scale: 1,
      scaleX: 1,
      scaleY: 1,
    });
  });

  it("places the MonitorL15-like display area (slightly wider than 4:3) with bars on both sides", () => {
    const placement = computeSubStagePlacement(SURFACE, {
      x: 0,
      y: 0,
      width: 817.81,
      height: 605.86,
    });
    expect(placement.scale).toBeCloseTo(605.86 / 480, 12);
    expect(placement.x).toBeCloseTo((817.81 - 640 * (605.86 / 480)) / 2, 9);
    expect(placement.y).toBe(0);
  });

  it("scales down into a small area", () => {
    expect(computeSubStagePlacement(SURFACE, { x: 0, y: 0, width: 320, height: 240 }).scale).toBe(
      0.5,
    );
  });

  it("rejects a surface without positive finite size", () => {
    const area = { x: 0, y: 0, width: 10, height: 10 };
    expect(codeOf(() => computeSubStagePlacement({ width: 0, height: 480 }, area))).toBe(
      "INVALID_STAGE_SIZE",
    );
    expect(codeOf(() => computeSubStagePlacement({ width: 640, height: Number.NaN }, area))).toBe(
      "INVALID_STAGE_SIZE",
    );
  });

  it("rejects an area without positive finite size or with a non-finite position", () => {
    expect(
      codeOf(() => computeSubStagePlacement(SURFACE, { x: 0, y: 0, width: 0, height: 10 })),
    ).toBe("INVALID_AREA");
    expect(
      codeOf(() => computeSubStagePlacement(SURFACE, { x: 0, y: 0, width: 10, height: -1 })),
    ).toBe("INVALID_AREA");
    expect(
      codeOf(() => computeSubStagePlacement(SURFACE, { x: Infinity, y: 0, width: 10, height: 10 })),
    ).toBe("INVALID_AREA");
    expect(
      codeOf(() =>
        computeSubStagePlacement(SURFACE, { x: 0, y: Number.NaN, width: 10, height: 10 }),
      ),
    ).toBe("INVALID_AREA");
  });
});

/** The MonitorD3 screen: an 800 x 480 surface in a 709.15 x 402.07 stage px area (D3-CTL-011). */
const WIDE_SURFACE = { width: 800, height: 480 } as const;
const WIDE_AREA = { x: 464.24, y: 135.32, width: 709.15, height: 402.07 } as const;

describe("computeSubStagePlacement fit", () => {
  it.each([
    ["a 640 x 480 surface", SURFACE, { x: 10, y: 20, width: 817.81, height: 605.86 }],
    [
      "a 1280 x 1024 surface",
      { width: 1280, height: 1024 },
      { x: 5, y: 7, width: 900, height: 500 },
    ],
  ] as const)(
    "the default and an explicit contain give exactly the same uniform, centred values for %s",
    (_name, surface, area) => {
      const byDefault = computeSubStagePlacement(surface, area);
      const explicit = computeSubStagePlacement(surface, area, "contain");
      expect(explicit).toEqual(byDefault);
      const scale = Math.min(area.width / surface.width, area.height / surface.height);
      expect(byDefault).toEqual({
        x: area.x + (area.width - surface.width * scale) / 2,
        y: area.y + (area.height - surface.height * scale) / 2,
        scale,
        scaleX: scale,
        scaleY: scale,
      });
    },
  );

  it("fill puts the surface on the whole area with one scale per axis and the larger one as scale", () => {
    const placement = computeSubStagePlacement(WIDE_SURFACE, WIDE_AREA, "fill");
    expect(placement.x).toBe(WIDE_AREA.x);
    expect(placement.y).toBe(WIDE_AREA.y);
    expect(placement.scaleX).toBeCloseTo(0.88644, 5);
    expect(placement.scaleY).toBeCloseTo(0.83765, 5);
    expect(placement.scale).toBe(placement.scaleX);
    expect(placement.scaleX * WIDE_SURFACE.width).toBeCloseTo(WIDE_AREA.width, 9);
    expect(placement.scaleY * WIDE_SURFACE.height).toBeCloseTo(WIDE_AREA.height, 9);
  });

  it("fill takes the vertical scale as scale when the area is taller than the surface", () => {
    const placement = computeSubStagePlacement(
      SURFACE,
      { x: 3, y: 4, width: 640, height: 960 },
      "fill",
    );
    expect(placement).toEqual({ x: 3, y: 4, scale: 2, scaleX: 1, scaleY: 2 });
  });

  it("fill of an area with the aspect of the surface equals contain", () => {
    const area = { x: 100, y: 50, width: 1280, height: 960 };
    expect(computeSubStagePlacement(SURFACE, area, "fill")).toEqual(
      computeSubStagePlacement(SURFACE, area, "contain"),
    );
  });

  it.each(["contain", "fill"] as const)(
    "%s rejects an invalid surface and an invalid area",
    (fit) => {
      const area = { x: 0, y: 0, width: 10, height: 10 };
      expect(codeOf(() => computeSubStagePlacement({ width: 0, height: 480 }, area, fit))).toBe(
        "INVALID_STAGE_SIZE",
      );
      expect(
        codeOf(() => computeSubStagePlacement(SURFACE, { x: 0, y: 0, width: 0, height: 10 }, fit)),
      ).toBe("INVALID_AREA");
      expect(
        codeOf(() =>
          computeSubStagePlacement(SURFACE, { x: Number.NaN, y: 0, width: 10, height: 10 }, fit),
        ),
      ).toBe("INVALID_AREA");
    },
  );
});

describe("surfacePointOf", () => {
  it("maps the corners of the area to the corners of the surface for fill", () => {
    const placement = computeSubStagePlacement(WIDE_SURFACE, WIDE_AREA, "fill");
    const origin = surfacePointOf(placement, { x: WIDE_AREA.x, y: WIDE_AREA.y });
    const far = surfacePointOf(placement, {
      x: WIDE_AREA.x + WIDE_AREA.width,
      y: WIDE_AREA.y + WIDE_AREA.height,
    });
    expect(origin.x).toBeCloseTo(0, 9);
    expect(origin.y).toBeCloseTo(0, 9);
    expect(far.x).toBeCloseTo(800, 9);
    expect(far.y).toBeCloseTo(480, 9);
  });

  it("maps the centre of the area to the centre of the surface for fill and for contain", () => {
    for (const fit of ["fill", "contain"] as const) {
      const placement = computeSubStagePlacement(WIDE_SURFACE, WIDE_AREA, fit);
      const centre = surfacePointOf(placement, {
        x: WIDE_AREA.x + WIDE_AREA.width / 2,
        y: WIDE_AREA.y + WIDE_AREA.height / 2,
      });
      expect(centre.x, fit).toBeCloseTo(400, 9);
      expect(centre.y, fit).toBeCloseTo(240, 9);
    }
  });

  it("maps a point in the letterbox of contain outside the surface, unrounded", () => {
    const area = { x: 0, y: 0, width: 800, height: 480 };
    const placement = computeSubStagePlacement({ width: 640, height: 480 }, area, "contain");
    // Scale 1, the surface starts at x 80: stage x 40 is 40 px left of it.
    expect(surfacePointOf(placement, { x: 40, y: 100.5 })).toEqual({ x: -40, y: 100.5 });
    expect(surfacePointOf(placement, { x: 760, y: 0 }).x).toBeGreaterThan(640);
  });

  it("divides each axis by its own scale", () => {
    const placement = computeSubStagePlacement(
      SURFACE,
      { x: 10, y: 20, width: 1280, height: 480 },
      "fill",
    );
    expect(surfacePointOf(placement, { x: 650, y: 140 })).toEqual({ x: 320, y: 120 });
  });
});
