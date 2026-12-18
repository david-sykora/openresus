import { describe, expect, it } from "vitest";

import { createSeededRng } from "@openresus/kernel";
import { DeviceInstanceIdSchema } from "@openresus/protocol";
import { ECG_LEADS, sampleEcg, sampleEcgLeads } from "@openresus/waveforms";
import type { EcgLead, EcgOverlays } from "@openresus/waveforms";

import { recordIdFrom } from "./record.js";
import { resampleRecord, resampleSignal } from "./resample.js";
import { TwelveLeadError } from "./twelve-lead-error.js";
import {
  frozenSignal,
  inferiorStemi,
  quietInputs,
  sinusRhythm,
  steadySignal,
} from "./twelve-lead-fixtures.js";

import type { TwelveLeadRecord, TwelveLeadSignal } from "./twelve-lead-types.js";

const WINDOW_START = 20_000;
const TOLERANCE_MV = 1e-6;
const RHYTHM = sinusRhythm(60);

function largestDifference(left: ArrayLike<number>, right: ArrayLike<number>): number {
  const other = Array.from(right);
  return Array.from(left).reduce(
    (largest, value, index) => Math.max(largest, Math.abs(value - (other.at(index) ?? Number.NaN))),
    0,
  );
}

function leadOf(signal: ReturnType<typeof resampleSignal>, lead: EcgLead): Float32Array {
  const found = signal.leads.find((item) => item.lead === lead);
  if (found === undefined) {
    throw new Error(`No lead ${lead}`);
  }
  return found.samples;
}

function recordOf(signal: TwelveLeadSignal): TwelveLeadRecord {
  return {
    id: recordIdFrom(createSeededRng(1)),
    deviceInstanceId: DeviceInstanceIdSchema.parse("323e4567-e89b-42d3-a456-426614174099"),
    deviceId: "monitor-l15",
    windowStartMs: WINDOW_START,
    windowMs: 10_000,
    acquiredAtMs: 31_000,
    acquiredClockText: "10:15:32",
    ageYears: 50,
    ageDefaulted: true,
    sex: "male",
    sexDefaulted: true,
    signal,
  };
}

function range(
  t0Ms: number,
  count: number,
  sampleRateHz: number,
): Parameters<typeof resampleSignal>[1] {
  return { t0Ms, count, sampleRateHz };
}

describe("re-sampling a signal", () => {
  it("draws the twelve leads of a record, 5 000 samples each at 500 Hz", () => {
    const resampled = resampleRecord(recordOf(steadySignal(quietInputs(RHYTHM))));
    expect(resampled.leads.map((item) => item.lead)).toEqual([...ECG_LEADS]);
    expect(resampled.sampleRateHz).toBe(500);
    expect(resampled.t0Ms).toBe(WINDOW_START);
    for (const item of resampled.leads) {
      expect(item.samples).toHaveLength(5000);
    }
  });

  it("lead II equals the live sampler at 500 Hz within 1e-6 mV for a one-segment window", () => {
    const signal = steadySignal(quietInputs(RHYTHM));
    const resampled = resampleRecord(recordOf(signal));
    const live = sampleEcg({
      rhythm: RHYTHM,
      lead: "II",
      t0Ms: WINDOW_START,
      count: 5000,
      sampleRateHz: 500,
    });
    expect(largestDifference(leadOf(resampled, "II"), live)).toBeLessThan(TOLERANCE_MV);
  });

  it("draws the pathology of the segment in every lead", () => {
    const pathology = inferiorStemi();
    const signal = steadySignal({ ...quietInputs(RHYTHM), ecgPathology: pathology });
    const resampled = resampleRecord(recordOf(signal));
    for (const lead of ["II", "III", "V3"] as const) {
      const live = sampleEcg({
        rhythm: RHYTHM,
        pathology,
        lead,
        t0Ms: WINDOW_START,
        count: 5000,
        sampleRateHz: 500,
      });
      expect(largestDifference(leadOf(resampled, lead), live)).toBeLessThan(TOLERANCE_MV);
    }
    const quiet = resampleRecord(recordOf(steadySignal(quietInputs(RHYTHM))));
    expect(largestDifference(leadOf(resampled, "III"), leadOf(quiet, "III"))).toBeGreaterThan(0.05);
  });

  it("equals the concatenation of the per-segment calls for a window with a rhythm change", () => {
    const fast = sinusRhythm(120, 25_000);
    const signal = frozenSignal((history) => {
      history.applyInputs(0, quietInputs(RHYTHM));
      history.applyInputs(25_000, quietInputs(fast));
    });
    const resampled = resampleRecord(recordOf(signal));
    const before = sampleEcgLeads({
      rhythm: RHYTHM,
      leads: ["II", "V2"],
      t0Ms: WINDOW_START,
      count: 2500,
      sampleRateHz: 500,
    });
    const after = sampleEcgLeads({
      rhythm: fast,
      leads: ["II", "V2"],
      t0Ms: 25_000,
      count: 2500,
      sampleRateHz: 500,
    });
    for (const [index, lead] of (["II", "V2"] as const).entries()) {
      const joined = [...(before.samples.at(index) ?? []), ...(after.samples.at(index) ?? [])];
      expect(largestDifference(leadOf(resampled, lead), joined)).toBeLessThan(TOLERANCE_MV);
    }
  });

  it("puts the segment boundary on the sample grid even when it lies between two samples", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, quietInputs(RHYTHM));
      history.applyInputs(25_001, { ...quietInputs(RHYTHM), motion: true });
    });
    const resampled = resampleRecord(recordOf(signal));
    const quiet = sampleEcg({
      rhythm: RHYTHM,
      lead: "II",
      t0Ms: WINDOW_START,
      count: 5000,
      sampleRateHz: 500,
    });
    const lead = leadOf(resampled, "II");
    // Sample 2500 is at 25 000 ms and still quiet; sample 2501 is at 25 002 ms and has the motion artefact.
    expect(largestDifference(lead.slice(0, 2501), quiet.slice(0, 2501))).toBeLessThan(TOLERANCE_MV);
    expect(largestDifference(lead.slice(2501), quiet.slice(2501))).toBeGreaterThan(TOLERANCE_MV);
  });

  it("draws the overlays of the inputs with the device's values: compressions, motion, mains noise and shocks", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, {
        ...quietInputs(RHYTHM),
        cpr: { inProgress: true, quality: 0.8 },
        motion: true,
        ecgNoise: true,
      });
      history.addShock(24_000);
    });
    const overlays: EcgOverlays = {
      cpr: { rateCpm: 110, quality: 0.8 },
      motion: { intensity: 0.5 },
      mains: { frequencyHz: 50, amplitudeMv: 0.05 },
      shocks: { shockTimesMs: [24_000] },
    };
    const live = sampleEcg({
      rhythm: RHYTHM,
      lead: "II",
      t0Ms: WINDOW_START,
      count: 5000,
      sampleRateHz: 500,
      overlays,
    });
    const resampled = resampleRecord(recordOf(signal));
    expect(largestDifference(leadOf(resampled, "II"), live)).toBeLessThan(TOLERANCE_MV);
  });

  it("TL-09 draws the pace spike of every pulse, captured or not, and the captured complex only for captured ones", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, quietInputs(sinusRhythm(40)));
      history.addPacePulse({ atMs: 22_000, captured: true });
      history.addPacePulse({ atMs: 26_000, captured: false });
    });
    const resampled = resampleRecord(recordOf(signal));
    const lead = leadOf(resampled, "II");
    const spikeAt = (atMs: number): number => lead[(atMs - WINDOW_START) / 2 + 2] ?? 0;
    expect(spikeAt(22_000)).toBeGreaterThan(1);
    expect(spikeAt(26_000)).toBeGreaterThan(1);
    const live = sampleEcg({
      rhythm: sinusRhythm(40),
      lead: "II",
      t0Ms: WINDOW_START,
      count: 5000,
      sampleRateHz: 500,
      overlays: {
        pacing: {
          pulseTimesMs: [22_000, 26_000],
          currentMa: 0,
          captureThresholdMa: 0,
          capturedPulseTimesMs: [22_000],
          spikes: true,
        },
      },
    });
    expect(largestDifference(lead, live)).toBeLessThan(TOLERANCE_MV);
  });

  it("TL-09 draws a pulse from before the window whose complex reaches into it", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, quietInputs(sinusRhythm(40)));
      history.addPacePulse({ atMs: 19_900, captured: true });
    });
    const lead = leadOf(resampleRecord(recordOf(signal)), "II");
    const live = sampleEcg({
      rhythm: sinusRhythm(40),
      lead: "II",
      t0Ms: WINDOW_START,
      count: 5000,
      sampleRateHz: 500,
      overlays: {
        pacing: {
          pulseTimesMs: [19_900],
          currentMa: 0,
          captureThresholdMa: 0,
          capturedPulseTimesMs: [19_900],
          spikes: true,
        },
      },
    });
    expect(largestDifference(lead, live)).toBeLessThan(TOLERANCE_MV);
  });

  it("uses the refractory period of the segment for the pacing", () => {
    const signal = frozenSignal((history) => {
      history.setRefractoryMs(0, 300);
      history.applyInputs(0, quietInputs(sinusRhythm(40)));
      history.addPacePulse({ atMs: 22_000, captured: true });
    });
    const live = sampleEcg({
      rhythm: sinusRhythm(40),
      lead: "II",
      t0Ms: WINDOW_START,
      count: 5000,
      sampleRateHz: 500,
      overlays: {
        pacing: {
          pulseTimesMs: [22_000],
          currentMa: 0,
          captureThresholdMa: 0,
          refractoryMs: 300,
          capturedPulseTimesMs: [22_000],
          spikes: true,
        },
      },
    });
    expect(largestDifference(leadOf(resampleRecord(recordOf(signal)), "II"), live)).toBeLessThan(
      TOLERANCE_MV,
    );
  });

  it("draws any part of the signal at another rate: 150 Hz equals the live sampler", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, quietInputs(RHYTHM));
      history.applyInputs(25_000, quietInputs(sinusRhythm(90, 25_000)));
    });
    const part = resampleSignal(signal, range(22_000, 750, 150));
    expect(part.count).toBe(750);
    const first = sampleEcg({
      rhythm: RHYTHM,
      lead: "V4",
      t0Ms: 22_000,
      count: 450,
      sampleRateHz: 150,
    });
    const second = sampleEcg({
      rhythm: sinusRhythm(90, 25_000),
      lead: "V4",
      t0Ms: 25_000,
      count: 300,
      sampleRateHz: 150,
    });
    expect(largestDifference(leadOf(part, "V4"), [...first, ...second])).toBeLessThan(TOLERANCE_MV);
  });
});

describe("dashed intervals of a re-sampled signal", () => {
  it("TL-08 gives the lead-off intervals per lead and none for the other leads", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, quietInputs(RHYTHM));
      history.setLeadsOff(24_000, ["V4"]);
      history.setLeadsOff(26_000, []);
    });
    const resampled = resampleRecord(recordOf(signal));
    for (const item of resampled.leads) {
      expect(item.dashed).toEqual(item.lead === "V4" ? [{ fromMs: 24_000, toMs: 26_000 }] : []);
    }
  });

  it("TL-08 dashes a lead that was never acquired for the whole window", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, quietInputs(RHYTHM));
      history.setLeadsOff(0, ["V1", "V2", "V3", "V4", "V5", "V6"]);
    });
    const resampled = resampleRecord(recordOf(signal));
    expect(resampled.leads.find((item) => item.lead === "V6")?.dashed).toEqual([
      { fromMs: 20_000, toMs: 30_000 },
    ]);
    expect(resampled.leads.find((item) => item.lead === "II")?.dashed).toEqual([]);
  });

  it("TL-08 clips the intervals to the part that is drawn and drops those outside it", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, quietInputs(RHYTHM));
      history.setLeadsOff(22_000, ["V4"]);
      history.setLeadsOff(24_000, ["V5"]);
      history.setLeadsOff(28_000, []);
    });
    const part = resampleSignal(signal, range(23_000, 500, 500));
    expect(part.leads.find((item) => item.lead === "V4")?.dashed).toEqual([
      { fromMs: 23_000, toMs: 24_000 },
    ]);
    expect(part.leads.find((item) => item.lead === "V5")?.dashed).toEqual([]);
  });
});

describe("range of a re-sampled signal", () => {
  const signal = steadySignal(quietInputs(RHYTHM));

  function invalid(requested: Parameters<typeof resampleSignal>[1]): void {
    try {
      resampleSignal(signal, requested);
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(TwelveLeadError);
      expect(error instanceof TwelveLeadError ? error.code : undefined).toBe("INVALID_RANGE");
      return;
    }
    throw new Error("The range was accepted");
  }

  it("accepts the whole window and a range that ends exactly at its end", () => {
    expect(resampleSignal(signal, range(20_000, 5000, 500)).count).toBe(5000);
    expect(resampleSignal(signal, range(29_000, 500, 500)).count).toBe(500);
    expect(resampleSignal(signal, range(20_000, 1, 500)).count).toBe(1);
  });

  it("refuses a range that is empty, not finite or leaves the window", () => {
    invalid(range(20_000, 0, 500));
    invalid(range(20_000, 1.5, 500));
    invalid(range(20_000, 10, 0));
    invalid(range(20_000, 10, Number.NaN));
    invalid(range(Number.NaN, 10, 500));
    invalid(range(19_998, 10, 500));
    invalid(range(29_000, 501, 500));
    invalid(range(30_000, 1, 500));
  });

  it("refuses a signal without segments", () => {
    expect(() => resampleSignal({ ...signal, segments: [] }, range(20_000, 10, 500))).toThrow(
      TwelveLeadError,
    );
  });
});
