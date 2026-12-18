import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { entryOf } from "../lookup.js";

import type { FixedPriority, PriorityField } from "./alarm-catalogue.js";

/**
 * The alarm settings in force: the `alarms` group of the settings in force of the machine, which is
 * the setup profile at every switch-on (B8-ALM-005) and is kept over a restart within the retention
 * of B8-PWR-045 (B8-ALM-201). There is no second copy: the trainee's changes go through the same
 * settings (B8-PWR-050).
 */
export type AlarmSettings = MonitorB8SetupProfile["alarms"];

/** The limits of one parameter alarm: whether it is on, the high and the low limit (B8-SET-200 to B8-SET-210). */
export type LimitSetting = AlarmSettings["hr"];

/** The parameter alarms that have limits, named as the fields of the setup profile. */
export type LimitField =
  | "hr"
  | "hrCritical"
  | "spo2"
  | "spo2Critical"
  | "prSpo2"
  | "nibpSys"
  | "nibpMean"
  | "nibpDia"
  | "etco2"
  | "rrCo2"
  | "t1";

/** Which alarms latch (B8-SET-229). */
export type LatchingSetting = AlarmSettings["latching"];

/** The alarm settings in force of a machine's settings. */
export function alarmSettingsOf(settings: MonitorB8SetupProfile): AlarmSettings {
  return settings.alarms;
}

/**
 * The limits and the on/off state of one parameter alarm.
 *
 * @param settings - The settings in force.
 * @param field - The parameter alarm.
 * @returns The limit setting of the alarm.
 */
export function limitSettingOf(settings: MonitorB8SetupProfile, field: LimitField): LimitSetting {
  return entryOf<LimitField, LimitSetting>(settings.alarms, field);
}

/**
 * New settings with other limits and on/off state of one parameter alarm (B8-ALM-006). The machine
 * applies them like every setting, and every alarm is evaluated with them at once; the limit
 * ranges and steps are the business of the menus (B8-ALM-186).
 *
 * @param settings - The settings in force.
 * @param field - The parameter alarm.
 * @param change - The fields of the limit setting to change.
 * @returns The new settings.
 */
export function withLimitSetting(
  settings: MonitorB8SetupProfile,
  field: LimitField,
  change: Partial<LimitSetting>,
): MonitorB8SetupProfile {
  const { alarms } = settings;
  return {
    ...settings,
    alarms: { ...alarms, [field]: { ...limitSettingOf(settings, field), ...change } },
  };
}

/**
 * New settings with another priority of an alarm (B8-ALM-006). An active alarm takes the new
 * priority at once; a priority that the field does not allow is the business of the menus
 * (B8-ALM-168).
 *
 * @param settings - The settings in force.
 * @param field - The priority field.
 * @param priority - The new priority.
 * @returns The new settings.
 */
export function withPriority(
  settings: MonitorB8SetupProfile,
  field: PriorityField,
  priority: FixedPriority,
): MonitorB8SetupProfile {
  const { alarms } = settings;
  return {
    ...settings,
    alarms: { ...alarms, priority: { ...alarms.priority, [field]: priority } },
  };
}

/**
 * New settings with another audio-off group (B8-ALM-150, B8-ALM-154, B8-SET-227): the group of the
 * settings in force changes at once, and it is kept over a mains loss like every setting
 * (B8-ALM-201).
 *
 * @param settings - The settings in force.
 * @param group - The group, `none` for none.
 * @returns The new settings.
 */
export function withAudioOffGroup(
  settings: MonitorB8SetupProfile,
  group: AlarmSettings["audioOffGroup"],
): MonitorB8SetupProfile {
  return { ...settings, alarms: { ...settings.alarms, audioOffGroup: group } };
}
