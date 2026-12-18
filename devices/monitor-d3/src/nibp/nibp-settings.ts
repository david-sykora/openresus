import { MONITOR_D3_NIBP_INTERVALS_MIN } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { MS_PER_MINUTE, pressureRangeOf } from "./nibp-constants.js";

import type { NibpCategory } from "./nibp-constants.js";

/** `Interval` (D3-SET-140): `manual` or a number of minutes (`2.5` is 150 s). */
export type NibpInterval = MonitorD3SetupProfile["nibp"]["interval"];

/** The choices of `Interval` in the order of the list (D3-NBP-051): `Manual` and the 15 numbers of D3-SET-140. */
export const NIBP_INTERVALS: readonly NibpInterval[] = ["manual", ...MONITOR_D3_NIBP_INTERVALS_MIN];

/**
 * Everything the trainee changes in `NIBP Setup` (D3-PWR-091): it lives in the trainee settings and
 * starts from the profile and the category at every switch-on (D3-SET-140, D3-NBP-031).
 */
export interface NibpSettings {
  /** `Interval` (D3-SET-140). */
  readonly interval: NibpInterval;
  /** `Initial Pressure` in mmHg (D3-NBP-030). */
  readonly initialPressureMmHg: number;
}

/**
 * The NIBP settings at a switch-on: `Interval` from the profile, `Initial Pressure` the factory value
 * of the category (D3-SET-140, D3-NBP-031).
 *
 * @param profile - The setup profile in force.
 * @returns The settings.
 */
export function initialNibpSettings(profile: MonitorD3SetupProfile): NibpSettings {
  const category = profile.general.patientCategory;
  return {
    interval: profile.nibp.interval,
    initialPressureMmHg: pressureRangeOf(category).factory,
  };
}

/**
 * The settings after a change of the patient category: `Initial Pressure` returns to the factory
 * value of the new category, `Interval` stays (D3-NBP-031).
 *
 * @param settings - The settings in force.
 * @param category - The category confirmed.
 * @returns The settings.
 */
export function nibpSettingsAfterCategory(
  settings: NibpSettings,
  category: NibpCategory,
): NibpSettings {
  return { ...settings, initialPressureMmHg: pressureRangeOf(category).factory };
}

/**
 * The interval in milliseconds.
 *
 * @param interval - `Interval` in force.
 * @returns Milliseconds, or `undefined` for `Manual`.
 */
export function intervalMsOf(interval: NibpInterval): number | undefined {
  return interval === "manual" ? undefined : interval * MS_PER_MINUTE;
}
