import { describe, expect, it } from "vitest";

import { MonitorC3DeviceCommandSchema, monitorC3FactoryProfile } from "@openresus/protocol";

import { eventOfCommand } from "./command-events.js";

describe("commands of the server", () => {
  it("C3-PWR-064 maps setBattery to the slot and the level of the instructor", () => {
    expect(eventOfCommand({ type: "setBattery", well: 3, levelPercent: 12.5 })).toEqual({
      type: "server.setBattery",
      slot: 3,
      levelPercent: 12.5,
    });
    expect(eventOfCommand({ type: "setBattery", well: 1, levelPercent: "absent" })).toEqual({
      type: "server.setBattery",
      slot: 1,
      levelPercent: "absent",
    });
  });

  it("C3-PWR-064 C3-PWR-055 maps setAuxPower to the mains condition", () => {
    expect(eventOfCommand({ type: "setAuxPower", on: true })).toEqual({
      type: "server.setMains",
      on: true,
    });
  });

  it("C3-SET-001 maps applySetupProfile to the pending profile", () => {
    const command = MonitorC3DeviceCommandSchema.parse({
      type: "applySetupProfile",
      profileId: "factory",
      profile: monitorC3FactoryProfile,
    });
    expect(eventOfCommand(command)).toMatchObject({ type: "setup.changed", profileId: "factory" });
  });

  it("C3-NBP-022 maps setNextNibpFailure to server.nibpFailNext and failNibpNow to server.nibpFailNow", () => {
    expect(eventOfCommand({ type: "setNextNibpFailure", kind: "airLeak" })).toEqual({
      type: "server.nibpFailNext",
      kind: "airLeak",
    });
    expect(eventOfCommand({ type: "setNextNibpFailure", kind: null })).toEqual({
      type: "server.nibpFailNext",
      kind: null,
    });
    expect(eventOfCommand({ type: "failNibpNow", kind: "motion" })).toEqual({
      type: "server.nibpFailNow",
      kind: "motion",
    });
  });

  it("C3-MAN-063 maps the therapy cable to the pads plugged into or unplugged from the device", () => {
    expect(eventOfCommand({ type: "setTherapyCable", connected: true })).toEqual({
      type: "patient.cableOn",
    });
    expect(eventOfCommand({ type: "setTherapyCable", connected: false })).toEqual({
      type: "patient.cableOff",
    });
  });

  it("C3-AED-085 AE53 maps setNextAnalysisOverride to server.forceDecision with the decision of the instructor", () => {
    for (const decision of ["shock", "noShock", "auto"] as const) {
      expect(eventOfCommand({ type: "setNextAnalysisOverride", decision })).toEqual({
        type: "server.forceDecision",
        decision,
      });
    }
  });
});
