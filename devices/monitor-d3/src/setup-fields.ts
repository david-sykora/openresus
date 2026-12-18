import { schemaAt, schemaChoiceValues } from "@openresus/device-sdk";
import type { SetupFieldControl, SetupFieldDescriptor } from "@openresus/device-sdk";
import { MonitorD3SetupProfileSchema } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { FIELD_ROWS } from "./setup-field-rows.js";

import type { SetupFieldRow } from "./setup-field-row.js";

/**
 * A segmented control is a convenience of the settings form for a short closed
 * list. Longer lists use a select. The limit is not device behaviour.
 */
const SEGMENTED_CHOICE_LIMIT = 4;

/**
 * Paths whose control is not inferred from the schema: the battery slot has its own control, and the
 * password of the therapy access is a passcode the form shows as dots, as for the other models.
 */
const CONTROL_BY_PATH: ReadonlyMap<string, SetupFieldControl> = new Map([
  ["simulation.battery1", "battery"],
  ["manual.therapyPassword", "pin"],
]);

/**
 * Fields an instructor changes often: the simulation group, and the fields in which the built-in
 * training profiles differ from `factory` (D3-SET-051, D3-SET-052). Every other leaf is rare.
 */
const COMMON_PATHS: ReadonlySet<string> = new Set([
  "general.profileName",
  "manual.therapyAccess",
  "manual.therapyPassword",
  "manual.monitorPara",
  "manual.impedanceIndicator",
]);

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
  const field = schemaAt(MonitorD3SetupProfileSchema, path);
  if (field?.type === "boolean") {
    return "toggle";
  }
  if (field?.type === "number") {
    return "number";
  }
  const choices = schemaChoiceValues(MonitorD3SetupProfileSchema, path);
  if (choices.length === 0) {
    return "text";
  }
  return choices.length <= SEGMENTED_CHOICE_LIMIT ? "segmented" : "select";
}

/**
 * The fields the form greys out for a profile: the maximum energy has one value, 360 J
 * (D3-SET-456), so the form shows it and cannot change it; the password is used only while the
 * therapy access is `password` (D3-SET-030, D3-SET-031).
 *
 * @param path - Dot path of the leaf.
 * @returns The predicate, or `undefined` for a field that is always enabled.
 */
function enabledWhenOf(path: string): ((profile: MonitorD3SetupProfile) => boolean) | undefined {
  if (path === "manual.maxEnergy") {
    return (): boolean => false;
  }
  if (path === "manual.therapyPassword") {
    return (profile): boolean => profile.manual.therapyAccess === "password";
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
function descriptorOf(row: SetupFieldRow): SetupFieldDescriptor<MonitorD3SetupProfile> {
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
 * One descriptor per leaf of the MonitorD3 setup profile schema, grouped by the first segment of
 * the path and in the order of the configuration tables. A limit row is several leaves (`enabled`,
 * `level`, the limits of the two patient categories) with one requirement. The group `simulation`
 * applies at once (D3-SET-002), every other leaf at the next power-on (D3-SET-001).
 */
export const monitorD3SetupFields: readonly SetupFieldDescriptor<MonitorD3SetupProfile>[] =
  FIELD_ROWS.map(descriptorOf);
