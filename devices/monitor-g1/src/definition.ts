import { createComponent } from "solid-js";

import { defineDevice } from "@openresus/device-sdk";
import type { AnyDeviceDefinition, DeviceContext, DeviceInstance } from "@openresus/device-sdk";
import {
  ALLOWED_DEVICE_ACTIONS,
  DEVICE_COMMAND_SCHEMAS,
  DEVICE_STATUS_SCHEMAS,
  MONITOR_G1_SETUP_PROFILES,
  MonitorG1SetupProfileSchema,
} from "@openresus/protocol";
import type {
  MonitorG1DeviceCommand,
  MonitorG1SetupProfile,
  MonitorG1Status,
} from "@openresus/protocol";

import { MonitorG1View } from "./MonitorG1View.js";
import { createMonitorG1Runtime } from "./runtime.js";

import type { JSX } from "solid-js";

function createMonitorG1(
  context: DeviceContext<MonitorG1SetupProfile, MonitorG1DeviceCommand>,
): DeviceInstance<MonitorG1Status> {
  const runtime = createMonitorG1Runtime(context);
  return {
    View: (): JSX.Element => createComponent(MonitorG1View, { runtime, i18n: context.i18n }),
    status: runtime.status,
    dispose: runtime.dispose,
  };
}

/**
 * The MonitorG1 device definition: the manifest with two fixed stages and no art (ADR 0029),
 * the two identical built-in setup profiles of the protocol and no setup field (G1-SET-001,
 * G1-SET-003), the status and command schemas of the protocol, and the static screen. It has no
 * `layout.config.json`, no hotspot and no `ecgLeads`, `batterySlotLabelKeys` or `profileHintKey`:
 * it has no battery, no 12-lead and no setup form.
 */
export const monitorG1: AnyDeviceDefinition = defineDevice<
  MonitorG1SetupProfile,
  MonitorG1Status,
  MonitorG1DeviceCommand
>({
  manifest: {
    id: "monitor-g1",
    kind: "monitor",
    titleKey: "device.monitorG1.name",
    stage: { width: 1280, height: 720 },
    portraitStage: { width: 390, height: 844 },
    parameters: ["hr", "spo2", "etco2", "rr", "systolic", "diastolic", "mean"],
    actions: ALLOWED_DEVICE_ACTIONS["monitor-g1"],
  },
  setupProfileSchema: MonitorG1SetupProfileSchema,
  setupProfiles: MONITOR_G1_SETUP_PROFILES,
  statusSchema: DEVICE_STATUS_SCHEMAS["monitor-g1"],
  commandSchema: DEVICE_COMMAND_SCHEMAS["monitor-g1"],
  setupFields: [],
  derivedSetupValues: [],
  createDevice: createMonitorG1,
});
