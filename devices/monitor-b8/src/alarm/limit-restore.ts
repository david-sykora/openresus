import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { limitSettingOf, withLimitSetting } from "./alarm-settings.js";
import { LIMIT_FIELDS } from "./limit-ranges.js";

import type { LimitField, LimitSetting } from "./alarm-settings.js";

/**
 * `Default Limits` and `Undo Settings` (B8-ALM-193, B8-ALM-194, OQ-1263): the limits and on/off states
 * of every alarm come back from the setup profile in force, and the limits from before the last
 * `Auto Limits` or `Default Limits` come back on request, without the on/off states.
 */

/** The limits of every parameter alarm at one moment, kept for `Undo Settings` (B8-ALM-194). */
export type LimitSnapshot = Readonly<Record<LimitField, LimitSetting>>;

/**
 * The limits of every parameter alarm as they are now.
 *
 * @param settings - The settings in force.
 * @returns The snapshot.
 */
export function limitSnapshotOf(settings: MonitorB8SetupProfile): LimitSnapshot {
  const {
    hr,
    hrCritical,
    spo2,
    spo2Critical,
    prSpo2,
    nibpSys,
    nibpMean,
    nibpDia,
    etco2,
    rrCo2,
    t1,
  } = settings.alarms;
  return {
    hr,
    hrCritical,
    spo2,
    spo2Critical,
    prSpo2,
    nibpSys,
    nibpMean,
    nibpDia,
    etco2,
    rrCo2,
    t1,
  };
}

/**
 * `Default Limits` (B8-ALM-193): the limits and the on/off state of every parameter alarm are those
 * of the setup profile in force; priorities, volumes and the other settings stay.
 *
 * @param settings - The settings in force.
 * @param profile - The setup profile in force (without the changes of the trainee).
 * @returns The new settings.
 */
export function applyDefaultLimits(
  settings: MonitorB8SetupProfile,
  profile: MonitorB8SetupProfile,
): MonitorB8SetupProfile {
  return LIMIT_FIELDS.reduce(
    (current, field) => withLimitSetting(current, field, limitSettingOf(profile, field)),
    settings,
  );
}

/**
 * `Undo Settings` (B8-ALM-194, OQ-1263): the limits of every alarm come back from a snapshot; the
 * on/off states stay as they are now.
 *
 * @param settings - The settings in force.
 * @param snapshot - The limits from before the last `Auto Limits` or `Default Limits`.
 * @returns The new settings.
 */
export function applyUndoLimits(
  settings: MonitorB8SetupProfile,
  snapshot: LimitSnapshot,
): MonitorB8SetupProfile {
  return LIMIT_FIELDS.reduce((current, field) => {
    const { high, low } = entryOf(snapshot, field);
    return withLimitSetting(current, field, { high, low });
  }, settings);
}
