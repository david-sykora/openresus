import type { SetupProfile } from "../setup-profile.js";

/**
 * The age-airway settings of the CPR metronome (L15-CPR-002, L15-CPR-004) in
 * the order of the setup profile.
 */
export const CPR_SETTINGS = [
  "adultNoAirway",
  "adultAirway",
  "youthNoAirway",
  "youthAirway",
] as const;

/** An age-airway setting of the metronome. */
export type CprSetting = (typeof CPR_SETTINGS)[number];

/** What a row of the `CPR Metronome` menu selects: an age-airway setting or `Stop Metronome`. */
export type CprSelection = CprSetting | "stop";

/** The setting the metronome starts with in both modes (L15-CPR-004, L15-CPR-006). */
export const DEFAULT_CPR_SETTING: CprSetting = "adultNoAirway";

/** The metronome group of the setup profile. */
export type MetronomeSetup = SetupProfile["metronome"];

/**
 * The compressions to ventilations ratio of a setting (L15-CPR-002).
 *
 * @param setup - The metronome group of the setup profile.
 * @param setting - The age-airway setting.
 * @returns The ratio text `C:V`, for example `30:2`.
 */
export function ratioOfSetting(setup: MetronomeSetup, setting: CprSetting): string {
  switch (setting) {
    case "adultNoAirway":
      return setup.adultNoAirwayRatio;
    case "adultAirway":
      return setup.adultAirwayRatio;
    case "youthNoAirway":
      return setup.youthNoAirwayRatio;
    case "youthAirway":
      return setup.youthAirwayRatio;
  }
}

/**
 * Whether the setting has no airway: the compressions pause for the
 * ventilations (L15-CPR-003).
 *
 * @param setting - The age-airway setting.
 * @returns True for `adultNoAirway` and `youthNoAirway`.
 */
export function isNoAirway(setting: CprSetting): boolean {
  return setting === "adultNoAirway" || setting === "youthNoAirway";
}

/**
 * Whether all four ratios of the setup profile are equal: CPR then only
 * toggles the metronome without a menu (L15-CPR-005).
 *
 * @param setup - The metronome group of the setup profile.
 * @returns True when the four ratios are the same text.
 */
export function ratiosAllEqual(setup: MetronomeSetup): boolean {
  const [first, ...others] = CPR_SETTINGS.map((setting) => ratioOfSetting(setup, setting));
  return others.every((ratio) => ratio === first);
}
