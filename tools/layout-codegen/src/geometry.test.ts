import { describe, expect, it } from "vitest";

import { LayoutSvgError } from "./errors.js";
import { SHAPE_TAGS, shapePathData, transformedBounds } from "./geometry.js";
import { IDENTITY_MATRIX, parseTransformList } from "./matrix.js";

import type { Bounds } from "./bounds.js";
import type { SvgAttributes } from "./geometry.js";

function attributes(values: Readonly<Record<string, string>>): SvgAttributes {
  return new Map(Object.entries(values));
}

function boundsOf(tag: string, values: Readonly<Record<string, string>>): Bounds {
  return transformedBounds(shapePathData(tag, attributes(values)), IDENTITY_MATRIX);
}

function expectBounds(actual: Bounds, expected: Bounds): void {
  expect(actual.minX).toBeCloseTo(expected.minX, 6);
  expect(actual.minY).toBeCloseTo(expected.minY, 6);
  expect(actual.maxX).toBeCloseTo(expected.maxX, 6);
  expect(actual.maxY).toBeCloseTo(expected.maxY, 6);
}

describe("shapePathData and transformedBounds", () => {
  it("measures a rect, defaulting x and y to 0", () => {
    expectBounds(boundsOf("rect", { x: "2", y: "3", width: "4", height: "5" }), {
      minX: 2,
      minY: 3,
      maxX: 6,
      maxY: 8,
    });
    expectBounds(boundsOf("rect", { width: "4", height: "5" }), {
      minX: 0,
      minY: 0,
      maxX: 4,
      maxY: 5,
    });
  });

  it("ignores the corner radius of a rect", () => {
    expectBounds(boundsOf("rect", { width: "10", height: "6", rx: "3", ry: "3" }), {
      minX: 0,
      minY: 0,
      maxX: 10,
      maxY: 6,
    });
  });

  it("measures an ellipse and a circle from their exact outline", () => {
    expectBounds(boundsOf("ellipse", { cx: "50", cy: "20", rx: "10", ry: "5" }), {
      minX: 40,
      minY: 15,
      maxX: 60,
      maxY: 25,
    });
    expectBounds(boundsOf("circle", { cx: "7", cy: "-3", r: "2" }), {
      minX: 5,
      minY: -5,
      maxX: 9,
      maxY: -1,
    });
    expectBounds(boundsOf("circle", { r: "2" }), { minX: -2, minY: -2, maxX: 2, maxY: 2 });
  });

  it("measures a line, a polygon and a polyline", () => {
    expectBounds(boundsOf("line", { x1: "1", y1: "2", x2: "-3", y2: "6" }), {
      minX: -3,
      minY: 2,
      maxX: 1,
      maxY: 6,
    });
    expectBounds(boundsOf("line", { x2: "4", y2: "5" }), { minX: 0, minY: 0, maxX: 4, maxY: 5 });
    expectBounds(boundsOf("polygon", { points: "0,0 10,2 4,9" }), {
      minX: 0,
      minY: 0,
      maxX: 10,
      maxY: 9,
    });
    expectBounds(boundsOf("polyline", { points: "5 5, 8 1, 2 3" }), {
      minX: 2,
      minY: 1,
      maxX: 8,
      maxY: 5,
    });
  });

  it("measures the extreme of a cubic curve inside the segment", () => {
    // y(t) = 30 t (1-t) at t = 1/2 is 7.5 for control points (0,10) and (10,10)
    expectBounds(boundsOf("path", { d: "M 0 0 C 0 10, 10 10, 10 0" }), {
      minX: 0,
      minY: 0,
      maxX: 10,
      maxY: 7.5,
    });
  });

  it("expands relative and smooth commands", () => {
    expectBounds(boundsOf("path", { d: "m 1 1 l 2 0 l 0 3 z" }), {
      minX: 1,
      minY: 1,
      maxX: 3,
      maxY: 4,
    });
    // the smooth curve mirrors the previous control point: second lobe reaches y = -7.5
    expectBounds(boundsOf("path", { d: "M 0 0 C 0 10 10 10 10 0 S 20 -10 20 0" }), {
      minX: 0,
      minY: -7.5,
      maxX: 20,
      maxY: 7.5,
    });
  });

  it("measures a quadratic curve", () => {
    // y(t) = 20 t (1-t) at t = 1/2 is 5 for the control point (5,10)
    expectBounds(boundsOf("path", { d: "M 0 0 Q 5 10 10 0" }), {
      minX: 0,
      minY: 0,
      maxX: 10,
      maxY: 5,
    });
  });

  it("measures arcs exactly, also after a rotating transform", () => {
    const semicircle = shapePathData("path", attributes({ d: "M 0 0 A 5 5 0 0 0 10 0" }));
    expectBounds(transformedBounds(semicircle, IDENTITY_MATRIX), {
      minX: 0,
      minY: 0,
      maxX: 10,
      maxY: 5,
    });
    // rotate(90) maps (x,y) to (-y,x): the half disc moves to x in [-5,0], y in [0,10]
    expectBounds(transformedBounds(semicircle, parseTransformList("rotate(90)")), {
      minX: -5,
      minY: 0,
      maxX: 0,
      maxY: 10,
    });
    // scale(2,1) turns the half circle into a half ellipse 20 wide and 5 high
    expectBounds(transformedBounds(semicircle, parseTransformList("scale(2,1)")), {
      minX: 0,
      minY: 0,
      maxX: 20,
      maxY: 5,
    });
  });

  it("measures a path that mixes lines, curves and arcs", () => {
    expectBounds(boundsOf("path", { d: "M 0 0 L 10 0 A 5 5 0 0 1 10 10 C 10 10 0 10 0 0" }), {
      minX: 0,
      minY: 0,
      maxX: 15,
      maxY: 10,
    });
  });

  it("applies the transform to the geometry", () => {
    expectBounds(
      transformedBounds(
        shapePathData("rect", attributes({ x: "1", y: "1", width: "2", height: "2" })),
        parseTransformList("matrix(2,0,0,3,10,20)"),
      ),
      { minX: 12, minY: 23, maxX: 16, maxY: 29 },
    );
  });

  it("lists every supported shape type", () => {
    expect([...SHAPE_TAGS].sort()).toEqual([
      "circle",
      "ellipse",
      "line",
      "path",
      "polygon",
      "polyline",
      "rect",
    ]);
  });
});

describe("geometry errors", () => {
  it("rejects unsupported element types", () => {
    expect(() => shapePathData("text", attributes({}))).toThrow("unsupported element type <text>");
    expect(() => shapePathData("g", attributes({}))).toThrow(LayoutSvgError);
  });

  it("rejects missing, malformed and negative attributes", () => {
    expect(() => shapePathData("rect", attributes({ height: "4" }))).toThrow(
      'missing attribute "width"',
    );
    expect(() => shapePathData("rect", attributes({ width: "4mm", height: "4" }))).toThrow(
      'attribute "width" is not a plain number: "4mm"',
    );
    expect(() => shapePathData("circle", attributes({ r: "-1" }))).toThrow(
      'attribute "r" must not be negative',
    );
    expect(() => shapePathData("ellipse", attributes({ rx: "1" }))).toThrow(
      'missing attribute "ry"',
    );
  });

  it("rejects point lists that are too short or odd", () => {
    expect(() => shapePathData("polygon", attributes({ points: "1,2" }))).toThrow(
      "at least two x,y pairs",
    );
    expect(() => shapePathData("polygon", attributes({ points: "1,2 3,4 5" }))).toThrow(
      "at least two x,y pairs",
    );
    expect(() => shapePathData("polyline", attributes({}))).toThrow("at least two x,y pairs");
    expect(() => shapePathData("polyline", attributes({ points: "1,2 3,x" }))).toThrow(
      'invalid number "x"',
    );
  });

  it("rejects empty and invalid path data", () => {
    expect(() => boundsOf("path", {})).toThrow("path data is empty");
    expect(() => boundsOf("path", { d: "  " })).toThrow("path data is empty");
    expect(() => boundsOf("path", { d: "M 0 0 L 10" })).toThrow("invalid path data");
    expect(() => boundsOf("path", { d: "L 10 10" })).toThrow("invalid path data");
  });
});
