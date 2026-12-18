import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { entryOf } from "../lookup.js";

import type { AlarmLevel, ParaRowId } from "./alarm-catalogue.js";

/** The patient category as the setup profile writes it (D3-PWR-080). */
export type CategoryName = MonitorD3SetupProfile["general"]["patientCategory"];

/** The category key of the limits: `adu` for an adult, `ped` for a child (D3-SET-200). */
export type CategoryKey = "adu" | "ped";

/** The high and the low limit of one category; `FiCO2` has a high limit only (D3-ALM-027). */
export interface LimitValues {
  readonly high: number;
  readonly low: number | undefined;
}

/** One row of the `Para. Alarm` table in force (D3-SET-200 to D3-SET-209). */
export interface RowSettings {
  readonly enabled: boolean;
  readonly level: AlarmLevel;
  readonly adu: LimitValues;
  readonly ped: LimitValues;
}

/** The desaturation limit of each category (D3-SET-203). */
export interface DesatLimits {
  readonly adu: number;
  readonly ped: number;
}

/** The alarm settings of the profile in the shape of the profile group `alarms`. */
export type ProfileAlarms = MonitorD3SetupProfile["alarms"];

/**
 * The alarm settings in force: the profile group `alarms` taken at every switch-on (D3-ALM-010) and
 * changed only by the update functions of `alarm-settings-update.ts`. The volume and the two
 * lead-off levels are the session values (D3-ALM-150); the profile keeps its own (D3-ALM-212).
 */
export interface AlarmSettings {
  readonly rows: Readonly<Record<ParaRowId, RowSettings>>;
  readonly spo2Desat: DesatLimits;
  /** `permanent`, or the pause length in minutes (D3-SET-211). */
  readonly pauseTime: "permanent" | number;
  readonly audioOff: "enabled" | "disabled";
  readonly volume: number;
  readonly reminderTone: boolean;
  readonly reminderVolume: AlarmLevel;
  readonly latching: boolean;
  readonly showLimits: boolean;
  readonly ecgLeadOffLevel: AlarmLevel;
  readonly spo2SensorOffLevel: AlarmLevel;
  readonly toneIntervalHighS: number;
  readonly toneIntervalMediumS: number;
  readonly toneIntervalLowS: number;
}

/** The levels each row offers (D3-ALM-020 to D3-ALM-028): `PR` offers `Low` too. */
export const OFFERED_LEVELS: Readonly<Record<ParaRowId, readonly AlarmLevel[]>> = {
  hr: ["high", "medium"],
  pr: ["high", "medium", "low"],
  spo2: ["high", "medium"],
  nibpSys: ["high", "medium"],
  nibpMean: ["high", "medium"],
  nibpDia: ["high", "medium"],
  etco2: ["high", "medium"],
  fico2: ["high", "medium"],
  awrr: ["high", "medium"],
};

/** The lowest desaturation limit (D3-ALM-044). */
export const DESAT_MIN_PERCENT = 50;

/**
 * The category key of the limits.
 *
 * @param category - The patient category in force.
 * @returns `adu` or `ped`.
 */
export function categoryKeyOf(category: CategoryName): CategoryKey {
  return category === "adult" ? "adu" : "ped";
}

function rowOfProfile(row: ProfileAlarms[ParaRowId]): RowSettings {
  const { adu, ped } = row;
  return {
    enabled: row.enabled,
    level: row.level,
    adu: { high: adu.high, low: "low" in adu ? adu.low : undefined },
    ped: { high: ped.high, low: "low" in ped ? ped.low : undefined },
  };
}

/**
 * The alarm settings of a profile (D3-ALM-010): what a switch-on takes.
 *
 * @param alarms - The group `alarms` of the profile in force.
 * @returns The settings in force.
 */
export function initialAlarmSettings(alarms: ProfileAlarms): AlarmSettings {
  return {
    rows: {
      hr: rowOfProfile(alarms.hr),
      pr: rowOfProfile(alarms.pr),
      spo2: rowOfProfile(alarms.spo2),
      nibpSys: rowOfProfile(alarms.nibpSys),
      nibpMean: rowOfProfile(alarms.nibpMean),
      nibpDia: rowOfProfile(alarms.nibpDia),
      etco2: rowOfProfile(alarms.etco2),
      fico2: rowOfProfile(alarms.fico2),
      awrr: rowOfProfile(alarms.awrr),
    },
    spo2Desat: { adu: alarms.spo2Desat.adu, ped: alarms.spo2Desat.ped },
    pauseTime: alarms.pauseTime,
    audioOff: alarms.audioOff,
    volume: alarms.volume,
    reminderTone: alarms.reminderTone,
    reminderVolume: alarms.reminderVolume,
    latching: alarms.latching,
    showLimits: alarms.showLimits,
    ecgLeadOffLevel: alarms.ecgLeadOffLevel,
    spo2SensorOffLevel: alarms.spo2SensorOffLevel,
    toneIntervalHighS: alarms.toneIntervalHighS,
    toneIntervalMediumS: alarms.toneIntervalMediumS,
    toneIntervalLowS: alarms.toneIntervalLowS,
  };
}

/**
 * The limits of a row for a category.
 *
 * @param settings - The alarm settings in force.
 * @param row - The row.
 * @param category - The patient category.
 * @returns The high and the low limit.
 */
export function limitsOf(
  settings: AlarmSettings,
  row: ParaRowId,
  category: CategoryName,
): LimitValues {
  return entryOf(settings.rows, row)[categoryKeyOf(category)];
}

/**
 * Applies a change to each of the nine rows.
 *
 * @param rows - The rows.
 * @param change - What becomes of a row.
 * @returns The new rows.
 */
export function mapRows(
  rows: Readonly<Record<ParaRowId, RowSettings>>,
  change: (row: RowSettings, id: ParaRowId) => RowSettings,
): Readonly<Record<ParaRowId, RowSettings>> {
  return {
    hr: change(rows.hr, "hr"),
    pr: change(rows.pr, "pr"),
    spo2: change(rows.spo2, "spo2"),
    nibpSys: change(rows.nibpSys, "nibpSys"),
    nibpMean: change(rows.nibpMean, "nibpMean"),
    nibpDia: change(rows.nibpDia, "nibpDia"),
    etco2: change(rows.etco2, "etco2"),
    fico2: change(rows.fico2, "fico2"),
    awrr: change(rows.awrr, "awrr"),
  };
}
