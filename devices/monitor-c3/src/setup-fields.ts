import { schemaAt, schemaChoiceValues } from "@openresus/device-sdk";
import type { SetupFieldControl, SetupFieldDescriptor } from "@openresus/device-sdk";
import { MonitorC3SetupProfileSchema } from "@openresus/protocol";
import type { MonitorC3SetupProfile } from "@openresus/protocol";

import { FIELD_ROWS } from "./setup-field-rows.js";

/**
 * A segmented control is a convenience of the settings form for a short closed
 * list. Longer lists use a select. The limit is not device behaviour.
 */
const SEGMENTED_CHOICE_LIMIT = 4;

/** Paths whose control is not inferred from the schema. */
const CONTROL_BY_PATH: ReadonlyMap<string, SetupFieldControl> = new Map([
  ["access.manualDefibCode", "pin"],
  ["simulation.battery1", "battery"],
  ["simulation.battery2", "battery"],
  ["simulation.battery3", "battery"],
  ["telemetry.destinations", "siteList"],
]);

/**
 * Leaves that are a whole number or `off`: the two volumes that can be switched off and every alarm
 * limit. The schema has no closed list for them, so the control cannot be inferred, and the form
 * has no control for "a number or off" (OQ-796). They use `number` until it is decided.
 */
const NUMBER_OR_OFF_PATHS: readonly string[] = [
  "metronome.ventilationToneVolume",
  "voice.volume",
  "alarms.hrLimitsPerMin.low",
  "alarms.hrLimitsPerMin.high",
  "alarms.spo2LimitsPercent.low",
  "alarms.spo2LimitsPercent.high",
  "alarms.prLimitsPerMin.low",
  "alarms.prLimitsPerMin.high",
  "alarms.co2LimitsMmHg.low",
  "alarms.co2LimitsMmHg.high",
  "alarms.rrLimitsPerMin.low",
  "alarms.rrLimitsPerMin.high",
  "alarms.nibpLimitsMmHg.systolicLow",
  "alarms.nibpLimitsMmHg.systolicHigh",
  "alarms.nibpLimitsMmHg.diastolicLow",
  "alarms.nibpLimitsMmHg.diastolicHigh",
];

/**
 * Fields an instructor changes often: the simulation group, and the fields in which the built-in
 * training profiles differ from `factory` (C3-SET-151, C3-SET-152). Every other leaf is rare.
 */
const COMMON_PATHS: ReadonlySet<string> = new Set([
  "access.manualDefibCodeRequired",
  "metronome.autostartManual",
  "nibp.autoEnabled",
  "simulation.battery1",
  "simulation.battery2",
  "simulation.battery3",
  "simulation.mains",
  "simulation.selfTestResult",
  "simulation.nibpDurationProfile",
  "simulation.startMode",
  "simulation.qrsToneAtSwitchOn",
]);

/**
 * Setup fields that apply at once, also while the device is off (C3-SET-002): the battery slots and
 * mains set the state of C3-PWR-040 and C3-PWR-055, `nibpDurationProfile` applies from the next
 * NIBP measurement. `selfTestResult` and `startMode` are used at the next switch-on and so wait for
 * it, as does every other field (C3-SET-001, C3-SET-155).
 */
export const IMMEDIATE_SETUP_PATHS: readonly string[] = [
  "simulation.battery1",
  "simulation.battery2",
  "simulation.battery3",
  "simulation.mains",
  "simulation.nibpDurationProfile",
];

/**
 * The control a settings form uses for one leaf. Choice lists are not copied here: a segmented or
 * select control reads them with `schemaChoiceValues`.
 *
 * @param path - Dot path of the leaf.
 * @returns The control.
 */
function controlOf(path: string): SetupFieldControl {
  const special = CONTROL_BY_PATH.get(path);
  if (special !== undefined) {
    return special;
  }
  if (NUMBER_OR_OFF_PATHS.includes(path)) {
    return "number";
  }
  const field = schemaAt(MonitorC3SetupProfileSchema, path);
  if (field?.type === "boolean") {
    return "toggle";
  }
  if (field?.type === "number") {
    return "number";
  }
  const choices = schemaChoiceValues(MonitorC3SetupProfileSchema, path);
  if (choices.length === 0) {
    return "text";
  }
  return choices.length <= SEGMENTED_CHOICE_LIMIT ? "segmented" : "select";
}

/**
 * The fields the form greys out for a profile: the metronome of the preShock CPR needs a number of
 * compressions (C3-SET-087, "greyed while `Compress.` is `none`").
 *
 * @param path - Dot path of the leaf.
 * @returns The predicate, or `undefined` for a field that is always enabled.
 */
function enabledWhenOf(path: string): ((profile: MonitorC3SetupProfile) => boolean) | undefined {
  if (path === "defib.preShockCprMetronome") {
    return (profile) => profile.defib.preShockCprCompressions !== "none";
  }
  if (path === "telemetry.destinations") {
    // The form has no control for a list of entries with a name and a kind yet (OQ-859): shown, not editable.
    return () => false;
  }
  return undefined;
}

/**
 * One descriptor per leaf of the MonitorC3 setup profile schema, grouped by the first segment of the
 * path and in the order of the factory-defaults tables (03-power-and-setup). A limit pair is two
 * leaves (`low`, `high`) with one requirement.
 */
export const monitorC3SetupFields: readonly SetupFieldDescriptor<MonitorC3SetupProfile>[] =
  FIELD_ROWS.map((row) => {
    const enabledWhen = enabledWhenOf(row.path);
    return {
      path: row.path,
      group: row.path.split(".")[0] ?? row.path,
      control: controlOf(row.path),
      labelKey: row.labelKey,
      ...(row.hintKey === undefined ? {} : { hintKey: row.hintKey }),
      frequency: COMMON_PATHS.has(row.path) ? "common" : "rare",
      applies: IMMEDIATE_SETUP_PATHS.includes(row.path) ? "immediately" : "nextPowerOn",
      ...(enabledWhen === undefined ? {} : { enabledWhen }),
      requirementId: row.requirementId,
    };
  });
