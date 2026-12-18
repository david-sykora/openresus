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

/** The bounding box of a shape of the art, in art units. */
export interface Box {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

/** A point of the art, in art units. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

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

/**
 * The bounding box of a `rect`, an `ellipse` or a `path` of the art (a path by the end points of its
 * commands and the control points of its `Q` commands, which are within a unit of the outline for the
 * glyphs of the art; the arcs of the rounded shapes end on their extremes).
 *
 * @param element - The shape.
 * @returns The box in art units.
 * @throws Error for any other element.
 */
export function boxOf(element: Element): Box {
  if (element.tagName === "rect") {
    const x = numberAttribute(element, "x");
    const y = numberAttribute(element, "y");
    return {
      minX: x,
      maxX: x + numberAttribute(element, "width"),
      minY: y,
      maxY: y + numberAttribute(element, "height"),
    };
  }
  if (element.tagName === "ellipse") {
    const cx = numberAttribute(element, "cx");
    const cy = numberAttribute(element, "cy");
    const rx = numberAttribute(element, "rx");
    const ry = numberAttribute(element, "ry");
    return { minX: cx - rx, maxX: cx + rx, minY: cy - ry, maxY: cy + ry };
  }
  if (element.tagName === "path") {
    return pathExtent(element);
  }
  throw new Error(`No box for ${element.tagName}`);
}

/**
 * The centre of the box of a shape.
 *
 * @param element - A `rect`, `ellipse` or `path`.
 * @returns The centre in art units.
 */
export function centreOf(element: Element): Point {
  const box = boxOf(element);
  return { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
}

/** One command of a path with its numbers (absolute commands only, as the art uses them). */
export interface PathCommand {
  readonly command: string;
  readonly values: readonly number[];
}

/**
 * The commands of the `d` attribute of a path, each with its numbers; used for the shell, the
 * crease and the skirt of the art, whose arcs `boxOf` does not read.
 *
 * @param path - A `path` element.
 * @returns The commands in order.
 */
export function pathCommands(path: Element): readonly PathCommand[] {
  return commandsOf(path.getAttribute("d") ?? "");
}

/** The commands of path data (see {@link pathCommands}). */
function commandsOf(data: string): readonly PathCommand[] {
  return [...data.matchAll(/([A-Za-z])([^A-Za-z]*)/gu)].map((match) => ({
    command: match[1] ?? "",
    values: (match[2] ?? "").match(/-?\d+\.?\d*/gu)?.map(Number) ?? [],
  }));
}

/** The point a path command ends at, given the point it starts at (`H` and `V` change one axis, `A` ends at its last two numbers, `Z` has no numbers and stays, the others end at their last pair). */
function endOf(command: string, values: readonly number[], from: Point): Point {
  switch (command) {
    case "H":
      return { x: values[0] ?? from.x, y: from.y };
    case "V":
      return { x: from.x, y: values[0] ?? from.y };
    case "A":
      return { x: values[5] ?? from.x, y: values[6] ?? from.y };
    default:
      return { x: values.at(-2) ?? from.x, y: values.at(-1) ?? from.y };
  }
}

/** The control points of the commands that have them: the first pair of every `Q` command, with its start. */
function controlPointsOf(command: PathCommand): readonly Point[] {
  return command.command === "Q" ? [{ x: command.values[0] ?? 0, y: command.values[1] ?? 0 }] : [];
}

/**
 * The extent of a path of absolute `M`, `L`, `H`, `V`, `A`, `Q` and `Z` commands: the end points of
 * its commands, with the control points of `Q` commands.
 *
 * @param path - A `path` element.
 * @returns The box in art units.
 */
export function pathExtent(path: Element): Box {
  return extentOfData(path.getAttribute("d") ?? "");
}

/**
 * The extent of path data (see {@link pathExtent}).
 *
 * @param data - The `d` attribute text.
 * @returns The box in art units.
 */
export function extentOfData(data: string): Box {
  const points: Point[] = [];
  let at: Point = { x: 0, y: 0 };
  for (const command of commandsOf(data)) {
    at = endOf(command.command, command.values, at);
    points.push(at, ...controlPointsOf(command));
  }
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}
