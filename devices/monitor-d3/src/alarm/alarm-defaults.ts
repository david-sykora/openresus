import { entryOf } from "../lookup.js";
import { restoredFromProfile } from "./alarm-settings-update.js";
import { mapRows } from "./alarm-settings.js";

import type { ParaRowId } from "./alarm-catalogue.js";
import type { AlarmSettings, CategoryName, ProfileAlarms } from "./alarm-settings.js";
import type { TableRowId } from "./alarm-table.js";

/** Whether a row of the table is one of the nine alarm rows (the `Desat` row is not). */
export function isAlarmRow(row: TableRowId): row is ParaRowId {
  return row !== "desat";
}

/**
 * `Defaults` (D3-ALM-207, OQ-2225): `On/Off`, `Level` and the limits (with the desaturation limit) of
 * every row of the open table come back from the profile for the current category; the rows of the
 * other openings, the limits of the other category and the session values stay.
 *
 * @param settings - The alarm settings in force.
 * @param profile - The group `alarms` of the profile in force.
 * @param category - The patient category in force.
 * @param rows - The rows of the open table, all pages.
 * @returns The new settings.
 */
export function withDefaultRows(
  settings: AlarmSettings,
  profile: ProfileAlarms,
  category: CategoryName,
  rows: readonly TableRowId[],
): AlarmSettings {
  const restored = restoredFromProfile(settings, profile, category);
  return {
    ...settings,
    rows: mapRows(settings.rows, (current, id) =>
      rows.includes(id) ? entryOf(restored.rows, id) : current,
    ),
    spo2Desat: rows.includes("desat") ? restored.spo2Desat : settings.spo2Desat,
  };
}
