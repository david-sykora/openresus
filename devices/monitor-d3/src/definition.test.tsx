import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ContractError } from "@openresus/device-sdk";
import {
  ALLOWED_DEVICE_ACTIONS,
  DEVICE_COMMAND_SCHEMAS,
  DEVICE_STATUS_SCHEMAS,
  MONITOR_D3_SETUP_PROFILES,
  MonitorD3SetupProfileSchema,
  monitorD3FactoryProfile,
} from "@openresus/protocol";

import { monitorD3 } from "./definition.js";
import { monitorD3EcgLeads } from "./ecg-lead-table.js";
import { createTestHost } from "./host.test-support.js";

beforeEach(() => {
  // jsdom does not implement pointer capture; the hotspot calls it on a press, so this boundary stub does nothing.
  HTMLElement.prototype.setPointerCapture = (): void => undefined;
});

afterEach(cleanup);

describe("MonitorD3 manifest", () => {
  it("D3-CTL-011 describes a monitor on the stage of its art, 1301.2 by 1080, with the parameters and actions of the model", () => {
    expect(monitorD3.manifest).toEqual({
      id: "monitor-d3",
      kind: "monitor",
      titleKey: "device.monitorD3.name",
      stage: { width: 1301.2, height: 1080 },
      parameters: ["hr", "spo2", "perfusionIndex", "systolic", "diastolic", "mean", "etco2", "rr"],
      actions: ALLOWED_DEVICE_ACTIONS["monitor-d3"],
    });
  });

  it("D3-SET-004 uses the schemas and the built-in profiles of the protocol", () => {
    expect(monitorD3.setupProfileSchema).toBe(MonitorD3SetupProfileSchema);
    expect(monitorD3.setupProfiles).toBe(MONITOR_D3_SETUP_PROFILES);
    expect(monitorD3.statusSchema).toBe(DEVICE_STATUS_SCHEMAS["monitor-d3"]);
    expect(monitorD3.commandSchema).toBe(DEVICE_COMMAND_SCHEMAS["monitor-d3"]);
    expect(Object.keys(monitorD3.setupProfiles)).toEqual([
      "factory",
      "als-training",
      "aed-training",
    ]);
  });

  it("D3-SET-005 provides the form descriptors, the labels, the one battery slot label and the profile hint, and the ECG lead table of EL-01", () => {
    expect(monitorD3.setupFields).toHaveLength(142);
    expect(monitorD3.derivedSetupValues).toEqual([]);
    expect(monitorD3.setupLabels?.group("alarms")).toBe("device.monitorD3.setup.groups.alarms");
    expect(monitorD3.profileHintKey).toBe("device.monitorD3.profileHint");
    expect(monitorD3.batterySlotLabelKeys).toEqual({ slot1: "device.monitorD3.battery.slot1" });
    expect(monitorD3.ecgLeads).toBe(monitorD3EcgLeads);
  });
});

describe("MonitorD3 createDevice", () => {
  it("D3-SET-005 rejects a setup profile that does not match the schema", () => {
    const { context } = createTestHost();
    expect(() => monitorD3.createDevice({ ...context, setup: { startsPowered: false } })).toThrow(
      ContractError,
    );
  });

  it("creates a device that renders its view and reports its status", () => {
    const { context, statuses } = createTestHost(monitorD3FactoryProfile);
    const instance = monitorD3.createDevice(context);
    const view = render(() => <instance.View />);
    const expected = {
      powered: false,
      setupProfileId: "factory",
      batteries: { slot1: 100 },
      mains: false,
    };
    expect(view.getByTestId("monitor-d3")).toBeTruthy();
    expect(instance.status()).toEqual(expected);
    expect(statuses).toEqual([expected]);
    fireEvent.pointerDown(view.getByRole("button", { name: "Charge" }), {
      pointerId: 1,
      button: 0,
    });
    expect(instance.status()).toEqual(expected);
    instance.dispose();
  });
});
