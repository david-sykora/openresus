import { describe, expect, it } from "vitest";

import { refractoryMsForRate } from "@openresus/waveforms";

import { freshPacer } from "./pacer-model.js";
import { escapeIntervalMs, pulseDueMs, refractoryMsOf } from "./pacer-timing.js";

import type { PacerState } from "./pacer-model.js";

/** A running pacer at 60 /min (escape interval 1000 ms) started at 10 000 ms. */
function running(patch: Partial<PacerState>): PacerState {
  return {
    ...freshPacer(),
    therapy: "running",
    intensityMa: 10,
    frequency: 60,
    startedAtMs: 10_000,
    firstPending: true,
    ...patch,
  };
}

describe("the escape interval and the refractory period", () => {
  it.each([
    [30, 2000],
    [60, 1000],
    [150, 400],
    [300, 200],
  ])("C3-PAC-036 the escape interval at %i /min is %i ms", (rate, interval) => {
    expect(escapeIntervalMs(rate)).toBe(interval);
  });

  it("C3-PAC-088 OQ-726 the refractory period is the shared table applied to the set frequency", () => {
    for (const rate of [30, 70, 150, 300]) {
      expect(refractoryMsOf(rate)).toBe(refractoryMsForRate(rate));
    }
    expect(refractoryMsOf(150)).toBeGreaterThanOrEqual(180);
    expect(refractoryMsOf(30)).toBeLessThanOrEqual(270);
  });
});

describe("pulseDueMs", () => {
  it("C3-PAC-036 gives no time unless the pacer runs", () => {
    expect(pulseDueMs(freshPacer())).toBeUndefined();
    for (const therapy of ["circuitOpen", "paused", "ecgPrompt", "ecgPaused"] as const) {
      expect(pulseDueMs(running({ therapy }))).toBeUndefined();
    }
  });

  it("C3-PAC-037 FIX: one escape interval after the start for the first pulse, then after the last pulse", () => {
    expect(pulseDueMs(running({ mode: "fix" }))).toBe(11_000);
    expect(pulseDueMs(running({ mode: "fix", firstPending: false, lastPulseAtMs: 12_300 }))).toBe(
      13_300,
    );
  });

  it("C3-PAC-030 FIX ignores the sensed QRS", () => {
    expect(pulseDueMs(running({ mode: "fix", lastSensedAtMs: 10_900 }))).toBe(11_000);
  });

  it("C3-PAC-037 OQ-725 DEMAND: two escape intervals after the start, or one after the last sensed QRS when that is later", () => {
    expect(pulseDueMs(running({ mode: "demand" }))).toBe(12_000);
    expect(pulseDueMs(running({ mode: "demand", lastSensedAtMs: 10_900 }))).toBe(12_000);
    expect(pulseDueMs(running({ mode: "demand", lastSensedAtMs: 11_001 }))).toBe(12_001);
    expect(pulseDueMs(running({ mode: "overdrive", lastSensedAtMs: 11_500 }))).toBe(12_500);
  });

  it("C3-PAC-031 DEMAND after the first pulse: one escape interval after the last pulse or sensed QRS", () => {
    const after = { firstPending: false, lastPulseAtMs: 12_000 };
    expect(pulseDueMs(running({ mode: "demand", ...after }))).toBe(13_000);
    expect(pulseDueMs(running({ mode: "demand", ...after, lastSensedAtMs: 12_600 }))).toBe(13_600);
    expect(pulseDueMs(running({ mode: "demand", ...after, lastSensedAtMs: 12_100 }))).toBe(13_100);
  });

  it("C3-PAC-027 a new frequency gives a new interval from the last pulse", () => {
    const after = { firstPending: false, lastPulseAtMs: 12_000, mode: "fix" } as const;
    expect(pulseDueMs(running({ ...after, frequency: 100 }))).toBe(12_600);
  });
});
