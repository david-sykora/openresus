import { MAX_OUTPUT_MA, MAX_RATE_PPM, MIN_RATE_PPM, RATE_STEP_PPM } from "./pacer-model.js";

import type { PacerMode } from "./pacer-model.js";

/**
 * The rate one detent from the current one (D3-PAC-021): a step of 5 ppm, a detent beyond a limit
 * leaves the value at the limit (no wrap).
 *
 * @param rate - The rate in force in ppm.
 * @param delta - `1` clockwise, `-1` counter-clockwise.
 * @returns The new rate.
 */
export function steppedRate(rate: number, delta: -1 | 1): number {
  return Math.min(MAX_RATE_PPM, Math.max(MIN_RATE_PPM, rate + delta * RATE_STEP_PPM));
}

/**
 * The output one detent from the current one (D3-PAC-022, D3-SET-502): a step of `pacer.outputStep`
 * mA, a step that would pass a limit gives the limit (199 mA + 2 mA = 200 mA; no wrap).
 *
 * @param output - The output in force in mA.
 * @param step - `pacer.outputStep` in mA.
 * @param delta - `1` clockwise, `-1` counter-clockwise.
 * @returns The new output.
 */
export function steppedOutput(output: number, step: number, delta: -1 | 1): number {
  return Math.min(MAX_OUTPUT_MA, Math.max(0, output + delta * step));
}

/**
 * The other pacer mode: a detent in either direction shows it (D3-PAC-023).
 *
 * @param mode - The mode shown.
 * @returns The other mode.
 */
export function otherMode(mode: PacerMode): PacerMode {
  return mode === "demand" ? "fixed" : "demand";
}
