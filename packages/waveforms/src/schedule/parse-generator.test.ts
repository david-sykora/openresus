import { describe, expect, it } from "vitest";

import { WaveformGeneratorSchema } from "@openresus/protocol";
import type { WaveformGenerator } from "@openresus/protocol";

import { WaveformError } from "../waveform-error.js";
import { BEAT_FIXTURES, CONTINUOUS_FIXTURES } from "./fixtures.test-support.js";
import { MAX_P_WAVES_PER_CYCLE, MAX_PR_MS } from "./generator-params.js";
import { PLANNED_GENERATOR_IDS } from "./generator-registry.js";
import { KNOWN_GENERATOR_IDS } from "./generator-schemas.js";
import { parseGenerator } from "./parse-generator.js";

import type { FixtureParams } from "./fixtures.test-support.js";

function descriptor(id: string, params: FixtureParams): WaveformGenerator {
  return WaveformGeneratorSchema.parse({ id, params });
}

function codeOf(id: string, params: FixtureParams): string | undefined {
  try {
    parseGenerator(descriptor(id, params));
  } catch (error: unknown) {
    // The test asks for the code of the expected failure; anything else is a bug and is rethrown.
    if (error instanceof WaveformError) {
      return error.code;
    }
    throw error;
  }
  return undefined;
}

const SINUS = { prMs: 160, qrsMs: 90, rateVariability: 0.02, morphology: "normal" };

describe("parseGenerator", () => {
  it.each([...BEAT_FIXTURES, ...CONTINUOUS_FIXTURES])(
    "accepts the catalogue parameters of $name",
    (fixture) => {
      const parsed = parseGenerator(descriptor(fixture.generatorId, fixture.params));

      expect(parsed.id).toBe(fixture.generatorId);
      expect(parsed.params).toEqual(fixture.params);
    },
  );

  it("knows exactly the generators it can plan", () => {
    expect([...KNOWN_GENERATOR_IDS].sort()).toEqual([...PLANNED_GENERATOR_IDS].sort());
    expect(KNOWN_GENERATOR_IDS.size).toBe(14);
  });

  it("rejects an unknown generator id", () => {
    expect(codeOf("beat-template", {})).toBe("UNKNOWN_GENERATOR");
  });

  it("rejects a missing parameter", () => {
    expect(codeOf("sinus", { prMs: 160, qrsMs: 90, rateVariability: 0.02 })).toBe(
      "INVALID_GENERATOR_PARAMS",
    );
  });

  it("accepts the morphology right-bundle-branch-block of the sinus generator", () => {
    const parsed = parseGenerator(
      descriptor("sinus", { ...SINUS, qrsMs: 130, morphology: "right-bundle-branch-block" }),
    );

    expect(parsed.id).toBe("sinus");
    expect(parsed.params).toMatchObject({ morphology: "right-bundle-branch-block", qrsMs: 130 });
  });

  it("rejects an unknown parameter", () => {
    expect(codeOf("sinus", { ...SINUS, extra: 1 })).toBe("INVALID_GENERATOR_PARAMS");
    expect(codeOf("asystole", { amplitudeMv: 1 })).toBe("INVALID_GENERATOR_PARAMS");
  });

  it("rejects a parameter of the wrong type or value", () => {
    expect(codeOf("sinus", { ...SINUS, prMs: "160" })).toBe("INVALID_GENERATOR_PARAMS");
    expect(codeOf("sinus", { ...SINUS, morphology: "left" })).toBe("INVALID_GENERATOR_PARAMS");
    expect(codeOf("junctional", { qrsMs: 90, rateVariability: 0, pWave: "upright" })).toBe(
      "INVALID_GENERATOR_PARAMS",
    );
  });

  it("names the failing parameter in the message", () => {
    expect(() => parseGenerator(descriptor("sinus", { ...SINUS, prMs: -1 }))).toThrow(/prMs/u);
  });

  it("accepts the boundaries of the PR interval and rejects the values outside", () => {
    expect(
      codeOf("av-block-1", { prMs: MAX_PR_MS, qrsMs: 90, rateVariability: 0 }),
    ).toBeUndefined();
    expect(codeOf("av-block-1", { prMs: MAX_PR_MS + 1, qrsMs: 90, rateVariability: 0 })).toBe(
      "INVALID_GENERATOR_PARAMS",
    );
    expect(codeOf("av-block-1", { prMs: 0, qrsMs: 90, rateVariability: 0 })).toBe(
      "INVALID_GENERATOR_PARAMS",
    );
  });

  it("accepts the boundaries of the rate variability", () => {
    expect(codeOf("svt", { qrsMs: 80, rateVariability: 0 })).toBeUndefined();
    expect(codeOf("svt", { qrsMs: 80, rateVariability: 1 })).toBeUndefined();
    expect(codeOf("svt", { qrsMs: 80, rateVariability: -0.01 })).toBe("INVALID_GENERATOR_PARAMS");
    expect(codeOf("svt", { qrsMs: 80, rateVariability: 1.01 })).toBe("INVALID_GENERATOR_PARAMS");
  });

  it("accepts only the flutter conduction ratios 2, 3 and 4", () => {
    const flutter = (conductionRatio: number): FixtureParams => ({
      qrsMs: 90,
      atrialRateBpm: 300,
      conductionRatio,
    });

    expect([2, 3, 4].map((ratio) => codeOf("atrial-flutter", flutter(ratio)))).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
    expect(codeOf("atrial-flutter", flutter(1))).toBe("INVALID_GENERATOR_PARAMS");
    expect(codeOf("atrial-flutter", flutter(5))).toBe("INVALID_GENERATOR_PARAMS");
    expect(codeOf("atrial-flutter", flutter(2.5))).toBe("INVALID_GENERATOR_PARAMS");
  });

  it("needs at least 2 P waves per AV block cycle", () => {
    const cycle = (pWavesPerCycle: number): FixtureParams => ({
      prMs: 200,
      pWavesPerCycle,
      qrsMs: 120,
    });

    expect(codeOf("mobitz-2", cycle(2))).toBeUndefined();
    expect(codeOf("mobitz-2", cycle(MAX_P_WAVES_PER_CYCLE))).toBeUndefined();
    expect(codeOf("mobitz-2", cycle(1))).toBe("INVALID_GENERATOR_PARAMS");
    expect(codeOf("mobitz-2", cycle(MAX_P_WAVES_PER_CYCLE + 1))).toBe("INVALID_GENERATOR_PARAMS");
    expect(codeOf("mobitz-2", cycle(3.5))).toBe("INVALID_GENERATOR_PARAMS");
  });

  it("accepts a PR increment of 0 but not a negative one", () => {
    const wenckebach = (prIncrementMs: number): FixtureParams => ({
      prStartMs: 160,
      prIncrementMs,
      pWavesPerCycle: 4,
      qrsMs: 90,
    });

    expect(codeOf("wenckebach", wenckebach(0))).toBeUndefined();
    expect(codeOf("wenckebach", wenckebach(-1))).toBe("INVALID_GENERATOR_PARAMS");
  });

  it("limits the amplitude of fibrillation to the protocol range", () => {
    expect(codeOf("fibrillation", { amplitudeMv: 0 })).toBeUndefined();
    expect(codeOf("fibrillation", { amplitudeMv: 30 })).toBeUndefined();
    expect(codeOf("fibrillation", { amplitudeMv: 30.5 })).toBe("INVALID_GENERATOR_PARAMS");
    expect(codeOf("fibrillation", { amplitudeMv: -0.1 })).toBe("INVALID_GENERATOR_PARAMS");
  });

  it("limits the QRS duration to the protocol range", () => {
    expect(codeOf("paced", { qrsMs: 500 })).toBeUndefined();
    expect(codeOf("paced", { qrsMs: 501 })).toBe("INVALID_GENERATOR_PARAMS");
    expect(codeOf("paced", { qrsMs: 0 })).toBe("INVALID_GENERATOR_PARAMS");
  });
});
