import { describe, expect, it } from "vitest";

import { SessionTimeMsSchema } from "@openresus/protocol";
import type { PatientTrends } from "@openresus/protocol";

import { formatTrendClock, trendForVital } from "./trends.js";

const TRENDS: PatientTrends = {
  trends: [
    { vital: "spo2", to: 90, endsAtMs: SessionTimeMsSchema.parse(12_000) },
    { vital: "hr", to: 60, endsAtMs: SessionTimeMsSchema.parse(5_000) },
  ],
};

describe("trends", () => {
  it("reports remaining time and formats M:SS", () => {
    expect(trendForVital(TRENDS, "spo2", 10_000)).toEqual({ to: 90, remainingMs: 2_000 });
    expect(formatTrendClock(2_000)).toBe("0:02");
    expect(formatTrendClock(62_000)).toBe("1:02");
  });

  it("hides a finished trend", () => {
    expect(trendForVital(TRENDS, "hr", 5_001)).toBeUndefined();
    expect(trendForVital(undefined, "spo2", 0)).toBeUndefined();
    expect(trendForVital(TRENDS, "etco2", 0)).toBeUndefined();
  });
});
