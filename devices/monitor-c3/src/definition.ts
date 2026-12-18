import { createComponent } from "solid-js";

import { defineDevice } from "@openresus/device-sdk";
import type { AnyDeviceDefinition, DeviceContext, DeviceInstance } from "@openresus/device-sdk";
import {
  ALLOWED_DEVICE_ACTIONS,
  DEVICE_COMMAND_SCHEMAS,
  DEVICE_STATUS_SCHEMAS,
  MONITOR_C3_SETUP_PROFILES,
  MonitorC3SetupProfileSchema,
} from "@openresus/protocol";
import type {
  MonitorC3DeviceCommand,
  MonitorC3SetupProfile,
  MonitorC3Status,
} from "@openresus/protocol";

import { monitorC3EcgLeads } from "./ecg-lead-table.js";
import { deviceLayout } from "./layout.generated.js";
import { MonitorC3View } from "./MonitorC3View.js";
import { createMonitorC3Runtime } from "./runtime.js";
import { monitorC3SetupLabels } from "./setup-choice-labels.js";
import { monitorC3SetupFields } from "./setup-fields.js";

import type { JSX } from "solid-js";

function createMonitorC3(
  context: DeviceContext<MonitorC3SetupProfile, MonitorC3DeviceCommand>,
): DeviceInstance<MonitorC3Status> {
  const runtime = createMonitorC3Runtime(context);
  return {
    View: (): JSX.Element =>
      createComponent(MonitorC3View, { runtime, i18n: context.i18n, clock: context.clock }),
    status: runtime.status,
    twelveLead: runtime.twelveLead,
    dispose: runtime.dispose,
  };
}

/**
 * The MonitorC3 device definition: manifest, setup profiles (`factory`, `aed-training`,
 * `als-training`) and the settings form descriptors, status and command schemas of the protocol, the
 * battery slot labels, the ECG lead table and the device: the machine of power, batteries,
 * messages, menus and sound behind the device front, the front panel with its LEDs and the
 * 640 x 480 screen.
 */
export const monitorC3: AnyDeviceDefinition = defineDevice<
  MonitorC3SetupProfile,
  MonitorC3Status,
  MonitorC3DeviceCommand
>({
  manifest: {
    id: "monitor-c3",
    kind: "monitor",
    titleKey: "device.monitorC3.name",
    // The stage is the art rectangle of the generated layout (ADR 0026), never typed by hand.
    stage: { width: deviceLayout.stage.width, height: deviceLayout.stage.height },
    parameters: ["hr", "spo2", "perfusionIndex", "systolic", "diastolic", "mean", "etco2"],
    actions: ALLOWED_DEVICE_ACTIONS["monitor-c3"],
  },
  setupProfileSchema: MonitorC3SetupProfileSchema,
  setupProfiles: MONITOR_C3_SETUP_PROFILES,
  statusSchema: DEVICE_STATUS_SCHEMAS["monitor-c3"],
  commandSchema: DEVICE_COMMAND_SCHEMAS["monitor-c3"],
  setupFields: monitorC3SetupFields,
  derivedSetupValues: [],
  setupLabels: monitorC3SetupLabels,
  ecgLeads: monitorC3EcgLeads,
  batterySlotLabelKeys: {
    slot1: "device.monitorC3.battery.slot1",
    slot2: "device.monitorC3.battery.slot2",
    slot3: "device.monitorC3.battery.slot3",
  },
  profileHintKey: "device.monitorC3.profileHint",
  createDevice: createMonitorC3,
});
