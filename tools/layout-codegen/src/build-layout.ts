import type { LayoutElement, LayoutRect, LayoutShape } from "@openresus/device-sdk";

import { LayoutSvgError } from "./errors.js";
import { shapePathData, transformedBounds } from "./geometry.js";
import { composeTransforms, isAxisAligned, multiplyMatrices } from "./matrix.js";
import { parseSvgDocument } from "./svg-document.js";

import type { Bounds } from "./bounds.js";
import type { LayoutConfig } from "./config.js";
import type { Matrix } from "./matrix.js";
import type { SvgDocument, SvgElement } from "./svg-document.js";

/** The layout of one device in stage px. */
export interface BuiltLayout {
  readonly stage: LayoutRect;
  readonly image: LayoutRect;
  /** Sorted by ID. */
  readonly elements: readonly LayoutElement[];
}

/** The layout was computed. */
export interface BuildSuccess {
  readonly kind: "layout";
  readonly layout: BuiltLayout;
}

/** The layout cannot be computed; each problem names the element ID it concerns. */
export interface BuildFailure {
  readonly kind: "problems";
  readonly problems: readonly string[];
}

/** The layout, or the problems that prevent it. */
export type BuildResult = BuildSuccess | BuildFailure;

/** Rounding step of all coordinates in the generated layout, in stage px. */
const ROUNDING_STEP = 0.01;
const ROUNDING_FACTOR = 1 / ROUNDING_STEP;
const ELLIPSE_TAGS: readonly string[] = ["ellipse", "circle"];

/** Absorbs the float error of a half on the 0.01 grid (`87.915` is stored as `87.91499999999996`). */
const HALF_TOLERANCE = 1e-6;

function roundToStep(value: number): number {
  // `+ 0` turns a negative zero into zero so that it is never written.
  return Math.round(value * ROUNDING_FACTOR) / ROUNDING_FACTOR + 0;
}

/**
 * Where the stage lies in the reference viewport (`centredInWidth` of the configuration), and
 * what that does to the x of a box. A stage narrower than the reference viewport is centred there.
 * The browser places a transformed stage box on a whole pixel and positions what is inside it from
 * there, so the stage box is placed on `Math.round(centre)` (`roundStageOffset` of the SDK) and the
 * generated x is the absolute x in the reference viewport minus that whole offset. There the sum is
 * the absolute x again, to the last digit, so a box lands on the same layout unit as in a stage of
 * 1920 x 1080 and a transformed layer in it (the sub-stage of the screen) is rasterised with the
 * same phase (ADR 0026).
 */
interface StagePlacement {
  /** Centring offset in the reference viewport, rounded as every generated coordinate is, in px. */
  readonly shift: number;
  /** The stage offset as the stage box is placed, in whole px. */
  readonly offset: number;
}

function stagePlacement(stageWidth: number, centredInWidth: number | undefined): StagePlacement {
  const centre = ((centredInWidth ?? stageWidth) - stageWidth) / 2;
  if (centre <= 0) {
    return { shift: 0, offset: 0 };
  }
  return {
    shift: Math.round(centre * ROUNDING_FACTOR + HALF_TOLERANCE) / ROUNDING_FACTOR,
    offset: Math.round(centre),
  };
}

function placedX(absoluteX: number, placement: StagePlacement): number {
  if (placement.shift === 0) {
    return absoluteX;
  }
  // Both are decimals of at most two digits; the rounding only removes the float error.
  return Math.round((absoluteX - placement.offset) * ROUNDING_FACTOR) / ROUNDING_FACTOR + 0;
}

function roundedRect(box: Bounds): LayoutRect {
  return {
    x: roundToStep(box.minX),
    y: roundToStep(box.minY),
    width: roundToStep(box.maxX - box.minX),
    height: roundToStep(box.maxY - box.minY),
  };
}

function findUniqueElement(document: SvgDocument, id: string): SvgElement {
  const found = document.elementsById.get(id) ?? [];
  const [element, ...others] = found;
  if (element === undefined) {
    throw new LayoutSvgError("not found in the SVG");
  }
  if (others.length > 0) {
    throw new LayoutSvgError(`duplicate ID: ${String(found.length)} elements have this ID`);
  }
  return element;
}

function measureBox(
  element: SvgElement,
  tag: string,
  matrix: Matrix,
  placement: StagePlacement,
): LayoutRect {
  const absolute = roundedRect(
    transformedBounds(
      shapePathData(tag, element.attributes),
      multiplyMatrices(matrix, composeTransforms(element.transforms)),
    ),
  );
  const rect = { ...absolute, x: placedX(absolute.x, placement) };
  if (rect.width <= 0 || rect.height <= 0) {
    throw new LayoutSvgError(
      `degenerate bounding box (width ${String(rect.width)}, height ${String(rect.height)})`,
    );
  }
  return rect;
}

function isOutside(rect: LayoutRect, stage: LayoutRect): boolean {
  return (
    rect.x + rect.width <= stage.x ||
    rect.x >= stage.x + stage.width ||
    rect.y + rect.height <= stage.y ||
    rect.y >= stage.y + stage.height
  );
}

function measureHotspot(
  document: SvgDocument,
  id: string,
  viewMatrix: Matrix,
  stage: LayoutRect,
  placement: StagePlacement,
): LayoutElement {
  const element = findUniqueElement(document, id);
  const rect = measureBox(element, element.tag, viewMatrix, placement);
  if (isOutside(rect, stage)) {
    throw new LayoutSvgError(
      `lies entirely outside the stage (box ${JSON.stringify(rect)}, stage ${JSON.stringify(stage)})`,
    );
  }
  const total = multiplyMatrices(viewMatrix, composeTransforms(element.transforms));
  const shape: LayoutShape =
    ELLIPSE_TAGS.includes(element.tag) && isAxisAligned(total) ? "ellipse" : "rect";
  return { id, ...rect, shape };
}

function measureImage(
  document: SvgDocument,
  id: string,
  viewMatrix: Matrix,
  placement: StagePlacement,
): LayoutRect {
  const element = findUniqueElement(document, id);
  if (element.tag !== "image") {
    throw new LayoutSvgError(`the image element must be <image>, not <${element.tag}>`);
  }
  // An image occupies the rectangle given by its x, y, width and height like a rect.
  return measureBox(element, "rect", viewMatrix, placement);
}

function attempt<TValue>(
  id: string,
  problems: string[],
  measure: () => TValue,
): TValue | undefined {
  try {
    return measure();
  } catch (error: unknown) {
    // A problem of one element is collected so that all problems are reported together;
    // anything that is not a LayoutSvgError is a defect of the tool and is rethrown.
    if (error instanceof LayoutSvgError) {
      problems.push(`${id}: ${error.message}`);
      return undefined;
    }
    throw error;
  }
}

function stageRect(config: LayoutConfig, document: SvgDocument): LayoutRect {
  const scale = config.stage.width / document.viewBox.width;
  return {
    x: roundToStep(config.stage.x),
    y: roundToStep(config.stage.y),
    width: roundToStep(config.stage.width),
    height: roundToStep(document.viewBox.height * scale),
  };
}

function viewMatrixOf(
  config: LayoutConfig,
  document: SvgDocument,
  placement: StagePlacement,
): Matrix {
  const scale = config.stage.width / document.viewBox.width;
  return {
    a: scale,
    b: 0,
    c: 0,
    d: scale,
    // Measured in the reference viewport (the stage shifted by its centring offset), see `placedX`.
    e: config.stage.x + placement.shift - document.viewBox.x * scale,
    f: config.stage.y - document.viewBox.y * scale,
  };
}

/**
 * Computes the layout of a device from its SVG text.
 *
 * The view box is mapped uniformly onto the stage rectangle. Every declared element is
 * measured from its exact geometry after all transforms and rounded to 0.01 px.
 * Problems are collected for all elements before the function returns.
 */
export function buildLayout(config: LayoutConfig, svgText: string): BuildResult {
  let document: SvgDocument;
  try {
    document = parseSvgDocument(svgText);
  } catch (error: unknown) {
    // A broken SVG is a problem of the asset (exit code 1), reported with its reason.
    if (error instanceof LayoutSvgError) {
      return { kind: "problems", problems: [error.message] };
    }
    throw error;
  }
  const stage = stageRect(config, document);
  const placement = stagePlacement(config.stage.width, config.centredInWidth);
  const viewMatrix = viewMatrixOf(config, document, placement);
  const problems: string[] = [];
  const image = attempt(config.imageElementId, problems, () =>
    measureImage(document, config.imageElementId, viewMatrix, placement),
  );
  const measured = config.elements.map((id) =>
    attempt(id, problems, () => measureHotspot(document, id, viewMatrix, stage, placement)),
  );
  if (image === undefined || problems.length > 0) {
    return { kind: "problems", problems };
  }
  const elements = measured
    .filter((element): element is LayoutElement => element !== undefined)
    .sort((left, right) => left.id.localeCompare(right.id, "en"));
  return { kind: "layout", layout: { stage, image, elements } };
}
