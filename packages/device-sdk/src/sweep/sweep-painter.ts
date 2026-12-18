import { computeBackingSize } from "./backing-size.js";
import { drawSweepCommands } from "./draw-commands.js";
import { planSweep } from "./plan-sweep.js";

import type { BackingFactors } from "./backing-size.js";
import type { SweepContext } from "./draw-commands.js";
import type { SweepConfig, SweepState } from "./sweep-types.js";

/** Everything one repaint needs. */
export interface SweepPaintInputs {
  /** The sweep channel. A different object (not an equal one) starts a full redraw. */
  readonly config: SweepConfig;
  /** The scale factors that decide the backing store size. */
  readonly factors: BackingFactors;
  /** Current time from the injected clock, in ms. */
  readonly nowMs: number;
}

/** Repaints one canvas. */
export interface SweepPainter {
  /**
   * Draws what changed since the previous call. Recreates the backing store
   * when its size changes and redraws the whole sweep after that, after a new
   * `config` object and after a long gap in time.
   */
  paint(inputs: SweepPaintInputs): void;
}

/**
 * Creates the painter of one canvas.
 *
 * @param canvas - The canvas to size.
 * @param context - Its 2D context.
 * @throws SweepError `INVALID_SCALE` from `paint` for an unusable size or factor.
 */
export function createSweepPainter(canvas: HTMLCanvasElement, context: SweepContext): SweepPainter {
  let state: SweepState | undefined;
  let drawnConfig: SweepConfig | undefined;
  return {
    paint(inputs: SweepPaintInputs): void {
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
      drawSweepCommands(context, plan.commands, {
        rect: config.rect,
        scaleX: size.scaleX,
        scaleY: size.scaleY,
      });
      state = plan.state;
    },
  };
}
