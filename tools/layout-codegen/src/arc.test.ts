import { describe, expect, it } from "vitest";

import { arcBounds } from "./arc.js";

import type { ArcSegment } from "./arc.js";
import type { Bounds } from "./bounds.js";

function arc(overrides: Partial<ArcSegment> & Pick<ArcSegment, "end">): ArcSegment {
  return { rx: 5, ry: 5, rotationDegrees: 0, largeArc: false, sweep: false, ...overrides };
}

function expectBounds(actual: Bounds, expected: Bounds, digits = 6): void {
  expect(actual.minX).toBeCloseTo(expected.minX, digits);
  expect(actual.minY).toBeCloseTo(expected.minY, digits);
  expect(actual.maxX).toBeCloseTo(expected.maxX, digits);
  expect(actual.maxY).toBeCloseTo(expected.maxY, digits);
}

describe("arcBounds", () => {
  it("bounds a semicircle drawn with the sweep flag (towards negative y)", () => {
    // centre (5,0), angles 180 -> 270 -> 360 degrees: the arc bulges up to y = -5
    expectBounds(arcBounds({ x: 0, y: 0 }, arc({ end: { x: 10, y: 0 }, sweep: true })), {
      minX: 0,
      minY: -5,
      maxX: 10,
      maxY: 0,
    });
  });

  it("bounds a semicircle drawn against the sweep flag (towards positive y)", () => {
    expectBounds(arcBounds({ x: 0, y: 0 }, arc({ end: { x: 10, y: 0 } })), {
      minX: 0,
      minY: 0,
      maxX: 10,
      maxY: 5,
    });
  });

  it("finds the extreme inside a segment, not only at its ends", () => {
    // Circle of radius 100 around the origin from 45 to 135 degrees; the top is at (0,100).
    // A cubic approximation would overshoot by about 0.03; the exact value is 100.
    const start = { x: 70.710678, y: 70.710678 };
    const end = { x: -70.710678, y: 70.710678 };
    expectBounds(
      arcBounds(start, arc({ rx: 100, ry: 100, end, sweep: true })),
      { minX: -70.710678, minY: 70.710678, maxX: 70.710678, maxY: 100 },
      4,
    );
  });

  it("follows the large-arc flag around three quarters of a circle", () => {
    // centre (10,10), from the top point (10,0) clockwise to the left point (0,10)
    expectBounds(
      arcBounds(
        { x: 10, y: 0 },
        arc({ rx: 10, ry: 10, end: { x: 0, y: 10 }, largeArc: true, sweep: true }),
      ),
      { minX: 0, minY: 0, maxX: 20, maxY: 20 },
    );
    // the small arc with the same sweep flag is the quarter around centre (0,0)
    expectBounds(
      arcBounds(
        { x: 10, y: 0 },
        arc({ rx: 10, ry: 10, end: { x: 0, y: 10 }, largeArc: false, sweep: true }),
      ),
      { minX: 0, minY: 0, maxX: 10, maxY: 10 },
    );
  });

  it("scales radii that are too small, as SVG requires", () => {
    expectBounds(
      arcBounds({ x: 0, y: 0 }, arc({ rx: 1, ry: 1, end: { x: 10, y: 0 }, sweep: true })),
      {
        minX: 0,
        minY: -5,
        maxX: 10,
        maxY: 0,
      },
    );
  });

  it("honours the rotation of the ellipse", () => {
    // rx 10 rotated by 90 degrees has its long axis vertical: half width 5, height 20
    const end = { x: 0, y: 20 };
    expectBounds(
      arcBounds({ x: 0, y: 0 }, arc({ rx: 10, ry: 5, rotationDegrees: 90, end, sweep: true })),
      {
        minX: 0,
        minY: 0,
        maxX: 5,
        maxY: 20,
      },
    );
    expectBounds(arcBounds({ x: 0, y: 0 }, arc({ rx: 10, ry: 5, rotationDegrees: 90, end })), {
      minX: -5,
      minY: 0,
      maxX: 0,
      maxY: 20,
    });
  });

  it("uses the absolute value of negative radii", () => {
    expectBounds(arcBounds({ x: 0, y: 0 }, arc({ rx: -5, ry: -5, end: { x: 10, y: 0 } })), {
      minX: 0,
      minY: 0,
      maxX: 10,
      maxY: 5,
    });
  });

  it("treats a zero radius as a straight line", () => {
    expectBounds(arcBounds({ x: 1, y: 2 }, arc({ rx: 0, end: { x: 4, y: -2 } })), {
      minX: 1,
      minY: -2,
      maxX: 4,
      maxY: 2,
    });
    expectBounds(arcBounds({ x: 1, y: 2 }, arc({ ry: 0, end: { x: 4, y: -2 } })), {
      minX: 1,
      minY: -2,
      maxX: 4,
      maxY: 2,
    });
  });

  it("treats identical end points as a single point", () => {
    expectBounds(arcBounds({ x: 3, y: 4 }, arc({ end: { x: 3, y: 4 } })), {
      minX: 3,
      minY: 4,
      maxX: 3,
      maxY: 4,
    });
  });
});
