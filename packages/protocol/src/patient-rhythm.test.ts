import { describe, expect, expectTypeOf, it } from "vitest";

import { sinusRhythmInput } from "./fixtures.test-support.js";
import {
  MAX_ADVISORY_QRS_MS,
  MAX_ADVISORY_RATE_BPM,
  MAX_ECG_AMPLITUDE_MV,
  MAX_RATE_BPM,
  PatientRhythmSchema,
  RhythmCategorySchema,
  ShockAdvisoryDescriptorSchema,
  WaveformGeneratorSchema,
} from "./patient-rhythm.js";

import type { PatientRhythm, RhythmCategory } from "./patient-rhythm.js";

const MAX_UINT32 = 4_294_967_295;

describe("WaveformGeneratorSchema", () => {
  it("accepts a generator with number, string and boolean parameters", () => {
    const generator = { id: "vf-noise", params: { band: 6, shape: "coarse", seeded: true } };

    expect(WaveformGeneratorSchema.parse(generator)).toEqual(generator);
  });

  it("accepts a generator without parameters", () => {
    expect(WaveformGeneratorSchema.parse({ id: "flat-line", params: {} })).toEqual({
      id: "flat-line",
      params: {},
    });
  });

  it.each([
    ["an upper case id", { id: "VfNoise", params: {} }],
    ["an empty id", { id: "", params: {} }],
    ["a missing id", { params: {} }],
    ["missing params", { id: "vf-noise" }],
    ["an array as params", { id: "vf-noise", params: [1] }],
    ["null as a parameter value", { id: "vf-noise", params: { band: null } }],
    ["an object as a parameter value", { id: "vf-noise", params: { band: { low: 1 } } }],
    ["an array as a parameter value", { id: "vf-noise", params: { band: [1, 2] } }],
    [
      "a non-finite parameter value",
      { id: "vf-noise", params: { band: Number.POSITIVE_INFINITY } },
    ],
    ["an unknown key", { id: "vf-noise", params: {}, extra: 1 }],
  ])("rejects %s", (_label, value) => {
    expect(WaveformGeneratorSchema.safeParse(value).success).toBe(false);
  });

  it("does not let a __proto__ parameter name reach the prototype", () => {
    const parsed = WaveformGeneratorSchema.parse(
      JSON.parse('{"id":"vf-noise","params":{"__proto__":{"polluted":true},"band":1}}') as unknown,
    );

    expect(Object.getPrototypeOf(parsed.params)).toBe(Object.prototype);
    expect(Object.hasOwn(parsed.params, "polluted")).toBe(false);
    expect(Object.keys(parsed.params)).toEqual(["band"]);
  });
});

describe("ShockAdvisoryDescriptorSchema", () => {
  const descriptor = { peakToPeakMv: 0.8, rateBpm: 200, qrsMs: 160, pulseless: true };

  it("accepts a descriptor", () => {
    expect(ShockAdvisoryDescriptorSchema.parse(descriptor)).toEqual(descriptor);
  });

  it.each([
    ["peakToPeakMv", MAX_ECG_AMPLITUDE_MV],
    ["rateBpm", MAX_ADVISORY_RATE_BPM],
    ["qrsMs", MAX_ADVISORY_QRS_MS],
  ])("accepts %s at its minimum 0 and maximum %d", (key, max) => {
    expect(ShockAdvisoryDescriptorSchema.safeParse({ ...descriptor, [key]: 0 }).success).toBe(true);
    expect(ShockAdvisoryDescriptorSchema.safeParse({ ...descriptor, [key]: max }).success).toBe(
      true,
    );
  });

  it.each([
    ["peakToPeakMv", MAX_ECG_AMPLITUDE_MV],
    ["rateBpm", MAX_ADVISORY_RATE_BPM],
    ["qrsMs", MAX_ADVISORY_QRS_MS],
  ])("rejects %s below 0 and above %d", (key, max) => {
    expect(ShockAdvisoryDescriptorSchema.safeParse({ ...descriptor, [key]: -0.1 }).success).toBe(
      false,
    );
    expect(
      ShockAdvisoryDescriptorSchema.safeParse({ ...descriptor, [key]: max + 0.1 }).success,
    ).toBe(false);
  });

  it("rejects a missing field, a wrong type and an extra key", () => {
    expect(ShockAdvisoryDescriptorSchema.safeParse({ peakToPeakMv: 1 }).success).toBe(false);
    expect(
      ShockAdvisoryDescriptorSchema.safeParse({ ...descriptor, pulseless: "yes" }).success,
    ).toBe(false);
    expect(ShockAdvisoryDescriptorSchema.safeParse({ ...descriptor, extra: 1 }).success).toBe(
      false,
    );
  });
});

describe("RhythmCategorySchema", () => {
  it.each(["perfusing", "nonPerfusing"])("accepts %s", (category) => {
    expect(RhythmCategorySchema.parse(category)).toBe(category);
  });

  it.each(["", "Perfusing", "non-perfusing", "pulseless", 1])("rejects %j", (category) => {
    expect(RhythmCategorySchema.safeParse(category).success).toBe(false);
  });

  it("RhythmCategory is the inferred union", () => {
    expectTypeOf<RhythmCategory>().toEqualTypeOf<"perfusing" | "nonPerfusing">();
  });
});

describe("PatientRhythmSchema", () => {
  it("round-trips a realistic rhythm", () => {
    const parsed = PatientRhythmSchema.parse(sinusRhythmInput());

    expect(parsed).toEqual(sinusRhythmInput());
    expect(PatientRhythmSchema.parse(parsed)).toEqual(parsed);
  });

  it("accepts a null rate for a rhythm without one", () => {
    expect(PatientRhythmSchema.parse({ ...sinusRhythmInput(), rateBpm: null }).rateBpm).toBeNull();
  });

  it("accepts the seed boundaries 0 and 2^32 - 1", () => {
    expect(PatientRhythmSchema.safeParse({ ...sinusRhythmInput(), seed: 0 }).success).toBe(true);
    expect(PatientRhythmSchema.safeParse({ ...sinusRhythmInput(), seed: MAX_UINT32 }).success).toBe(
      true,
    );
  });

  it.each([-1, MAX_UINT32 + 1, 1.5, Number.NaN, "7"])("rejects the seed %j", (seed) => {
    expect(PatientRhythmSchema.safeParse({ ...sinusRhythmInput(), seed }).success).toBe(false);
  });

  it("accepts the rate and amplitude boundaries", () => {
    for (const rateBpm of [0, MAX_RATE_BPM]) {
      expect(PatientRhythmSchema.safeParse({ ...sinusRhythmInput(), rateBpm }).success).toBe(true);
    }
    for (const amplitudeMv of [0, MAX_ECG_AMPLITUDE_MV]) {
      expect(PatientRhythmSchema.safeParse({ ...sinusRhythmInput(), amplitudeMv }).success).toBe(
        true,
      );
    }
  });

  it.each([
    ["a negative rate", { rateBpm: -1 }],
    ["a rate above the maximum", { rateBpm: MAX_RATE_BPM + 1 }],
    ["a negative amplitude", { amplitudeMv: -0.1 }],
    ["an amplitude above the maximum", { amplitudeMv: MAX_ECG_AMPLITUDE_MV + 0.1 }],
    ["a negative start time", { startedAtMs: -1 }],
    ["a fractional start time", { startedAtMs: 1.5 }],
    ["an unknown category", { category: "shockable" }],
    ["an upper case rhythm id", { id: "Sinus" }],
    ["an undefined rate", { rateBpm: undefined }],
    ["an extra key", { extra: true }],
  ])("rejects %s", (_label, override) => {
    expect(PatientRhythmSchema.safeParse({ ...sinusRhythmInput(), ...override }).success).toBe(
      false,
    );
  });

  it("rejects a rhythm with a missing field", () => {
    const withoutAdvisory = Object.fromEntries(
      Object.entries(sinusRhythmInput()).filter(([key]) => key !== "shockAdvisory"),
    );

    expect(PatientRhythmSchema.safeParse(withoutAdvisory).success).toBe(false);
  });

  it("PatientRhythm is inferred from the schema", () => {
    expectTypeOf<PatientRhythm["category"]>().toEqualTypeOf<RhythmCategory>();
    expectTypeOf<PatientRhythm["rateBpm"]>().toEqualTypeOf<number | null>();
    expectTypeOf<PatientRhythm["seed"]>().toEqualTypeOf<number>();
  });
});
