import { describe, expect, it } from "vitest";

import { isSensed } from "./pacer-sensing.js";
import { complexSensed } from "./pacer-step.js";
import { refractoryMsOf } from "./pacer-timing.js";
import { runningPacer } from "./pacer.test-support.js";

import type { PacerState } from "./pacer-model.js";
import type { SensedComplex } from "./pacer-sensing.js";

/** A pacer that delivered a pulse at 1000 ms. */
function pulsedAt1000(overrides: Partial<PacerState>): PacerState {
  const { held, ...rest } = overrides;
  return { ...runningPacer(1000, { mode: "demand", ...rest }), held: held ?? false };
}

describe("MonitorD3 refractory period", () => {
  it.each([
    [30, false, 300],
    [120, false, 250],
    [210, false, 200],
    [120, true, 300],
    [210, true, 288],
  ])(
    "D3-PAC-036 D3-PAC-035 at %i ppm (4:1 held: %s) a QRS is sensed from %i ms after the pulse and not before",
    (rate, held, refractoryMs) => {
      expect(refractoryMsOf(rate, held)).toBe(refractoryMs);
      const state = pulsedAt1000({ rate, held });
      expect(state.pulses.map((pulse) => pulse.atMs)).toEqual([1000]);
      const at = (offsetMs: number): SensedComplex => ({
        atMs: 1000 + offsetMs,
        qrsMs: 90,
        paced: false,
      });
      expect(isSensed(state, at(refractoryMs - 1))).toBe(false);
      expect(isSensed(state, at(refractoryMs))).toBe(true);
      expect(isSensed(state, at(refractoryMs + 40))).toBe(true);
    },
  );

  it("D3-PAC-035 OQ-2470 a QRS in the refractory period neither restarts the interval nor gets an R-wave marker", () => {
    const state = pulsedAt1000({ rate: 60 });
    const after = complexSensed(state, { atMs: 1100, qrsMs: 90, paced: false }).state;
    expect(after.lastSensedAtMs).toBeUndefined();
    expect(after.rwavePeaks).toEqual([]);
  });

  it("D3-PAC-035 a QRS whose onset lies before the pulse, reported late, is not sensed either", () => {
    const state = pulsedAt1000({ rate: 60 });
    expect(isSensed(state, { atMs: 980, qrsMs: 90, paced: false })).toBe(false);
  });

  it("D3-PAC-035 a QRS outside the refractory period restarts the interval and gets an R-wave marker at the middle of the complex", () => {
    const state = pulsedAt1000({ rate: 60 });
    const after = complexSensed(state, { atMs: 1400, qrsMs: 90, paced: false }).state;
    expect(after.lastSensedAtMs).toBe(1400);
    expect(after.rwavePeaks).toEqual([1445]);
  });

  it("D3-PAC-040 OQ-2470 the R-wave peaks of the last 30 s stay and older ones are dropped", () => {
    let state = runningPacer(0, { mode: "fixed" });
    for (const onset of [100, 20_000, 40_000]) {
      state = complexSensed(state, { atMs: onset, qrsMs: 80, paced: false }).state;
    }
    expect(state.rwavePeaks).toEqual([20_040, 40_040]);
  });
});
