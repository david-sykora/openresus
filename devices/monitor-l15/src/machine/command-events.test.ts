import { describe, expect, it } from "vitest";

import type { MonitorL15ConditionCommand } from "@openresus/protocol";

import { eventOfCommand } from "./command-events.js";

describe("eventOfCommand", () => {
  it("L15-PWR-024 maps setBattery to server.setBattery with the level in percent", () => {
    expect(eventOfCommand({ type: "setBattery", well: 1, levelPercent: 42 })).toEqual({
      type: "server.setBattery",
      well: 1,
      level: 42,
    });
    expect(eventOfCommand({ type: "setBattery", well: 2, levelPercent: "absent" })).toEqual({
      type: "server.setBattery",
      well: 2,
      level: "absent",
    });
  });

  it("L15-PWR-023 maps setAuxPower to server.setAux", () => {
    expect(eventOfCommand({ type: "setAuxPower", on: true })).toEqual({
      type: "server.setAux",
      on: true,
    });
  });

  it("L15-MAN-017 maps setTherapyCable to server.cableOk and server.cableFault", () => {
    expect(eventOfCommand({ type: "setTherapyCable", connected: true })).toEqual({
      type: "server.cableOk",
    });
    expect(eventOfCommand({ type: "setTherapyCable", connected: false })).toEqual({
      type: "server.cableFault",
    });
  });

  it("L15-AED-045 maps setNextAnalysisOverride to server.forceDecision", () => {
    expect(eventOfCommand({ type: "setNextAnalysisOverride", decision: "noShock" })).toEqual({
      type: "server.forceDecision",
      decision: "noShock",
    });
  });

  it("NB15 L15-NBP-006 maps setNextNibpFailure to server.nibpFailNext, with null to clear", () => {
    expect(eventOfCommand({ type: "setNextNibpFailure", kind: "motion" })).toEqual({
      type: "server.nibpFailNext",
      kind: "motion",
    });
    expect(eventOfCommand({ type: "setNextNibpFailure", kind: null })).toEqual({
      type: "server.nibpFailNext",
      kind: null,
    });
  });

  it("NB08 L15-NBP-006 maps failNibpNow to server.nibpFailNow", () => {
    expect(eventOfCommand({ type: "failNibpNow", kind: "airLeak" })).toEqual({
      type: "server.nibpFailNow",
      kind: "airLeak",
    });
  });

  it("maps every valid command to a server event", () => {
    const commands: readonly MonitorL15ConditionCommand[] = [
      { type: "setBattery", well: 1, levelPercent: 100 },
      { type: "setAuxPower", on: false },
      { type: "setTherapyCable", connected: false },
      { type: "setNextAnalysisOverride", decision: "auto" },
      { type: "setNextNibpFailure", kind: null },
    ];
    for (const command of commands) {
      expect(eventOfCommand(command)?.type).toMatch(/^server\./u);
    }
  });
});
