import { describe, expect, it } from "vitest";

import { PresetIdSchema, RhythmIdSchema } from "@openresus/protocol";

import { PhysiologyError } from "../physiology-error.js";
import { presetInput, rhythmInput } from "./catalogue-fixtures.test-support.js";
import { createPatientCatalogue } from "./create-patient-catalogue.js";
import { describeIssues } from "./describe-issues.js";
import { RhythmDefinitionSchema } from "./rhythm-definition.js";

function messageOf(action: () => unknown): string {
  try {
    action();
  } catch (error: unknown) {
    // The test inspects the project error's code and message; anything else is a failure.
    if (error instanceof PhysiologyError) {
      return `${error.code}: ${error.message}`;
    }
    throw error;
  }
  return "no error";
}

const SINUS = RhythmIdSchema.parse("sinus");
const NORMAL = PresetIdSchema.parse("normal");
const MISSING_RHYTHM = RhythmIdSchema.parse("missing");
const MISSING_PRESET = PresetIdSchema.parse("missing");

describe("createPatientCatalogue", () => {
  it("finds a rhythm and a preset by key and lists them in order", () => {
    const catalogue = createPatientCatalogue({
      rhythms: [rhythmInput(), rhythmInput({ id: "other", labelKey: "physiology.rhythm.other" })],
      presets: [presetInput()],
    });

    expect(catalogue.rhythm(SINUS)?.defaultRateBpm).toBe(80);
    expect(catalogue.preset(NORMAL)?.rhythmId).toBe("sinus");
    expect(catalogue.rhythms.map((rhythm) => rhythm.id)).toEqual(["sinus", "other"]);
    expect(catalogue.presets.map((preset) => preset.id)).toEqual(["normal"]);
  });

  it("answers undefined for a key the catalogue does not have", () => {
    const catalogue = createPatientCatalogue({ rhythms: [rhythmInput()], presets: [] });

    expect(catalogue.rhythm(MISSING_RHYTHM)).toBeUndefined();
    expect(catalogue.preset(MISSING_PRESET)).toBeUndefined();
  });

  it("rejects an entry that violates its schema, naming the entry and the field", () => {
    const message = messageOf(() =>
      createPatientCatalogue({
        rhythms: [rhythmInput({ defaultAmplitudeMv: 31 })],
        presets: [presetInput({ vitals: { hr: 301 } })],
      }),
    );

    expect(message).toContain("INVALID_CATALOGUE");
    expect(message).toContain("rhythm sinus: defaultAmplitudeMv: ");
    expect(message).toContain("preset normal: vitals.hr: ");
  });

  it("rejects entries that contradict each other", () => {
    expect(
      messageOf(() =>
        createPatientCatalogue({
          rhythms: [rhythmInput()],
          presets: [presetInput({ rhythmId: "missing" })],
        }),
      ),
    ).toBe("INVALID_CATALOGUE: preset 'normal': unknown rhythm 'missing'");
  });

  it("reports every problem at once", () => {
    const message = messageOf(() =>
      createPatientCatalogue({
        rhythms: [rhythmInput(), rhythmInput()],
        presets: [presetInput({ rhythmId: "missing" })],
      }),
    );

    expect(message.split("; ")).toHaveLength(3);
  });
});

describe("describeIssues", () => {
  it("gives the path and the message of an issue of a field", () => {
    const result = RhythmDefinitionSchema.safeParse(rhythmInput({ defaultAmplitudeMv: 31 }));

    expect(result.success ? [] : describeIssues(result.error)[0]).toMatch(/^defaultAmplitudeMv: /u);
  });

  it("gives only the message of an issue of the whole entry", () => {
    const result = RhythmDefinitionSchema.safeParse(rhythmInput({ defaultRateBpm: 59 }));

    expect(result.success ? [] : describeIssues(result.error)).toEqual([
      "defaultRateBpm must be inside rateRange",
    ]);
  });
});
