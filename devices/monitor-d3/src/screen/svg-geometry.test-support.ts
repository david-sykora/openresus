import type { Box, CornerRadii } from "./layout.js";

/**
 * Readers of the SVG geometry that the screen draws, for tests (jsdom has no `getBBox`): the shape
 * of a soft-key label, the segments of the voice-volume wedge and the extent of a pictogram.
 */

/** A point in screen px. */
export interface PlanePoint {
  readonly x: number;
  readonly y: number;
}

/** The size of the ink of a drawing in px. */
export interface Extent {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

/** The numbers of a string, in order. */
export function numbersOf(text: string): readonly number[] {
  return (text.match(/-?\d*\.?\d+/gu) ?? []).map(Number);
}

/** The commands of a path as a letter and its numbers. */
function commandsOf(d: string): readonly (readonly [string, readonly number[]])[] {
  return (d.match(/[A-Za-z][^A-Za-z]*/gu) ?? []).map((part) => [
    part.slice(0, 1).toUpperCase(),
    numbersOf(part.slice(1)),
  ]);
}

/**
 * The pixels covered by a shape that `cornerPathOf` drew with no inset, both edges included, as `Box`.
 *
 * @param d - The `d` attribute of the path.
 * @returns The box.
 */
export function boxOfCornerPath(d: string): Box {
  const xs: number[] = [];
  const ys: number[] = [];
  let x = 0;
  let y = 0;
  for (const [command, values] of commandsOf(d)) {
    if (command === "H") {
      x = values[0] ?? x;
    } else if (command === "V") {
      y = values[0] ?? y;
    } else if (command !== "Z") {
      x = values.at(-2) ?? x;
      y = values.at(-1) ?? y;
    }
    xs.push(x);
    ys.push(y);
  }
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    right: Math.max(...xs) - 1,
    bottom: Math.max(...ys) - 1,
  };
}

/**
 * The radii of the corners of a shape that `cornerPathOf` drew: the arcs before the vertical edge on
 * the right are the top corners, the arcs after it the bottom corners; a corner without an arc is
 * square.
 *
 * @param d - The `d` attribute of the path.
 * @returns The radius of the top corners and of the bottom corners.
 */
export function cornerRadiiOfPath(d: string): CornerRadii {
  let top = 0;
  let bottom = 0;
  let passedRightEdge = false;
  for (const [command, values] of commandsOf(d)) {
    if (command === "V") {
      passedRightEdge = true;
    } else if (command === "A" && passedRightEdge) {
      bottom = values[0] ?? 0;
    } else if (command === "A") {
      top = values[0] ?? 0;
    }
  }
  return { top, bottom };
}

/** The points of a `points` attribute. */
export function pointsOf(points: string): readonly PlanePoint[] {
  const values = numbersOf(points);
  return Array.from({ length: Math.floor(values.length / 2) }, (_unused, index) => ({
    x: values[index * 2] ?? 0,
    y: values[index * 2 + 1] ?? 0,
  }));
}

/** The number of samples along a curve. */
const CURVE_SAMPLES = 24;

/** The point a path command ends at, from the point it starts at. */
function endOf(current: PlanePoint, command: string, values: readonly number[]): PlanePoint {
  switch (command) {
    case "H":
      return { x: values[0] ?? current.x, y: current.y };
    case "V":
      return { x: current.x, y: values[0] ?? current.y };
    case "Z":
      return current;
    default:
      return { x: values.at(-2) ?? current.x, y: values.at(-1) ?? current.y };
  }
}

/** The control points of a quadratic or cubic curve command that starts at `current`, none for another command. */
function controlsOf(
  current: PlanePoint,
  command: string,
  values: readonly number[],
): readonly PlanePoint[] {
  if (command !== "Q" && command !== "C") {
    return [];
  }
  const rest = Array.from({ length: values.length / 2 }, (_unused, index) => ({
    x: values.at(index * 2) ?? 0,
    y: values.at(index * 2 + 1) ?? 0,
  }));
  return [current, ...rest];
}

/** The points of a path that bound its ink: the end points, and samples along its curves (an arc counts by its end point). */
export function pathPoints(d: string): readonly PlanePoint[] {
  const found: PlanePoint[] = [];
  let current: PlanePoint = { x: 0, y: 0 };
  for (const [command, values] of commandsOf(d)) {
    const controls = controlsOf(current, command, values);
    for (let step = 1; controls.length > 0 && step <= CURVE_SAMPLES; step += 1) {
      found.push(bezierAt(controls, step / CURVE_SAMPLES));
    }
    current = endOf(current, command, values);
    found.push(current);
  }
  return found;
}

/** A point of a Bezier curve of any degree at `t`, by de Casteljau. */
function bezierAt(controls: readonly PlanePoint[], t: number): PlanePoint {
  let points = controls;
  while (points.length > 1) {
    const previous = points;
    points = previous.slice(1).map((point, index) => {
      const before = previous.at(index) ?? point;
      return { x: before.x * (1 - t) + point.x * t, y: before.y * (1 - t) + point.y * t };
    });
  }
  return points.at(0) ?? { x: 0, y: 0 };
}

/** The points that bound the ink of one SVG shape element of a pictogram: rect, circle or path. */
function elementPoints(element: Element): readonly PlanePoint[] {
  const number = (name: string): number => Number(element.getAttribute(name) ?? "0");
  switch (element.tagName.toLowerCase()) {
    case "rect":
      return [
        { x: number("x"), y: number("y") },
        { x: number("x") + number("width"), y: number("y") + number("height") },
      ];
    case "circle":
      return [
        { x: number("cx") - number("r"), y: number("cy") - number("r") },
        { x: number("cx") + number("r"), y: number("cy") + number("r") },
      ];
    case "path":
      return pathPoints(element.getAttribute("d") ?? "");
    default:
      return [];
  }
}

/**
 * The extent of the ink of a drawing: the union of the boxes of its rects, circles and paths in the
 * coordinates of the drawing (the geometry, without the half stroke).
 *
 * @param group - The element that holds the shapes.
 * @returns The extent.
 */
export function extentOfDrawing(group: Element): Extent {
  const points = [...group.querySelectorAll("rect, circle, path")].flatMap(elementPoints);
  const left = Math.min(...points.map((point) => point.x));
  const top = Math.min(...points.map((point) => point.y));
  const right = Math.max(...points.map((point) => point.x));
  const bottom = Math.max(...points.map((point) => point.y));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}
