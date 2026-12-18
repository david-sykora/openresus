import { describe, expect, it } from "vitest";

import { presetInput, rhythmInput } from "./catalogue-fixtures.test-support.js";
import { findCatalogueProblems } from "./catalogue-problems.js";
import { PresetDefinitionSchema } from "./preset-definition.js";
import { RhythmDefinitionSchema } from "./rhythm-definition.js";

import type { PresetDefinitionInput } from "./preset-definition.js";
import type { RhythmDefinitionInput } from "./rhythm-definition.js";

function problems(
  rhythms: readonly RhythmDefinitionInput[],
  presets: readonly PresetDefinitionInput[],
): readonly string[] {
  return findCatalogueProblems(
    rhythms.map((entry) => RhythmDefinitionSchema.parse(entry)),
    presets.map((entry) => PresetDefinitionSchema.parse(entry)),
  );
}

describe("findCatalogueProblems", () => {
  it("finds nothing in a consistent catalogue", () => {
    expect(problems([rhythmInput()], [presetInput()])).toEqual([]);
  });

  it("finds a rhythm id and a rhythm label key used twice", () => {
    expect(problems([rhythmInput(), rhythmInput()], [])).toEqual([
      "duplicate rhythm id 'sinus'",
      "duplicate rhythm labelKey 'physiology.rhythm.sinus'",
    ]);
  });

  it("reports a repeated id once however often it is repeated", () => {
    expect(problems([rhythmInput(), rhythmInput(), rhythmInput()], [])[0]).toBe(
      "duplicate rhythm id 'sinus'",
    );
    expect(problems([rhythmInput(), rhythmInput(), rhythmInput()], [])).toHaveLength(2);
  });

  it("finds a rhythm whose label key is in the preset group", () => {
    expect(problems([rhythmInput({ labelKey: "physiology.preset.sinus" })], [])).toEqual([
      "rhythm 'sinus': labelKey must start with physiology.rhythm.",
    ]);
  });

  it("finds a preset whose label key is in the rhythm group", () => {
    expect(
      problems([rhythmInput()], [presetInput({ labelKey: "physiology.rhythm.normal" })]),
    ).toEqual(["preset 'normal': labelKey must start with physiology.preset."]);
  });

  it("finds a preset id and a preset label key used twice", () => {
    expect(problems([rhythmInput()], [presetInput(), presetInput()])).toEqual([
      "duplicate preset id 'normal'",
      "duplicate preset labelKey 'physiology.preset.normal'",
    ]);
  });

  it("finds a preset that names a rhythm the catalogue does not have", () => {
    expect(problems([rhythmInput()], [presetInput({ rhythmId: "vf" })])).toEqual([
      "preset 'normal': unknown rhythm 'vf'",
    ]);
  });

  it("accepts a preset without a rhythm", () => {
    const preset = presetInput({ vitals: {}, vitalSteps: { hr: 5 } });
    delete preset.rhythmId;

    expect(problems([rhythmInput()], [preset])).toEqual([]);
  });

  it("checks the rate of a preset against the range of its rhythm, at both ends", () => {
    expect(problems([rhythmInput()], [presetInput({ rateBpm: 60 })])).toEqual([]);
    expect(problems([rhythmInput()], [presetInput({ rateBpm: 100 })])).toEqual([]);
    expect(problems([rhythmInput()], [presetInput({ rateBpm: 59 })])).toEqual([
      "preset 'normal': rateBpm 59 is outside the rate range of rhythm 'sinus'",
    ]);
    expect(problems([rhythmInput()], [presetInput({ rateBpm: 101 })])).toHaveLength(1);
  });

  it("does not check the rate of a preset against a rhythm without a range", () => {
    const asystole = rhythmInput({
      id: "asystole",
      labelKey: "physiology.rhythm.asystole",
      category: "nonPerfusing",
      defaultRateBpm: null,
      rateRange: null,
      generator: { id: "asystole", params: {} },
      shockAdvisory: { peakToPeakMv: 0, rateBpm: 0, qrsMs: 0, pulseless: true },
    });

    expect(problems([asystole], [presetInput({ rhythmId: "asystole", rateBpm: 50 })])).toEqual([]);
  });
});
