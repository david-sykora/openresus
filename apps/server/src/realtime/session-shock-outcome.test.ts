import { describe, expect, it } from "vitest";

import { EventLogEntrySchema, ShockOutcomeSchema } from "@openresus/protocol";
import type { EventLogEntry } from "@openresus/protocol";

import { SessionShockOutcome, rebuildNextShockOutcome } from "./session-shock-outcome.js";

const SINUS = ShockOutcomeSchema.parse({ kind: "rhythm", rhythmId: "sinus", rateBpm: 70 });
const ROSC = ShockOutcomeSchema.parse({ kind: "preset", presetId: "rosc" });

function armedEntry(seq: number, outcome: unknown): EventLogEntry {
  return EventLogEntrySchema.parse({
    seq,
    sessionTimeMs: 1000,
    source: "instructor",
    type: "setNextShockOutcome",
    payload: { outcome },
  });
}

function appliedEntry(seq: number): EventLogEntry {
  return EventLogEntrySchema.parse({
    seq,
    sessionTimeMs: 2000,
    source: "server",
    type: "shockOutcomeApplied",
    payload: { shockSeq: seq - 1, outcome: SINUS, via: "preset" },
  });
}

function otherEntry(seq: number): EventLogEntry {
  return EventLogEntrySchema.parse({
    seq,
    sessionTimeMs: 0,
    source: "server",
    type: "sessionStarted",
    payload: {},
  });
}

describe("rebuildNextShockOutcome", () => {
  it("returns the armed outcome when nothing was applied", () => {
    expect(rebuildNextShockOutcome(armedEntry(5, SINUS), undefined)).toEqual(SINUS);
  });

  it("returns the armed outcome when it is newer than the applied one", () => {
    expect(rebuildNextShockOutcome(armedEntry(9, ROSC), appliedEntry(7))).toEqual(ROSC);
  });

  it("returns nothing when an applied outcome is newer than the arming", () => {
    expect(rebuildNextShockOutcome(armedEntry(5, SINUS), appliedEntry(7))).toBeNull();
  });

  it.each([
    ["a disarming", armedEntry(5, null)],
    ["an arming of unchanged", armedEntry(5, { kind: "unchanged" })],
    ["no entry", undefined],
    ["an entry of another type", otherEntry(5)],
  ])("returns nothing for %s", (_label, entry) => {
    expect(rebuildNextShockOutcome(entry, undefined)).toBeNull();
  });

  it("ignores an entry that is not an applied outcome", () => {
    expect(rebuildNextShockOutcome(armedEntry(5, SINUS), otherEntry(7))).toEqual(SINUS);
  });
});

describe("SessionShockOutcome", () => {
  it("starts with nothing armed, or with the outcome it is given", () => {
    expect(new SessionShockOutcome().next()).toBeNull();
    expect(new SessionShockOutcome(SINUS).next()).toEqual(SINUS);
  });

  it("arms, replaces and disarms", () => {
    const outcome = new SessionShockOutcome();

    outcome.arm(SINUS);
    expect(outcome.next()).toEqual(SINUS);
    outcome.arm(ROSC);
    expect(outcome.next()).toEqual(ROSC);
    outcome.arm(null);
    expect(outcome.next()).toBeNull();
  });

  it("keeps unchanged as nothing", () => {
    const outcome = new SessionShockOutcome({ kind: "unchanged" });
    expect(outcome.next()).toBeNull();

    outcome.arm(SINUS);
    outcome.arm({ kind: "unchanged" });

    expect(outcome.next()).toBeNull();
  });

  it("take returns the armed outcome once and disarms", () => {
    const outcome = new SessionShockOutcome(SINUS);

    expect(outcome.take()).toEqual(SINUS);
    expect(outcome.take()).toBeNull();
    expect(outcome.next()).toBeNull();
  });
});
