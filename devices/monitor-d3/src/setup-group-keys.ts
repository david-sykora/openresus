import type { TranslationKey } from "@openresus/i18n";

/** Group names of the settings form: the first segment of a field path, as the descriptors use it. */
export const GROUP_KEYS: ReadonlyMap<string, TranslationKey> = new Map([
  ["general", "device.monitorD3.setup.groups.general"],
  ["display", "device.monitorD3.setup.groups.display"],
  ["ecg", "device.monitorD3.setup.groups.ecg"],
  ["spo2", "device.monitorD3.setup.groups.spo2"],
  ["nibp", "device.monitorD3.setup.groups.nibp"],
  ["co2", "device.monitorD3.setup.groups.co2"],
  ["alarms", "device.monitorD3.setup.groups.alarms"],
  ["sounds", "device.monitorD3.setup.groups.sounds"],
  ["manual", "device.monitorD3.setup.groups.manual"],
  ["aed", "device.monitorD3.setup.groups.aed"],
  ["pacer", "device.monitorD3.setup.groups.pacer"],
  ["cpr", "device.monitorD3.setup.groups.cpr"],
  ["simulation", "device.monitorD3.setup.groups.simulation"],
]);
