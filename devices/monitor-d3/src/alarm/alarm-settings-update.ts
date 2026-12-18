import { entryOf } from "../lookup.js";
import {
  DESAT_MIN_PERCENT,
  OFFERED_LEVELS,
  categoryKeyOf,
  initialAlarmSettings,
  limitsOf,
  mapRows,
} from "./alarm-settings.js";

import type { AlarmLevel, LimitSide, ParaRowId } from "./alarm-catalogue.js";
import type {
  AlarmSettings,
  CategoryKey,
  CategoryName,
  LimitValues,
  ProfileAlarms,
  RowSettings,
} from "./alarm-settings.js";

/** The highest alarm volume (D3-ALM-150). */
export const MAX_ALARM_VOLUME = 10;

function withRow(settings: AlarmSettings, row: ParaRowId, next: RowSettings): AlarmSettings {
  return { ...settings, rows: { ...settings.rows, [row]: next } };
}

/**
 * Switches a row `On` or `Off` (D3-ALM-006, D3-ALM-007). The HR and the PR row are never on
 * together: switching one on switches the other off in the same step (D3-ALM-030, D3-SET-201).
 *
 * @param settings - The alarm settings in force.
 * @param row - The row.
 * @param enabled - The new switch.
 * @returns The new settings.
 */
export function withRowEnabled(
  settings: AlarmSettings,
  row: ParaRowId,
  enabled: boolean,
): AlarmSettings {
  const next = withRow(settings, row, { ...entryOf(settings.rows, row), enabled });
  const partner = row === "hr" ? "pr" : row === "pr" ? "hr" : undefined;
  return enabled && partner !== undefined
    ? withRow(next, partner, { ...entryOf(next.rows, partner), enabled: false })
    : next;
}

/**
 * Sets the level of a row (D3-ALM-007, D3-ALM-035): `Too High` and `Too Low` share it. A level the
 * row does not offer changes nothing.
 *
 * @param settings - The alarm settings in force.
 * @param row - The row.
 * @param level - The new level.
 * @returns The new settings.
 */
export function withRowLevel(
  settings: AlarmSettings,
  row: ParaRowId,
  level: AlarmLevel,
): AlarmSettings {
  return entryOf(OFFERED_LEVELS, row).includes(level)
    ? withRow(settings, row, { ...entryOf(settings.rows, row), level })
    : settings;
}

/** The row with the limits of one category replaced. */
function withCategory(row: RowSettings, key: CategoryKey, limits: LimitValues): RowSettings {
  return key === "adu" ? { ...row, adu: limits } : { ...row, ped: limits };
}

/** The limits of one category of a row. */
function categoryOfRow(row: RowSettings, key: CategoryKey): LimitValues {
  return key === "adu" ? row.adu : row.ped;
}

function withSide(limits: LimitValues, side: LimitSide, value: number): LimitValues {
  return side === "high" ? { ...limits, high: value } : { ...limits, low: value };
}

/**
 * Sets one limit of one category of a row (D3-ALM-007). The ranges, the steps and the gap of the
 * table belong to the table (D3-ALM-189, D3-ALM-190); a low limit of `FiCO2` does not exist.
 *
 * @param settings - The alarm settings in force.
 * @param row - The row.
 * @param category - The category whose limit changes.
 * @param side - The high or the low limit.
 * @param value - The new limit.
 * @returns The new settings.
 */
export function withLimit(
  settings: AlarmSettings,
  row: ParaRowId,
  category: CategoryName,
  side: LimitSide,
  value: number,
): AlarmSettings {
  if (side === "low" && limitsOf(settings, row, category).low === undefined) {
    return settings;
  }
  const current = entryOf(settings.rows, row);
  const next = withSide(limitsOf(settings, row, category), side, value);
  return withRow(settings, row, withCategory(current, categoryKeyOf(category), next));
}

/**
 * Sets the desaturation limit of a category (D3-ALM-044): it stays in 50 % to the SpO2 high limit
 * minus 1, and raising it above the SpO2 low limit raises that limit to the same value in the same
 * step.
 *
 * @param settings - The alarm settings in force.
 * @param category - The category.
 * @param value - The new limit.
 * @returns The new settings.
 */
export function withDesatLimit(
  settings: AlarmSettings,
  category: CategoryName,
  value: number,
): AlarmSettings {
  const spo2 = limitsOf(settings, "spo2", category);
  const desat = Math.min(Math.max(value, DESAT_MIN_PERCENT), spo2.high - 1);
  const raised = withLimit(settings, "spo2", category, "low", Math.max(spo2.low ?? desat, desat));
  return {
    ...raised,
    spo2Desat:
      categoryKeyOf(category) === "adu"
        ? { ...settings.spo2Desat, adu: desat }
        : { ...settings.spo2Desat, ped: desat },
  };
}

/**
 * Sets the session level of `ECG Lead Off` (D3-SET-218).
 *
 * @param settings - The alarm settings in force.
 * @param level - The level.
 * @returns The new settings.
 */
export function withEcgLeadOffLevel(settings: AlarmSettings, level: AlarmLevel): AlarmSettings {
  return { ...settings, ecgLeadOffLevel: level };
}

/**
 * Sets the session level of `SpO2 Sensor Off` (D3-SET-219).
 *
 * @param settings - The alarm settings in force.
 * @param level - The level.
 * @returns The new settings.
 */
export function withSpo2SensorOffLevel(settings: AlarmSettings, level: AlarmLevel): AlarmSettings {
  return { ...settings, spo2SensorOffLevel: level };
}

/**
 * The lowest volume the settings allow: 0 with `audioOff` `enabled`, else 1 (D3-ALM-150).
 *
 * @param settings - The alarm settings in force.
 * @returns The lowest volume.
 */
export function minimumVolumeOf(settings: AlarmSettings): number {
  return settings.audioOff === "enabled" ? 0 : 1;
}

/**
 * Sets the session volume, kept inside its range (D3-ALM-150). The profile keeps its own volume.
 *
 * @param settings - The alarm settings in force.
 * @param volume - The new volume.
 * @returns The new settings.
 */
export function withVolume(settings: AlarmSettings, volume: number): AlarmSettings {
  const next = Math.min(Math.max(Math.round(volume), minimumVolumeOf(settings)), MAX_ALARM_VOLUME);
  return next === settings.volume ? settings : { ...settings, volume: next };
}

/**
 * Restores `On/Off`, `Level` and the limits of every row, with the desaturation limit, from the
 * profile for one category (D3-ALM-210, D3-ALM-207). The limits of the other category and the
 * session volume and lead-off levels stay.
 *
 * @param settings - The alarm settings in force.
 * @param profile - The group `alarms` of the profile in force.
 * @param category - The category whose limits come back.
 * @returns The new settings.
 */
export function restoredFromProfile(
  settings: AlarmSettings,
  profile: ProfileAlarms,
  category: CategoryName,
): AlarmSettings {
  const key = categoryKeyOf(category);
  const fresh = initialAlarmSettings(profile);
  return {
    ...settings,
    rows: mapRows(settings.rows, (current, id) => {
      const source = entryOf(fresh.rows, id);
      return withCategory(
        { ...current, enabled: source.enabled, level: source.level },
        key,
        categoryOfRow(source, key),
      );
    }),
    spo2Desat:
      key === "adu"
        ? { ...settings.spo2Desat, adu: fresh.spo2Desat.adu }
        : { ...settings.spo2Desat, ped: fresh.spo2Desat.ped },
  };
}
