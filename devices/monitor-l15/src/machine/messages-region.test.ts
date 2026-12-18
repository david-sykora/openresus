import { describe, expect, it } from "vitest";

import { SetupProfileIdSchema } from "@openresus/protocol";

import { selectMessages } from "../messages/index.js";
import {
  holdOnToPowerOff,
  messageKeys,
  powerOn,
  profileWith,
  send,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** A device that is on with the self-test message already gone. */
function startOn(): Harness {
  const harness = startMachine();
  powerOn(harness);
  harness.clock.advanceBy(3000);
  return harness;
}

function seqOf(harness: Harness, key: string): number | undefined {
  return snapshotOf(harness).context.messages.active.find((message) => message.key === key)?.seq;
}

describe("messages region", () => {
  it("L15-MSG-002 MS01 adds a message with the next sequence number", () => {
    const harness = startOn();
    const before = snapshotOf(harness).context.messages.counter;
    send(harness, { type: "msg.add", key: "pacerLine", params: { rate: 60 } });
    send(harness, { type: "msg.add", key: "syncMode" });
    expect(messageKeys(harness)).toEqual(["pacerLine", "syncMode"]);
    expect(seqOf(harness, "pacerLine")).toBe(before + 1);
    expect(seqOf(harness, "syncMode")).toBe(before + 2);
    expect(snapshotOf(harness).context.messages.active[0]?.params).toEqual({ rate: 60 });
  });

  it("L15-MSG-002 MS04 ends a timed message at exactly its duration and not 1 ms earlier", () => {
    const harness = startOn();
    send(harness, { type: "msg.add", key: "transmissionCompleted", durationMs: 3000 });
    harness.clock.advanceBy(2999);
    expect(messageKeys(harness)).toEqual(["transmissionCompleted"]);
    harness.clock.advanceBy(1);
    expect(messageKeys(harness)).toEqual([]);
  });

  it("L15-MSG-002 MS04 uses the duration given with the message, not the default", () => {
    const harness = startOn();
    send(harness, { type: "msg.add", key: "autoNibpCancelled", durationMs: 1000 });
    harness.clock.advanceBy(999);
    expect(messageKeys(harness)).toEqual(["autoNibpCancelled"]);
    harness.clock.advanceBy(1);
    expect(messageKeys(harness)).toEqual([]);
  });

  it("L15-MSG-002 MS01 keeps a message without a duration while its condition holds", () => {
    const harness = startOn();
    send(harness, { type: "msg.add", key: "leadOff" });
    harness.clock.advanceBy(3_600_000);
    expect(messageKeys(harness)).toEqual(["leadOff"]);
    send(harness, { type: "msg.remove", key: "leadOff" });
    expect(messageKeys(harness)).toEqual([]);
  });

  it("L15-MSG-002 MS02 renews a message that is added again: new parameters, new sequence number, new timer", () => {
    const harness = startOn();
    send(harness, {
      type: "msg.add",
      key: "transmittingTo",
      params: { site: "A" },
      durationMs: 3000,
    });
    const first = seqOf(harness, "transmittingTo");
    harness.clock.advanceBy(2000);
    send(harness, {
      type: "msg.add",
      key: "transmittingTo",
      params: { site: "B" },
      durationMs: 3000,
    });
    expect(messageKeys(harness)).toEqual(["transmittingTo"]);
    expect(snapshotOf(harness).context.messages.active[0]?.params).toEqual({ site: "B" });
    expect(seqOf(harness, "transmittingTo")).toBe((first ?? 0) + 1);
    harness.clock.advanceBy(2999);
    expect(messageKeys(harness)).toEqual(["transmittingTo"]);
    harness.clock.advanceBy(1);
    expect(messageKeys(harness)).toEqual([]);
  });

  it("L15-MSG-002 MS02 turns a timed message into one that lasts when it is added again without a duration", () => {
    const harness = startOn();
    send(harness, { type: "msg.add", key: "pacingStopped", durationMs: 3000 });
    send(harness, { type: "msg.add", key: "pacingStopped" });
    harness.clock.advanceBy(10_000);
    expect(messageKeys(harness)).toEqual(["pacingStopped"]);
  });

  it("L15-MSG-002 MS03 removes a message and stops its timer", () => {
    const harness = startOn();
    send(harness, { type: "msg.add", key: "transmissionCompleted", durationMs: 3000 });
    send(harness, { type: "msg.remove", key: "transmissionCompleted" });
    expect(messageKeys(harness)).toEqual([]);
    send(harness, { type: "msg.add", key: "transmissionCompleted", durationMs: 5000 });
    harness.clock.advanceBy(3000);
    expect(messageKeys(harness)).toEqual(["transmissionCompleted"]);
    harness.clock.advanceBy(2000);
    expect(messageKeys(harness)).toEqual([]);
  });

  it("L15-MSG-002 MS03 ignores the removal of a message that is not active", () => {
    const harness = startOn();
    const before = snapshotOf(harness).context.messages;
    send(harness, { type: "msg.remove", key: "leadOff" });
    expect(snapshotOf(harness).context.messages).toEqual(before);
  });

  it("L15-PWR-006 MS05 clears all messages at power off and stops their timers", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, { type: "msg.add", key: "leadOff" });
    send(harness, { type: "msg.add", key: "transmissionCompleted", durationMs: 3000 });
    holdOnToPowerOff(harness);
    expect(snapshotOf(harness).context.messages).toEqual({ active: [], counter: 0 });
    harness.clock.advanceBy(10_000);
    expect(messageKeys(harness)).toEqual([]);
  });

  it("L15-MSG-002 MS05 does not let the timer of an earlier session end a message of the next one", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, { type: "msg.add", key: "transmissionCompleted", durationMs: 9000 });
    holdOnToPowerOff(harness);
    send(harness, { type: "press.on" });
    send(harness, { type: "release.on" });
    harness.clock.advanceBy(7999);
    harness.clock.advanceBy(1);
    send(harness, { type: "msg.add", key: "transmissionCompleted", durationMs: 3000 });
    harness.clock.advanceBy(2999);
    expect(messageKeys(harness)).toContain("transmissionCompleted");
  });

  it("L15-MSG-004 keeps the catalogue key while a new language stays pending (L15-SET-001)", () => {
    const harness = startOn();
    send(harness, { type: "msg.add", key: "leadOff" });
    send(harness, {
      type: "setup.changed",
      profileId: SetupProfileIdSchema.parse("aed-training"),
      profile: profileWith({ language: "cs" }),
    });
    expect(snapshotOf(harness).context.language).toBe("en");
    expect(messageKeys(harness)).toEqual(["leadOff"]);
  });

  it("L15-MSG-005 L15-SCR-020 selects the rows from the context of the machine", () => {
    const harness = startOn();
    send(harness, { type: "msg.add", key: "pacerLine", params: { mode: "Demand" } });
    send(harness, { type: "msg.add", key: "pacingStopped" });
    const selection = selectMessages(snapshotOf(harness).context.messages);
    expect(selection.upper?.key).toBe("pacerLine");
    expect(selection.lower?.key).toBe("pacingStopped");
    expect(selectMessages(snapshotOf(harness).context.messages)).toEqual(selection);
  });

  it("L15-MSG-007 L15-SCR-020 keeps the self-test message in the lower row", () => {
    const harness = startMachine();
    powerOn(harness);
    const selection = selectMessages(snapshotOf(harness).context.messages);
    expect(selection.lower?.key).toBe("selfTestPassed");
    expect(selection.upper).toBeUndefined();
    expect(selection.panel).toEqual([]);
  });

  it("L15-MSG-003 L15-SCR-020 puts the low-battery message in the lower row and the self-test message above it", () => {
    const harness = startMachine({
      setup: profileWith({ simulation: { battery1: { kind: "charged", chargePercent: 10 } } }),
    });
    powerOn(harness);
    expect(messageKeys(harness)).toEqual(["selfTestPassed", "batteryLow"]);
    const selection = selectMessages(snapshotOf(harness).context.messages);
    expect(selection.lower?.key).toBe("batteryLow");
    expect(selection.upper?.key).toBe("selfTestPassed");
  });
});
