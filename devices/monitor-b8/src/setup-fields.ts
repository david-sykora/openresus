import { schemaAt, schemaChoiceValues } from "@openresus/device-sdk";
import type { SetupFieldControl, SetupFieldDescriptor } from "@openresus/device-sdk";
import { MonitorB8SetupProfileSchema } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { LIMIT_FIELD_ROWS } from "./setup-field-rows-limits.js";
import { FIELD_ROWS } from "./setup-field-rows.js";

import type { SetupFieldRow } from "./setup-field-row.js";

/**
 * A segmented control is a convenience of the settings form for a short closed
 * list. Longer lists use a select. The limit is not device behaviour.
 */
const SEGMENTED_CHOICE_LIMIT = 4;

/**
 * Leaves that are a whole number, a decimal or `off`: the upper and the lower limit of every alarm.
 * The schema has no closed list for them, so the control cannot be inferred, and the form has no
 * control for "a number or off" (OQ-796, as for MonitorC3). They use `number` until it is decided.
 */
const NUMBER_OR_OFF_PATHS: ReadonlySet<string> = new Set(
  LIMIT_FIELD_ROWS.map((row) => row.path).filter((path) => !path.endsWith(".enabled")),
);

/**
 * Fields an instructor changes often: the simulation group, and the fields in which the built-in
 * training profiles differ from `factory` (B8-SET-041, B8-SET-042). Every other leaf is rare.
 */
const COMMON_PATHS: ReadonlySet<string> = new Set([
  "general.profileName",
  "ecg.beatVolume",
  "alarms.hr.enabled",
  "alarms.hr.high",
  "alarms.hr.low",
  "alarms.spo2.enabled",
  "alarms.spo2.high",
  "alarms.spo2.low",
  "alarms.nibpSys.enabled",
  "alarms.nibpSys.high",
  "alarms.nibpSys.low",
  "alarms.rrCo2.enabled",
  "alarms.rrCo2.high",
  "alarms.rrCo2.low",
  "alarms.t1.enabled",
  "alarms.t1.high",
  "alarms.t1.low",
  "simulation.mains",
  "simulation.startMode",
]);

/**
 * The control a settings form uses for one leaf. Choice lists are not copied here: a segmented or
 * select control reads them with `schemaChoiceValues`.
 *
 * @param path - Dot path of the leaf.
 * @returns The control.
 */
function controlOf(path: string): SetupFieldControl {
  if (NUMBER_OR_OFF_PATHS.has(path)) {
    return "number";
  }
  const field = schemaAt(MonitorB8SetupProfileSchema, path);
  if (field?.type === "boolean") {
    return "toggle";
  }
  if (field?.type === "number") {
    return "number";
  }
  const choices = schemaChoiceValues(MonitorB8SetupProfileSchema, path);
  if (choices.length === 0) {
    return "text";
  }
  return choices.length <= SEGMENTED_CHOICE_LIMIT ? "segmented" : "select";
}

/**
 * The fields the form greys out for every profile: the alarm tone set has one value, `legacy`
 * (B8-SET-301, OQ-1340), so the form shows it and cannot change it.
 *
 * @param path - Dot path of the leaf.
 * @returns The predicate, or `undefined` for a field that is always enabled.
 */
function enabledWhenOf(path: string): ((profile: MonitorB8SetupProfile) => boolean) | undefined {
  if (path === "sounds.alarmToneSet") {
    return (): boolean => false;
  }
  return undefined;
}

/**
 * The descriptor of one leaf: the control from the schema, the group from the path, the frequency
 * and the moment of application from the rules of the specification.
 *
 * @param row - The leaf with its requirement and label.
 * @returns The descriptor.
 */
function descriptorOf(row: SetupFieldRow): SetupFieldDescriptor<MonitorB8SetupProfile> {
  const enabledWhen = enabledWhenOf(row.path);
  const group = row.path.split(".")[0] ?? row.path;
  return {
    path: row.path,
    group,
    control: controlOf(row.path),
    labelKey: row.labelKey,
    frequency: group === "simulation" || COMMON_PATHS.has(row.path) ? "common" : "rare",
    applies: group === "simulation" ? "immediately" : "nextPowerOn",
    ...(enabledWhen === undefined ? {} : { enabledWhen }),
    requirementId: row.requirementId,
  };
}

/**
 * One descriptor per leaf of the MonitorB8 setup profile schema, grouped by the first segment of the
 * path and in the order of the configuration tables. A limit object is three leaves (`enabled`,
 * `high`, `low`) with one requirement. The group `simulation` applies at once (B8-SET-002), every
 * other leaf at the next power-on (B8-SET-001).
 */
export const monitorB8SetupFields: readonly SetupFieldDescriptor<MonitorB8SetupProfile>[] =
  FIELD_ROWS.map(descriptorOf);
