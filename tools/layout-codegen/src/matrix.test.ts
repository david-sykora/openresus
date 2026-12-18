import { describe, expect, it } from "vitest";

import { LayoutSvgError } from "./errors.js";
import {
  IDENTITY_MATRIX,
  composeTransforms,
  isAxisAligned,
  multiplyMatrices,
  parseTransformList,
} from "./matrix.js";

import type { Matrix } from "./matrix.js";

function expectMatrix(actual: Matrix, expected: Matrix): void {
  expect(actual.a).toBeCloseTo(expected.a, 10);
  expect(actual.b).toBeCloseTo(expected.b, 10);
  expect(actual.c).toBeCloseTo(expected.c, 10);
  expect(actual.d).toBeCloseTo(expected.d, 10);
  expect(actual.e).toBeCloseTo(expected.e, 10);
  expect(actual.f).toBeCloseTo(expected.f, 10);
}

describe("multiplyMatrices", () => {
  it("applies the right matrix first", () => {
    const translate = { ...IDENTITY_MATRIX, e: 10, f: 20 };
    const scale = { ...IDENTITY_MATRIX, a: 2, d: 3 };
    // scale first: (1,1) -> (2,3), then translate -> (12,23)
    expectMatrix(multiplyMatrices(translate, scale), { a: 2, b: 0, c: 0, d: 3, e: 10, f: 20 });
    // translate first: (1,1) -> (11,21), then scale -> (22,63)
    expectMatrix(multiplyMatrices(scale, translate), { a: 2, b: 0, c: 0, d: 3, e: 20, f: 60 });
  });

  it("leaves a matrix unchanged when multiplied with the identity", () => {
    const matrix = { a: 1, b: 2, c: 3, d: 4, e: 5, f: 6 };
    expect(multiplyMatrices(matrix, IDENTITY_MATRIX)).toEqual(matrix);
    expect(multiplyMatrices(IDENTITY_MATRIX, matrix)).toEqual(matrix);
  });
});

describe("parseTransformList", () => {
  it("parses translate with one and two arguments", () => {
    expectMatrix(parseTransformList("translate(5)"), { ...IDENTITY_MATRIX, e: 5 });
    expectMatrix(parseTransformList("translate(5 -7.5)"), { ...IDENTITY_MATRIX, e: 5, f: -7.5 });
  });

  it("parses scale with one and two arguments", () => {
    expectMatrix(parseTransformList("scale(2)"), { ...IDENTITY_MATRIX, a: 2, d: 2 });
    expectMatrix(parseTransformList("scale(2,3)"), { ...IDENTITY_MATRIX, a: 2, d: 3 });
  });

  it("parses matrix(a b c d e f) with commas or spaces", () => {
    const expected = { a: 1, b: 2, c: 3, d: 4, e: 5, f: 6 };
    expectMatrix(parseTransformList("matrix(1,2,3,4,5,6)"), expected);
    expectMatrix(parseTransformList("matrix(1 2 3 4 5 6)"), expected);
  });

  it("parses rotate about the origin and about a point", () => {
    expectMatrix(parseTransformList("rotate(90)"), { a: 0, b: 1, c: -1, d: 0, e: 0, f: 0 });
    // rotate(90, 10, 10) maps (10,0) to (20,10)
    expectMatrix(parseTransformList("rotate(90 10 10)"), { a: 0, b: 1, c: -1, d: 0, e: 20, f: 0 });
  });

  it("parses skewX and skewY", () => {
    expectMatrix(parseTransformList("skewX(45)"), { ...IDENTITY_MATRIX, c: 1 });
    expectMatrix(parseTransformList("skewY(45)"), { ...IDENTITY_MATRIX, b: 1 });
  });

  it("multiplies a list from the outermost (first) to the innermost (last) function", () => {
    // translate(10,0) scale(2): (1,0) -> scale -> (2,0) -> translate -> (12,0)
    expectMatrix(parseTransformList("translate(10,0) scale(2)"), {
      a: 2,
      b: 0,
      c: 0,
      d: 2,
      e: 10,
      f: 0,
    });
    expectMatrix(parseTransformList("scale(2)translate(10,0),rotate(0)"), {
      a: 2,
      b: 0,
      c: 0,
      d: 2,
      e: 20,
      f: 0,
    });
  });

  it("returns the identity for an empty value", () => {
    expect(parseTransformList("  ")).toEqual(IDENTITY_MATRIX);
  });

  it("rejects unknown functions, wrong argument counts and malformed text", () => {
    for (const value of [
      "perspective(3)",
      "translate()",
      "translate(1 2 3)",
      "scale(1 2 3)",
      "matrix(1 2 3)",
      "rotate(1 2)",
      "skewX()",
      "skewY(1 2)",
      "translate(a)",
      "translate(1",
      "10 20",
    ]) {
      expect(() => parseTransformList(value), value).toThrow(LayoutSvgError);
    }
  });
});

describe("composeTransforms", () => {
  it("combines ancestors and the element, outermost first", () => {
    // (0,0) -> own scale(2) -> (0,0) -> translate(5,5) -> (5,5) -> translate(100,0) -> (105,5)
    expectMatrix(composeTransforms(["translate(100,0)", "translate(5,5)", "scale(2)"]), {
      a: 2,
      b: 0,
      c: 0,
      d: 2,
      e: 105,
      f: 5,
    });
  });

  it("is the identity without transforms", () => {
    expect(composeTransforms([])).toEqual(IDENTITY_MATRIX);
  });
});

describe("isAxisAligned", () => {
  it("accepts translation, scaling and mirroring", () => {
    expect(isAxisAligned(parseTransformList("translate(3,4) scale(2,-1)"))).toBe(true);
  });

  it("rejects rotation and skew", () => {
    expect(isAxisAligned(parseTransformList("rotate(30)"))).toBe(false);
    expect(isAxisAligned(parseTransformList("rotate(90)"))).toBe(false);
    expect(isAxisAligned(parseTransformList("skewX(10)"))).toBe(false);
    expect(isAxisAligned(parseTransformList("skewY(10)"))).toBe(false);
  });

  it("treats a full turn as axis aligned despite rounding noise", () => {
    expect(isAxisAligned(parseTransformList("rotate(360)"))).toBe(true);
  });
});
