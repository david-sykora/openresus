import type { PacingOverlay } from "@openresus/waveforms";

import { PACER_KEPT_MS } from "./pacer-model.js";
import { refractoryMsOf } from "./pacer-timing.js";

import type { PacerPulse, PacerState } from "./pacer-model.js";

/**
 * The pacing overlay of the waveform engine (docs/architecture/waveforms.md "Device-side
 * coupling", D3-PAC-036, D3-PAC-037): the pulse times the sweeps can still draw, the set output, the
 * refractory period of the effective rate and, per pulse, whether the snapshot flag
 * `flags.pacingCaptured` was set when the device delivered it (`capturedPulseTimesMs`). The device
 * draws its own pace markers, so the engine adds no spike (`spikes: false`, D3-PAC-038).
 * `captureThresholdMa` is a fixed 0, as in MonitorC3: with `capturedPulseTimesMs` the engine does not
 * use it, because the capture is decided by the server and recorded per pulse (D3-PAC-057).
 *
 * @param state - The pacer state.
 * @returns The overlay; `undefined` while no pulse is in the history.
 */
export function overlayOf(state: PacerState): PacingOverlay | undefined {
  const { pulses } = state;
  if (pulses.length === 0) {
    return undefined;
  }
  return {
    pulseTimesMs: pulses.map((pulse) => pulse.atMs),
    currentMa: state.output,
    captureThresholdMa: 0,
    refractoryMs: refractoryMsOf(state.rate, state.held),
    capturedPulseTimesMs: pulses.filter((pulse) => pulse.captured).map((pulse) => pulse.atMs),
    spikes: false,
  };
}

/**
 * The pulses that stay in the history after a new one: only those the sweeps can still draw
 * (TS-70, `MAX_PACE_PULSES` of the engine).
 *
 * @param pulses - The pulses so far, oldest first.
 * @param pulse - The new pulse.
 * @returns The new history.
 */
export function withPulse(pulses: readonly PacerPulse[], pulse: PacerPulse): readonly PacerPulse[] {
  return [...pulses, pulse].filter((entry) => pulse.atMs - entry.atMs <= PACER_KEPT_MS);
}

/**
 * The state with its overlay made again from its pulses, rate, output and `4:1` hold.
 *
 * @param state - The state.
 * @returns The state with a current overlay.
 */
export function withOverlay(state: PacerState): PacerState {
  return { ...state, overlay: overlayOf(state) };
}
