import { clipPolygonRight } from "./sweep-clip.js";

import type { LayoutRect } from "../layout.js";
import type {
  DashedLineCommand,
  EraseCommand,
  FillCommand,
  PolylineCommand,
  SweepCommand,
} from "./sweep-types.js";

/**
 * The part of the canvas 2D context the sweep needs; a real
 * `CanvasRenderingContext2D` fits, and tests pass a software surface.
 */
export interface SweepContext {
  strokeStyle: string | CanvasGradient | CanvasPattern;
  fillStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
  lineDashOffset: number;
  save(): void;
  restore(): void;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  clearRect(x: number, y: number, width: number, height: number): void;
  setLineDash(segments: number[]): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  closePath(): void;
  stroke(): void;
  fill(): void;
}

/**
 * How logical px map onto the canvas backing store. The canvas covers exactly
 * `rect`; `scaleX` and `scaleY` are backing px per logical px (see
 * `computeBackingSize`).
 */
export interface SweepView {
  /** The rectangle the canvas covers, in the coordinates of the commands. */
  readonly rect: LayoutRect;
  /** Backing px per logical px, horizontally. */
  readonly scaleX: number;
  /** Backing px per logical px, vertically. */
  readonly scaleY: number;
}

function useViewTransform(context: SweepContext, view: SweepView): void {
  context.setTransform(
    view.scaleX,
    0,
    0,
    view.scaleY,
    -view.rect.x * view.scaleX,
    -view.rect.y * view.scaleY,
  );
}

/**
 * Clears whole backing pixels only. The edges are rounded to the pixel grid
 * so that rectangles placed edge to edge clear exactly what one big rectangle
 * clears; a partly covered pixel would otherwise be cleared in part, twice.
 */
function erase(context: SweepContext, command: EraseCommand, view: SweepView): void {
  const left = Math.round((command.x - view.rect.x) * view.scaleX);
  const right = Math.round((command.x + command.width - view.rect.x) * view.scaleX);
  const top = Math.round((command.y - view.rect.y) * view.scaleY);
  const bottom = Math.round((command.y + command.height - view.rect.y) * view.scaleY);
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(left, top, right - left, bottom - top);
  useViewTransform(context, view);
}

/** Strokes every segment on its own, so a segment is composited once however frames split the run. */
function strokePolyline(context: SweepContext, command: PolylineCommand): void {
  context.strokeStyle = command.colour;
  context.lineWidth = command.lineWidth;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.setLineDash([]);
  let previous = command.points[0];
  for (const point of command.points.slice(1)) {
    if (previous !== undefined) {
      context.beginPath();
      context.moveTo(previous.x, previous.y);
      context.lineTo(point.x, point.y);
      context.stroke();
    }
    previous = point;
  }
}

function strokeDashedLine(context: SweepContext, command: DashedLineCommand): void {
  context.strokeStyle = command.colour;
  context.lineWidth = command.lineWidth;
  context.lineCap = "butt";
  context.setLineDash([command.dash.dashPx, command.dash.gapPx]);
  context.lineDashOffset = 0;
  context.beginPath();
  context.moveTo(command.x1, command.y);
  context.lineTo(command.x2, command.y);
  context.stroke();
  context.setLineDash([]);
}

/**
 * Fills a polygon once; a glyph that sticks out of the canvas is clipped by the canvas edges, never wrapped.
 * `fromX` is cut at a whole backing px, the column an erase of the same edge ends at.
 */
function fillPolygon(context: SweepContext, command: FillCommand, view: SweepView): void {
  const cutX =
    command.fromX === undefined
      ? undefined
      : view.rect.x + Math.round((command.fromX - view.rect.x) * view.scaleX) / view.scaleX;
  const points = cutX === undefined ? command.points : clipPolygonRight(command.points, cutX);
  const [first, ...rest] = points;
  if (first === undefined) {
    return;
  }
  context.fillStyle = command.colour;
  context.beginPath();
  context.moveTo(first.x, first.y);
  for (const point of rest) {
    context.lineTo(point.x, point.y);
  }
  context.closePath();
  context.fill();
}

/**
 * Runs the commands of a sweep plan on a canvas context. Drawing code works in
 * logical px: the context transform maps them to backing px. The canvas must
 * cover exactly `view.rect`, because nothing is clipped here. The context state
 * (transform, styles, dash) is restored afterwards.
 */
export function drawSweepCommands(
  context: SweepContext,
  commands: readonly SweepCommand[],
  view: SweepView,
): void {
  context.save();
  useViewTransform(context, view);
  for (const command of commands) {
    switch (command.kind) {
      case "erase":
        erase(context, command, view);
        break;
      case "polyline":
        strokePolyline(context, command);
        break;
      case "dashedLine":
        strokeDashedLine(context, command);
        break;
      case "fill":
        fillPolygon(context, command, view);
        break;
    }
  }
  context.restore();
}
