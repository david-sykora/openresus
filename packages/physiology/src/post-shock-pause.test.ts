import { describe, expect, it } from "vitest";

import { PresetIdSchema, RhythmIdSchema } from "@openresus/protocol";
import type { PresetId, RhythmId, ShockOutcome } from "@openresus/protocol";

import { createPatientCatalogue } from "./catalogue/create-patient-catalogue.js";
import { POST_SHOCK_ISOELECTRIC_PAUSE_MS, isRhythmChanging } from "./post-shock-pause.js";

import type { PatientCatalogue, PresetDefinition } from "./catalogue.js";

const SINUS = RhythmIdSchema.parse("sinus");
const VF = RhythmIdSchema.parse("vf");
const ASYSTOLE = RhythmIdSchema.parse("asystole");

function preset(id: string, rhythmId?: RhythmId): PresetDefinition {
  return {
    id: PresetIdSchema.parse(id),
    vitals: {},
    ...(rhythmId === undefined ? {} : { rhythmId }),
  };
}

/** A catalogue with three presets: one with a rhythm, one with a rhythm other than any used here, one without. */
const CATALOGUE: PatientCatalogue = {
  rhythm: () => undefined,
  preset: (id: PresetId): PresetDefinition | undefined =>
    [preset("to-sinus", SINUS), preset("to-vf", VF), preset("vitals-only")].find(
      (candidate) => candidate.id === id,
    ),
};

const UNCHANGED: ShockOutcome = { kind: "unchanged" };

function rhythmOutcome(rhythmId: RhythmId, rateBpm?: number): ShockOutcome {
  return { kind: "rhythm", rhythmId, ...(rateBpm === undefined ? {} : { rateBpm }) };
}

function presetOutcome(presetId: string): ShockOutcome {
  return { kind: "preset", presetId: PresetIdSchema.parse(presetId) };
}

describe("POST_SHOCK_ISOELECTRIC_PAUSE_MS", () => {
  it("is 2000 ms", () => {
    expect(POST_SHOCK_ISOELECTRIC_PAUSE_MS).toBe(2000);
  });
});

describe("isRhythmChanging", () => {
  const cases: readonly [string, RhythmId, ShockOutcome, boolean][] = [
    ["unchanged is never changing", VF, UNCHANGED, false],
    ["unchanged from asystole is never changing", ASYSTOLE, UNCHANGED, false],
    ["a rhythm outcome with another id changes", VF, rhythmOutcome(SINUS), true],
    ["a rhythm outcome with the same id does not change", SINUS, rhythmOutcome(SINUS), false],
    [
      "a rhythm outcome with the same id and a new rate does not change",
      SINUS,
      rhythmOutcome(SINUS, 120),
      false,
    ],
    ["a rhythm outcome with another id and a rate changes", SINUS, rhythmOutcome(VF, 0), true],
    ["a preset with another rhythm changes", VF, presetOutcome("to-sinus"), true],
    ["a preset with the same rhythm does not change", SINUS, presetOutcome("to-sinus"), false],
    ["a preset without a rhythm does not change", VF, presetOutcome("vitals-only"), false],
    ["an unknown preset does not change", VF, presetOutcome("no-such-preset"), false],
  ];

  it.each(cases)("%s", (_name, current, outcome, expected) => {
    expect(isRhythmChanging(current, outcome, CATALOGUE)).toBe(expected);
  });

  it("follows the generated catalogue: rosc changes from vf, worsening and improving never change", () => {
    const catalogue = createPatientCatalogue();
    expect(isRhythmChanging(VF, presetOutcome("rosc"), catalogue)).toBe(true);
    expect(isRhythmChanging(VF, presetOutcome("worsening"), catalogue)).toBe(false);
    expect(isRhythmChanging(VF, presetOutcome("improving"), catalogue)).toBe(false);
  });
});
