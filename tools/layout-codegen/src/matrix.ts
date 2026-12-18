import { LayoutSvgError } from "./errors.js";
import { parseNumberList } from "./numbers.js";

/** An affine transform `[a c e; b d f; 0 0 1]` as used by the SVG `matrix(a b c d e f)` function. */
export interface Matrix {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  readonly e: number;
  readonly f: number;
}

/** The transform that changes nothing. */
export const IDENTITY_MATRIX: Matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

/** Largest absolute value of `b` or `c` that still counts as "no rotation or skew". */
const AXIS_ALIGNED_TOLERANCE = 1e-9;

const TRANSFORM_PATTERN = /\s*([A-Za-z]+)\s*\(([^()]*)\)[\s,]*/y;
const DEGREES_TO_RADIANS = Math.PI / 180;

/** Returns `left · right`: the transform that applies `right` first, then `left`. */
export function multiplyMatrices(left: Matrix, right: Matrix): Matrix {
  return {
    a: left.a * right.a + left.c * right.b,
    b: left.b * right.a + left.d * right.b,
    c: left.a * right.c + left.c * right.d,
    d: left.b * right.c + left.d * right.d,
    e: left.a * right.e + left.c * right.f + left.e,
    f: left.b * right.e + left.d * right.f + left.f,
  };
}

/** True when the transform keeps horizontal and vertical lines horizontal and vertical (no rotation, no skew). */
export function isAxisAligned(matrix: Matrix): boolean {
  return Math.abs(matrix.b) < AXIS_ALIGNED_TOLERANCE && Math.abs(matrix.c) < AXIS_ALIGNED_TOLERANCE;
}

function argument(name: string, args: readonly number[], index: number): number {
  const value = args.at(index);
  if (value === undefined) {
    throw new LayoutSvgError(`transform ${name}() has too few arguments`);
  }
  return value;
}

function requireCount(name: string, args: readonly number[], counts: readonly number[]): void {
  if (!counts.includes(args.length)) {
    throw new LayoutSvgError(
      `transform ${name}() takes ${counts.join(" or ")} argument(s), got ${String(args.length)}`,
    );
  }
}

function rotation(args: readonly number[]): Matrix {
  requireCount("rotate", args, [1, 3]);
  const angle = argument("rotate", args, 0) * DEGREES_TO_RADIANS;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const about = { a: cos, b: sin, c: -sin, d: cos, e: 0, f: 0 };
  if (args.length === 1) {
    return about;
  }
  const cx = argument("rotate", args, 1);
  const cy = argument("rotate", args, 2);
  const toCentre = { ...IDENTITY_MATRIX, e: cx, f: cy };
  const fromCentre = { ...IDENTITY_MATRIX, e: -cx, f: -cy };
  return multiplyMatrices(multiplyMatrices(toCentre, about), fromCentre);
}

function transformMatrix(name: string, args: readonly number[]): Matrix {
  switch (name) {
    case "matrix":
      requireCount(name, args, [6]);
      return {
        a: argument(name, args, 0),
        b: argument(name, args, 1),
        c: argument(name, args, 2),
        d: argument(name, args, 3),
        e: argument(name, args, 4),
        f: argument(name, args, 5),
      };
    case "translate":
      requireCount(name, args, [1, 2]);
      return {
        ...IDENTITY_MATRIX,
        e: argument(name, args, 0),
        f: args.length === 2 ? argument(name, args, 1) : 0,
      };
    case "scale":
      requireCount(name, args, [1, 2]);
      return {
        ...IDENTITY_MATRIX,
        a: argument(name, args, 0),
        d: args.length === 2 ? argument(name, args, 1) : argument(name, args, 0),
      };
    case "rotate":
      return rotation(args);
    case "skewX":
      requireCount(name, args, [1]);
      return { ...IDENTITY_MATRIX, c: Math.tan(argument(name, args, 0) * DEGREES_TO_RADIANS) };
    case "skewY":
      requireCount(name, args, [1]);
      return { ...IDENTITY_MATRIX, b: Math.tan(argument(name, args, 0) * DEGREES_TO_RADIANS) };
    default:
      throw new LayoutSvgError(`unsupported transform function ${name}()`);
  }
}

/**
 * Parses an SVG `transform` attribute value (a list of `matrix`, `translate`, `scale`,
 * `rotate`, `skewX` and `skewY` functions) into one matrix. The first function of the
 * list is the outermost one, as in SVG.
 */
export function parseTransformList(value: string): Matrix {
  let result = IDENTITY_MATRIX;
  let position = 0;
  const text = value.trim();
  while (position < text.length) {
    TRANSFORM_PATTERN.lastIndex = position;
    const match = TRANSFORM_PATTERN.exec(text);
    if (match === null) {
      throw new LayoutSvgError(`invalid transform "${value}"`);
    }
    const [whole, name = "", args = ""] = match;
    result = multiplyMatrices(
      result,
      transformMatrix(name, parseNumberList(args, `transform ${name}()`)),
    );
    position += whole.length;
  }
  return result;
}

/** Combines transform attribute values, outermost first (ancestors, then the element itself). */
export function composeTransforms(values: readonly string[]): Matrix {
  return values.reduce(
    (combined, value) => multiplyMatrices(combined, parseTransformList(value)),
    IDENTITY_MATRIX,
  );
}
