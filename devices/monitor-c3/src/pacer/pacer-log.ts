import { entryOf } from "../lookup.js";

import type { PacerMode } from "./pacer-model.js";

/** Written when pacer mode is entered; the lines of the pacer are those of 09 "Events" and 13 "Event log entries" (C3-PAC-006, C3-PAC-075, OQ-740). */
export const MODE_ACTIVATED_TEXT = "Pacer mode activated";

/** Written when pacer mode is left (C3-PAC-006). */
export const MODE_DEACTIVATED_TEXT = "Pacer mode deactivated";

/** Written when the pacer is switched off with the reset (C3-PAC-086). */
export const OFF_TEXT = "Pacer off";

/** `Pacer intensity <n> mA selected`, written when an intensity selection ends with another value (PA09). */
export function intensityText(intensityMa: number): string {
  return `Pacer intensity ${String(intensityMa)} mA selected`;
}

/** `Pacer frequency <n>/min selected`, written when a frequency selection ends with another value (PA09). */
export function frequencyText(frequency: number): string {
  return `Pacer frequency ${String(frequency)}/min selected`;
}

const MODE_NAMES: Readonly<Record<PacerMode, string>> = {
  fix: "FIX",
  demand: "DEMAND",
  overdrive: "OVERDRIVE",
};

/** `Pacer mode <text> selected` with `FIX`, `DEMAND` or `OVERDRIVE` (C3-PAC-035, OQ-740). */
export function modeText(mode: PacerMode): string {
  return `Pacer mode ${entryOf(MODE_NAMES, mode)} selected`;
}

const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
const SECOND_DIGITS = 2;

/**
 * `Pacer pause <m:ss>` with the duration of the stop (C3-PAC-052, PA25, OQ-740).
 *
 * @param stoppedMs - How long the pulses were stopped, in milliseconds.
 * @returns The text of the line.
 */
export function pauseText(stoppedMs: number): string {
  const seconds = Math.floor(Math.max(0, stoppedMs) / MS_PER_SECOND);
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const rest = String(seconds % SECONDS_PER_MINUTE).padStart(SECOND_DIGITS, "0");
  return `Pacer pause ${String(minutes)}:${rest}`;
}
