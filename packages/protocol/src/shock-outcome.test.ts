import { describe, expect, expectTypeOf, it } from "vitest";

import { EventLogEntrySchema } from "./event-log.js";
import { InstructorCommandSchema } from "./instructor-command.js";
import { MAX_RATE_BPM } from "./patient-rhythm.js";
import {
  MAX_ISOELECTRIC_PAUSE_MS,
  SetNextShockOutcomePayloadSchema,
  ShockOutcomeAppliedPayloadSchema,
  ShockOutcomeSchema,
  ShockStateSchema,
} from "./shock-outcome.js";

import type { ShockOutcome } from "./shock-outcome.js";
import type { z } from "zod";

function okOutcome(value: unknown): boolean {
  return ShockOutcomeSchema.safeParse(value).success;
}

describe("ShockOutcomeSchema", () => {
  it.each<z.input<typeof ShockOutcomeSchema>>([
    { kind: "unchanged" },
    { kind: "preset", presetId: "rosc" },
    { kind: "rhythm", rhythmId: "sinus" },
    { kind: "rhythm", rhythmId: "sinus", rateBpm: 80 },
  ])("accepts %j", (outcome) => {
    expect(ShockOutcomeSchema.parse(outcome)).toEqual(outcome);
  });

  it.each([0, MAX_RATE_BPM])("accepts the rate %d of a rhythm", (rateBpm) => {
    expect(okOutcome({ kind: "rhythm", rhythmId: "sinus", rateBpm })).toBe(true);
  });

  it.each([-1, MAX_RATE_BPM + 1, Number.NaN, "80"])("rejects the rate %j", (rateBpm) => {
    expect(okOutcome({ kind: "rhythm", rhythmId: "sinus", rateBpm })).toBe(false);
  });

  it.each([
    ["an unknown kind", { kind: "card" }],
    ["no kind", {}],
    ["a preset without an id", { kind: "preset" }],
    ["a preset with an empty id", { kind: "preset", presetId: "" }],
    ["a rhythm without an id", { kind: "rhythm" }],
    ["a rhythm id in upper case", { kind: "rhythm", rhythmId: "Sinus" }],
    ["an extra key on unchanged", { kind: "unchanged", presetId: "rosc" }],
    ["an extra key on a preset", { kind: "preset", presetId: "rosc", rateBpm: 80 }],
    ["an extra key on a rhythm", { kind: "rhythm", rhythmId: "sinus", presetId: "rosc" }],
    ["null", null],
  ])("rejects %s", (_label, value) => {
    expect(okOutcome(value)).toBe(false);
  });

  it("narrows on the kind", () => {
    const outcome: ShockOutcome = ShockOutcomeSchema.parse({ kind: "preset", presetId: "rosc" });

    expect(outcome.kind === "preset" ? outcome.presetId : undefined).toBe("rosc");
    expectTypeOf<ShockOutcome["kind"]>().toEqualTypeOf<"unchanged" | "preset" | "rhythm">();
  });
});

describe("setNextShockOutcome", () => {
  it("accepts an outcome or null as the instructor command", () => {
    for (const outcome of [null, { kind: "unchanged" }, { kind: "preset", presetId: "rosc" }]) {
      expect(
        InstructorCommandSchema.safeParse({ type: "setNextShockOutcome", outcome }).success,
      ).toBe(true);
    }
  });

  it.each([
    ["no outcome", { type: "setNextShockOutcome" }],
    ["an invalid outcome", { type: "setNextShockOutcome", outcome: { kind: "card" } }],
    ["an extra key", { type: "setNextShockOutcome", outcome: null, extra: 1 }],
  ])("rejects the command with %s", (_label, command) => {
    expect(InstructorCommandSchema.safeParse(command).success).toBe(false);
  });

  it("has the outcome as the only payload field", () => {
    expect(SetNextShockOutcomePayloadSchema.safeParse({ outcome: null }).success).toBe(true);
    expect(SetNextShockOutcomePayloadSchema.safeParse({}).success).toBe(false);
  });
});

describe("shockOutcomeApplied", () => {
  const payload = { shockSeq: 11, outcome: { kind: "preset", presetId: "rosc" }, via: "preset" };
  const entry = {
    seq: 12,
    sessionTimeMs: 61_000,
    source: "server",
    type: "shockOutcomeApplied",
    payload,
  };

  it("is a valid entry of the event log", () => {
    expect(EventLogEntrySchema.parse(entry)).toEqual(entry);
  });

  it("parses an old entry without isoelectricPauseMs and keeps the field absent", () => {
    const parsed = ShockOutcomeAppliedPayloadSchema.parse(payload);

    expect(parsed).toEqual(payload);
    expect("isoelectricPauseMs" in parsed).toBe(false);
  });

  it.each([0, 1, 1_500, MAX_ISOELECTRIC_PAUSE_MS])(
    "accepts the isoelectric pause %d ms and logs it in the entry",
    (isoelectricPauseMs) => {
      const withPause = { ...payload, isoelectricPauseMs };

      expect(ShockOutcomeAppliedPayloadSchema.parse(withPause)).toEqual(withPause);
      expect(EventLogEntrySchema.parse({ ...entry, payload: withPause })).toEqual({
        ...entry,
        payload: withPause,
      });
    },
  );

  it.each([-1, MAX_ISOELECTRIC_PAUSE_MS + 1, 1.5, "1000", null, Number.NaN])(
    "rejects the isoelectric pause %j",
    (isoelectricPauseMs) => {
      expect(
        ShockOutcomeAppliedPayloadSchema.safeParse({ ...payload, isoelectricPauseMs }).success,
      ).toBe(false);
    },
  );

  it.each([
    ["a shock seq of 0", { ...payload, shockSeq: 0 }],
    ["a fractional shock seq", { ...payload, shockSeq: 1.5 }],
    ["no shock seq", { outcome: payload.outcome, via: "preset" }],
    ["no outcome", { shockSeq: 11, via: "preset" }],
    ["a via of card", { ...payload, via: "card" }],
    ["no via", { shockSeq: 11, outcome: payload.outcome }],
    ["an extra key", { ...payload, extra: 1 }],
  ])("rejects a payload with %s", (_label, bad) => {
    expect(ShockOutcomeAppliedPayloadSchema.safeParse(bad).success).toBe(false);
  });
});

describe("ShockStateSchema", () => {
  it("SO-04 carries the armed outcome or null", () => {
    expect(ShockStateSchema.safeParse({ nextOutcome: null }).success).toBe(true);
    expect(
      ShockStateSchema.safeParse({ nextOutcome: { kind: "rhythm", rhythmId: "sinus" } }).success,
    ).toBe(true);
  });

  it.each([{}, { nextOutcome: undefined }, { nextOutcome: null, card: null }])(
    "SO-04 rejects %j",
    (value) => {
      expect(ShockStateSchema.safeParse(value).success).toBe(false);
    },
  );
});
