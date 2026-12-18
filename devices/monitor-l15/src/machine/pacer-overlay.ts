import { refractoryMsForRate } from "@openresus/waveforms";
import type { PacingOverlay } from "@openresus/waveforms";

import { PACER_PULSE_HISTORY_MS } from "./constants.js";
import { effectiveRateBpm } from "./pacer-timing.js";

import type { MachineContext } from "./context.js";
import type { PacerContext } from "./pacer-context.js";

/**
 * The refractory period of the pacer after a paced or sensed beat at its effective rate (L15-PAC-004,
 * OQ-072); the pacing overlay and the signal history of the 12-lead use this one value.
 *
 * @param pacer - The pacer context.
 * @returns The refractory period in whole milliseconds.
 */
export function pacerRefractoryMs(pacer: PacerContext): number {
  return refractoryMsForRate(effectiveRateBpm(pacer.rateBpm, pacer.paused));
}

/**
 * The pacing overlay that the drawing and the sensing read (waveforms.md, "Device-side coupling"):
 * the pulses of the history with the capture each had when it was delivered, so that a
 * redraw never changes a past pulse.
 *
 * @param context - The machine context.
 * @returns The overlay; `undefined` when the history holds no pulse (nothing to draw or sense).
 */
export function pacingOverlayOf(context: MachineContext): PacingOverlay | undefined {
  const { pacer, patient } = context;
  const fromMs = context.clock.now() - PACER_PULSE_HISTORY_MS;
  const pulses = pacer.pulses.filter((pulse) => pulse.atMs >= fromMs);
  if (pulses.length === 0) {
    return undefined;
  }
  return {
    pulseTimesMs: pulses.map((pulse) => pulse.atMs),
    currentMa: pacer.currentMa,
    captureThresholdMa: patient?.pacingResponse.captureThresholdMa ?? 0,
    refractoryMs: pacerRefractoryMs(pacer),
    capturedPulseTimesMs: pulses.filter((pulse) => pulse.captured).map((pulse) => pulse.atMs),
  };
}
