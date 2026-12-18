import { describe, expect, it } from "vitest";

import type { PatientRhythm } from "@openresus/protocol";

import { rhythmOf } from "../schedule/fixtures.test-support.js";
import { WaveformError } from "../waveform-error.js";
import {
  FIBRILLATORY_COMPONENTS,
  FLUTTER_COMPONENTS,
  FLUTTER_PEAK_TO_PEAK_MV,
} from "./atrial-waves.js";
import { continuousSignalsOf } from "./continuous-signals.js";
import {
  RATE_HZ,
  fixtureNamed,
  maxDifference,
  peakToPeak,
  sampleAllLeads,
  waveComponentsOf,
  waveLeads,
  waveSamples,
  withPeakToPeak,
} from "./ecg-fixtures.test-support.js";
import { ECG_LEADS } from "./ecg-lead.js";
import { FIBRILLATION_COMPONENTS } from "./fibrillation.js";
import { ZERO_VECTOR, alongLeadII, projectOnLead, shiftOffLeadII } from "./heart-vector.js";
import { leadRecord, leadValue } from "./measure/beat-fixtures.test-support.js";
import { absPearson } from "./measure/wide-rhythms.test-support.js";
import { createRhythmModel } from "./rhythm-model.js";
import { renderRhythm } from "./rhythm-render.js";
import { createSampleGrid } from "./sample-grid.js";
import {
  bandShare,
  dominantFrequencyHz,
  spectralPeakOverMedian,
} from "./spectrum-fixtures.test-support.js";
import { addChestOffsets, projectBuffer } from "./vector-buffer.js";

import type { ScaledSignal } from "./continuous-signals.js";
import type { DipoleSignal } from "./dipole-signal.js";
import type { EcgLead } from "./ecg-lead.js";
import type { HeartVector } from "./heart-vector.js";
import type { SampleList } from "./measure/beat-measures.test-support.js";

const VF = fixtureNamed("vf");
const AF = fixtureNamed("atrial fibrillation");
const FLUTTER = fixtureNamed("atrial flutter 2:1");
const ASYSTOLE = fixtureNamed("asystole");

/** Seeds of the statistical tests. */
const SEEDS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 11, 20_261_011];

/** The leads other than lead II. */
const OTHER_LEADS: readonly EcgLead[] = ECG_LEADS.filter((lead) => lead !== "II");

/** Correlation below which a lead differs from lead II ("leads differ"). */
const DIFFERS_BELOW = 0.95;

/** How many of the 11 other leads must differ from lead II. */
const LEADS_THAT_DIFFER = 8;

/** Classes of VF as peak-to-peak targets of the shock advisory descriptor in millivolts. */
const VF_TARGETS: readonly (readonly [string, number])[] = [
  ["coarse", 0.8],
  ["coarse (large)", 1.2],
  ["default", 0.4],
  ["fine", 0.15],
  ["fine (small)", 0.08],
];

/**
 * Reference peak to peak of the flutter waves in lead II in millivolts: 0.28 mV along a vector
 * that shows 0.94 in lead II (measured at 250 to 4000 Hz).
 */
const FLUTTER_LEAD_II_BEFORE_MV = 0.2632;

function dot(first: HeartVector, second: HeartVector): number {
  return first.x * second.x + first.y * second.y + first.z * second.z;
}

function length(vector: HeartVector): number {
  return Math.sqrt(dot(vector, vector));
}

/** Angle between the lines of two vectors in degrees (0 to 90: the sign of a vector means nothing for a signal). */
function lineAngleDeg(first: HeartVector, second: HeartVector): number {
  const cosine = Math.abs(dot(first, second)) / (length(first) * length(second));
  return (Math.acos(Math.min(1, cosine)) * 180) / Math.PI;
}

/** Volume of the parallelepiped of three vectors relative to the product of their lengths (0 for one plane). */
function flatness(first: HeartVector, second: HeartVector, third: HeartVector): number {
  const cross: HeartVector = {
    x: second.y * third.z - second.z * third.y,
    y: second.z * third.x - second.x * third.z,
    z: second.x * third.y - second.y * third.x,
  };
  return Math.abs(dot(first, cross)) / (length(first) * length(second) * length(third));
}

function pairs<TItem>(items: readonly TItem[]): readonly (readonly [TItem, TItem])[] {
  return items.flatMap((first, index) =>
    items.slice(index + 1).map((second) => [first, second] as const),
  );
}

/** How many of the 11 leads other than II have an absolute correlation with II below 0.95. */
function leadsThatDiffer(leads: Readonly<Record<EcgLead, SampleList>>): number {
  return OTHER_LEADS.filter((lead) => absPearson(leadValue(leads, lead), leads.II) < DIFFERS_BELOW)
    .length;
}

function sampleCurve(signal: Pick<DipoleSignal, "valueAt">, durationMs: number): readonly number[] {
  return Array.from({ length: (durationMs * RATE_HZ) / 1000 }, (_, index) =>
    signal.valueAt((index * 1000) / RATE_HZ),
  );
}

/** The leads of an atrial fibrillation seed, kept for the file: see {@link atrialFibrillationLeads}. */
const ATRIAL_FIBRILLATION_LEADS = new Map<string, Record<EcgLead, readonly number[]>>();

/**
 * The twelve leads of the f-waves of atrial fibrillation for a seed, a length and a sample rate.
 * The waves are a pure function of these three numbers and the tests only read the arrays, so the
 * rules that look at the same window (CS-04, AW-01) draw it once per file instead of once per rule
 * (TE-05: nothing here changes between tests, so the order of the tests does not matter).
 */
function atrialFibrillationLeads(
  seed: number,
  durationMs: number,
  sampleRateHz: number = RATE_HZ,
): Record<EcgLead, readonly number[]> {
  const key = `${String(seed)}/${String(durationMs)}/${String(sampleRateHz)}`;
  const known = ATRIAL_FIBRILLATION_LEADS.get(key);
  if (known !== undefined) {
    return known;
  }
  const drawn = waveLeads(waveComponentsOf(rhythmOf(AF, seed)), durationMs, sampleRateHz);
  ATRIAL_FIBRILLATION_LEADS.set(key, drawn);
  return drawn;
}

describe("CS-01 ventricular fibrillation is the sum of three components", () => {
  const rhythm = withPeakToPeak(VF, 0.8, 7);

  it("CS-01 has three components, each from its own fork of the rhythm seed", () => {
    const components = waveComponentsOf(rhythm);

    expect(FIBRILLATION_COMPONENTS).toHaveLength(3);
    expect(new Set(FIBRILLATION_COMPONENTS.map((component) => component.forkLabel)).size).toBe(3);
    expect(components).toHaveLength(3);
  });

  it("CS-01 draws components that do not follow one another (absolute correlation below 0.5)", () => {
    for (const seed of SEEDS) {
      const curves = waveComponentsOf(withPeakToPeak(VF, 0.8, seed)).map(({ signal }) =>
        sampleCurve(signal, 20_000),
      );

      for (const [first, second] of pairs(curves)) {
        expect(absPearson(first, second), String(seed)).toBeLessThan(0.5);
      }
    }
  });

  it("CS-01 puts the vectors at least 45 degrees apart pairwise and out of one plane", () => {
    const vectors = FIBRILLATION_COMPONENTS.map((component) => component.vector);

    for (const [first, second] of pairs(vectors)) {
      expect(lineAngleDeg(first, second)).toBeGreaterThanOrEqual(45);
    }
    const [first, second, third] = vectors;
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(third).toBeDefined();
    if (first !== undefined && second !== undefined && third !== undefined) {
      expect(flatness(first, second, third)).toBeGreaterThan(0.5);
    }
  });

  it("CS-01 keeps the strongest frequency of every component between 4 and 7 Hz", () => {
    for (const seed of SEEDS) {
      for (const { signal } of waveComponentsOf(withPeakToPeak(VF, 0.8, seed))) {
        const strongest = dominantFrequencyHz(sampleCurve(signal, 10_000));

        expect(strongest).toBeGreaterThanOrEqual(4);
        expect(strongest).toBeLessThanOrEqual(7);
      }
    }
  });

  it.each(VF_TARGETS)(
    "CS-01 makes at least 8 of the 11 leads other than II differ from lead II (correlation below 0.95 over 10 s) for %s VF",
    (_name, target) => {
      for (const seed of SEEDS) {
        const leads = sampleAllLeads(withPeakToPeak(VF, target, seed), 0, 10_000);

        expect(leadsThatDiffer(leads), String(seed)).toBeGreaterThanOrEqual(LEADS_THAT_DIFFER);
      }
    },
  );
});

describe("CS-02 lead II and the other leads of ventricular fibrillation", () => {
  it("CS-02 lets lead II see the first component alone (the others are perpendicular to lead II)", () => {
    const [first, ...others] = FIBRILLATION_COMPONENTS;

    expect(first).toBeDefined();
    expect(projectOnLead(first?.vector ?? { x: 0, y: 0, z: 0 }, "II")).toBeCloseTo(1, 12);
    expect(others).toHaveLength(2);
    for (const other of others) {
      expect(projectOnLead(other.vector, "II")).toBeCloseTo(0, 12);
    }
  });

  it.each(VF_TARGETS)(
    "CS-02 keeps lead II within 10 percent of the advisory peak to peak and every other lead at 25 percent of it or more in any window of 4 s for %s VF",
    (_name, target) => {
      for (const seed of [1, 2, 3, 20_261_011, 4_000_000_000]) {
        for (const startMs of [0, 1500, 3000, 7750, 17_250, 61_000]) {
          const leads = sampleAllLeads(withPeakToPeak(VF, target, seed), startMs, 4000);

          expect(Math.abs(peakToPeak(leads.II) - target) / target).toBeLessThan(0.1);
          for (const lead of OTHER_LEADS) {
            expect(
              peakToPeak(leadValue(leads, lead)) / peakToPeak(leads.II),
              `${lead} ${String(seed)}`,
            ).toBeGreaterThanOrEqual(0.25);
          }
        }
      }
    },
  );
});

describe("CS-03 flutter waves are a loop of two components", () => {
  const FLUTTER_ATRIAL_RATES: readonly number[] = [250, 300, 350];

  function flutterAt(atrialRateBpm: number, amplitudeMv: number): PatientRhythm {
    const base = rhythmOf(FLUTTER, 6);
    return {
      ...base,
      amplitudeMv,
      generator: {
        ...base.generator,
        params: { ...base.generator.params, atrialRateBpm },
      },
    };
  }

  function peaks(rhythm: PatientRhythm, lead: EcgLead): readonly [number, number] {
    const samples = waveSamples(waveComponentsOf(rhythm), lead, 2000, 1000);
    return [Math.max(...samples), Math.min(...samples)];
  }

  it("CS-03 has two or three components with their own directions on the wave grid", () => {
    expect(FLUTTER_COMPONENTS.length).toBeGreaterThanOrEqual(2);
    expect(FLUTTER_COMPONENTS.length).toBeLessThanOrEqual(3);
    expect(waveComponentsOf(rhythmOf(FLUTTER, 6))).toHaveLength(FLUTTER_COMPONENTS.length);
    for (const [first, second] of pairs(FLUTTER_COMPONENTS)) {
      expect(lineAngleDeg(first.vector, second.vector)).toBeGreaterThan(20);
      expect(first.delay).not.toBe(second.delay);
    }
  });

  it.each(FLUTTER_ATRIAL_RATES)(
    "CS-03 makes every wave predominantly negative in II, III and aVF and predominantly positive in V1 (factor 1.5) at %i waves per minute",
    (atrialRateBpm) => {
      for (const amplitudeMv of [0.5, 1, 2]) {
        const rhythm = flutterAt(atrialRateBpm, amplitudeMv);

        for (const lead of ["II", "III", "aVF"] as const) {
          const [high, low] = peaks(rhythm, lead);
          expect(-low, lead).toBeGreaterThanOrEqual(1.5 * high);
        }
        const [v1High, v1Low] = peaks(rhythm, "V1");
        expect(v1High).toBeGreaterThanOrEqual(-1.5 * v1Low);
      }
    },
  );

  it("AW-03 CS-03 keeps the lead II wave peak to peak within 1 % of 0.2632 mV", () => {
    for (const atrialRateBpm of FLUTTER_ATRIAL_RATES) {
      const measured = peakToPeak(
        waveSamples(waveComponentsOf(flutterAt(atrialRateBpm, 1)), "II", 2000, 1000),
      );

      expect(
        Math.abs(measured - FLUTTER_LEAD_II_BEFORE_MV) / FLUTTER_LEAD_II_BEFORE_MV,
      ).toBeLessThan(0.01);
    }
  });

  it("CS-03 makes at least 8 of the 11 leads other than II differ from lead II in the sum of the components", () => {
    const leads = waveLeads(waveComponentsOf(rhythmOf(FLUTTER, 6)), 2000, 1000);

    expect(leadsThatDiffer(leads)).toBeGreaterThanOrEqual(LEADS_THAT_DIFFER);
  });

  it("CS-03 gives every lead, aVL included, visible flutter waves (at least 0.05 mV peak to peak)", () => {
    const components = waveComponentsOf(rhythmOf(FLUTTER, 6));

    for (const lead of ECG_LEADS) {
      expect(peakToPeak(waveSamples(components, lead, 2000, 1000)), lead).toBeGreaterThanOrEqual(
        0.05,
      );
    }
  });
});

describe("CS-04 fibrillatory waves are two components with different directions", () => {
  const WAVE_WINDOW_MS = 10_000;

  function leadsOf(
    seed: number,
    durationMs: number = WAVE_WINDOW_MS,
  ): Record<EcgLead, readonly number[]> {
    return atrialFibrillationLeads(seed, durationMs);
  }

  it("CS-04 has two components of the wandering-oscillator generator at least 45 degrees apart, lead II seeing the first alone", () => {
    const [first, second] = FIBRILLATORY_COMPONENTS;

    expect(FIBRILLATORY_COMPONENTS).toHaveLength(2);
    expect(waveComponentsOf(rhythmOf(AF, 6))).toHaveLength(2);
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    if (first !== undefined && second !== undefined) {
      expect(lineAngleDeg(first.vector, second.vector)).toBeGreaterThanOrEqual(45);
      expect(projectOnLead(first.vector, "II")).toBeCloseTo(1, 12);
      expect(projectOnLead(second.vector, "II")).toBeCloseTo(0, 12);
      expect(first.forkLabel).not.toBe(second.forkLabel);
    }
  });

  it("CS-04 keeps the lead II f-waves between 0.05 and 0.15 mV peak to peak in any window of 1 to 4 s", () => {
    for (const seed of SEEDS.slice(0, 4)) {
      const samples = leadsOf(seed, 40_000).II;
      for (const seconds of [1, 2, 4]) {
        const size = seconds * RATE_HZ;
        for (let start = 0; start + size <= samples.length; start += RATE_HZ / 2) {
          const measured = peakToPeak(samples.slice(start, start + size));

          expect(measured).toBeGreaterThanOrEqual(0.05);
          expect(measured).toBeLessThanOrEqual(0.15);
        }
      }
    }
  });

  it("AW-01 CS-04 makes the f-waves largest in V1: its peak to peak over 10 s is at least that of every other lead", () => {
    for (const seed of SEEDS) {
      const leads = leadsOf(seed);

      for (const other of ECG_LEADS.filter((name) => name !== "V1")) {
        expect(peakToPeak(leads.V1), `${other} ${String(seed)}`).toBeGreaterThanOrEqual(
          peakToPeak(leadValue(leads, other)),
        );
      }
    }
  });

  it("AW-01 CS-04 shows the f-waves in aVL at 25 % of lead II or more", () => {
    for (const seed of SEEDS) {
      const leads = leadsOf(seed);

      expect(peakToPeak(leads.aVL) / peakToPeak(leads.II)).toBeGreaterThanOrEqual(0.25);
    }
  });

  it("CS-04 makes at least 8 of the 11 leads other than II differ from lead II", () => {
    for (const seed of SEEDS) {
      expect(leadsThatDiffer(leadsOf(seed)), String(seed)).toBeGreaterThanOrEqual(
        LEADS_THAT_DIFFER,
      );
    }
  });

  it("CS-04 spreads the f-waves over 350 to 600 per minute with no dominant frequency in lead II, V1, aVL and V3", () => {
    for (const seed of SEEDS.slice(0, 3)) {
      const leads = leadsOf(seed, 60_000);

      for (const name of ["II", "V1", "aVL", "V3"] as const) {
        const samples = leadValue(leads, name);

        expect(spectralPeakOverMedian(samples), `${name} ${String(seed)}`).toBeLessThan(3);
        expect(bandShare(samples, 5.5, 10.5), `${name} ${String(seed)}`).toBeGreaterThan(0.85);
      }
    }
  });
});

describe("CS-06 asystole in every lead", () => {
  it("CS-06 keeps the baseline wander below 0.08 mV peak to peak in every lead", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const leads = sampleAllLeads(rhythmOf(ASYSTOLE, seed), 0, 60_000);

      for (const name of ECG_LEADS) {
        const measured = peakToPeak(leadValue(leads, name));

        expect(measured, `${name} ${String(seed)}`).toBeLessThan(0.08);
        expect(measured, `${name} ${String(seed)}`).toBeGreaterThan(0);
      }
    }
  });
});

/** Highest and lowest sample of a wave. */
interface Extremes {
  readonly high: number;
  readonly low: number;
}

/**
 * Two vectors for the fibrillatory components with other shifts off lead II than the model: lead II
 * sees 1 and 0 of them, as in the model.
 */
const OTHER_AF_VECTORS: readonly HeartVector[] = [
  shiftOffLeadII(alongLeadII(1), 0.25, -0.35),
  shiftOffLeadII(ZERO_VECTOR, -1.95, 1.4),
];

/** Windows of the AF rules: the sample rate in hertz and the start of the 10 s window in milliseconds. */
const AF_WINDOWS: readonly (readonly [number, number])[] = [
  [250, 0],
  [250, 3777],
  [1000, 0],
  [1000, 3777],
];

function median(values: readonly number[]): number {
  const sorted = [...values].sort((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted.at(middle) ?? NaN)
    : ((sorted.at(middle - 1) ?? NaN) + (sorted.at(middle) ?? NaN)) / 2;
}

/** The signals with the near-field term taken away (the pure dipoles the model had before ADR 0019). */
function withoutNearField(components: readonly ScaledSignal[]): readonly ScaledSignal[] {
  return components.map(({ signal, gain }) => ({
    gain,
    signal: { vector: signal.vector, valueAt: (timeMs: number) => signal.valueAt(timeMs) },
  }));
}

/** The signals with other vectors (and no near-field term), the curves unchanged. */
function withVectors(
  components: readonly ScaledSignal[],
  vectors: readonly HeartVector[],
): readonly ScaledSignal[] {
  return components.map(({ signal, gain }, index) => ({
    gain,
    signal: {
      vector: vectors.at(index) ?? signal.vector,
      valueAt: (timeMs: number) => signal.valueAt(timeMs),
    },
  }));
}

describe("AW-01 atrial fibrillation: near-field chest term (ADR 0019)", () => {
  /** Peak to peak over a 10 s window of every lead relative to lead II, per seed. */
  function ratiosPerSeed(
    sampleRateHz: number,
    offsetMs: number,
  ): readonly Readonly<Record<EcgLead, number>>[] {
    return SEEDS.map((seed) => {
      const leads = atrialFibrillationLeads(seed, offsetMs + 10_000, sampleRateHz);
      const first = Math.round((offsetMs * sampleRateHz) / 1000);
      const size = (lead: EcgLead): number => peakToPeak(leadValue(leads, lead).slice(first));
      return leadRecord((lead) => size(lead) / size("II"));
    });
  }

  it.each(AF_WINDOWS)(
    "AW-01 draws the f-waves largest in V1 (median 1.5 to 2.5 x lead II, at least every other lead in every seed) at %i Hz from %i ms",
    (sampleRateHz, offsetMs) => {
      const perSeed = ratiosPerSeed(sampleRateHz, offsetMs);
      const v1 = median(perSeed.map((ratios) => ratios.V1));

      expect(v1).toBeGreaterThanOrEqual(1.5);
      expect(v1).toBeLessThanOrEqual(2.5);
      for (const ratios of perSeed) {
        for (const lead of ECG_LEADS) {
          expect(ratios.V1, lead).toBeGreaterThanOrEqual(leadValue(ratios, lead));
        }
      }
    },
  );

  it.each(AF_WINDOWS)(
    "AW-01 keeps the medians of I, aVL, V5 and V6 at most 0.8 and of III and aVF at least 0.9 x lead II, III larger than I and aVL at least 0.25 in every seed at %i Hz from %i ms",
    (sampleRateHz, offsetMs) => {
      const perSeed = ratiosPerSeed(sampleRateHz, offsetMs);

      for (const lead of ["I", "aVL", "V5", "V6"] as const) {
        expect(median(perSeed.map((ratios) => leadValue(ratios, lead))), lead).toBeLessThanOrEqual(
          0.8,
        );
      }
      for (const lead of ["III", "aVF"] as const) {
        expect(
          median(perSeed.map((ratios) => leadValue(ratios, lead))),
          lead,
        ).toBeGreaterThanOrEqual(0.9);
      }
      for (const ratios of perSeed) {
        expect(ratios.III).toBeGreaterThan(ratios.I);
        expect(ratios.aVL).toBeGreaterThanOrEqual(0.25);
      }
    },
  );

  it.each(AF_WINDOWS)(
    "AW-01 CS-04 makes at least 8 of the 11 leads other than II differ from lead II at %i Hz from %i ms",
    (sampleRateHz, offsetMs) => {
      const first = Math.round((offsetMs * sampleRateHz) / 1000);
      for (const seed of SEEDS) {
        const leads = atrialFibrillationLeads(seed, offsetMs + 10_000, sampleRateHz);
        const window = leadRecord((lead) => leadValue(leads, lead).slice(first));

        expect(leadsThatDiffer(window), String(seed)).toBeGreaterThanOrEqual(LEADS_THAT_DIFFER);
      }
    },
  );

  it("AW-01 gives the near-field term to component 2 only, with V1 and V2 shares and none for the other chest leads", () => {
    const [first, second] = FIBRILLATORY_COMPONENTS;

    expect(first?.nearField).toEqual({});
    expect(second?.nearField).toEqual({ V1: 1, V2: 0.3 });
    const signals = waveComponentsOf(rhythmOf(AF, 6)).map(({ signal }) => signal.nearField);
    expect(signals).toEqual([{}, { V1: 1, V2: 0.3 }]);
  });

  it("AW-01 keeps Einthoven's and Goldberger's identities exact in every sample (within 1e-6 mV)", () => {
    for (const seed of SEEDS.slice(0, 4)) {
      const leads = atrialFibrillationLeads(seed, 10_000);

      for (const [index, ii] of leads.II.entries()) {
        const at = (lead: EcgLead): number => leadValue(leads, lead).at(index) ?? NaN;
        expect(Math.abs(at("I") + at("III") - ii)).toBeLessThan(1e-6);
        expect(Math.abs(at("aVR") + at("aVL") + at("aVF"))).toBeLessThan(1e-6);
      }
    }
  });

  it("AW-01 leaves every limb lead and V3 to V6 as the pure dipoles draw them: the term adds 1.0 and 0.3 times component 2 to V1 and V2 only", () => {
    const components = waveComponentsOf(rhythmOf(AF, 6));
    const dipoles = withoutNearField(components);

    const secondCurve = Array.from(
      { length: 2500 },
      (_, index) =>
        (components[1]?.signal.valueAt((index * 1000) / RATE_HZ) ?? NaN) *
        (components[1]?.gain ?? NaN),
    );
    const withTerm = waveLeads(components, 10_000);
    const without = waveLeads(dipoles, 10_000);

    for (const lead of ECG_LEADS.filter((name) => !["V1", "V2"].includes(name))) {
      expect(maxDifference(leadValue(withTerm, lead), leadValue(without, lead)), lead).toBe(0);
    }
    for (const [lead, share] of [
      ["V1", 1],
      ["V2", 0.3],
    ] as const) {
      const added = leadValue(withTerm, lead).map(
        (value, index) => value - (leadValue(without, lead).at(index) ?? NaN),
      );
      expect(
        maxDifference(
          added,
          secondCurve.map((value) => share * value),
        ),
        lead,
      ).toBeLessThan(1e-12);
    }
  });

  it("AW-01 keeps lead II within 1e-12 mV of the same curves along vectors with other shifts off lead II", () => {
    for (const seed of SEEDS) {
      const components = waveComponentsOf(rhythmOf(AF, seed));
      const before = withVectors(components, OTHER_AF_VECTORS);

      for (const hz of [250, 1000]) {
        expect(
          maxDifference(
            atrialFibrillationLeads(seed, 10_000, hz).II,
            waveSamples(before, "II", 10_000, hz),
          ),
          String(seed),
        ).toBeLessThan(1e-12);
      }
    }
  });

  it("AW-01 shows the term in the sampled V1 of the engine and leaves its limb leads and V3 to V6 alone", () => {
    const rhythm = rhythmOf(AF, 6);
    const model = createRhythmModel(rhythm);
    const grid = createSampleGrid(0, 500, 250);
    const dipoles = renderRhythm(model, grid, [], withoutNearField(continuousSignalsOf(model)));
    const full = renderRhythm(model, grid, [], continuousSignalsOf(model));
    const engine = sampleAllLeads(rhythm, 0, 2000);

    for (const lead of ECG_LEADS) {
      const drawn = projectBuffer(full, lead);
      addChestOffsets(drawn, full, lead);
      const plain = projectBuffer(dipoles, lead);

      expect(maxDifference(leadValue(engine, lead), drawn), lead).toBeLessThan(1e-5);
      const changed = maxDifference(drawn, plain) > 1e-6;
      expect(changed, lead).toBe(lead === "V1" || lead === "V2");
    }
  });

  it("AW-01 refuses a component with a share for a limb lead (the term exists only for chest leads)", () => {
    const model = createRhythmModel(rhythmOf(AF, 6));
    const limbShare: Record<string, number> = { V1: 1, III: 0.5 };
    const signals = continuousSignalsOf(model).map(({ signal, gain }) => ({
      gain,
      signal: {
        ...signal,
        valueAt: (timeMs: number): number => signal.valueAt(timeMs),
        nearField: limbShare,
      },
    }));

    expect(() => renderRhythm(model, createSampleGrid(0, 10, 250), [], signals)).toThrow(
      WaveformError,
    );
  });
});

describe("AW-03 flutter waves descend slowly and return steeply", () => {
  /** Waves per minute of the flutter tests. */
  const ATRIAL_RATES: readonly number[] = [250, 300, 350];
  const SAMPLE_RATE_HZ = 6000;

  function flutterAt(atrialRateBpm: number): PatientRhythm {
    const base = rhythmOf(FLUTTER, 6);
    return {
      ...base,
      generator: { ...base.generator, params: { ...base.generator.params, atrialRateBpm } },
    };
  }

  /**
   * The share of the wave period from a wave's maximum to its minimum: the highest sample of the
   * first period of a three period window, then the lowest sample within one period after it.
   */
  function descentShare(atrialRateBpm: number, lead: EcgLead, firstPeriodAt: number): number {
    const periodSamples = (60_000 / atrialRateBpm) * (SAMPLE_RATE_HZ / 1000);
    const samples = waveSamples(
      waveComponentsOf(flutterAt(atrialRateBpm)),
      lead,
      (60_000 / atrialRateBpm) * 3,
      SAMPLE_RATE_HZ,
    );
    const start = Math.round(firstPeriodAt * periodSamples);
    const first = samples.slice(start, start + Math.round(periodSamples));
    const peak = start + first.indexOf(Math.max(...first));
    const after = samples.slice(peak, peak + Math.round(periodSamples));
    const trough = peak + after.indexOf(Math.min(...after));
    return (trough - peak) / periodSamples;
  }

  it.each(ATRIAL_RATES)(
    "AW-03 lets the descent from a wave's maximum to its minimum last at least 70 percent of the period in II, III and aVF at %i waves per minute, from any start of the window",
    (atrialRateBpm) => {
      for (const lead of ["II", "III", "aVF"] as const) {
        for (const firstPeriodAt of [0, 0.13, 0.5, 0.77, 1]) {
          expect(descentShare(atrialRateBpm, lead, firstPeriodAt), lead).toBeGreaterThanOrEqual(
            0.7,
          );
        }
      }
    },
  );

  it.each(ATRIAL_RATES)(
    "AW-03 makes the return the steep part: the rise from a minimum to the next maximum takes at most 30 percent of the period in II, III and aVF at %i waves per minute",
    (atrialRateBpm) => {
      for (const lead of ["II", "III", "aVF"] as const) {
        expect(1 - descentShare(atrialRateBpm, lead, 0.4), lead).toBeLessThanOrEqual(0.3);
      }
    },
  );

  it("AW-03 starts every QRS on a wave onset: the first component is at the foot of its slow stroke there", () => {
    const rhythm = rhythmOf(FLUTTER, 6);
    const [first] = waveComponentsOf(rhythm);
    const onsets = createRhythmModel(rhythm)
      .schedule.beatsBetween(0, 30_000)
      .filter((event) => event.qrsMs > 0);
    const curve = Array.from({ length: 200 }, (_, index) => first?.signal.valueAt(index) ?? NaN);

    expect(onsets.length).toBeGreaterThan(50);
    expect(curve.indexOf(Math.min(...curve))).toBe(0);
    for (const event of onsets) {
      expect(first?.signal.valueAt(event.at)).toBeCloseTo(Math.min(...curve), 9);
      expect(first?.signal.valueAt(event.at + 20) ?? NaN).toBeGreaterThan(
        first?.signal.valueAt(event.at) ?? NaN,
      );
    }
  });
});

describe("AW-04 flutter F waves in V1", () => {
  function extremes(lead: EcgLead): Extremes {
    const samples = waveSamples(waveComponentsOf(rhythmOf(FLUTTER, 6)), lead, 2000, 1000);
    return { high: Math.max(...samples), low: Math.min(...samples) };
  }

  it("AW-04 gives the V1 F waves at least 0.15 mV peak to peak, predominantly positive (positive part at least 1.5 times the negative one)", () => {
    const { high, low } = extremes("V1");

    expect(high - low).toBeGreaterThanOrEqual(0.15);
    expect(high).toBeGreaterThanOrEqual(-1.5 * low);
  });

  it("AW-04 keeps the F waves of V5 and V6 predominantly negative (most negative deflection at least 1.5 times the most positive, as CS-03 reads it)", () => {
    for (const lead of ["V5", "V6"] as const) {
      const { high, low } = extremes(lead);

      expect(-low, lead).toBeGreaterThanOrEqual(1.5 * high);
    }
  });

  it("AW-04 the anterior shifts do not reach the six limb leads: they equal the waves with other anterior shifts (0.3 and 0.09) within 1e-12 mV", () => {
    const rhythm = rhythmOf(FLUTTER, 6);
    const components = waveComponentsOf(rhythm);
    const otherVectors: readonly HeartVector[] = [
      shiftOffLeadII(alongLeadII(-0.94), 0.47, 0.3),
      shiftOffLeadII(ZERO_VECTOR, -0.45, 0.09),
    ];
    const before = withVectors(components, otherVectors);

    expect(components).toHaveLength(2);
    expect(FLUTTER_PEAK_TO_PEAK_MV).toBe(0.28);
    for (const lead of ["I", "II", "III", "aVR", "aVL", "aVF"] as const) {
      expect(
        maxDifference(
          waveSamples(components, lead, 2000, 1000),
          waveSamples(before, lead, 2000, 1000),
        ),
        lead,
      ).toBeLessThan(1e-12);
    }
    expect(
      maxDifference(
        waveSamples(components, "V1", 2000, 1000),
        waveSamples(before, "V1", 2000, 1000),
      ),
    ).toBeGreaterThan(0.01);
  });
});
