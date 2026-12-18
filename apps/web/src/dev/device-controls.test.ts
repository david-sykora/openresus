import { describe, expect, it } from "vitest";

import { DeviceInstanceIdSchema } from "@openresus/protocol";
import type { SessionDevice } from "@openresus/protocol";

import { TEST_DEVICE_INSTANCE_ID } from "../session/fixtures.test-support.js";
import {
  auxPowerCommand,
  batteryLevelCommand,
  batteryRemoveCommand,
  decisionCommand,
  parseDecisionChoice,
  selectedDevice,
  shortInstanceId,
  therapyCableCommand,
} from "./device-controls.js";

const OTHER = DeviceInstanceIdSchema.parse("523e4567-e89b-82d3-a456-426614174005");

const DEVICES: readonly SessionDevice[] = [
  {
    deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
    deviceId: "monitor-l15",
    connected: true,
    label: null,
    setupProfileId: null,
  },
  {
    deviceInstanceId: OTHER,
    deviceId: "monitor-l15",
    connected: false,
    label: null,
    setupProfileId: null,
  },
];

describe("device controls", () => {
  it("makes a setBattery command from a level from 0 to 100", () => {
    expect(batteryLevelCommand(TEST_DEVICE_INSTANCE_ID, 1, "0")).toEqual({
      type: "setBattery",
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      well: 1,
      levelPercent: 0,
    });
    expect(batteryLevelCommand(TEST_DEVICE_INSTANCE_ID, 2, " 62.5 ")).toMatchObject({
      well: 2,
      levelPercent: 62.5,
    });
    expect(batteryLevelCommand(TEST_DEVICE_INSTANCE_ID, 1, "100")).toMatchObject({
      levelPercent: 100,
    });
  });

  it("makes no battery command from text that is not a level", () => {
    for (const text of ["", "  ", "abc", "-0.1", "100.1", "Infinity", "NaN"]) {
      expect(batteryLevelCommand(TEST_DEVICE_INSTANCE_ID, 1, text)).toBeUndefined();
    }
  });

  it("makes the commands for an absent battery, auxiliary power and the cable", () => {
    expect(batteryRemoveCommand(OTHER, 2)).toEqual({
      type: "setBattery",
      deviceInstanceId: OTHER,
      well: 2,
      levelPercent: "absent",
    });
    expect(auxPowerCommand(OTHER, true)).toEqual({
      type: "setAuxPower",
      deviceInstanceId: OTHER,
      on: true,
    });
    expect(therapyCableCommand(OTHER, false)).toEqual({
      type: "setTherapyCable",
      deviceInstanceId: OTHER,
      connected: false,
    });
  });

  it("makes the next decision command and reads a choice from a select value", () => {
    expect(decisionCommand("noShock")).toEqual({
      type: "setNextAnalysisOverride",
      decision: "noShock",
    });
    expect(parseDecisionChoice("shock")).toBe("shock");
    expect(parseDecisionChoice("later")).toBeUndefined();
    expect(parseDecisionChoice(undefined)).toBeUndefined();
  });

  it("picks the chosen device while it is in the session, else the first one", () => {
    expect(selectedDevice(DEVICES, OTHER)?.deviceInstanceId).toBe(OTHER);
    expect(selectedDevice(DEVICES, undefined)?.deviceInstanceId).toBe(TEST_DEVICE_INSTANCE_ID);
    expect(selectedDevice(DEVICES.slice(0, 1), OTHER)?.deviceInstanceId).toBe(
      TEST_DEVICE_INSTANCE_ID,
    );
    expect(selectedDevice([], OTHER)).toBeUndefined();
  });

  it("shortens an instance ID to its first eight characters", () => {
    expect(shortInstanceId(TEST_DEVICE_INSTANCE_ID)).toBe("323e4567");
  });
});
