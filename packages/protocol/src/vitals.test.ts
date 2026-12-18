import { describe, expect, expectTypeOf, it } from "vitest";

import { vitalsInput } from "./fixtures.test-support.js";
import {
  MAX_TEMPERATURE_C,
  MIN_TEMPERATURE_C,
  NUMERIC_VITAL_SHAPE,
  PartialNumericVitalsSchema,
  VitalsSchema,
} from "./vitals.js";

import type { Vitals } from "./vitals.js";

type NumericVitalKey = keyof typeof NUMERIC_VITAL_SHAPE;

interface VitalRange {
  readonly key: NumericVitalKey;
  readonly min: number;
  readonly max: number;
}

const RANGES: readonly VitalRange[] = [
  { key: "hr", min: 0, max: 300 },
  { key: "spo2", min: 0, max: 100 },
  { key: "systolic", min: 0, max: 250 },
  { key: "diastolic", min: 0, max: 150 },
  { key: "mean", min: 0, max: 250 },
  { key: "etco2", min: 0, max: 100 },
  { key: "rr", min: 0, max: 60 },
  { key: "temperatureC", min: MIN_TEMPERATURE_C, max: MAX_TEMPERATURE_C },
  { key: "perfusionIndex", min: 0, max: 20 },
  { key: "cohb", min: 0, max: 100 },
  { key: "methb", min: 0, max: 100 },
];

describe("VitalsSchema", () => {
  it("round-trips a realistic set of vitals", () => {
    const parsed = VitalsSchema.parse(vitalsInput());

    expect(parsed).toEqual(vitalsInput());
    expect(VitalsSchema.parse(parsed)).toEqual(parsed);
  });

  it("accepts null for every vital", () => {
    const empty = Object.fromEntries(Object.keys(vitalsInput()).map((key) => [key, null]));

    expect(VitalsSchema.parse(empty)).toEqual(empty);
  });

  it.each(RANGES)("accepts $key at $min and at $max", ({ key, min, max }) => {
    expect(VitalsSchema.safeParse({ ...vitalsInput(), [key]: min }).success).toBe(true);
    expect(VitalsSchema.safeParse({ ...vitalsInput(), [key]: max }).success).toBe(true);
  });

  it.each(RANGES)("rejects $key just below $min and just above $max", ({ key, min, max }) => {
    expect(VitalsSchema.safeParse({ ...vitalsInput(), [key]: min - 0.1 }).success).toBe(false);
    expect(VitalsSchema.safeParse({ ...vitalsInput(), [key]: max + 0.1 }).success).toBe(false);
  });

  it("accepts fractional values such as a temperature of 36.6", () => {
    expect(VitalsSchema.parse({ ...vitalsInput(), temperatureC: 36.6 }).temperatureC).toBe(36.6);
  });

  it.each([
    ["a missing vital", { hr: undefined }],
    ["a string vital", { spo2: "98" }],
    ["NaN", { rr: Number.NaN }],
    ["an invasive pressure channel, which does not exist", { ip1: null }],
    ["an extra key", { glucose: 5 }],
  ])("rejects %s", (_label, override) => {
    expect(VitalsSchema.safeParse({ ...vitalsInput(), ...override }).success).toBe(false);
  });

  it("Vitals is inferred from the schema", () => {
    expectTypeOf<Vitals["hr"]>().toEqualTypeOf<number | null>();
  });
});

describe("PartialNumericVitalsSchema", () => {
  it("covers exactly the vitals of VitalsSchema", () => {
    expect(Object.keys(NUMERIC_VITAL_SHAPE)).toEqual(RANGES.map(({ key }) => key));
    expect(Object.keys(VitalsSchema.shape)).toEqual(Object.keys(NUMERIC_VITAL_SHAPE));
  });

  it("accepts any subset of the numeric vitals", () => {
    expect(PartialNumericVitalsSchema.parse({})).toEqual({});
    expect(PartialNumericVitalsSchema.parse({ hr: 120, spo2: 91 })).toEqual({ hr: 120, spo2: 91 });
  });

  it.each(RANGES)("applies the bounds of $key", ({ key, min, max }) => {
    expect(PartialNumericVitalsSchema.safeParse({ [key]: min }).success).toBe(true);
    expect(PartialNumericVitalsSchema.safeParse({ [key]: max }).success).toBe(true);
    expect(PartialNumericVitalsSchema.safeParse({ [key]: min - 0.1 }).success).toBe(false);
    expect(PartialNumericVitalsSchema.safeParse({ [key]: max + 0.1 }).success).toBe(false);
  });

  it("rejects null and unknown keys", () => {
    expect(PartialNumericVitalsSchema.safeParse({ hr: null }).success).toBe(false);
    expect(PartialNumericVitalsSchema.safeParse({ pulse: 60 }).success).toBe(false);
  });
});
