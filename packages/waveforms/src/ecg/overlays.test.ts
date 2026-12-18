import { describe, expect, it } from "vitest";

import { createSeededRng } from "@openresus/kernel";

import { rhythmOf } from "../schedule/fixtures.test-support.js";
import {
  fixtureNamed,
  maxDifference,
  peakToPeak,
  sampleWindow,
} from "./ecg-fixtures.test-support.js";
import { EcgOverlaysSchema } from "./ecg-overlays.js";
import { projectOnLead } from "./heart-vector.js";
import {
  CPR_MAX_ARTEFACT_MV,
  compressionShape,
  createCprArtefact,
  createMainsNoise,
  createMotionNoise,
} from "./overlay-signals.js";
import { planPacingForWindow } from "./pacing-window.js";
import {
  PACE_PULSE_WIDTH_MS,
  PACE_SPIKE_MV,
  PACED_QRS_DELAY_MS,
  capturesHeart,
  isSuppressed,
  pacedIntervalMs,
  planPacing,
} from "./pacing.js";
import { createRhythmModel } from "./rhythm-model.js";
import {
  SHOCK_RAIL_MV,
  SHOCK_RECOVERY_TAU_MS,
  SHOCK_SATURATION_MS,
  SHOCK_VECTOR,
  latestShockBefore,
} from "./shock-artefact.js";

import type { EcgLead } from "./ecg-lead.js";
import type { EcgOverlays, PacingOverlay } from "./ecg-overlays.js";

const ASYSTOLE = rhythmOf(fixtureNamed("asystole"), 5);
const SINUS = rhythmOf(fixtureNamed("sinus"), 5);

const SAMPLES_PER_MS = 0.25;

function indexAt(timeMs: number, startMs = 0): number {
  return Math.round((timeMs - startMs) * SAMPLES_PER_MS);
}

function overlaid(overlays: EcgOverlays, durationMs = 10_000, lead: EcgLead = "II"): number[] {
  return Array.from(sampleWindow(ASYSTOLE, 0, durationMs, lead, { overlays }));
}

describe("overlay schema", () => {
  it("accepts every overlay and none", () => {
    expect(EcgOverlaysSchema.safeParse({}).success).toBe(true);
    expect(
      EcgOverlaysSchema.safeParse({
        cpr: { rateCpm: 110, quality: 0.5 },
        motion: { intensity: 0.5 },
        mains: { frequencyHz: 50, amplitudeMv: 0.1 },
        shocks: { shockTimesMs: [1000] },
        pacing: { pulseTimesMs: [100], currentMa: 50, captureThresholdMa: 60 },
      }).success,
    ).toBe(true);
  });

  it("rejects values outside the limits", () => {
    for (const bad of [
      { cpr: { rateCpm: 10, quality: 0.5 } },
      { cpr: { rateCpm: 110, quality: 1.5 } },
      { motion: { intensity: -1 } },
      { mains: { frequencyHz: 55, amplitudeMv: 0.1 } },
      { pacing: { pulseTimesMs: [], currentMa: 500, captureThresholdMa: 1 } },
      { unknown: {} },
    ]) {
      expect(EcgOverlaysSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe("compression artefact", () => {
  it("starts and ends every compression at zero so compressions join smoothly", () => {
    expect(compressionShape(0)).toBeCloseTo(0, 12);
    expect(compressionShape(1)).toBeCloseTo(0, 12);
    const values = Array.from({ length: 500 }, (_, step) => Math.abs(compressionShape(step / 500)));
    expect(Math.max(...values)).toBeCloseTo(1, 3);
  });

  it("pushes at the commanded rate: one compression per period", () => {
    const signal = createCprArtefact(createSeededRng(1), { rateCpm: 120, quality: 1 });
    const periodMs = 500;

    for (const index of [0, 1, 7, 100]) {
      expect(Math.abs(signal.valueAt(index * periodMs))).toBeCloseTo(0, 9);
    }
    expect(Math.abs(signal.valueAt(0.2 * periodMs))).toBeGreaterThan(0.5);
  });

  it("scales the depth with the quality", () => {
    const sizeAt = (quality: number): number =>
      peakToPeak(overlaid({ cpr: { rateCpm: 110, quality } }, 6000));

    expect(sizeAt(0)).toBeLessThan(0.05);
    expect(sizeAt(0.5)).toBeGreaterThan(sizeAt(0.25) * 1.6);
    expect(sizeAt(1)).toBeGreaterThan(sizeAt(0.5) * 1.6);
  });

  it("never moves the lead by more than the artefact bound times the spread", () => {
    const signal = createCprArtefact(createSeededRng(4), { rateCpm: 100, quality: 1 });
    const peak = Math.max(
      ...Array.from({ length: 20_000 }, (_, index) => Math.abs(signal.valueAt(index * 3))),
    );

    expect(peak).toBeLessThanOrEqual(CPR_MAX_ARTEFACT_MV * 1.15 + 1e-9);
    expect(peak).toBeGreaterThan(CPR_MAX_ARTEFACT_MV * 0.85);
  });

  it("gives the single compressions slightly different sizes", () => {
    const signal = createCprArtefact(createSeededRng(4), { rateCpm: 60, quality: 1 });
    const peaks = [0, 1, 2, 3, 4].map((index) => signal.valueAt(index * 1000 + 250));

    expect(new Set(peaks).size).toBe(5);
  });

  it("gives a compression the same size in every window", () => {
    const overlays = { cpr: { rateCpm: 110, quality: 0.8 } } as const;
    const whole = overlaid(overlays, 8000);
    const late = Array.from(sampleWindow(ASYSTOLE, 4000, 4000, "II", { overlays }));

    expect(maxDifference(whole.slice(indexAt(4000)), late)).toBeLessThan(1e-6);
  });
});

describe("motion noise", () => {
  it("does nothing at intensity 0", () => {
    const quiet = overlaid({ motion: { intensity: 0 } });
    const plain = overlaid({});

    expect(maxDifference(quiet, plain)).toBeLessThan(1e-9);
  });

  it("grows with the intensity", () => {
    const sizeAt = (intensity: number): number =>
      peakToPeak(overlaid({ motion: { intensity } }, 20_000));

    expect(sizeAt(1)).toBeGreaterThan(sizeAt(0.5) * 1.5);
    expect(sizeAt(0.5)).toBeGreaterThan(sizeAt(0.2) * 1.5);
  });

  it("is seeded: the same rhythm seed gives the same noise, another seed another", () => {
    const overlays = { motion: { intensity: 1 } } as const;
    const same = Array.from(sampleWindow(ASYSTOLE, 0, 3000, "II", { overlays }));
    const other = Array.from(
      sampleWindow(rhythmOf(fixtureNamed("asystole"), 6), 0, 3000, "II", { overlays }),
    );

    expect(same).toEqual(overlaid(overlays, 3000));
    expect(other).not.toEqual(same);
  });

  it("is a closed form of time", () => {
    const noise = createMotionNoise(createSeededRng(2), { intensity: 0.7 });

    expect(noise.valueAt(777)).toBe(noise.valueAt(777));
  });
});

describe("mains noise", () => {
  function crossingsPerSecond(frequencyHz: 50 | 60): number {
    const samples = Array.from(
      sampleWindow(ASYSTOLE, 0, 2000, "II", {
        sampleRateHz: 2000,
        overlays: { mains: { frequencyHz, amplitudeMv: 0.5 } },
      }),
    );
    const rising = samples.filter((value, index) => value > 0 && (samples.at(index - 1) ?? 1) <= 0);
    return rising.length / 2;
  }

  it.each([50, 60] as const)("oscillates at %i Hz", (frequencyHz) => {
    expect(Math.abs(crossingsPerSecond(frequencyHz) - frequencyHz)).toBeLessThanOrEqual(1);
  });

  it("has the amplitude of the parameter in lead II", () => {
    const sizes = [0.1, 0.4].map((amplitudeMv) =>
      peakToPeak(overlaid({ mains: { frequencyHz: 50, amplitudeMv } }, 4000)),
    );

    expect(sizes[1] ?? 0).toBeGreaterThan((sizes[0] ?? 1) * 3);
  });

  it("starts at a seeded phase", () => {
    const first = createMainsNoise(createSeededRng(1), { frequencyHz: 50, amplitudeMv: 1 });
    const second = createMainsNoise(createSeededRng(2), { frequencyHz: 50, amplitudeMv: 1 });

    expect(first.valueAt(0)).not.toBeCloseTo(second.valueAt(0), 6);
    expect(Math.abs(first.valueAt(0))).toBeLessThanOrEqual(1);
  });
});

describe("shock artefact", () => {
  const shockMs = 2000;
  const overlays: EcgOverlays = { shocks: { shockTimesMs: [shockMs] } };

  it("leaves the time before a shock untouched", () => {
    const plain = overlaid({}, 6000);
    const shocked = overlaid(overlays, 6000);

    expect(
      maxDifference(shocked.slice(0, indexAt(shockMs)), plain.slice(0, indexAt(shockMs))),
    ).toBe(0);
  });

  it("saturates at the rail for the saturation time whatever the signal is", () => {
    const polarity = projectOnLead(SHOCK_VECTOR, "II") < 0 ? -1 : 1;
    const shocked = overlaid(overlays, 6000);
    const saturated = shocked.slice(indexAt(shockMs), indexAt(shockMs + SHOCK_SATURATION_MS) - 1);

    expect(saturated.length).toBeGreaterThan(30);
    expect(saturated.every((value) => Math.abs(value - polarity * SHOCK_RAIL_MV) < 1e-6)).toBe(
      true,
    );
  });

  it("saturates even over a ventricular fibrillation of full size", () => {
    const vf = rhythmOf(fixtureNamed("vf"), 3);
    const samples = Array.from(sampleWindow(vf, 0, 4000, "II", { overlays }));

    expect(samples.slice(indexAt(shockMs) + 2, indexAt(shockMs + 100)).every((v) => v > 3.9)).toBe(
      true,
    );
  });

  it("recovers exponentially with the time constant after the saturation", () => {
    const plain = overlaid({}, 8000);
    const shocked = overlaid(overlays, 8000);
    const after = (offsetMs: number): number => {
      const index = indexAt(shockMs + SHOCK_SATURATION_MS + offsetMs);
      return (shocked.at(index) ?? 0) - (plain.at(index) ?? 0);
    };

    expect(after(0)).toBeCloseTo(SHOCK_RAIL_MV, 1);
    expect(after(SHOCK_RECOVERY_TAU_MS)).toBeCloseTo(SHOCK_RAIL_MV * Math.exp(-1), 1);
    expect(after(2 * SHOCK_RECOVERY_TAU_MS)).toBeCloseTo(SHOCK_RAIL_MV * Math.exp(-2), 1);
    expect(after(8 * SHOCK_RECOVERY_TAU_MS)).toBeLessThan(0.01);
  });

  it("follows the latest of several shocks", () => {
    const shocked = overlaid({ shocks: { shockTimesMs: [4000, 1000] } }, 6000);

    expect(Math.abs(shocked.at(indexAt(1050)) ?? 0)).toBeCloseTo(SHOCK_RAIL_MV, 6);
    expect(Math.abs(shocked.at(indexAt(4050)) ?? 0)).toBeCloseTo(SHOCK_RAIL_MV, 6);
    expect(Math.abs(shocked.at(indexAt(2500)) ?? 0)).toBeLessThan(1);
  });

  it("picks the rail polarity by lead", () => {
    const inII = overlaid(overlays, 3000, "II").at(indexAt(shockMs + 50)) ?? 0;
    const inAvr = overlaid(overlays, 3000, "aVR").at(indexAt(shockMs + 50)) ?? 0;

    expect(Math.sign(inII)).toBe(-Math.sign(inAvr));
  });

  it("finds the latest shock at or before a time", () => {
    expect(latestShockBefore([300, 100, 200], 250)).toBe(200);
    expect(latestShockBefore([300, 100, 200], 300)).toBe(300);
    expect(latestShockBefore([300], 299)).toBeUndefined();
    expect(latestShockBefore([], 5)).toBeUndefined();
  });

  it("does nothing without shocks", () => {
    expect(maxDifference(overlaid({ shocks: { shockTimesMs: [] } }), overlaid({}))).toBe(0);
  });
});

describe("pacing", () => {
  const pulses = [1000, 2000, 3000];
  const above: PacingOverlay = { pulseTimesMs: pulses, currentMa: 80, captureThresholdMa: 60 };
  const below: PacingOverlay = { pulseTimesMs: pulses, currentMa: 40, captureThresholdMa: 60 };

  it("draws a spike of 2 mV and 20 ms at every pulse, with or without capture", () => {
    for (const pacing of [above, below]) {
      const samples = overlaid({ pacing }, 4000);

      for (const pulseMs of pulses) {
        const inside = samples.slice(indexAt(pulseMs), indexAt(pulseMs + PACE_PULSE_WIDTH_MS));
        expect(inside).toHaveLength(5);
        expect(Math.min(...inside)).toBeGreaterThan(PACE_SPIKE_MV - 0.1);
      }
    }
  });

  it("shows the spike in every lead", () => {
    for (const lead of ["I", "aVR", "V3"] as const) {
      const value = overlaid({ pacing: above }, 2500, lead).at(indexAt(1005)) ?? 0;

      expect(value).toBeGreaterThan(PACE_SPIKE_MV - 0.1);
    }
  });

  it("L15-PAC-004 draws no spike with spikes false and keeps the paced complexes", () => {
    const silent: PacingOverlay = { ...above, spikes: false };
    const samples = overlaid({ pacing: silent }, 4000);
    const withSpikes = overlaid({ pacing: above }, 4000);

    for (const pulseMs of pulses) {
      const inside = samples.slice(indexAt(pulseMs), indexAt(pulseMs + PACE_PULSE_WIDTH_MS));
      expect(Math.max(...inside)).toBeLessThan(PACE_SPIKE_MV - 0.5);
    }
    // The paced complex that follows the spike is the same with and without the spike.
    const afterSpike = (values: number[]): number[] => values.slice(indexAt(1000 + 40));
    expect(peakToPeak(afterSpike(samples).slice(0, indexAt(400)))).toBeGreaterThan(0.7);
    expect(afterSpike(samples).slice(0, indexAt(400))).toEqual(
      afterSpike(withSpikes).slice(0, indexAt(400)),
    );
  });

  it("L15-PAC-004 draws the spike when spikes is true or absent", () => {
    const explicit: PacingOverlay = { ...above, spikes: true };
    expect(overlaid({ pacing: explicit }, 2500)).toEqual(overlaid({ pacing: above }, 2500));
    expect(EcgOverlaysSchema.safeParse({ pacing: { ...above, spikes: "no" } }).success).toBe(false);
  });

  it("adds a paced complex after a capturing pulse only", () => {
    const captured = overlaid({ pacing: above }, 4000);
    const missed = overlaid({ pacing: below }, 4000);
    const afterSpike = (samples: number[]): number[] =>
      samples.slice(indexAt(1000 + PACE_PULSE_WIDTH_MS + PACED_QRS_DELAY_MS), indexAt(1400));

    expect(peakToPeak(afterSpike(captured))).toBeGreaterThan(0.7);
    expect(peakToPeak(afterSpike(missed))).toBeLessThan(0.05);
  });

  it("starts the paced complex shortly after the spike", () => {
    const captured = overlaid({ pacing: above }, 4000);
    const before = captured.slice(indexAt(1000 + PACE_PULSE_WIDTH_MS), indexAt(1000 + 30));

    expect(Math.max(...before.map(Math.abs))).toBeLessThan(0.1);
  });

  it("stops pacing when the pulses stop", () => {
    const captured = overlaid({ pacing: above }, 8000);

    expect(peakToPeak(captured.slice(indexAt(5000)))).toBeLessThan(0.05);
  });

  it("suppresses the intrinsic beat inside the refractory window of a capturing pulse", () => {
    const model = createRhythmModel(SINUS);
    const beat = model.schedule.beatsBetween(3000, 5000).find((event) => event.qrsMs > 0);
    const beatMs = beat?.at ?? 0;
    const pacing = { pulseTimesMs: [beatMs - 240], currentMa: 80, captureThresholdMa: 60 };
    const peakMs = beatMs + 38;
    const valueAt = (samples: Float32Array): number => samples.at(indexAt(peakMs, 3000)) ?? 0;

    const intrinsic = sampleWindow(SINUS, 3000, 2000);
    const missed = sampleWindow(SINUS, 3000, 2000, "II", {
      overlays: { pacing: { ...pacing, currentMa: 10 } },
    });
    const captured = sampleWindow(SINUS, 3000, 2000, "II", { overlays: { pacing } });

    expect(valueAt(intrinsic)).toBeGreaterThan(0.7);
    expect(valueAt(missed)).toBeGreaterThan(0.7);
    expect(valueAt(captured)).toBeLessThan(0.35);
  });

  it("keeps the intrinsic beat when the pulse lies far before it", () => {
    const model = createRhythmModel(SINUS);
    const beat = model.schedule.beatsBetween(3000, 5000).find((event) => event.qrsMs > 0);
    const beatMs = beat?.at ?? 0;
    const pacing = { pulseTimesMs: [beatMs - 700], currentMa: 80, captureThresholdMa: 60 };

    const captured = sampleWindow(SINUS, 3000, 2000, "II", { overlays: { pacing } });

    expect(captured.at(indexAt(beatMs + 38, 3000)) ?? 0).toBeGreaterThan(0.7);
  });

  it("works out the plan: sorted pulses, complexes, suppression windows", () => {
    const plan = planPacing({ ...above, pulseTimesMs: [3000, 1000], refractoryMs: 300 }, []);

    expect(plan.pulseTimesMs).toEqual([1000, 3000]);
    expect(plan.complexes.map((complex) => complex.atMs)).toEqual([1040, 3040]);
    expect(plan.complexes.map((complex) => complex.intervalMs)).toEqual([
      Number.POSITIVE_INFINITY,
      2000,
    ]);
    expect(plan.suppressed).toEqual([
      { fromMs: 1000, toMs: 1300 },
      { fromMs: 3000, toMs: 3300 },
    ]);
  });

  it("plans spikes only below the threshold", () => {
    const plan = planPacing(below, [500]);

    expect(plan.pulseTimesMs).toEqual(pulses);
    expect(plan.complexes).toEqual([]);
    expect(plan.suppressed).toEqual([]);
    expect(plan.missedPulseTimesMs).toEqual(pulses);
  });

  it("captures at the threshold, not below it, and never with no current", () => {
    expect(capturesHeart({ ...above, currentMa: 60 })).toBe(true);
    expect(capturesHeart({ ...above, currentMa: 59.9 })).toBe(false);
    expect(capturesHeart({ ...above, currentMa: 0, captureThresholdMa: 0 })).toBe(false);
  });

  it("tells the suppressed times from the others", () => {
    const windows = [{ fromMs: 100, toMs: 200 }];

    expect(isSuppressed(windows, 99)).toBe(false);
    expect(isSuppressed(windows, 100)).toBe(true);
    expect(isSuppressed(windows, 199)).toBe(true);
    expect(isSuppressed(windows, 200)).toBe(false);
  });

  it("repolarises a paced complex by the distance to the pulse before, or a default", () => {
    expect(pacedIntervalMs({ atMs: 0, intervalMs: 700 })).toBe(700);
    expect(pacedIntervalMs({ atMs: 0, intervalMs: Number.POSITIVE_INFINITY })).toBe(1000);
    expect(pacedIntervalMs({ atMs: 0, intervalMs: 0 })).toBe(1000);
  });

  it("gives only the spike when a pulse falls in the refractory period after an intrinsic QRS", () => {
    const overlay = { ...above, pulseTimesMs: [1100, 2100], refractoryMs: 250 };

    const plan = planPacing(overlay, [1000, 2000 - 400]);

    expect(plan.missedPulseTimesMs).toEqual([1100]);
    expect(plan.complexes.map((complex) => complex.atMs)).toEqual([2140]);
    expect(planPacing({ ...overlay, pulseTimesMs: [1250] }, [1000]).complexes).toHaveLength(1);
    expect(planPacing({ ...overlay, pulseTimesMs: [1249] }, [1000]).complexes).toHaveLength(0);
  });

  it("gives only the spike when a pulse falls in the refractory period after a paced QRS", () => {
    const overlay = { ...above, refractoryMs: 250 };

    const tooSoon = planPacing({ ...overlay, pulseTimesMs: [1000, 1200] }, []);
    const later = planPacing({ ...overlay, pulseTimesMs: [1000, 1290] }, []);

    expect(tooSoon.complexes.map((complex) => complex.atMs)).toEqual([1040]);
    expect(tooSoon.missedPulseTimesMs).toEqual([1200]);
    expect(later.complexes.map((complex) => complex.atMs)).toEqual([1040, 1330]);
    expect(later.missedPulseTimesMs).toEqual([]);
  });

  it("decides by the QRS onset: only a beat that starts after a capture is suppressed, never cut", () => {
    const plan = planPacing(
      { ...above, pulseTimesMs: [1200], refractoryMs: 250 },
      [800, 1199, 1200, 1449, 1450],
    );

    // 800 and 1199 start before the pulse: 1199 is within the refractory period before it, so the pulse misses.
    expect(plan.missedPulseTimesMs).toEqual([1200]);
    expect(plan.suppressed).toEqual([]);

    const captured = planPacing(
      { ...above, pulseTimesMs: [1200], refractoryMs: 250 },
      [800, 1449, 1450],
    );
    expect(captured.suppressed).toEqual([{ fromMs: 1200, toMs: 1450 }]);
    expect(isSuppressed(captured.suppressed, 1449)).toBe(true);
    expect(isSuppressed(captured.suppressed, 1450)).toBe(false);
    expect(isSuppressed(captured.suppressed, 800)).toBe(false);
  });

  it("draws a pulse in the refractory period after a beat as a spike on an unchanged beat", () => {
    const beatMs =
      createRhythmModel(SINUS)
        .schedule.beatsBetween(3000, 5000)
        .find((event) => event.qrsMs > 0)?.at ?? 0;
    const pulseMs = beatMs + 60;
    const pacing = { pulseTimesMs: [pulseMs], currentMa: 80, captureThresholdMa: 60 };

    const plain = sampleWindow(SINUS, 3000, 2000);
    const paced = sampleWindow(SINUS, 3000, 2000, "II", { overlays: { pacing } });
    const from = indexAt(pulseMs, 3000);
    const outsideSpike = Array.from(paced).map((value, index) =>
      index >= from && index < from + 5 ? 0 : value - (plain.at(index) ?? 0),
    );

    expect(Math.max(...outsideSpike.map(Math.abs))).toBeLessThan(1e-6);
    expect(paced.at(from) ?? 0).toBeGreaterThan(PACE_SPIKE_MV - 0.1);
  });

  it("never lets a paced complex overlap a drawn intrinsic QRS (demand pacing at 700 ms)", () => {
    const refractoryMs = 250;
    const rhythm = createRhythmModel(SINUS);
    const pulses = Array.from({ length: 40 }, (_, index) => 2300 + index * 700);
    const pacing = { pulseTimesMs: pulses, currentMa: 80, captureThresholdMa: 60, refractoryMs };

    const plan = planPacingForWindow(pacing, { fromMs: 0, toMs: 30_000 }, (fromMs, toMs) =>
      rhythm.schedule
        .beatsBetween(fromMs, toMs)
        .filter((event) => event.qrsMs > 0)
        .map((event) => event.at),
    );
    const drawn = rhythm.schedule
      .beatsBetween(0, 30_000)
      .filter((event) => event.qrsMs > 0 && !isSuppressed(plan.suppressed, event.at));

    expect(plan.complexes.length).toBeGreaterThan(5);
    for (const complex of plan.complexes) {
      for (const event of drawn) {
        expect(Math.abs(event.at - complex.atMs)).toBeGreaterThanOrEqual(refractoryMs - 40);
      }
    }
    for (const event of rhythm.schedule.beatsBetween(0, 30_000)) {
      if (event.qrsMs > 0 && isSuppressed(plan.suppressed, event.at)) {
        expect(event.pWaveAt).toBeDefined();
      }
    }
  });

  it("gives a window the same pacing as the whole strip (dense pacing, any window)", () => {
    const pulses = Array.from({ length: 80 }, (_, index) => 1000 + index * 400);
    const pacing = { pulseTimesMs: pulses, currentMa: 80, captureThresholdMa: 60 };
    const whole = sampleWindow(SINUS, 0, 30_000, "II", { overlays: { pacing } });

    for (const [start, length] of [
      [7000, 3000],
      [12_344 - (12_344 % 4), 2500],
      [20_000, 8000],
    ] as const) {
      const part = sampleWindow(SINUS, start, length, "II", { overlays: { pacing } });
      const reference = whole.slice(indexAt(start), indexAt(start) + part.length);

      expect(maxDifference(part, reference)).toBeLessThan(1e-5);
    }
  });

  it("gives a pulse far outside the window no effect", () => {
    const overlays = { pacing: { ...above, pulseTimesMs: [500_000] } };

    expect(maxDifference(overlaid(overlays, 3000), overlaid({}, 3000))).toBe(0);
  });
});
