import { DEFAULT_CPR_SETTING } from "../metronome/index.js";

import type { CprSetting } from "../metronome/index.js";

/**
 * What the metronome region remembers (13-statechart, `metronome`, "Context"):
 * the setting and the tocks of the cycle in progress. The ratio is read from
 * the setup profile by the setting (L15-CPR-002), so it is not stored. Whether
 * the metronome runs, pauses for the ventilations or is silenced is the state of
 * the region.
 */
export interface MetronomeContext {
  /** The active age-airway setting. */
  readonly setting: CprSetting;
  /** Tocks played in the cycle in progress. */
  readonly compressionCount: number;
  /** Clock time in milliseconds of the first tock of the cycle in progress; `undefined` while no cycle runs. */
  readonly cycleStartedAtMs: number | undefined;
}

/**
 * The context of a metronome that has not started.
 *
 * @returns Adult no airway and no tock played.
 */
export function initialMetronome(): MetronomeContext {
  return { setting: DEFAULT_CPR_SETTING, compressionCount: 0, cycleStartedAtMs: undefined };
}
