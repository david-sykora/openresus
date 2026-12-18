import { describe, expect, it } from "vitest";

import { presetInput, rhythmInput } from "./catalogue-fixtures.test-support.js";
import { PresetDefinitionSchema } from "./preset-definition.js";
import { RhythmDefinitionSchema } from "./rhythm-definition.js";

import type { ZodSafeParseResult } from "zod";

function problemsOf(result: ZodSafeParseResult<unknown>): readonly string[] {
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe("RhythmDefinitionSchema", () => {
  it("accepts a complete entry", () => {
    expect(RhythmDefinitionSchema.safeParse(rhythmInput()).success).toBe(true);
  });

  it("accepts a rhythm without a rate when both rate fields are null", () => {
    const entry = rhythmInput({
      id: "asystole",
      category: "nonPerfusing",
      defaultRateBpm: null,
      rateRange: null,
      generator: { id: "asystole", params: {} },
      shockAdvisory: { peakToPeakMv: 0, rateBpm: 0, qrsMs: 0, pulseless: true },
    });

    expect(RhythmDefinitionSchema.safeParse(entry).success).toBe(true);
  });

  it("rejects an id that is not kebab-case", () => {
    expect(RhythmDefinitionSchema.safeParse(rhythmInput({ id: "Sinus_Rhythm" })).success).toBe(
      false,
    );
  });

  it("rejects a label key outside the physiology catalogue", () => {
    expect(
      RhythmDefinitionSchema.safeParse(rhythmInput({ labelKey: "common.app.name" })).success,
    ).toBe(false);
    expect(
      RhythmDefinitionSchema.safeParse(rhythmInput({ labelKey: "physiology.rhythm" })).success,
    ).toBe(false);
    expect(
      RhythmDefinitionSchema.safeParse(rhythmInput({ labelKey: "physiology.rhythm.sinus-rhythm" }))
        .success,
    ).toBe(false);
  });

  it("accepts a label key of a rhythm or of a preset", () => {
    expect(
      RhythmDefinitionSchema.safeParse(
        rhythmInput({ labelKey: "physiology.rhythm.avBlock2Mobitz1" }),
      ).success,
    ).toBe(true);
    expect(
      RhythmDefinitionSchema.safeParse(rhythmInput({ labelKey: "physiology.preset.normal" }))
        .success,
    ).toBe(true);
  });

  it("rejects an unknown field", () => {
    expect(RhythmDefinitionSchema.safeParse({ ...rhythmInput(), twelveLead: {} }).success).toBe(
      false,
    );
  });

  it("rejects a rate range whose minimum is above its maximum", () => {
    const result = RhythmDefinitionSchema.safeParse(
      rhythmInput({ rateRange: { minBpm: 100, maxBpm: 60 } }),
    );

    expect(result.success).toBe(false);
  });

  it("accepts a rate range with equal ends and rejects rates above 300 bpm", () => {
    expect(
      RhythmDefinitionSchema.safeParse(
        rhythmInput({ defaultRateBpm: 80, rateRange: { minBpm: 80, maxBpm: 80 } }),
      ).success,
    ).toBe(true);
    expect(
      RhythmDefinitionSchema.safeParse(rhythmInput({ rateRange: { minBpm: 60, maxBpm: 301 } }))
        .success,
    ).toBe(false);
    expect(
      RhythmDefinitionSchema.safeParse(rhythmInput({ rateRange: { minBpm: -1, maxBpm: 100 } }))
        .success,
    ).toBe(false);
  });

  it("rejects a default rate outside the rate range, at both ends", () => {
    expect(RhythmDefinitionSchema.safeParse(rhythmInput({ defaultRateBpm: 59 })).success).toBe(
      false,
    );
    expect(RhythmDefinitionSchema.safeParse(rhythmInput({ defaultRateBpm: 101 })).success).toBe(
      false,
    );
    expect(RhythmDefinitionSchema.safeParse(rhythmInput({ defaultRateBpm: 60 })).success).toBe(
      true,
    );
    expect(RhythmDefinitionSchema.safeParse(rhythmInput({ defaultRateBpm: 100 })).success).toBe(
      true,
    );
  });

  it("rejects a rate without a range and a range without a rate", () => {
    const noRange = RhythmDefinitionSchema.safeParse(rhythmInput({ rateRange: null }));
    const noRate = RhythmDefinitionSchema.safeParse(rhythmInput({ defaultRateBpm: null }));

    expect(problemsOf(noRange)).toContain(
      "defaultRateBpm and rateRange must both be null or both be given",
    );
    expect(problemsOf(noRate)).toContain(
      "defaultRateBpm and rateRange must both be null or both be given",
    );
  });

  it("rejects a descriptor whose pulseless flag disagrees with the category", () => {
    const perfusing = RhythmDefinitionSchema.safeParse(
      rhythmInput({ shockAdvisory: { peakToPeakMv: 1, rateBpm: 80, qrsMs: 90, pulseless: true } }),
    );
    const nonPerfusing = RhythmDefinitionSchema.safeParse(
      rhythmInput({ category: "nonPerfusing" }),
    );

    expect(problemsOf(perfusing)).toContain(
      "shockAdvisory.pulseless must be true exactly for a nonPerfusing rhythm",
    );
    expect(nonPerfusing.success).toBe(false);
  });

  it("rejects a generator the catalogue does not know or with wrong parameters", () => {
    const unknown = RhythmDefinitionSchema.safeParse(
      rhythmInput({ generator: { id: "beat-template", params: {} } }),
    );
    const wrong = RhythmDefinitionSchema.safeParse(
      rhythmInput({ generator: { id: "sinus", params: { qrsMs: 90 } } }),
    );

    expect(problemsOf(unknown)).toContain("unknown generator 'beat-template'");
    expect(problemsOf(wrong)).toContain("generator 'sinus' needs the parameter 'prMs'");
  });

  it("rejects an amplitude and a descriptor outside the protocol bounds", () => {
    expect(
      RhythmDefinitionSchema.safeParse(rhythmInput({ defaultAmplitudeMv: 30.5 })).success,
    ).toBe(false);
    expect(
      RhythmDefinitionSchema.safeParse(rhythmInput({ defaultAmplitudeMv: -0.1 })).success,
    ).toBe(false);
    expect(
      RhythmDefinitionSchema.safeParse(
        rhythmInput({
          shockAdvisory: { peakToPeakMv: 1, rateBpm: 80, qrsMs: 501, pulseless: false },
        }),
      ).success,
    ).toBe(false);
  });

  it("rejects default vitals outside their ranges", () => {
    expect(
      RhythmDefinitionSchema.safeParse(rhythmInput({ defaultVitals: { spo2: 101 } })).success,
    ).toBe(false);
  });
});

describe("PresetDefinitionSchema", () => {
  it("accepts a preset with a rhythm, a rate and vitals", () => {
    expect(PresetDefinitionSchema.safeParse(presetInput({ rateBpm: 80 })).success).toBe(true);
  });

  it("accepts a trend preset with steps only", () => {
    const entry = presetInput({
      id: "worsening",
      labelKey: "physiology.preset.worsening",
      vitals: {},
      vitalSteps: { hr: 5, rr: 2, systolic: -5, diastolic: -5 },
    });
    delete entry.rhythmId;

    expect(PresetDefinitionSchema.safeParse(entry).success).toBe(true);
  });

  it("accepts flags and an easing", () => {
    const entry = presetInput({ flags: { cprInProgress: true }, easing: "easeInOut" });

    expect(PresetDefinitionSchema.safeParse(entry).success).toBe(true);
  });

  it("rejects an easing that is not linear or easeInOut", () => {
    expect(PresetDefinitionSchema.safeParse({ ...presetInput(), easing: "bounce" }).success).toBe(
      false,
    );
  });

  it("rejects a rate without a rhythm", () => {
    const entry = presetInput({ rateBpm: 80 });
    delete entry.rhythmId;

    expect(problemsOf(PresetDefinitionSchema.safeParse(entry))).toContain(
      "rateBpm needs a rhythmId",
    );
  });

  it("rejects steps beyond 300 and below -300 and unknown vitals in steps", () => {
    expect(PresetDefinitionSchema.safeParse(presetInput({ vitalSteps: { hr: 300 } })).success).toBe(
      true,
    );
    expect(PresetDefinitionSchema.safeParse(presetInput({ vitalSteps: { hr: 301 } })).success).toBe(
      false,
    );
    expect(
      PresetDefinitionSchema.safeParse(presetInput({ vitalSteps: { hr: -301 } })).success,
    ).toBe(false);
    expect(
      PresetDefinitionSchema.safeParse({ ...presetInput(), vitalSteps: { pulse: 5 } }).success,
    ).toBe(false);
  });

  it("rejects vitals outside their ranges and unknown fields", () => {
    expect(PresetDefinitionSchema.safeParse(presetInput({ vitals: { hr: 301 } })).success).toBe(
      false,
    );
    expect(PresetDefinitionSchema.safeParse({ ...presetInput(), note: "x" }).success).toBe(false);
  });

  it("rejects a preset without a label key", () => {
    const withoutLabel = Object.fromEntries(
      Object.entries(presetInput()).filter(([name]) => name !== "labelKey"),
    );

    expect(PresetDefinitionSchema.safeParse(withoutLabel).success).toBe(false);
  });
});
