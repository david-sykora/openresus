import { refractoryMsForRate } from "@openresus/waveforms";
import type { PacingOverlay } from "@openresus/waveforms";

import { PACER_PULSE_HISTORY_MS } from "./pacer-times.js";

import type { PacerPulse } from "./pacer-model.js";

/**
 * The pacing overlay of the waveform engine (waveforms.md "Device-side coupling", C3-PAC-038): the
 * pulses of the history with the capture each had when it was delivered, so that a redraw never
 * changes a past pulse. The device draws its own spikes, so the engine adds none (`spikes: false`,
 * C3-PAC-045); the capture threshold is a fixed 0 that is never used because the capture is
 * decided per pulse (C3-PAC-102).
 *
 * @param pulses - The delivered pulses, oldest first.
 * @param intensityMa - The set intensity in mA.
 * @param frequency - The set frequency in /min, for the refractory period of the demand logic.
 * @returns The overlay; `undefined` while no pulse is in the history.
 */
export function overlayOf(
  pulses: readonly PacerPulse[],
  intensityMa: number,
  frequency: number,
): PacingOverlay | undefined {
  if (pulses.length === 0) {
    return undefined;
  }
  return {
    pulseTimesMs: pulses.map((pulse) => pulse.atMs),
    currentMa: intensityMa,
    captureThresholdMa: 0,
    refractoryMs: refractoryMsForRate(frequency),
    capturedPulseTimesMs: pulses.filter((pulse) => pulse.captured).map((pulse) => pulse.atMs),
    spikes: false,
  };
}

/**
 * The pulses that stay in the history after a new one: the latest 20 s (TS-70).
 *
 * @param pulses - The pulses so far, oldest first.
 * @param pulse - The new pulse.
 * @returns The new history.
 */
export function withPulse(pulses: readonly PacerPulse[], pulse: PacerPulse): readonly PacerPulse[] {
  return [...pulses, pulse].filter((entry) => pulse.atMs - entry.atMs <= PACER_PULSE_HISTORY_MS);
}
