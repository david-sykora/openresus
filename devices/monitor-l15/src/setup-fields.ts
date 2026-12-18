import { schemaAt, schemaChoiceValues } from "@openresus/device-sdk";
import type { SetupFieldControl, SetupFieldDescriptor } from "@openresus/device-sdk";

import { appliesImmediately } from "./immediate-setup.js";
import { FIELD_ROWS } from "./setup-field-rows.js";
import { SetupProfileSchema } from "./setup-profile.js";

import type { SetupProfile } from "./setup-profile.js";

/**
 * A segmented control is a convenience of the settings form for a short closed
 * list. Longer lists use a select. The limit is not device behaviour.
 */
const SEGMENTED_CHOICE_LIMIT = 4;

/** Paths whose control is not inferred from the schema's closed choices. */
const CONTROL_BY_PATH: ReadonlyMap<string, SetupFieldControl> = new Map([
  ["aed.passcode", "pin"],
  ["manual.energyProtocolJ", "energyList"],
  ["aed.energyProtocolJ", "energyList"],
  ["events.eventKeys", "orderedKeyList"],
  ["transmission.sites", "siteList"],
  ["simulation.battery1", "battery"],
  ["simulation.battery2", "battery"],
]);

/** Fields an instructor changes often. Every other leaf is rare. */
const COMMON_PATHS: ReadonlySet<string> = new Set([
  "manual.manualAccess",
  "aed.passcode",
  "aed.initialCpr",
  "aed.initialCprTimeS",
  "aed.preShockCprS",
  "aed.stackedShocks",
  "aed.autoAnalyze",
  "aed.energyProtocolJ",
  "aed.cprTimeAfterShockS",
  "monitoring.channel1Default",
  "metronome.metronome",
  "alarms.alarmVolume",
  "simulation.battery1",
  "simulation.battery2",
  "simulation.auxiliaryPower",
  "simulation.selfTestResult",
  "simulation.startMode",
  "simulation.qrsVolumeAtPowerOn",
]);

/**
 * The control a settings form uses for one leaf. Choice lists are not copied
 * here: a segmented or select control reads them with `schemaChoiceValues`.
 *
 * @param path - Dot path of the leaf.
 * @returns The control.
 */
function controlOf(path: string): SetupFieldControl {
  const special = CONTROL_BY_PATH.get(path);
  if (special !== undefined) {
    return special;
  }
  const field = schemaAt(SetupProfileSchema, path);
  if (field?.type === "boolean") {
    return "toggle";
  }
  if (field?.type === "number") {
    return "number";
  }
  const choices = schemaChoiceValues(SetupProfileSchema, path);
  if (choices.length === 0) {
    return "text";
  }
  return choices.length <= SEGMENTED_CHOICE_LIMIT ? "segmented" : "select";
}

/**
 * One descriptor per leaf of {@link SetupProfileSchema}, in the order of the
 * factory-defaults table. `applies` uses {@link appliesImmediately}, the same
 * list the machine uses (L15-SET-001).
 */
export const monitorL15SetupFields: readonly SetupFieldDescriptor<SetupProfile>[] = FIELD_ROWS.map(
  (row) => {
    const group = row.path.split(".")[0] ?? row.path;
    return {
      path: row.path,
      group,
      control: controlOf(row.path),
      labelKey: row.labelKey,
      ...(row.hintKey === undefined ? {} : { hintKey: row.hintKey }),
      frequency: COMMON_PATHS.has(row.path) ? "common" : "rare",
      applies: appliesImmediately(row.path) ? "immediately" : "nextPowerOn",
      requirementId: row.requirementId,
    };
  },
);
