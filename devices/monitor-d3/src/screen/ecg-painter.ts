import { computeBackingSize, drawSweepCommands, planSweep } from "@openresus/device-sdk/sweep";
import type {
  BackingFactors,
  SweepConfig,
  SweepContext,
  SweepState,
} from "@openresus/device-sdk/sweep";

import { withDashes } from "./ecg-dashes.js";

import type { Trace } from "../monitoring/ecg-trace.js";

/** Everything one repaint of an ECG row needs. */
export interface EcgPaintInputs {
  /** The sweep channel. A different object starts a full redraw. */
  readonly config: SweepConfig;
  /** The history of the row: the times at which it had no valid signal are written as dashes (D3-ECG-027). */
  readonly trace: Trace;
  /** The scale factors that decide the backing store size. */
  readonly factors: BackingFactors;
  /** Current time from the injected clock, in ms. */
  readonly nowMs: number;
}

/** Repaints the canvas of an ECG row. */
export interface EcgPainter {
  /** Draws what changed since the previous call; the whole sweep after a new config, a new backing size or a long gap. */
  paint(inputs: EcgPaintInputs): void;
}

/** Whether the planned commands redraw the whole sweep: they start by erasing the whole rectangle. */
function isFullRedraw(
  commands: ReturnType<typeof planSweep>["commands"],
  config: SweepConfig,
): boolean {
  const [first] = commands;
  return first?.kind === "erase" && first.width >= config.rect.width && first.x === config.rect.x;
}

/**
 * Creates the painter of the canvas of an ECG row: the SDK's sweep plan with the dashed line of the
 * times without a valid signal (D3-ECG-027). The SDK's own painter draws a row that is not valid as
 * a dashed line over the whole band at once; this one writes it from the write position on.
 *
 * @param canvas - The canvas to size.
 * @param context - Its 2D context.
 * @returns The painter.
 */
export function createEcgPainter(canvas: HTMLCanvasElement, context: SweepContext): EcgPainter {
  let state: SweepState | undefined;
  let drawnConfig: SweepConfig | undefined;
  return {
    paint(inputs: EcgPaintInputs): void {
      const { config, factors, nowMs } = inputs;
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
      const previousMs =
        state === undefined || isFullRedraw(plan.commands, config) ? undefined : state.nowMs;
      drawSweepCommands(
        context,
        withDashes(plan.commands, {
          config,
          trace: inputs.trace,
          previousMs,
          nowMs: plan.state.nowMs,
          pixelPx: 1 / size.scaleX,
        }),
        { rect: config.rect, scaleX: size.scaleX, scaleY: size.scaleY },
      );
      state = plan.state;
    },
  };
}
