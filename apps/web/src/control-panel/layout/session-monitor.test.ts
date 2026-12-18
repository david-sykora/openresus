import { describe, expect, it } from "vitest";

import { DeviceInstanceIdSchema } from "@openresus/protocol";
import type { DeviceId, SessionDevice } from "@openresus/protocol";

import { deviceRegistry } from "../../devices/registry.js";
import { pumpDefinition } from "../preparation/fake-registry.test-support.js";
import { connectedMonitorModels, isMonitorDevice, sessionMonitorOf } from "./session-monitor.js";

function device(suffix: string, deviceId: DeviceId, connected: boolean): SessionDevice {
  return {
    deviceInstanceId: DeviceInstanceIdSchema.parse(`323e4567-e89b-42d3-a456-4266141740${suffix}`),
    deviceId,
    connected,
    label: null,
    setupProfileId: null,
  };
}

const L15_ON = device("11", "monitor-l15", true);
const L15_OFF = device("12", "monitor-l15", false);
const C3_ON = device("21", "monitor-c3", true);
const C3_OFF = device("22", "monitor-c3", false);

describe("the monitor of the session", () => {
  it("tells a monitor by the kind of its model in the registry", () => {
    expect(isMonitorDevice(L15_ON, deviceRegistry)).toBe(true);
    expect(isMonitorDevice(C3_ON, deviceRegistry)).toBe(true);
    expect(isMonitorDevice(L15_ON, [pumpDefinition()])).toBe(false);
    expect(isMonitorDevice(L15_ON, [])).toBe(false);
  });

  it("MP-12 prefers the first connected monitor, whatever its model", () => {
    expect(sessionMonitorOf([L15_OFF, C3_ON, L15_ON], deviceRegistry)).toBe(C3_ON);
    expect(sessionMonitorOf([C3_OFF, L15_ON], deviceRegistry)).toBe(L15_ON);
  });

  it("MP-12 falls back to the first monitor even when it is disconnected, and to none", () => {
    expect(sessionMonitorOf([L15_OFF, C3_OFF], deviceRegistry)).toBe(L15_OFF);
    expect(sessionMonitorOf([], deviceRegistry)).toBeUndefined();
    expect(sessionMonitorOf([L15_OFF], [pumpDefinition()])).toBeUndefined();
  });

  it("MP-05 lists the models of the connected monitors, once each, in join order", () => {
    expect(connectedMonitorModels([C3_ON, L15_ON, C3_OFF, L15_OFF], deviceRegistry)).toEqual([
      "monitor-c3",
      "monitor-l15",
    ]);
    expect(connectedMonitorModels([L15_ON, L15_ON], deviceRegistry)).toEqual(["monitor-l15"]);
  });

  it("MP-05 lists none for disconnected monitors, no device or a device that is no monitor", () => {
    expect(connectedMonitorModels([L15_OFF, C3_OFF], deviceRegistry)).toEqual([]);
    expect(connectedMonitorModels([], deviceRegistry)).toEqual([]);
    expect(connectedMonitorModels([L15_ON], [pumpDefinition()])).toEqual([]);
  });
});
