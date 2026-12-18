import { createComponent } from "solid-js";

import { defineDevice } from "@openresus/device-sdk";
import type { AnyDeviceDefinition, DeviceContext, DeviceInstance } from "@openresus/device-sdk";
import {
  ALLOWED_DEVICE_ACTIONS,
  DEVICE_COMMAND_SCHEMAS,
  DEVICE_STATUS_SCHEMAS,
} from "@openresus/protocol";
import type { MonitorL15DeviceCommand, MonitorL15Status } from "@openresus/protocol";

import { monitorL15EcgLeads } from "./ecg-lead-table.js";
import { deviceLayout } from "./layout.generated.js";
import { MonitorL15View } from "./MonitorL15View.js";
import { createMonitorRuntime } from "./runtime.js";
import { monitorL15SetupLabels } from "./setup-choice-labels.js";
import { monitorL15DerivedSetupValues } from "./setup-derived.js";
import { monitorL15SetupFields } from "./setup-fields.js";
import { SetupProfileSchema } from "./setup-profile.js";
import { monitorL15SetupProfiles } from "./setup-profiles.js";

import type { SetupProfile } from "./setup-profile.js";
import type { JSX } from "solid-js";

function createMonitorL15(
  context: DeviceContext<SetupProfile, MonitorL15DeviceCommand>,
): DeviceInstance<MonitorL15Status> {
  const runtime = createMonitorRuntime(context);
  return {
    View: (): JSX.Element =>
      createComponent(MonitorL15View, {
        runtime,
        i18n: context.i18n,
        patient: context.patient,
        clock: context.clock,
      }),
    status: runtime.status,
    twelveLead: runtime.twelveLead,
    dispose: runtime.dispose,
  };
}

/**
 * The MonitorL15 device definition: manifest, setup profiles (`factory`,
 * `aed-training`, `aed-passcode`, `als-training`), status schema, and the running device: the
 * machine, the front panel and the 640 x 480 screen.
 */
export const monitorL15: AnyDeviceDefinition = defineDevice<
  SetupProfile,
  MonitorL15Status,
  MonitorL15DeviceCommand
>({
  manifest: {
    id: "monitor-l15",
    kind: "monitor",
    titleKey: "device.monitorL15.name",
    // The stage is the art rectangle of the generated layout (ADR 0026), never typed by hand.
    stage: { width: deviceLayout.stage.width, height: deviceLayout.stage.height },
    parameters: [
      "hr",
      "spo2",
      "perfusionIndex",
      "cohb",
      "methb",
      "systolic",
      "diastolic",
      "mean",
      "etco2",
      "rr",
      "temperatureC",
    ],
    actions: ALLOWED_DEVICE_ACTIONS["monitor-l15"],
  },
  setupProfileSchema: SetupProfileSchema,
  setupProfiles: monitorL15SetupProfiles,
  statusSchema: DEVICE_STATUS_SCHEMAS["monitor-l15"],
  commandSchema: DEVICE_COMMAND_SCHEMAS["monitor-l15"],
  setupFields: monitorL15SetupFields,
  derivedSetupValues: monitorL15DerivedSetupValues,
  setupLabels: monitorL15SetupLabels,
  ecgLeads: monitorL15EcgLeads,
  batterySlotLabelKeys: {
    well1: "controlPanel.device.battery1",
    well2: "controlPanel.device.battery2",
  },
  profileHintKey: "device.monitorL15.profileHint",
  createDevice: createMonitorL15,
});
