import type { LayoutRect } from "@openresus/device-sdk";

/**
 * The line drawings of the `Connect electrodes` and `Connect cable` pictures (L15-MAN-011,
 * L15-MAN-017) as data. The coordinates are fractions of the white picture field (x from the left,
 * y from the top, 0..1; OQ-282); the strokes are smooth curves through the points.
 */

/** A point in fractions of the picture field. */
export interface FractionPoint {
  readonly x: number;
  readonly y: number;
}

/** A rectangle in fractions of the picture field. */
export interface FractionRect {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** The size of the picture field in px. */
export interface FieldSize {
  readonly width: number;
  readonly height: number;
}

/** A point in field px. */
interface PxPoint {
  readonly x: number;
  readonly y: number;
}

/** A stroke of the drawing: the points a smooth curve runs through. */
export type Stroke = readonly FractionPoint[];

function at(x: number, y: number): FractionPoint {
  return { x, y };
}

/** The control point of a Catmull-Rom segment end: the point moved by a sixth of the chord of its neighbours. */
function control(point: PxPoint, ahead: PxPoint, behind: PxPoint): PxPoint {
  return { x: point.x + (ahead.x - behind.x) / 6, y: point.y + (ahead.y - behind.y) / 6 };
}

function round(value: number): string {
  return String(Math.round(value * 10) / 10);
}

/**
 * A rectangle of the drawing in field px.
 *
 * @param rect - The rectangle in fractions of the field.
 * @param field - The size of the field in px.
 * @returns The rectangle in px.
 */
export function fieldRect(rect: FractionRect, field: FieldSize): LayoutRect {
  return {
    x: rect.x0 * field.width,
    y: rect.y0 * field.height,
    width: (rect.x1 - rect.x0) * field.width,
    height: (rect.y1 - rect.y0) * field.height,
  };
}

/**
 * The SVG path of a smooth curve through the points: a uniform Catmull-Rom spline converted to cubic
 * Béziers (the ends repeat their point); two points give a straight line.
 *
 * @param stroke - The points in fractions of the field.
 * @param field - The size of the field in px.
 * @returns The path data in field px.
 */
export function smoothPath(stroke: Stroke, field: FieldSize): string {
  const points = stroke.map((point) => ({ x: point.x * field.width, y: point.y * field.height }));
  const [first] = points;
  if (first === undefined) {
    return "";
  }
  const commands = [`M${round(first.x)} ${round(first.y)}`];
  if (points.length === 2) {
    const [, last] = points;
    commands.push(`L${round(last?.x ?? first.x)} ${round(last?.y ?? first.y)}`);
    return commands.join("");
  }
  const pointAt = (index: number): PxPoint =>
    points[Math.min(Math.max(index, 0), points.length - 1)] ?? first;
  for (let index = 0; index < points.length - 1; index += 1) {
    const before = pointAt(index - 1);
    const from = pointAt(index);
    const to = pointAt(index + 1);
    const after = pointAt(index + 2);
    const one = control(from, to, before);
    const two = control(to, from, after);
    commands.push(
      `C${round(one.x)} ${round(one.y)} ${round(two.x)} ${round(two.y)} ${round(to.x)} ${round(to.y)}`,
    );
  }
  return commands.join("");
}

/** Half width and depth of a small arc in fractions of the field. */
const ARC_HALF_WIDTH = 0.012;
const ARC_DEPTH = 0.025;

function arcAt(x: number, y: number): Stroke {
  return [at(x - ARC_HALF_WIDTH, y), at(x, y + ARC_DEPTH), at(x + ARC_HALF_WIDTH, y)];
}

/** The strokes of the torso of `Connect electrodes`. */
export const TORSO_STROKES: readonly Stroke[] = [
  /** The neck line on the left (the middle point bows the curve). */
  [at(0.34, 0), at(0.345, 0.07), at(0.37, 0.12)],
  /** The right shoulder and the outer arm as one curve. */
  [at(0.47, 0.12), at(0.55, 0.12), at(0.62, 0.2), at(0.68, 0.45), at(0.72, 0.8)],
  /** The left shoulder and the outer arm. */
  [at(0.36, 0.22), at(0.3, 0.3), at(0.28, 0.45), at(0.27, 0.97)],
  /** The inner left arm. */
  [at(0.31, 0.45), at(0.33, 0.97)],
  /** The inner right arm. */
  [at(0.57, 0.42), at(0.62, 0.75), at(0.67, 0.97)],
  /** The two collar-bone strokes. */
  [at(0.35, 0.27), at(0.39, 0.29)],
  [at(0.44, 0.26), at(0.48, 0.23)],
  /** The two small arcs at about (0.345, 0.68) and (0.49, 0.65). */
  arcAt(0.345, 0.68),
  arcAt(0.49, 0.65),
  /** The short chest strokes under them. */
  [at(0.34, 0.75), at(0.37, 0.76)],
  [at(0.47, 0.73), at(0.53, 0.73)],
];

/** The torso drawing: line width in px (about 2.5 px), line colour and the cable plug. */
export const TORSO_DRAWING = {
  lineWidth: 2.5,
  plug: { x0: 0.44, y0: 0, x1: 0.47, y1: 0.15 },
  /** Corner radius of the plug as a share of its width. */
  plugCorner: 0.3,
} as const;

/**
 * The two pads: pad A is left in the picture (the patient's right upper chest), pad B
 * right in the picture (lower lateral chest); the corner radius is 45 % of the pad width.
 */
export const PAD_RECTS: readonly FractionRect[] = [
  { x0: 0.32, y0: 0.28, x1: 0.39, y1: 0.6 },
  { x0: 0.53, y0: 0.6, x1: 0.6, y1: 0.9 },
];

/** Corner radius of a pad as a share of its width. */
export const PAD_CORNER = 0.45;

const NOTCH_STROKE: Stroke = [at(0.57, 0.65), at(0.615, 0.67), at(0.64, 0.75)];

/**
 * The elements of the device drawing of `Connect cable` as rectangles in fractions of the field, with
 * the stroke widths in px.
 */
export const DEVICE_DRAWING = {
  handle: { rect: { x0: 0.41, y0: 0.06, x1: 0.585, y1: 0.22 }, lineWidth: 6, radius: 8 },
  screen: { rect: { x0: 0.41, y0: 0.24, x1: 0.57, y1: 0.7 }, lineWidth: 8, radius: 4 },
  body: { rect: { x0: 0.35, y0: 0.22, x1: 0.65, y1: 0.95 }, lineWidth: 3, radius: 8 },
  /** The left inner panel. */
  panel: { rect: { x0: 0.36, y0: 0.25, x1: 0.41, y1: 0.67 }, lineWidth: 2 },
  /** The notch line on the right: from (0.57, 0.65) arcing down to (0.64, 0.75). */
  notch: { stroke: NOTCH_STROKE, lineWidth: 3 },
  /**
   * The therapy connector: a filled red disc with a 1.5 px black outline,
   * centred (0.613, 0.86), radius 0.015 of the field width. It is steady here (OQ-289).
   */
  connector: { centre: at(0.613, 0.86), radius: 0.015, lineWidth: 1.5 },
  /**
   * The red arrow pointing left at the connector: x 0.67..0.71, 0.09 of
   * the field height high, centred on the connector height.
   */
  arrow: { x0: 0.67, x1: 0.71, centreY: 0.86, height: 0.09, headShare: 0.5, shaftShare: 0.35 },
  /** The thick filled bar. */
  bar: { x0: 0.39, y0: 0.88, x1: 0.58, y1: 0.95 },
} as const;

/**
 * The path of the small arrow of `Connect cable`: the tip at the left, pointing left.
 *
 * @param field - The size of the field in px.
 * @returns The path data in field px.
 */
export function arrowPath(field: FieldSize): string {
  const { x0, x1, centreY, height, headShare, shaftShare } = DEVICE_DRAWING.arrow;
  const tipX = x0 * field.width;
  const tailX = x1 * field.width;
  const headX = tipX + headShare * (tailX - tipX);
  const centre = centreY * field.height;
  const half = (height * field.height) / 2;
  const shaft = half * shaftShare;
  const points = [
    [tipX, centre],
    [headX, centre - half],
    [headX, centre - shaft],
    [tailX, centre - shaft],
    [tailX, centre + shaft],
    [headX, centre + shaft],
    [headX, centre + half],
  ];
  return `${points.map((point, index) => `${index === 0 ? "M" : "L"}${round(point[0] ?? 0)} ${round(point[1] ?? 0)}`).join("")}Z`;
}
