import { describe, expect, it } from "vitest";

import { escapeIntervalMs, effectiveRateOf, pulseDueMs, refractoryMsOf } from "./pacer-timing.js";
import { runningPacer, stoppedPacer } from "./pacer.test-support.js";

describe("MonitorD3 pacer timing", () => {
  it("D3-PAC-031 the escape interval is 60 / rate seconds: 2000 ms at 30 ppm, 857 ms at 70 ppm, 286 ms at 210 ppm", () => {
    expect(escapeIntervalMs(30, false)).toBe(2000);
    expect(Math.round(escapeIntervalMs(70, false))).toBe(857);
    expect(Math.round(escapeIntervalMs(210, false))).toBe(286);
    expect(escapeIntervalMs(70, false)).toBeCloseTo(857.142857, 5);
  });

  it("D3-PAC-033 the escape interval with 4:1 held is four times as long and the effective rate a quarter", () => {
    expect(escapeIntervalMs(30, true)).toBe(8000);
    expect(escapeIntervalMs(70, true)).toBeCloseTo(4 * escapeIntervalMs(70, false), 6);
    expect(escapeIntervalMs(210, true)).toBeCloseTo(4 * escapeIntervalMs(210, false), 6);
    expect(effectiveRateOf(120, true)).toBe(30);
    expect(effectiveRateOf(120, false)).toBe(120);
  });

  it("D3-PAC-036 the refractory period is 300 ms at 30 ppm, 200 ms at 210 ppm and linear in between, in whole ms", () => {
    expect(refractoryMsOf(30, false)).toBe(300);
    expect(refractoryMsOf(210, false)).toBe(200);
    expect(refractoryMsOf(120, false)).toBe(250);
    expect(refractoryMsOf(70, false)).toBe(278);
    expect(Number.isInteger(refractoryMsOf(95, false))).toBe(true);
  });

  it("D3-PAC-036 the refractory period follows the effective rate: with 4:1 held a quarter of the set rate", () => {
    // 120 ppm held is 30 ppm effective: 300 ms. 210 ppm held is 52.5 ppm effective: 288 ms.
    expect(refractoryMsOf(120, true)).toBe(300);
    expect(refractoryMsOf(210, true)).toBe(288);
    expect(refractoryMsOf(70, true)).toBe(300);
  });

  it("D3-PAC-036 a rate outside 30..210 ppm is clamped to the ends of the table", () => {
    expect(refractoryMsOf(10, false)).toBe(300);
    expect(refractoryMsOf(500, false)).toBe(200);
  });

  it("D3-PAC-031 while stopped no pulse is due", () => {
    expect(pulseDueMs(stoppedPacer())).toBeUndefined();
  });

  it("D3-PAC-031 Fixed Mode: the first pulse is due at the start, then every escape interval after the last pulse", () => {
    const start = { ...runningPacer(1000, { mode: "fixed" }), lastPulseAtMs: undefined };
    expect(pulseDueMs(start)).toBe(1000);
    expect(pulseDueMs({ ...start, lastPulseAtMs: 1000 })).toBeCloseTo(1000 + 857.142857, 4);
    expect(pulseDueMs({ ...start, lastPulseAtMs: 1000, rate: 30 })).toBe(3000);
    expect(pulseDueMs({ ...start, lastPulseAtMs: 1000, rate: 30, held: true })).toBe(9000);
  });

  it("D3-PAC-031 Fixed Mode ignores what the heart does: a sensed QRS does not move the due time", () => {
    const state = { ...runningPacer(0, { mode: "fixed" }), lastPulseAtMs: 0, lastSensedAtMs: 500 };
    expect(pulseDueMs(state)).toBeCloseTo(857.142857, 4);
  });

  it("D3-PAC-032 Demand Mode: the later of the last sensed QRS and the last pulse plus the escape interval", () => {
    const base = runningPacer(0, { mode: "demand", rate: 60 });
    expect(pulseDueMs({ ...base, lastPulseAtMs: 100, lastSensedAtMs: undefined })).toBe(1100);
    expect(pulseDueMs({ ...base, lastPulseAtMs: 100, lastSensedAtMs: 400 })).toBe(1400);
    expect(pulseDueMs({ ...base, lastPulseAtMs: 900, lastSensedAtMs: 400 })).toBe(1900);
  });

  it("D3-PAC-032 Demand Mode: at the start the first pulse is due one interval after the last QRS, and at the start itself when no QRS was sensed", () => {
    const state = runningPacer(5000, { mode: "demand", rate: 60, lastSensedAtMs: 4800 });
    expect(pulseDueMs(state)).toBe(5800);
    expect(pulseDueMs({ ...state, lastSensedAtMs: undefined })).toBe(5000);
  });
});
