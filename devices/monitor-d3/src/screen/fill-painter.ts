import { computeBackingSize, drawSweepCommands, planSweep } from "@openresus/device-sdk/sweep";
import type {
  FillCommand,
  PolylineCommand,
  SweepCommand,
  SweepConfig,
  SweepContext,
  SweepState,
} from "@openresus/device-sdk/sweep";

import type { FramePainter } from "./PaintedCanvas.js";

/**
 * The capnogram row with `Wave Type` `Fill` (D3-CO2-009, OQ-2434): the SDK's sweep plan with the
 * area under each run of the trace, down to the zero line, painted in the trace colour. The runs
 * of successive frames end and begin at the same sample, so the areas are cut at device pixel
 * columns and tile without a seam.
 */

/** The x of a point on the device pixel column grid of the row (the grid starts at the left edge of the row). */
function snappedX(x: number, left: number, pixelPx: number): number {
  return left + Math.round((x - left) / pixelPx) * pixelPx;
}

/** The area under one run of the trace: from the zero line up to the points and back down. */
function areaUnder(
  command: PolylineCommand,
  config: SweepConfig,
  zeroY: number,
  pixelPx: number,
): FillCommand | undefined {
  const first = command.points.at(0);
  const last = command.points.at(-1);
  if (first === undefined || last === undefined) {
    return undefined;
  }
  const left = config.rect.x;
  const start = { x: snappedX(first.x, left, pixelPx), y: zeroY };
  const end = { x: snappedX(last.x, left, pixelPx), y: zeroY };
  return {
    kind: "fill",
    points: [
      start,
      { ...first, x: start.x },
      ...command.points.slice(1, -1),
      { ...last, x: end.x },
      end,
    ],
    colour: command.colour,
  };
}

/**
 * The commands of a frame with the area under every run of the trace added before it.
 *
 * @param commands - The commands of the sweep plan.
 * @param config - The sweep of the row.
 * @param pixelPx - The size of one device pixel of the canvas in logical px.
 * @returns The commands; the trace stays on top of its area.
 */
export function withFill(
  commands: readonly SweepCommand[],
  config: SweepConfig,
  pixelPx: number,
): readonly SweepCommand[] {
  const zeroY = config.rect.y + config.mapping.baselineY;
  return commands.flatMap((command): readonly SweepCommand[] => {
    if (command.kind !== "polyline") {
      return [command];
    }
    const area = areaUnder(command, config, zeroY, pixelPx);
    return area === undefined ? [command] : [area, command];
  });
}

/**
 * Creates the painter of the canvas of a filled capnogram row (D3-CO2-009).
 *
 * @param canvas - The canvas to size.
 * @param context - Its 2D context.
 * @returns The painter.
 */
export function createFillPainter(canvas: HTMLCanvasElement, context: SweepContext): FramePainter {
  let state: SweepState | undefined;
  let drawnConfig: SweepConfig | undefined;
  return ({ config, factors, nowMs }) => {
    const size = computeBackingSize(config.rect, factors);
    if (canvas.width !== size.width || canvas.height !== size.height) {
      // Assigning a size clears the canvas, so the next plan must start from scratch.
      canvas.width = size.width;
      canvas.height = size.height;
      state = undefined;
    }
    if (config !== drawnConfig) {
      drawnConfig = config;
      state = undefined;
    }
    const plan = planSweep(config, state, nowMs);
    drawSweepCommands(context, withFill(plan.commands, config, 1 / size.scaleX), {
      rect: config.rect,
      scaleX: size.scaleX,
      scaleY: size.scaleY,
    });
    state = plan.state;
  };
}
