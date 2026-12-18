import { describe, expect, it } from "vitest";

import { createPatientCatalogue } from "@openresus/physiology";
import type { PatientCommand } from "@openresus/physiology";
import { InstructorCommandSchema, ShockOutcomeSchema } from "@openresus/protocol";
import type { RhythmCategory } from "@openresus/protocol";

import { rejectPatientCommand, rejectShockOutcome } from "./command-guard.js";
import { isPatientCommand } from "./patient-command.js";

const CATALOGUE = createPatientCatalogue();

function patientCommand(input: object): PatientCommand {
  const parsed = InstructorCommandSchema.parse(input);
  if (!isPatientCommand(parsed)) {
    throw new Error(`${parsed.type} is not a patient command`);
  }
  return parsed;
}

function reject(
  input: object,
  rhythmCategory: RhythmCategory = "perfusing",
): ReturnType<typeof rejectPatientCommand> {
  return rejectPatientCommand(CATALOGUE, patientCommand(input), rhythmCategory);
}

describe("rejectPatientCommand", () => {
  it("refuses an unknown rhythm with notFound and a fixed message", () => {
    expect(reject({ type: "setRhythm", rhythmId: "no-such-rhythm" })).toEqual({
      ok: false,
      error: "notFound",
      message: "Unknown rhythm",
    });
  });

  it("refuses an unknown preset with notFound and a fixed message", () => {
    expect(reject({ type: "applyPreset", presetId: "no-such-preset", transitionMs: 0 })).toEqual({
      ok: false,
      error: "notFound",
      message: "Unknown preset",
    });
  });

  it("RP-05 accepts setHemodynamics for both states, because the catalogue has normal and rosc", () => {
    for (const value of ["stable", "unstable"]) {
      expect(reject({ type: "setHemodynamics", value, transitionMs: 0 })).toBeUndefined();
    }
  });

  it("RP-05 refuses setHemodynamics with notFound when the catalogue has no preset of the state", () => {
    const catalogue = { ...CATALOGUE, preset: (): undefined => undefined };

    expect(
      rejectPatientCommand(
        catalogue,
        patientCommand({ type: "setHemodynamics", value: "stable", transitionMs: 0 }),
        "perfusing",
      ),
    ).toEqual({ ok: false, error: "notFound", message: "Unknown preset" });
  });

  it("refuses a rhythm that is not selectable", () => {
    expect(reject({ type: "setRhythm", rhythmId: "paced" })).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
  });

  it.each([
    ["one below the range", 59, true],
    ["the lowest rate of the range", 60, false],
    ["the highest rate of the range", 100, false],
    ["one above the range", 101, true],
  ])("sinus with %s (%s bpm) is refused: %s", (_label, rateBpm, refused) => {
    const result = reject({ type: "setRhythm", rhythmId: "sinus", rateBpm });

    expect(result === undefined).toBe(!refused);
    if (result !== undefined) {
      expect(result).toMatchObject({ ok: false, error: "invalidPayload" });
    }
  });

  it("accepts a rhythm without a rate range whatever the rate", () => {
    expect(reject({ type: "setRhythm", rhythmId: "asystole", rateBpm: 40 })).toBeUndefined();
  });

  it("accepts a known rhythm and a known preset", () => {
    expect(reject({ type: "setRhythm", rhythmId: "vf", amplitudeMv: 0.4 })).toBeUndefined();
    expect(reject({ type: "applyPreset", presetId: "rosc", transitionMs: 1000 })).toBeUndefined();
  });

  it("has nothing against the commands that name no catalogue key", () => {
    expect(reject({ type: "setVitals", vitals: { hr: 60 }, transitionMs: 0 })).toBeUndefined();
    expect(reject({ type: "setAttachment", attachment: "pads", value: true })).toBeUndefined();
    expect(reject({ type: "setFlags", flags: { motion: true } })).toBeUndefined();
    expect(reject({ type: "setPacingResponse", captureThresholdMa: 120 })).toBeUndefined();
  });

  it("has nothing against setEcgPathology, whatever the rhythm: the schema holds its rules", () => {
    const pathology = {
      type: "setEcgPathology",
      preset: "stemiProximalLad",
      stMm: 4.5,
      stage: "acute",
    } as const;

    expect(reject(pathology)).toBeUndefined();
    expect(reject(pathology, "nonPerfusing")).toBeUndefined();
  });

  it("refuses forceMeasurable true with conflict while the rhythm is not perfusing", () => {
    expect(reject({ type: "setFlags", flags: { forceMeasurable: true } }, "nonPerfusing")).toEqual({
      ok: false,
      error: "conflict",
      message: "Only a perfusing rhythm can be forced measurable",
    });
  });

  it("accepts forceMeasurable true for a perfusing rhythm and false for any rhythm", () => {
    expect(reject({ type: "setFlags", flags: { forceMeasurable: true } })).toBeUndefined();
    expect(
      reject({ type: "setFlags", flags: { forceMeasurable: false } }, "nonPerfusing"),
    ).toBeUndefined();
  });

  it.each(["normal", "rosc"])("US-01 accepts vitalsOnly for the preset %s", (presetId) => {
    expect(
      reject({ type: "applyPreset", presetId, transitionMs: 0, vitalsOnly: true }),
    ).toBeUndefined();
  });

  it.each(["worsening", "improving"])(
    "US-01 refuses vitalsOnly for the preset %s without vitals with invalidPayload",
    (presetId) => {
      expect(
        reject({ type: "applyPreset", presetId, transitionMs: 0, vitalsOnly: true }),
      ).toMatchObject({ ok: false, error: "invalidPayload" });
      expect(reject({ type: "applyPreset", presetId, transitionMs: 0 })).toBeUndefined();
    },
  );
});

describe("rejectShockOutcome", () => {
  function rejectOutcome(input: object | null): ReturnType<typeof rejectShockOutcome> {
    return rejectShockOutcome(CATALOGUE, input === null ? null : ShockOutcomeSchema.parse(input));
  }

  it.each([
    ["null", null],
    ["unchanged", { kind: "unchanged" }],
    ["a known preset", { kind: "preset", presetId: "rosc" }],
    ["a known rhythm", { kind: "rhythm", rhythmId: "sinus" }],
    ["a known rhythm with a rate in its range", { kind: "rhythm", rhythmId: "sinus", rateBpm: 80 }],
    ["a rhythm without a rate range and a rate", { kind: "rhythm", rhythmId: "asystole" }],
  ])("accepts %s", (_label, outcome) => {
    expect(rejectOutcome(outcome)).toBeUndefined();
  });

  it("refuses an unknown preset and an unknown rhythm with notFound", () => {
    expect(rejectOutcome({ kind: "preset", presetId: "no-such-preset" })).toEqual({
      ok: false,
      error: "notFound",
      message: "Unknown preset",
    });
    expect(rejectOutcome({ kind: "rhythm", rhythmId: "no-such-rhythm" })).toEqual({
      ok: false,
      error: "notFound",
      message: "Unknown rhythm",
    });
  });

  it("refuses a rhythm that cannot be selected and a rate outside the range", () => {
    expect(rejectOutcome({ kind: "rhythm", rhythmId: "paced" })).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
    expect(rejectOutcome({ kind: "rhythm", rhythmId: "sinus", rateBpm: 299 })).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
  });
});
