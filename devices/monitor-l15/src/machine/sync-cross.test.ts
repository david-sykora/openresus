import { describe, expect, it } from "vitest";

import { aedMachineWith } from "./aed-options-rig.test-support.js";
import { advisoryMachine, forgetEffects, inAed, messagesOf } from "./aed-rig.test-support.js";
import { DISARM_MESSAGE_DELAY_MS } from "./constants.js";
import { holdOnToPowerOff, messageKeys, send, snapshotOf } from "./harness.test-support.js";
import { deriveLeds, ledOf } from "./leds.js";
import {
  PACING_MACHINE,
  chargedInSync,
  ledIsLit,
  settledManual,
  syncChanges,
  syncIsOn,
  syncMachine,
} from "./sync-rig.test-support.js";
import { inManual, tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

describe("Sync and the other controls (Manual mode)", () => {
  it("TH112 L15-SYN-014 a disarm keeps Sync on and Sync Mode in row 1 while Disarming... shows", () => {
    const harness = chargedInSync();
    send(harness, { type: "patient.padsOff" });
    expect(inManual(harness, "disarming")).toBe(true);
    harness.clock.advanceBy(DISARM_MESSAGE_DELAY_MS);
    expect(messageKeys(harness)).toEqual(expect.arrayContaining(["syncMode", "disarming"]));
    expect(syncIsOn(harness)).toBe(true);
    expect(syncChanges(harness)).toEqual([true]);
  });

  it("TH112 L15-SYN-014 the 60 s disarm keeps Sync on", () => {
    const harness = chargedInSync();
    harness.clock.advanceBy(60_000);
    expect(inManual(harness, "disarming")).toBe(true);
    expect(syncIsOn(harness)).toBe(true);
  });

  it("TH113 L15-SYN-012 OQ-071 PACER with Sync on turns Sync off, reports it and logs it", () => {
    const harness = syncMachine();
    tap(harness, "pacer");
    expect(syncIsOn(harness)).toBe(false);
    expect(ledIsLit(harness, "sync")).toBe(false);
    expect(messageKeys(harness)).not.toContain("syncMode");
    expect(syncChanges(harness)).toEqual([true, false]);
    expect(harness.logs.map((log) => log.text)).toContain("Sync off");
  });

  it("TH113 L15-SYN-012 TH084 PACER with Sync on and a charge disarms the charge and turns Sync off", () => {
    const harness = chargedInSync();
    tap(harness, "pacer");
    expect(inManual(harness, "disarming")).toBe(true);
    expect(syncIsOn(harness)).toBe(false);
    expect(syncChanges(harness)).toEqual([true, false]);
  });

  it("TH113 L15-SYN-012 PACER with Sync off changes nothing about Sync", () => {
    const harness = settledManual();
    tap(harness, "pacer");
    expect(syncChanges(harness)).toEqual([]);
  });

  it("TH102 L15-SYN-002 L15-SYN-012 refusing Sync and PACER with Sync on use the same guard pacerOn", () => {
    const harness = settledManual({}, { machine: PACING_MACHINE });
    tap(harness, "sync");
    expect(syncChanges(harness)).toEqual([]);
    expect(ledOf(deriveLeds(snapshotOf(harness), harness.clock.now()), "sync").lit).toBe(false);
  });
});

describe("Sync and the AED mode", () => {
  it("TH114 L15-SYN-010 L15-AED-001 OQ-044 ANALYZE with Sync on enters the AED mode with Sync off", () => {
    const harness = syncMachine();
    tap(harness, "analyze");
    expect(snapshotOf(harness).context.mode).toBe("aed");
    expect(syncIsOn(harness)).toBe(false);
    expect(ledIsLit(harness, "sync")).toBe(false);
    expect(messageKeys(harness)).not.toContain("syncMode");
  });

  it("TH114 L15-SYN-011 ANALYZE with Sync on reports syncChanged off and logs it", () => {
    const harness = syncMachine();
    tap(harness, "analyze");
    expect(syncChanges(harness)).toEqual([true, false]);
    expect(harness.logs.map((log) => log.text)).toContain("Sync off");
  });

  it("TH114 L15-SYN-010 ANALYZE with Sync on and a charge removes the charge silently", () => {
    const harness = chargedInSync();
    tap(harness, "analyze");
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(messagesOf(harness)).not.toContain("disarming");
    expect(syncIsOn(harness)).toBe(false);
  });

  it("TH114 L15-SYN-010 ANALYZE with Sync off sends no syncChanged", () => {
    const harness = settledManual();
    tap(harness, "analyze");
    expect(syncChanges(harness)).toEqual([]);
  });

  it("TH115 L15-SYN-010 L15-AED-002 SYNC is ignored in the AED protocol and Sync stays off", () => {
    const harness = aedMachineWith("vf", {});
    forgetEffects(harness);
    tap(harness, "sync");
    expect(syncIsOn(harness)).toBe(false);
    expect(syncChanges(harness)).toEqual([]);
    expect(harness.tones).toEqual([]);
    expect(messagesOf(harness)).not.toContain("syncMode");
  });

  it("TH115 L15-SYN-010 L15-AED-076 SYNC is ignored in advisory monitoring", () => {
    const harness = advisoryMachine();
    tap(harness, "sync");
    expect(syncIsOn(harness)).toBe(false);
    expect(syncChanges(harness)).toEqual([]);
  });

  it("L15-AED-028 L15-CTL-084 the SYNC LED is off in the AED protocol", () => {
    const harness = aedMachineWith("vf", {});
    expect(ledIsLit(harness, "sync")).toBe(false);
  });

  it("TH051 L15-SYN-010 OQ-044 AED to Manual starts with Sync off", () => {
    const harness = aedMachineWith("vf", {}, { manualAccess: "aedDirect" });
    tap(harness, "charge");
    expect(snapshotOf(harness).context.mode).toBe("manual");
    expect(syncIsOn(harness)).toBe(false);
    expect(ledIsLit(harness, "sync")).toBe(false);
  });

  it("TH114 L15-SYN-010 a round trip Manual to AED to Manual leaves Sync off", () => {
    const harness = syncMachine();
    tap(harness, "analyze");
    send(harness, { type: "press.energyUp" });
    send(harness, { type: "release.energyUp" });
    expect(syncIsOn(harness)).toBe(false);
  });
});

describe("Sync when the device goes off", () => {
  /** The action types the device sent, in order. */
  function sentTypes(harness: Harness): readonly string[] {
    return harness.actions.map((action) => action.type);
  }

  it("TOP11 L15-SYN-011 power off with Sync on sends syncChanged off before powerChanged", () => {
    const harness = syncMachine();
    holdOnToPowerOff(harness);
    expect(snapshotOf(harness).matches("off")).toBe(true);
    const types = sentTypes(harness);
    expect(types.lastIndexOf("syncChanged")).toBeLessThan(types.lastIndexOf("powerChanged"));
    expect(syncChanges(harness)).toEqual([true, false]);
    expect(syncIsOn(harness)).toBe(false);
  });

  it("TOP12 L15-SYN-011 battery exhaustion with Sync on sends syncChanged off before powerChanged", () => {
    const harness = syncMachine();
    send(harness, { type: "server.setBattery", well: 1, level: 0 });
    send(harness, { type: "server.setBattery", well: 2, level: 0 });
    expect(snapshotOf(harness).matches("off")).toBe(true);
    const types = sentTypes(harness);
    expect(types.lastIndexOf("syncChanged")).toBeLessThan(types.lastIndexOf("powerChanged"));
    expect(syncChanges(harness)).toEqual([true, false]);
  });

  it("TOP11 L15-SYN-011 power off with Sync off sends no syncChanged", () => {
    const harness = settledManual();
    holdOnToPowerOff(harness);
    expect(syncChanges(harness)).toEqual([]);
  });

  it("TOP01 L15-SYN-010 a new power on starts with Sync off", () => {
    const harness = syncMachine();
    holdOnToPowerOff(harness);
    tap(harness, "on");
    harness.clock.advanceBy(8000);
    expect(syncIsOn(harness)).toBe(false);
    expect(ledIsLit(harness, "sync")).toBe(false);
  });
});
