import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ContractError } from "@openresus/device-sdk";
import {
  ALLOWED_DEVICE_ACTIONS,
  DEVICE_COMMAND_SCHEMAS,
  DEVICE_STATUS_SCHEMAS,
  MONITOR_B8_SETUP_PROFILES,
  MonitorB8SetupProfileSchema,
  monitorB8FactoryProfile,
} from "@openresus/protocol";

import { monitorB8 } from "./definition.js";
import { monitorB8EcgLeads } from "./ecg-lead-table.js";
import { createTestHost } from "./host.test-support.js";

beforeEach(() => {
  // jsdom does not implement pointer capture; the hotspot calls it on a press, so this boundary stub does nothing.
  HTMLElement.prototype.setPointerCapture = (): void => undefined;
});

afterEach(cleanup);

describe("MonitorB8 manifest", () => {
  it("B8-CTL-011 describes a monitor on the stage of its art, 1153.85 by 1080, with the parameters and actions of the model", () => {
    expect(monitorB8.manifest).toEqual({
      id: "monitor-b8",
      kind: "monitor",
      titleKey: "device.monitorB8.name",
      stage: { width: 1153.85, height: 1080 },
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
    });
  });

  it("uses the schemas and the built-in profiles of the protocol", () => {
    expect(monitorB8.setupProfileSchema).toBe(MonitorB8SetupProfileSchema);
    expect(monitorB8.setupProfiles).toBe(MONITOR_B8_SETUP_PROFILES);
    expect(monitorB8.statusSchema).toBe(DEVICE_STATUS_SCHEMAS["monitor-b8"]);
    expect(monitorB8.commandSchema).toBe(DEVICE_COMMAND_SCHEMAS["monitor-b8"]);
    expect(Object.keys(monitorB8.setupProfiles)).toEqual([
      "factory",
      "als-training",
      "alarm-training",
    ]);
  });

  it("provides the form descriptors, the labels, the profile hint and the ECG lead table, and no battery slot", () => {
    expect(monitorB8.setupFields.length).toBe(84);
    expect(monitorB8.derivedSetupValues).toEqual([]);
    expect(monitorB8.setupLabels?.group("alarms")).toBe("device.monitorB8.setup.group.alarms");
    expect(monitorB8.profileHintKey).toBe("device.monitorB8.profileHint");
    expect(monitorB8.ecgLeads).toBe(monitorB8EcgLeads);
    expect(monitorB8.batterySlotLabelKeys).toBeUndefined();
  });
});

describe("MonitorB8 createDevice", () => {
  it("B8-SET-005 rejects a setup profile that does not match the schema (INVALID_SETUP)", () => {
    const { context } = createTestHost();
    expect(() => monitorB8.createDevice({ ...context, setup: { startsPowered: false } })).toThrow(
      ContractError,
    );
  });

  it("creates a device that renders its view and reports its status", () => {
    const { context, statuses } = createTestHost(monitorB8FactoryProfile);
    const instance = monitorB8.createDevice(context);
    const view = render(() => <instance.View />);
    expect(view.getByTestId("monitor-b8")).toBeTruthy();
    expect(instance.status()).toEqual({ powered: false, setupProfileId: "factory", mains: true });
    expect(statuses).toEqual([{ powered: false, setupProfileId: "factory", mains: true }]);
    fireEvent.pointerDown(view.getByRole("button", { name: "On/standby button" }), {
      pointerId: 1,
      button: 0,
    });
    expect(instance.status()).toMatchObject({ powered: true });
    instance.dispose();
  });

  it("B8-L12-016 B8-L12-031 TL-11 publishes the records and the open requests of the 12-lead view, so that the device page shows the records button", () => {
    const { context } = createTestHost(monitorB8FactoryProfile);
    const instance = monitorB8.createDevice(context);
    expect(instance.twelveLead).toBeDefined();
    expect(instance.twelveLead?.records()).toEqual([]);
    expect(instance.twelveLead?.openRequest()).toBeUndefined();
    instance.dispose();
  });
});
