import { createComponent } from "solid-js";

import { defineDevice } from "@openresus/device-sdk";
import type { AnyDeviceDefinition, DeviceContext, DeviceInstance } from "@openresus/device-sdk";
import {
  ALLOWED_DEVICE_ACTIONS,
  DEVICE_COMMAND_SCHEMAS,
  DEVICE_STATUS_SCHEMAS,
  MONITOR_D3_SETUP_PROFILES,
  MonitorD3SetupProfileSchema,
} from "@openresus/protocol";
import type {
  MonitorD3DeviceCommand,
  MonitorD3SetupProfile,
  MonitorD3Status,
} from "@openresus/protocol";

import { monitorD3EcgLeads } from "./ecg-lead-table.js";
import { deviceLayout } from "./layout.generated.js";
import { MonitorD3View } from "./MonitorD3View.js";
import { createMonitorD3Runtime } from "./runtime.js";
import { monitorD3SetupLabels } from "./setup-choice-labels.js";
import { monitorD3SetupFields } from "./setup-fields.js";

import type { JSX } from "solid-js";

function createMonitorD3(
  context: DeviceContext<MonitorD3SetupProfile, MonitorD3DeviceCommand>,
): DeviceInstance<MonitorD3Status> {
  const runtime = createMonitorD3Runtime(context);
  return {
    View: (): JSX.Element => createComponent(MonitorD3View, { runtime, i18n: context.i18n }),
    status: runtime.status,
    dispose: runtime.dispose,
  };
}

/**
 * The MonitorD3 device definition: manifest, the setup profiles of the protocol (`factory`,
 * `als-training`, `aed-training`), the settings form descriptors and labels, status and command
 * schemas of the protocol, and the device: the art of the front, 20 control hotspots, the
 * one-battery slot label and the 800 x 480 screen. Its ECG lead table (EL-01) is the one the
 * channels use.
 */
export const monitorD3: AnyDeviceDefinition = defineDevice<
  MonitorD3SetupProfile,
  MonitorD3Status,
  MonitorD3DeviceCommand
>({
  manifest: {
    id: "monitor-d3",
    kind: "monitor",
    titleKey: "device.monitorD3.name",
    // The stage is the art rectangle of the generated layout (ADR 0026), never typed by hand.
    stage: { width: deviceLayout.stage.width, height: deviceLayout.stage.height },
    parameters: ["hr", "spo2", "perfusionIndex", "systolic", "diastolic", "mean", "etco2", "rr"],
    actions: ALLOWED_DEVICE_ACTIONS["monitor-d3"],
  },
  setupProfileSchema: MonitorD3SetupProfileSchema,
  setupProfiles: MONITOR_D3_SETUP_PROFILES,
  statusSchema: DEVICE_STATUS_SCHEMAS["monitor-d3"],
  commandSchema: DEVICE_COMMAND_SCHEMAS["monitor-d3"],
  setupFields: monitorD3SetupFields,
  derivedSetupValues: [],
  setupLabels: monitorD3SetupLabels,
  ecgLeads: monitorD3EcgLeads,
  batterySlotLabelKeys: { slot1: "device.monitorD3.battery.slot1" },
  profileHintKey: "device.monitorD3.profileHint",
  createDevice: createMonitorD3,
});
