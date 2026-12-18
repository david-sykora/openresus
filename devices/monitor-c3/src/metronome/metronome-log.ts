import { modeTextOf, patientOf } from "./metronome-pattern.js";

import type { MetronomeMode } from "./metronome-model.js";

/** The text of a metronome that is off in the event log (C3-CPR-019). */
const OFF_TEXT = "off";

/**
 * The line of the event log when the metronome starts or changes its mode: `Metronome adult
 * 30:2`, `Metronome child cont.` (C3-CPR-019, OQ-798).
 *
 * @param mode - The mode that runs from now on.
 * @returns The text.
 */
export function modeLogText(mode: MetronomeMode): string {
  return `Metronome ${patientOf(mode)} ${modeTextOf(mode)}`;
}

/**
 * The line of the event log when the metronome stops: the patient of the last mode and
 * `off` (C3-CPR-019, OQ-798).
 *
 * @param lastMode - The mode that was set when it stopped.
 * @returns The text.
 */
export function stopLogText(lastMode: MetronomeMode): string {
  return `Metronome ${patientOf(lastMode)} ${OFF_TEXT}`;
}
