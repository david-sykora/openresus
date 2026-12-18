import { svgPathBbox } from "svg-path-bbox";
import svgPath from "svgpath";

import { arcBounds } from "./arc.js";
import { unionBounds } from "./bounds.js";
import { LayoutSvgError } from "./errors.js";
import { parseNumber, parseNumberList } from "./numbers.js";

import type { Bounds } from "./bounds.js";
import type { Matrix } from "./matrix.js";

/** Attributes of an SVG element by name (namespace prefixes included, for example `editor:label`). */
export type SvgAttributes = ReadonlyMap<string, string>;

/** Element types whose geometry can be measured. */
export const SHAPE_TAGS: readonly string[] = [
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polygon",
  "polyline",
];

function numberAttribute(attributes: SvgAttributes, name: string, fallback?: number): number {
  const text = attributes.get(name);
  if (text === undefined) {
    if (fallback === undefined) {
      throw new LayoutSvgError(`missing attribute "${name}"`);
    }
    return fallback;
  }
  const value = parseNumber(text.trim());
  if (value === undefined) {
    throw new LayoutSvgError(`attribute "${name}" is not a plain number: "${text}"`);
  }
  return value;
}

function sizeAttribute(attributes: SvgAttributes, name: string): number {
  const value = numberAttribute(attributes, name);
  if (value < 0) {
    throw new LayoutSvgError(`attribute "${name}" must not be negative: ${String(value)}`);
  }
  return value;
}

/** The corner radius of a `rect` does not change its bounding box, so it is ignored. */
function rectPath(attributes: SvgAttributes): string {
  const x = numberAttribute(attributes, "x", 0);
  const y = numberAttribute(attributes, "y", 0);
  const width = sizeAttribute(attributes, "width");
  const height = sizeAttribute(attributes, "height");
  return `M ${String(x)} ${String(y)} h ${String(width)} v ${String(height)} h ${String(-width)} Z`;
}

/** Two half ellipses that together form the full ellipse. */
function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  const left = `${String(cx - rx)} ${String(cy)}`;
  const right = `${String(cx + rx)} ${String(cy)}`;
  const radii = `${String(rx)} ${String(ry)} 0 1 0`;
  return `M ${left} A ${radii} ${right} A ${radii} ${left} Z`;
}

function linePath(attributes: SvgAttributes): string {
  const from = `${String(numberAttribute(attributes, "x1", 0))} ${String(numberAttribute(attributes, "y1", 0))}`;
  const to = `${String(numberAttribute(attributes, "x2", 0))} ${String(numberAttribute(attributes, "y2", 0))}`;
  return `M ${from} L ${to}`;
}

function pointsPath(attributes: SvgAttributes, close: boolean): string {
  const values = parseNumberList(attributes.get("points") ?? "", 'attribute "points"');
  if (values.length < 4 || values.length % 2 !== 0) {
    throw new LayoutSvgError(
      `attribute "points" needs at least two x,y pairs, got ${String(values.length)} number(s)`,
    );
  }
  const commands = values.map((value, index) =>
    index % 2 === 0 ? `${index === 0 ? "M" : "L"} ${String(value)}` : String(value),
  );
  return `${commands.join(" ")}${close ? " Z" : ""}`;
}

/**
 * Describes the geometry of a shape element as SVG path data, so that all shapes are
 * measured by the same code (curves and arcs included).
 *
 * @throws LayoutSvgError when the element type is not supported or an attribute is invalid.
 */
export function shapePathData(tag: string, attributes: SvgAttributes): string {
  switch (tag) {
    case "path":
      return attributes.get("d") ?? "";
    case "rect":
      return rectPath(attributes);
    case "circle": {
      const radius = sizeAttribute(attributes, "r");
      return ellipsePath(
        numberAttribute(attributes, "cx", 0),
        numberAttribute(attributes, "cy", 0),
        radius,
        radius,
      );
    }
    case "ellipse":
      return ellipsePath(
        numberAttribute(attributes, "cx", 0),
        numberAttribute(attributes, "cy", 0),
        sizeAttribute(attributes, "rx"),
        sizeAttribute(attributes, "ry"),
      );
    case "line":
      return linePath(attributes);
    case "polygon":
      return pointsPath(attributes, true);
    case "polyline":
      return pointsPath(attributes, false);
    default:
      throw new LayoutSvgError(`unsupported element type <${tag}>`);
  }
}

/** svgpath records the first parse error on the object without throwing. */
function parseError(path: object): string | undefined {
  return "err" in path && typeof path.err === "string" && path.err !== "" ? path.err : undefined;
}

/**
 * Exact bounding box of path data after applying `matrix`, in the target coordinate system.
 * Lines and Bézier curves are measured analytically by `svg-path-bbox`; elliptical arcs,
 * which that library approximates with cubic curves, are measured exactly by `arcBounds`.
 *
 * @throws LayoutSvgError when the path data is invalid or has no geometry.
 */
export function transformedBounds(pathData: string, matrix: Matrix): Bounds {
  if (pathData.trim() === "") {
    throw new LayoutSvgError("path data is empty");
  }
  const transformed = svgPath(pathData).matrix([
    matrix.a,
    matrix.b,
    matrix.c,
    matrix.d,
    matrix.e,
    matrix.f,
  ]);
  const arcs: Bounds[] = [];
  const withoutArcs = transformed
    .abs()
    .unshort()
    .iterate((segment, _index, x, y) => {
      if (segment[0] !== "A") {
        return undefined;
      }
      const [, rx, ry, rotationDegrees, largeArc, sweep, endX, endY] = segment;
      arcs.push(
        arcBounds(
          { x, y },
          {
            rx,
            ry,
            rotationDegrees,
            largeArc: largeArc !== 0,
            sweep: sweep !== 0,
            end: { x: endX, y: endY },
          },
        ),
      );
      return ["L", endX, endY];
    });
  const error = parseError(withoutArcs);
  if (error !== undefined) {
    throw new LayoutSvgError(`invalid path data: ${error}`);
  }
  const [minX, minY, maxX, maxY] = svgPathBbox(withoutArcs.toString());
  if (![minX, minY, maxX, maxY].every(Number.isFinite)) {
    throw new LayoutSvgError("path data has no geometry");
  }
  return unionBounds({ minX, minY, maxX, maxY }, arcs);
}
