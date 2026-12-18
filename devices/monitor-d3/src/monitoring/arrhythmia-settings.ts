import type { PatientCategory } from "../machine/trainee-settings.js";
import type { ArrhThresholds, EcgSettings } from "./ecg-settings.js";

/** The thresholds of the category in force as the alarm system reads them. */
export interface ThresholdsInForce {
  readonly asystoleDelayS: number;
  readonly vtachRateBpm: number;
  readonly vbrdRateBpm: number;
  readonly extremeTachyBpm: number;
  readonly extremeBradyBpm: number;
}

/**
 * The thresholds in force for a category (D3-ECG-094, D3-SET-110 to D3-SET-116): `Extreme Tachy`
 * and `Extreme Brady` show and use the value of the current category.
 *
 * @param settings - The ECG settings in force.
 * @param category - The patient category in force.
 * @returns The five thresholds the alarm system reads.
 */
export function thresholdsInForce(
  settings: EcgSettings,
  category: PatientCategory,
): ThresholdsInForce {
  const { thresholds } = settings;
  const pediatric = category === "pediatric";
  return {
    asystoleDelayS: thresholds.asystoleDelayS,
    vtachRateBpm: thresholds.vtachRateBpm,
    vbrdRateBpm: thresholds.vbrdRateBpm,
    extremeTachyBpm: pediatric ? thresholds.extremeTachyPedBpm : thresholds.extremeTachyAduBpm,
    extremeBradyBpm: pediatric ? thresholds.extremeBradyPedBpm : thresholds.extremeBradyAduBpm,
  };
}

/** The five thresholds that apply at once (D3-ECG-094). */
export type ThresholdKey =
  "asystoleDelayS" | "vtachRateBpm" | "vbrdRateBpm" | "extremeTachy" | "extremeBrady";

/** The change of the thresholds one item makes: the extremes change the value of the category in force. */
function thresholdChange(
  key: ThresholdKey,
  value: number,
  pediatric: boolean,
): Partial<ArrhThresholds> {
  switch (key) {
    case "asystoleDelayS":
      return { asystoleDelayS: value };
    case "vtachRateBpm":
      return { vtachRateBpm: value };
    case "vbrdRateBpm":
      return { vbrdRateBpm: value };
    case "extremeTachy":
      return pediatric ? { extremeTachyPedBpm: value } : { extremeTachyAduBpm: value };
    case "extremeBrady":
      return pediatric ? { extremeBradyPedBpm: value } : { extremeBradyAduBpm: value };
  }
}

/**
 * Sets one threshold (D3-ECG-094): the extremes change the value of the category in force.
 *
 * @param settings - The ECG settings in force.
 * @param key - The threshold.
 * @param value - The new value, in the range of the item.
 * @param category - The patient category in force.
 * @returns The new settings.
 */
export function withThreshold(
  settings: EcgSettings,
  key: ThresholdKey,
  value: number,
  category: PatientCategory,
): EcgSettings {
  const change = thresholdChange(key, value, category === "pediatric");
  return { ...settings, thresholds: { ...settings.thresholds, ...change } };
}

/** The range and step of a numeric item of `Arrh. Threshold` (D3-ECG-093). */
export interface ThresholdRange {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** `PVCs High` 1 to 10 (D3-ECG-093). */
export const PVCS_HIGH_RANGE: ThresholdRange = { min: 1, max: 10, step: 1 };
/** `Asystole Delay` 3 to 10 s. */
export const ASYSTOLE_DELAY_RANGE: ThresholdRange = { min: 3, max: 10, step: 1 };
/** `Tachy` and `Extreme Tachy` 60 to 300 bpm in steps of 5. */
export const TACHY_RANGE: ThresholdRange = { min: 60, max: 300, step: 5 };
/** `Brady` and `Extreme Brady` 15 to 120 bpm in steps of 5. */
export const BRADY_RANGE: ThresholdRange = { min: 15, max: 120, step: 5 };
/** `Multif. PVCs Window` 3 to 31. */
export const MULTIF_WINDOW_RANGE: ThresholdRange = { min: 3, max: 31, step: 1 };
/** `V-Tach Rate` 100 to 200 bpm in steps of 5. */
export const VTACH_RATE_RANGE: ThresholdRange = { min: 100, max: 200, step: 5 };
/** `V-Tach PVCs` and `Vbrd PVCs` 3 to 99. */
export const PVCS_COUNT_RANGE: ThresholdRange = { min: 3, max: 99, step: 1 };
/** `Vbrd Rate` 15 to 60 bpm in steps of 5. */
export const VBRD_RATE_RANGE: ThresholdRange = { min: 15, max: 60, step: 5 };

/** The `Pause Time` choices in seconds (D3-ECG-093). */
export const PAUSE_TIMES_S: readonly number[] = [1.5, 2, 2.5];

/**
 * The factory values the items that feed no alarm show (D3-ECG-094), working defaults (OQ-2426).
 */
export const NO_ALARM_FACTORY = {
  pvcsHigh: 10,
  multifWindow: 15,
  vtachPvcs: 6,
  pauseTimeS: 2,
  vbrdPvcs: 5,
} as const;

/** The factory values of `Tachy` and `Brady`, which show the value of the category in force (D3-ECG-094, OQ-2426). */
export interface RateFactory {
  readonly tachyBpm: number;
  readonly bradyBpm: number;
}

const ADULT_RATE_FACTORY: RateFactory = { tachyBpm: 120, bradyBpm: 50 };
const PEDIATRIC_RATE_FACTORY: RateFactory = { tachyBpm: 160, bradyBpm: 75 };

/**
 * The factory values of `Tachy` and `Brady` for a category (OQ-2426); they feed no alarm.
 *
 * @param category - The patient category in force.
 * @returns The two rates in bpm.
 */
export function rateFactoryOf(category: PatientCategory): RateFactory {
  return category === "pediatric" ? PEDIATRIC_RATE_FACTORY : ADULT_RATE_FACTORY;
}
