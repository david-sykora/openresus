import { createComponent } from "solid-js";

import { defineDevice } from "@openresus/device-sdk";
import type { AnyDeviceDefinition, DeviceContext, DeviceInstance } from "@openresus/device-sdk";
import {
  ALLOWED_DEVICE_ACTIONS,
  DEVICE_COMMAND_SCHEMAS,
  DEVICE_STATUS_SCHEMAS,
  MONITOR_B8_SETUP_PROFILES,
  MonitorB8SetupProfileSchema,
} from "@openresus/protocol";
import type {
  MonitorB8DeviceCommand,
  MonitorB8SetupProfile,
  MonitorB8Status,
} from "@openresus/protocol";

import { monitorB8EcgLeads } from "./ecg-lead-table.js";
import { deviceLayout } from "./layout.generated.js";
import { MonitorB8View } from "./MonitorB8View.js";
import { createMonitorB8Runtime } from "./runtime.js";
import { monitorB8SetupLabels } from "./setup-choice-labels.js";
import { monitorB8SetupFields } from "./setup-fields.js";

import type { JSX } from "solid-js";

function createMonitorB8(
  context: DeviceContext<MonitorB8SetupProfile, MonitorB8DeviceCommand>,
): DeviceInstance<MonitorB8Status> {
  const runtime = createMonitorB8Runtime(context);
  return {
    View: (): JSX.Element => createComponent(MonitorB8View, { runtime, i18n: context.i18n }),
    status: runtime.status,
    twelveLead: runtime.twelveLead,
    dispose: runtime.dispose,
  };
}

/**
 * The MonitorB8 device definition: manifest, the setup profiles of the protocol (`factory`,
 * `als-training`, `alarm-training`), the settings form descriptors and labels, status and command
 * schemas of the protocol, the ECG lead table of the control panel and the device: the art
 * of the display unit, the on/standby button and a 1280 x 1024 screen with the normal screen, the
 * menus and the monitoring of ECG, SpO2, CO2 and temperature. It has no battery slot, because the
 * model has no battery.
 */
export const monitorB8: AnyDeviceDefinition = defineDevice<
  MonitorB8SetupProfile,
  MonitorB8Status,
  MonitorB8DeviceCommand
>({
  manifest: {
    id: "monitor-b8",
    kind: "monitor",
    titleKey: "device.monitorB8.name",
    // The stage is the art rectangle of the generated layout (ADR 0026), never typed by hand.
    stage: { width: deviceLayout.stage.width, height: deviceLayout.stage.height },
    parameters: [
      "hr",
      "spo2",
      "perfusionIndex",
      "systolic",
      "diastolic",
      "mean",
      "etco2",
      "rr",
      "temperatureC",
    ],
    actions: ALLOWED_DEVICE_ACTIONS["monitor-b8"],
  },
  setupProfileSchema: MonitorB8SetupProfileSchema,
  setupProfiles: MONITOR_B8_SETUP_PROFILES,
  statusSchema: DEVICE_STATUS_SCHEMAS["monitor-b8"],
  commandSchema: DEVICE_COMMAND_SCHEMAS["monitor-b8"],
  setupFields: monitorB8SetupFields,
  derivedSetupValues: [],
  setupLabels: monitorB8SetupLabels,
  ecgLeads: monitorB8EcgLeads,
  profileHintKey: "device.monitorB8.profileHint",
  createDevice: createMonitorB8,
});
