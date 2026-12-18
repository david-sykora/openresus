import { describe, expect, it } from "vitest";

import { SetupProfileIdSchema, monitorD3AlsTrainingProfile } from "@openresus/protocol";

import { eventOfCommand } from "./command-events.js";

describe("MonitorD3 commands of the server", () => {
  it("D3-PWR-040 setBattery with well 1 becomes server.setBattery of the instructor, with a charge or absent", () => {
    expect(eventOfCommand({ type: "setBattery", well: 1, levelPercent: 42 })).toEqual({
      type: "server.setBattery",
      level: 42,
      source: "instructor",
    });
    expect(eventOfCommand({ type: "setBattery", well: 1, levelPercent: "absent" })).toEqual({
      type: "server.setBattery",
      level: "absent",
      source: "instructor",
    });
  });

  it("D3-PWR-040 a battery well other than 1 is ignored: the device has one slot", () => {
    expect(eventOfCommand({ type: "setBattery", well: 2, levelPercent: 42 })).toBeUndefined();
    expect(eventOfCommand({ type: "setBattery", well: 3, levelPercent: 0 })).toBeUndefined();
  });

  it("D3-PWR-040 setAuxPower becomes server.setMains of the instructor", () => {
    expect(eventOfCommand({ type: "setAuxPower", on: true })).toEqual({
      type: "server.setMains",
      on: true,
      source: "instructor",
    });
    expect(eventOfCommand({ type: "setAuxPower", on: false })).toEqual({
      type: "server.setMains",
      on: false,
      source: "instructor",
    });
  });

  it("D3-SET-042 setTherapyCable becomes server.setTherapyCable of the instructor", () => {
    expect(eventOfCommand({ type: "setTherapyCable", connected: false })).toEqual({
      type: "server.setTherapyCable",
      connected: false,
      source: "instructor",
    });
  });

  it("D3-SET-001 applySetupProfile becomes setup.changed with the id and the values of the profile", () => {
    const profileId = SetupProfileIdSchema.parse("als-training");
    expect(
      eventOfCommand({
        type: "applySetupProfile",
        profileId,
        profile: monitorD3AlsTrainingProfile,
      }),
    ).toEqual({ type: "setup.changed", profileId, profile: monitorD3AlsTrainingProfile });
  });

  it.each(["shock", "noShock", "auto"] as const)(
    "D3-AED-034 setNextAnalysisOverride %s maps to server.forceDecision",
    (decision) => {
      expect(eventOfCommand({ type: "setNextAnalysisOverride", decision })).toEqual({
        type: "server.forceDecision",
        decision,
      });
    },
  );

  it("D3-NBP-040 setNextNibpFailure maps to nibp.armFailure (a kind arms, null clears) and failNibpNow to nibp.failNow", () => {
    expect(eventOfCommand({ type: "setNextNibpFailure", kind: null })).toEqual({
      type: "nibp.armFailure",
      kind: null,
    });
    expect(eventOfCommand({ type: "setNextNibpFailure", kind: "motion" })).toEqual({
      type: "nibp.armFailure",
      kind: "motion",
    });
    expect(eventOfCommand({ type: "failNibpNow", kind: "timeOut" })).toEqual({
      type: "nibp.failNow",
      kind: "timeOut",
    });
  });
});
