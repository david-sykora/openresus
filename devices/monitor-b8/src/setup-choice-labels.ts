import type { SetupLabelLookups } from "@openresus/device-sdk";
import type { TranslationKey } from "@openresus/i18n";

import { CHOICE_FAMILY_BY_PATH, CHOICE_LABELS, SHARED_CHOICE_LABELS } from "./setup-choice-keys.js";

/** Group names of the settings form: the first segment of a field path, as the descriptors use it. */
const GROUP_KEYS: ReadonlyMap<string, TranslationKey> = new Map([
  ["general", "device.monitorB8.setup.group.general"],
  ["ecg", "device.monitorB8.setup.group.ecg"],
  ["spo2", "device.monitorB8.setup.group.spo2"],
  ["nibp", "device.monitorB8.setup.group.nibp"],
  ["co2", "device.monitorB8.setup.group.co2"],
  ["temperature", "device.monitorB8.setup.group.temperature"],
  ["alarms", "device.monitorB8.setup.group.alarms"],
  ["sounds", "device.monitorB8.setup.group.sounds"],
  ["twelveLead", "device.monitorB8.setup.group.twelveLead"],
  ["simulation", "device.monitorB8.setup.group.simulation"],
]);

/**
 * The translation key of the label of one closed choice of a field. `off` and `none` have one label
 * in every field; every other value is labelled by the family of its field (a convention of the
 * settings form, not device behaviour). The English texts are the on-screen texts of the
 * configuration tables (`0.5x`, `25 mm/s`, `AUTO`, `Sys/Dia (Mean)`).
 *
 * @param path - Dot path of the field.
 * @param value - A value of the field's choices.
 * @returns The key, or `undefined` when the model has no label for the value.
 */
export function setupOptionLabelKey(
  path: string,
  value: string | number,
): TranslationKey | undefined {
  const shared = SHARED_CHOICE_LABELS.get(String(value));
  if (shared !== undefined) {
    return shared;
  }
  const family = CHOICE_FAMILY_BY_PATH.get(path);
  return family === undefined ? undefined : CHOICE_LABELS.get(`${family}.${String(value)}`);
}

/**
 * The translation key of the name of a group of the settings form.
 *
 * @param group - A group of the descriptors.
 * @returns The key, or `undefined` for an unknown group.
 */
export function setupGroupLabelKey(group: string): TranslationKey | undefined {
  return GROUP_KEYS.get(group);
}

/** The label lookups of MonitorB8 for the generated settings form. It has no derived setup values. */
export const monitorB8SetupLabels: SetupLabelLookups = {
  option: setupOptionLabelKey,
  group: setupGroupLabelKey,
  derivedResult: () => undefined,
};
