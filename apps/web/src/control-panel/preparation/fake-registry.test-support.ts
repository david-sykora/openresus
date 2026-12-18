import type { AnyDeviceDefinition, EcgLeadsDescription } from "@openresus/device-sdk";

import { findDeviceDefinition } from "../../devices/registry.js";
import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";

/** The registered MonitorL15 definition, the base of the fake models (tests only). */
function baseDefinition(): AnyDeviceDefinition {
  const found = findDeviceDefinition(FIXTURE_DEVICE_ID);
  if (found === undefined) {
    throw new Error("The device registry has no monitor-l15 entry");
  }
  return found;
}

/**
 * A definition of a device that is not a monitor, in front of the monitors in a registry (tests
 * only). The protocol knows one device id, so a fake keeps it; what differs is what the readers
 * look at: the kind, the title, the slot labels and the lead table.
 */
export function pumpDefinition(): AnyDeviceDefinition {
  const base = baseDefinition();
  return { ...base, manifest: { ...base.manifest, kind: "pump", titleKey: "common.app.name" } };
}

/** The lead table of the fake model: three leads on a 3-wire cable, two of them on the longer ones. */
export const FAKE_ECG_LEADS: EcgLeadsDescription = {
  offeredLeads: {
    none: [],
    limb3: ["X", "Y", "Z"],
    limb5: ["X", "Y"],
    twelveLead: ["Y"],
  },
  electrodesOfLeads: [
    { lead: "X", electrodes: ["RA", "LL"] },
    { lead: "Y", electrodes: ["LA", "LL"] },
    { lead: "Z", electrodes: ["RA", "LA"] },
  ],
};

/**
 * A monitor with three battery slots, its own title, lead table and slot labels, and no derived
 * setup value (tests only).
 */
export function threeSlotMonitorDefinition(): AnyDeviceDefinition {
  const base = baseDefinition();
  return {
    ...base,
    manifest: { ...base.manifest, titleKey: "common.app.name" },
    derivedSetupValues: [],
    ecgLeads: FAKE_ECG_LEADS,
    batterySlotLabelKeys: {
      unit: "controlPanel.device.battery1",
      patientBox: "controlPanel.device.battery2",
      therapy: "device.monitorC3.battery.slot3",
    },
  };
}

/**
 * A monitor model without therapy and without batteries, as MonitorB8 is: its manifest id is
 * `monitor-b8`, it has no battery slot labels and no derived setup value (tests only). Component
 * tests build the definition here, so they need no entry of the web registry.
 */
export function monitorB8Definition(): AnyDeviceDefinition {
  const base = baseDefinition();
  return {
    ...base,
    manifest: { ...base.manifest, id: "monitor-b8", titleKey: "common.app.name" },
    derivedSetupValues: [],
    batterySlotLabelKeys: {},
  };
}

/** A registry of two monitor models: MonitorL15 and the three-slot fake (tests only). */
export function twoModelRegistry(): readonly AnyDeviceDefinition[] {
  return [baseDefinition(), threeSlotMonitorDefinition()];
}
