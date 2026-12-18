/**
 * The device art and the layout SVG as text, read with Vite's `?raw` import, because device code
 * takes no Node built-ins. Used by the art and layout tests only.
 */
const FRONT_FILES = import.meta.glob<string>("../assets/device-front.svg", {
  query: "?raw",
  import: "default",
  eager: true,
});
const LAYOUT_FILES = import.meta.glob<string>("../assets/layout.svg", {
  query: "?raw",
  import: "default",
  eager: true,
});
const CONFIG_FILES = import.meta.glob<string>("../layout.config.json", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** The text of `assets/device-front.svg`. */
export const FRONT_TEXT = Object.values(FRONT_FILES).join("");

/** The text of `assets/layout.svg`. */
export const LAYOUT_TEXT = Object.values(LAYOUT_FILES).join("");

/** The text of `layout.config.json`. */
export const CONFIG_TEXT = Object.values(CONFIG_FILES).join("");

/**
 * Parses an SVG text into a document.
 *
 * @param text - The SVG source.
 * @returns The document.
 */
export function parseSvg(text: string): Document {
  return new DOMParser().parseFromString(text, "image/svg+xml");
}

/**
 * The element with this id.
 *
 * @param document - The parsed SVG.
 * @param id - The `id` attribute.
 * @returns The element.
 * @throws Error when the document has no such element.
 */
export function elementById(document: Document, id: string): Element {
  const found = document.getElementById(id);
  if (found === null) {
    throw new Error(`No element with id ${id}`);
  }
  return found;
}

/**
 * A numeric attribute of an element.
 *
 * @param element - The element.
 * @param name - The attribute name.
 * @returns The number, `NaN` when the attribute is missing.
 */
export function numberAttribute(element: Element, name: string): number {
  return Number(element.getAttribute(name));
}

/** A point of the art in art units. */
export interface ArtPoint {
  readonly x: number;
  readonly y: number;
}

/** A move or line segment of an absolute path. */
export interface LineSegment {
  readonly kind: "M" | "L";
  readonly end: ArtPoint;
}

/** A quadratic curve segment. */
export interface QuadraticSegment {
  readonly kind: "Q";
  readonly control: ArtPoint;
  readonly end: ArtPoint;
}

/** A cubic curve segment. */
export interface CubicSegment {
  readonly kind: "C";
  readonly control1: ArtPoint;
  readonly control2: ArtPoint;
  readonly end: ArtPoint;
}

/** A circular arc segment (no rotation). */
export interface ArcSegment {
  readonly kind: "A";
  readonly radiusX: number;
  readonly radiusY: number;
  readonly large: boolean;
  readonly sweep: boolean;
  readonly end: ArtPoint;
}

/** The close command of a path. */
export interface CloseSegment {
  readonly kind: "Z";
}

/** A segment of an absolute path made of M, L, Q, C, A and Z (the commands the art uses). */
export type PathSegment = LineSegment | QuadraticSegment | CubicSegment | ArcSegment | CloseSegment;

/** How many numbers each command takes. */
const ARGUMENT_COUNT: ReadonlyMap<string, number> = new Map([
  ["M", 2],
  ["L", 2],
  ["Q", 4],
  ["C", 6],
  ["A", 7],
  ["Z", 0],
]);

/** The point at the numbers `at` and `at + 1`. */
function pointAt(numbers: readonly number[], at: number): ArtPoint {
  const [x = Number.NaN, y = Number.NaN] = numbers.slice(at, at + 2);
  return { x, y };
}

/** One segment of a command letter and its numbers. */
function segmentOf(letter: string, numbers: readonly number[]): PathSegment {
  switch (letter) {
    case "M":
    case "L":
      return { kind: letter, end: pointAt(numbers, 0) };
    case "Q":
      return { kind: "Q", control: pointAt(numbers, 0), end: pointAt(numbers, 2) };
    case "C":
      return {
        kind: "C",
        control1: pointAt(numbers, 0),
        control2: pointAt(numbers, 2),
        end: pointAt(numbers, 4),
      };
    case "A": {
      const [radiusX = Number.NaN, radiusY = Number.NaN, , large, sweep] = numbers;
      return {
        kind: "A",
        radiusX,
        radiusY,
        large: large === 1,
        sweep: sweep === 1,
        end: pointAt(numbers, 5),
      };
    }
    default:
      return { kind: "Z" };
  }
}

/**
 * Reads the `d` attribute of a path made of the absolute commands M, L, Q, C, A and Z (the only ones
 * the art uses).
 *
 * @param d - The path data.
 * @returns The segments in order.
 * @throws Error on any other command.
 */
export function parsePath(d: string): readonly PathSegment[] {
  const segments: PathSegment[] = [];
  for (const [, letter = "", rest = ""] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/gu)) {
    const count = ARGUMENT_COUNT.get(letter);
    if (count === undefined) {
      throw new Error(`Unsupported path command ${letter}`);
    }
    const numbers = (rest.match(/-?\d+\.?\d*/gu) ?? []).map(Number);
    segments.push(segmentOf(letter, numbers.slice(0, count)));
  }
  return segments;
}

/** The centre of the circular arc that ends a segment, from the start point (SVG arc centre parametrisation, no rotation). */
export function arcCentre(start: ArtPoint, arc: ArcSegment): ArtPoint {
  const half = { x: (start.x - arc.end.x) / 2, y: (start.y - arc.end.y) / 2 };
  const radiusSquared = arc.radiusX ** 2;
  const lengthSquared = half.x ** 2 + half.y ** 2;
  const distance = Math.sqrt(Math.max(0, radiusSquared / lengthSquared - 1));
  const sign = arc.large === arc.sweep ? -1 : 1;
  const offset = { x: sign * distance * half.y, y: -sign * distance * half.x };
  return {
    x: offset.x + (start.x + arc.end.x) / 2,
    y: offset.y + (start.y + arc.end.y) / 2,
  };
}

/** The bounding box of a set of points. */
export interface PointBox {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

/** A point on the curve at the parameter, for a segment that starts at `start`. */
function curvePoint(start: ArtPoint, segment: PathSegment, t: number): ArtPoint {
  const u = 1 - t;
  if (segment.kind === "Q") {
    return {
      x: u * u * start.x + 2 * u * t * segment.control.x + t * t * segment.end.x,
      y: u * u * start.y + 2 * u * t * segment.control.y + t * t * segment.end.y,
    };
  }
  if (segment.kind === "C") {
    const [w0, w1, w2, w3] = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3];
    const { control1: c1, control2: c2, end } = segment;
    return {
      x: w0 * start.x + w1 * c1.x + w2 * c2.x + w3 * end.x,
      y: w0 * start.y + w1 * c1.y + w2 * c2.y + w3 * end.y,
    };
  }
  if (segment.kind === "A") {
    const centre = arcCentre(start, segment);
    const from = Math.atan2(start.y - centre.y, start.x - centre.x);
    const to = Math.atan2(segment.end.y - centre.y, segment.end.x - centre.x);
    let sweepAngle = to - from;
    if (segment.sweep && sweepAngle < 0) sweepAngle += 2 * Math.PI;
    if (!segment.sweep && sweepAngle > 0) sweepAngle -= 2 * Math.PI;
    const angle = from + sweepAngle * t;
    return {
      x: centre.x + segment.radiusX * Math.cos(angle),
      y: centre.y + segment.radiusY * Math.sin(angle),
    };
  }
  return "end" in segment ? segment.end : start;
}

/** The points of a path sampled along its curves (end points, and 64 steps per curve or arc). */
export function samplePath(d: string): readonly ArtPoint[] {
  const points: ArtPoint[] = [];
  let current: ArtPoint = { x: 0, y: 0 };
  for (const segment of parsePath(d)) {
    if (segment.kind === "Z") continue;
    if (segment.kind === "Q" || segment.kind === "C" || segment.kind === "A") {
      for (let step = 1; step < 64; step += 1) {
        points.push(curvePoint(current, segment, step / 64));
      }
    }
    points.push(segment.end);
    current = segment.end;
  }
  return points;
}

/** The bounding box of a set of points. */
export function boxOf(points: readonly ArtPoint[]): PointBox {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

/** Every end point and control point of a path (the hull of its curves). */
export function hullPoints(d: string): readonly ArtPoint[] {
  return parsePath(d).flatMap((segment): readonly ArtPoint[] => {
    switch (segment.kind) {
      case "Q":
        return [segment.control, segment.end];
      case "C":
        return [segment.control1, segment.control2, segment.end];
      case "Z":
        return [];
      case "M":
      case "L":
      case "A":
        return [segment.end];
    }
  });
}
