import type { SetupLabelLookups } from "@openresus/device-sdk";
import type { TranslationKey } from "@openresus/i18n";

import { CHOICE_FAMILY_BY_PATH, CHOICE_LABELS, SHARED_CHOICE_LABELS } from "./setup-choice-keys.js";

/** Group names of the settings form: the first segment of a field path, as the descriptors use it. */
const GROUP_KEYS: ReadonlyMap<string, TranslationKey> = new Map([
  ["system", "device.monitorC3.setup.group.system"],
  ["display", "device.monitorC3.setup.group.display"],
  ["ecg", "device.monitorC3.setup.group.ecg"],
  ["qrsPulseTone", "device.monitorC3.setup.group.qrsPulseTone"],
  ["oximetry", "device.monitorC3.setup.group.oximetry"],
  ["co2", "device.monitorC3.setup.group.co2"],
  ["nibp", "device.monitorC3.setup.group.nibp"],
  ["defib", "device.monitorC3.setup.group.defib"],
  ["metronome", "device.monitorC3.setup.group.metronome"],
  ["voice", "device.monitorC3.setup.group.voice"],
  ["access", "device.monitorC3.setup.group.access"],
  ["alarms", "device.monitorC3.setup.group.alarms"],
  ["simulation", "device.monitorC3.setup.group.simulation"],
  ["telemetry", "device.monitorC3.setup.group.telemetry"],
]);

/**
 * The translation key of the label of one closed choice of a field. `off` and `none` have one label
 * in every field; a number or a word is labelled by the family of its field (a convention of the
 * settings form, not device behaviour). A value without a label (a volume, a count of compressions)
 * is shown as it is.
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

/** The label lookups of MonitorC3 for the generated settings form. It has no derived setup values. */
export const monitorC3SetupLabels: SetupLabelLookups = {
  option: setupOptionLabelKey,
  group: setupGroupLabelKey,
  derivedResult: () => undefined,
};
