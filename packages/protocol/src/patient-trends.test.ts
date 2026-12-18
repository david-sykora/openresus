import { describe, expect, expectTypeOf, it } from "vitest";

import { PatientTrendSchema, PatientTrendsSchema, TrendVitalSchema } from "./patient-trends.js";
import { NUMERIC_VITAL_SHAPE } from "./vitals.js";

import type { PatientTrend } from "./patient-trends.js";
import type { z } from "zod";

describe("TrendVitalSchema", () => {
  it("lists exactly the numeric vitals of setVitals", () => {
    expect([...TrendVitalSchema.options].toSorted()).toEqual(
      Object.keys(NUMERIC_VITAL_SHAPE).toSorted(),
    );
  });
});

describe("PatientTrendSchema", () => {
  const trend = { vital: "hr", to: 0, endsAtMs: 62_000 };

  it("accepts a trend", () => {
    expect(PatientTrendSchema.parse(trend)).toEqual(trend);
  });

  it.each([
    ["hr", 0],
    ["hr", 300],
    ["spo2", 0],
    ["spo2", 100],
    ["systolic", 250],
    ["diastolic", 150],
    ["temperatureC", 20],
    ["temperatureC", 45],
    ["rr", 60],
  ])("accepts %s at the boundary %d", (vital, to) => {
    expect(PatientTrendSchema.safeParse({ ...trend, vital, to }).success).toBe(true);
  });

  it.each([
    ["hr", -1],
    ["hr", 301],
    ["spo2", 100.5],
    ["diastolic", 151],
    ["temperatureC", 19.9],
    ["temperatureC", 45.1],
    ["rr", 61],
  ])("rejects %s outside its range at %d", (vital, to) => {
    expect(PatientTrendSchema.safeParse({ ...trend, vital, to }).success).toBe(false);
  });

  it.each([
    ["an unknown vital", { vital: "ip1" }],
    ["a missing target", { to: undefined }],
    ["a negative end time", { endsAtMs: -1 }],
    ["a fractional end time", { endsAtMs: 1.5 }],
    ["an extra key", { extra: 1 }],
  ])("rejects %s", (_label, override) => {
    expect(PatientTrendSchema.safeParse({ ...trend, ...override }).success).toBe(false);
  });

  it("infers the vital as a union", () => {
    expectTypeOf<PatientTrend["vital"]>().toEqualTypeOf<z.infer<typeof TrendVitalSchema>>();
  });
});

describe("PatientTrendsSchema", () => {
  it("accepts no trend, one trend and one trend per vital", () => {
    expect(PatientTrendsSchema.parse({ trends: [] })).toEqual({ trends: [] });
    expect(
      PatientTrendsSchema.safeParse({
        trends: [
          { vital: "hr", to: 120, endsAtMs: 5 },
          { vital: "spo2", to: 90, endsAtMs: 6 },
        ],
      }).success,
    ).toBe(true);
  });

  it("rejects two trends of the same vital", () => {
    expect(
      PatientTrendsSchema.safeParse({
        trends: [
          { vital: "hr", to: 120, endsAtMs: 5 },
          { vital: "hr", to: 100, endsAtMs: 9 },
        ],
      }).success,
    ).toBe(false);
  });

  it.each([
    ["a missing list", {}],
    ["a list that is not an array", { trends: "hr" }],
    ["an invalid trend", { trends: [{ vital: "hr", to: 301, endsAtMs: 1 }] }],
    ["an extra key", { trends: [], extra: 1 }],
  ])("rejects %s", (_label, value) => {
    expect(PatientTrendsSchema.safeParse(value).success).toBe(false);
  });
});
