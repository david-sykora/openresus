import { describe, expect, it } from "vitest";

import { createSeededRng } from "@openresus/kernel";

import { rhythmOf } from "../schedule/fixtures.test-support.js";
import { FLUTTER_COMPONENTS, createFlutterWaves, sawtoothShape } from "./atrial-waves.js";
import { createBaselineWander, MAX_WANDER_PEAK_TO_PEAK_MV } from "./baseline-wander.js";
import { continuousSignalsOf } from "./continuous-signals.js";
import {
  RATE_HZ,
  fixtureNamed,
  peakToPeak,
  sampleWindow,
  waveComponentsOf,
  waveSamples,
  withPeakToPeak,
} from "./ecg-fixtures.test-support.js";
import {
  COARSE_ABOVE_MV,
  FINE_BELOW_MV,
  classifyFibrillation,
  createFibrillation,
  profileOf,
} from "./fibrillation.js";
import { createRhythmModel } from "./rhythm-model.js";
import {
  bandShare,
  dominantFrequencyHz,
  spectralPeakOverMedian,
} from "./spectrum-fixtures.test-support.js";

import type { FlutterComponent } from "./atrial-waves.js";
import type { ScaledSignal } from "./continuous-signals.js";
import type { EcgLead } from "./ecg-lead.js";

const VF = fixtureNamed("vf");
const ASYSTOLE = fixtureNamed("asystole");
const FLUTTER = fixtureNamed("atrial flutter 2:1");

const WITHIN = 0.1;

/** Seeds of the statistical tests of fibrillation. */
const SEEDS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 11, 20_261_011];

function isNonDecreasing(values: readonly number[]): boolean {
  return values.every((value, index) => index === 0 || value >= (values.at(index - 1) ?? value));
}

function variationOfCrossingIntervals(samples: readonly number[]): number {
  const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
  const crossings = samples.flatMap((value, index) =>
    index > 0 && (value - mean) * ((samples.at(index - 1) ?? value) - mean) < 0 ? [index] : [],
  );
  const gaps = crossings.slice(1).map((at, index) => at - (crossings.at(index) ?? at));
  const average = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
  const variance = gaps.reduce((sum, gap) => sum + (gap - average) ** 2, 0) / gaps.length;
  return Math.sqrt(variance) / average;
}

function correlation(first: readonly number[], second: readonly number[]): number {
  const dot = first.reduce((sum, value, index) => sum + value * (second.at(index) ?? 0), 0);
  const norm = (values: readonly number[]): number =>
    Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));
  return dot / (norm(first) * norm(second));
}

/** Peak-to-peak amplitude of every 1 s window, the windows 0.25 s apart. */
function envelopeOf(samples: readonly number[]): readonly number[] {
  const step = RATE_HZ / 4;
  return Array.from({ length: Math.floor((samples.length - RATE_HZ) / step) + 1 }, (_, window) =>
    peakToPeak(samples.slice(window * step, window * step + RATE_HZ)),
  );
}

/** Normalised autocorrelation of a series at lags of 0 to `maxLag` steps. */
function autocorrelationOf(series: readonly number[], maxLag: number): readonly number[] {
  const mean = series.reduce((sum, value) => sum + value, 0) / series.length;
  const centred = series.map((value) => value - mean);
  const power = centred.reduce((sum, value) => sum + value * value, 0);
  return Array.from(
    { length: maxLag + 1 },
    (_, lag) =>
      centred.reduce((sum, value, index) => sum + value * (centred.at(index + lag) ?? 0), 0) /
      power,
  );
}

interface Extremes {
  readonly high: number;
  readonly low: number;
}

describe("fibrillation classes", () => {
  it("calls fibrillation coarse above 0.5 mV, fine below 0.3 mV and default between", () => {
    expect(classifyFibrillation(COARSE_ABOVE_MV + 0.01)).toBe("coarse");
    expect(classifyFibrillation(COARSE_ABOVE_MV)).toBe("default");
    expect(classifyFibrillation(FINE_BELOW_MV)).toBe("default");
    expect(classifyFibrillation(FINE_BELOW_MV - 0.01)).toBe("fine");
  });

  it("gives each class its own, more irregular profile from coarse to fine", () => {
    const coarse = profileOf("coarse");
    const fallback = profileOf("default");
    const fine = profileOf("fine");

    expect(coarse.frequencySpread).toBeLessThan(fallback.frequencySpread);
    expect(fallback.frequencySpread).toBeLessThan(fine.frequencySpread);
    expect(coarse.envelopeDepth).toBeLessThan(fine.envelopeDepth);
  });
});

describe("ventricular fibrillation", () => {
  const classes: readonly (readonly [string, number])[] = [
    ["coarse", 0.8],
    ["coarse (large)", 1.2],
    ["default", 0.4],
    ["fine", 0.15],
    ["fine (small)", 0.08],
  ];

  it.each(classes)(
    "matches the advisory peak-to-peak amplitude within 10 %% in any window of 4 s for %s fibrillation",
    (_name, target) => {
      for (const seed of [1, 2, 3, 20_261_011, 4_000_000_000]) {
        for (const startMs of [0, 1500, 3000, 7750, 17_250, 61_000]) {
          const rhythm = withPeakToPeak(VF, target, seed);

          const measured = peakToPeak(sampleWindow(rhythm, startMs, 4000));

          expect(Math.abs(measured - target) / target).toBeLessThan(WITHIN);
        }
      }
    },
  );

  it("follows the rate of the rhythm for the frequency of the waves", () => {
    const fast = withPeakToPeak({ ...VF, rateBpm: 300 }, 0.8, 7);
    const slow = withPeakToPeak({ ...VF, rateBpm: 240 }, 0.8, 7);
    const crossings = (rhythm: typeof fast): number => {
      const samples = Array.from(sampleWindow(rhythm, 0, 20_000));
      const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
      return samples.filter(
        (value, index) => value > mean && (samples.at(index - 1) ?? value) <= mean,
      ).length;
    };

    expect(crossings(fast)).toBeGreaterThan(crossings(slow) * 1.08);
  });

  it("uses the default frequency for a fibrillation without a rate", () => {
    const rhythm = { ...withPeakToPeak(VF, 0.8, 7), rateBpm: null };

    expect(peakToPeak(sampleWindow(rhythm, 0, 6000))).toBeGreaterThan(0.6);
  });

  it("draws different waves for different seeds and the same waves for the same seed", () => {
    const one = Array.from(sampleWindow(withPeakToPeak(VF, 0.8, 1), 0, 2000));
    const again = Array.from(sampleWindow(withPeakToPeak(VF, 0.8, 1), 0, 2000));
    const other = Array.from(sampleWindow(withPeakToPeak(VF, 0.8, 2), 0, 2000));

    expect(again).toEqual(one);
    expect(other).not.toEqual(one);
  });

  it("has its strongest frequency between 4 and 7 Hz", () => {
    for (const seed of SEEDS) {
      const samples = Array.from(sampleWindow(withPeakToPeak(VF, 0.8, seed), 0, 10_000));
      const strongest = dominantFrequencyHz(samples);

      expect(strongest).toBeGreaterThanOrEqual(4);
      expect(strongest).toBeLessThanOrEqual(7);
    }
  });

  it("spaces the zero crossings irregularly (variation coefficient of at least 0.2)", () => {
    for (const seed of SEEDS) {
      const samples = Array.from(sampleWindow(withPeakToPeak(VF, 0.8, seed), 0, 10_000));

      expect(variationOfCrossingIntervals(samples)).toBeGreaterThanOrEqual(0.2);
    }
  });

  it("lets the amplitude of 1 s windows vary by a factor of at least 1.5 within 10 s", () => {
    for (const seed of SEEDS) {
      const samples = Array.from(sampleWindow(withPeakToPeak(VF, 0.8, seed), 0, 10_000));
      const heights = Array.from({ length: 10 }, (_, second) =>
        peakToPeak(samples.slice(second * RATE_HZ, (second + 1) * RATE_HZ)),
      );

      expect(Math.max(...heights) / Math.min(...heights)).toBeGreaterThanOrEqual(1.5);
    }
  });

  it("has no periodic envelope: no autocorrelation peak above 0.5 at lags of 1 to 5 s", () => {
    for (const seed of SEEDS) {
      const samples = Array.from(sampleWindow(withPeakToPeak(VF, 0.8, seed), 0, 120_000));
      const correlations = autocorrelationOf(envelopeOf(samples), 24);
      const peaks = correlations.filter(
        (value, lag) =>
          lag >= 4 &&
          lag <= 20 &&
          value > (correlations.at(lag - 1) ?? Infinity) &&
          value >= (correlations.at(lag + 1) ?? Infinity),
      );

      expect(Math.max(0, ...peaks)).toBeLessThanOrEqual(0.5);
    }
  });

  it("never repeats its morphology (no later 2 s window matches the first one)", () => {
    for (const seed of [1, 2, 3, 4]) {
      const samples = Array.from(sampleWindow(withPeakToPeak(VF, 0.8, seed), 0, 40_000));
      const reference = samples.slice(0, 2 * RATE_HZ);
      let best = 0;
      for (let start = RATE_HZ / 2; start + reference.length <= samples.length; start += 1) {
        best = Math.max(
          best,
          correlation(reference, samples.slice(start, start + reference.length)),
        );
      }

      expect(best).toBeLessThan(0.9);
    }
  });

  it("keeps coarse fibrillation taller than fine fibrillation", () => {
    for (const seed of SEEDS) {
      const coarse = peakToPeak(sampleWindow(withPeakToPeak(VF, 0.8, seed), 0, 4000));
      const fine = peakToPeak(sampleWindow(withPeakToPeak(VF, 0.15, seed), 0, 4000));

      expect(coarse).toBeGreaterThan(fine * 3);
    }
  });

  it("builds the waves as a closed form of time", () => {
    const vector = { x: 0.5, y: 1, z: -0.25 };
    const signal = createFibrillation(createSeededRng(3), {
      frequencyHz: 5,
      peakToPeakMv: 0.6,
      vector,
    });

    expect(signal.valueAt(1234.5)).toBe(signal.valueAt(1234.5));
    expect(signal.vector).toEqual(vector);
  });
});

describe("asystole", () => {
  it("is a flat line with slow wander below 0.08 mV peak to peak", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const rhythm = rhythmOf(ASYSTOLE, seed);

      const measured = peakToPeak(sampleWindow(rhythm, 0, 60_000));

      expect(measured).toBeLessThan(0.08);
      expect(measured).toBeGreaterThan(0);
    }
  });

  it("wanders slowly: neighbouring samples differ by almost nothing", () => {
    const samples = Array.from(sampleWindow(rhythmOf(ASYSTOLE, 4), 0, 30_000));
    const steps = samples
      .slice(1)
      .map((value, index) => Math.abs(value - (samples.at(index) ?? 0)));

    expect(Math.max(...steps)).toBeLessThan(0.001);
  });

  it("bounds the baseline wander by its constant", () => {
    const wander = createBaselineWander(createSeededRng(8), 0.008);
    const values = Array.from({ length: 40_000 }, (_, index) => wander.valueAt(index * 13));

    expect(peakToPeak(values)).toBeLessThanOrEqual(MAX_WANDER_PEAK_TO_PEAK_MV);
  });
});

describe("flutter waves", () => {
  const rhythm = rhythmOf(FLUTTER);
  const model = createRhythmModel(rhythm);
  const waves: readonly ScaledSignal[] = waveComponentsOf(rhythm);
  const periodMs = 200;
  const leadIIComponent: FlutterComponent = { vector: { x: 0.5, y: 0.866, z: 0 }, delay: 0 };

  it("shapes a sawtooth with a steep rise to a peak larger than its trough", () => {
    const values = Array.from({ length: 1000 }, (_, index) => sawtoothShape(index / 1000));
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const peakIndex = values.indexOf(Math.max(...values));

    expect(mean).toBeCloseTo(0, 3);
    expect(Math.max(...values) - Math.min(...values)).toBeCloseTo(2, 2);
    expect(Math.max(...values)).toBeGreaterThan(-Math.min(...values) * 1.5);
    expect(peakIndex).toBeGreaterThan(150);
    expect(peakIndex).toBeLessThan(210);
    expect(sawtoothShape(0.9999)).toBeCloseTo(sawtoothShape(0), 3);
  });

  it("CS-03 makes the flutter waves negative in II, III and aVF and positive in V1 (factor 1.5 on the sum of the components)", () => {
    const extremes = (lead: EcgLead): Extremes => {
      const samples = waveSamples(waves, lead, 2 * periodMs, 1000);
      return { high: Math.max(...samples), low: Math.min(...samples) };
    };

    for (const lead of ["II", "III", "aVF"] as const) {
      const { high, low } = extremes(lead);
      expect(-low).toBeGreaterThanOrEqual(high * 1.5);
    }
    const v1 = extremes("V1");
    expect(v1.high).toBeGreaterThanOrEqual(-v1.low * 1.5);
  });

  it("repeats every flutter period (300 waves per minute: 200 ms)", () => {
    for (const { signal } of waves) {
      for (const timeMs of [0, 37, 111, 5000, 12_345]) {
        expect(signal.valueAt(timeMs + periodMs)).toBeCloseTo(signal.valueAt(timeMs), 9);
      }
    }
  });

  it("starts a wave at every QRS of the schedule (conduction stays phase consistent)", () => {
    const qrs = model.schedule.beatsBetween(0, 30_000).filter((event) => event.qrsMs > 0);

    expect(qrs.length).toBeGreaterThan(50);
    for (const { signal } of waves) {
      const start = signal.valueAt(0);
      for (const event of qrs) {
        expect(signal.valueAt(event.at)).toBeCloseTo(start, 9);
      }
    }
    for (const event of qrs) {
      expect(((event.at - rhythm.startedAtMs) / periodMs) % 1).toBe(0);
    }
  });

  it("keeps the phase when the conduction ratio follows another rate", () => {
    for (const rateBpm of [150, 100, 75, 60]) {
      const slower = createRhythmModel({ ...rhythm, rateBpm });
      const qrs = slower.schedule.beatsBetween(0, 20_000).filter((event) => event.qrsMs > 0);

      for (const { signal } of waveComponentsOf({ ...rhythm, rateBpm })) {
        for (const event of qrs) {
          expect(signal.valueAt(event.at)).toBeCloseTo(signal.valueAt(0), 9);
        }
      }
    }
  });

  it("starts the waves at the start of a later rhythm, not at time 0", () => {
    const late = createFlutterWaves({
      startMs: 1234,
      periodMs: 200,
      peakToPeakMv: 0.28,
      component: leadIIComponent,
    });

    expect(late.valueAt(1234)).toBeCloseTo(0.14 * sawtoothShape(1), 12);
    expect(late.valueAt(1234 + 200)).toBeCloseTo(0.14 * sawtoothShape(1), 9);
  });

  it("AW-03 mirrors the wave in time: it starts at the foot of the slow stroke, rises through 82 % of the period and falls back steeply", () => {
    const wave = createFlutterWaves({
      startMs: 1000,
      periodMs: 200,
      peakToPeakMv: 0.28,
      component: leadIIComponent,
    });
    const values = Array.from({ length: 200 }, (_, index) => wave.valueAt(1000 + index));
    const peakIndex = values.indexOf(Math.max(...values));
    const troughIndex = values.indexOf(Math.min(...values));

    expect(troughIndex).toBe(0);
    expect(peakIndex).toBeGreaterThanOrEqual(0.78 * 200);
    expect(peakIndex).toBeLessThanOrEqual(0.84 * 200);
    expect(isNonDecreasing(values.slice(0, peakIndex + 1))).toBe(true);
    expect(isNonDecreasing(values.slice(peakIndex).reverse())).toBe(true);
    for (const phase of [0, 0.1, 0.37, 0.5, 0.9]) {
      expect(wave.valueAt(1000 + 200 * phase)).toBeCloseTo(0.14 * sawtoothShape(1 - phase), 12);
    }
  });

  it("AW-03 mirrors the sum of the components, not each component against its own grid", () => {
    const component: FlutterComponent = { ...leadIIComponent, delay: 0.17 };
    const wave = createFlutterWaves({ startMs: 0, periodMs: 200, peakToPeakMv: 0.28, component });
    const undelayed = createFlutterWaves({
      startMs: 0,
      periodMs: 200,
      peakToPeakMv: 0.28,
      component: leadIIComponent,
    });

    // The component with the delay is the undelayed one 34 ms ahead of the grid (0.17 of 200 ms).
    for (const timeMs of [0, 13, 99, 150, 199]) {
      expect(wave.valueAt(timeMs)).toBeCloseTo(undelayed.valueAt(timeMs + 34), 9);
    }
  });

  it("AW-03 CS-03 delays a component by its share of a wave: it is ahead of the grid by that share", () => {
    const delayed = createFlutterWaves({
      startMs: 1000,
      periodMs: 200,
      peakToPeakMv: 0.28,
      component: { ...leadIIComponent, delay: 0.25 },
    });

    // Its own wave onset lies 150 ms into the grid wave (0.75 of 200 ms), where the mirrored shape starts.
    expect(delayed.valueAt(1000 + 150)).toBeCloseTo(0.14 * sawtoothShape(1), 12);
    expect(delayed.valueAt(1000 + 100)).toBeCloseTo(0.14 * sawtoothShape(0.25), 12);
    expect(delayed.valueAt(1000 + 50)).toBeCloseTo(0.14 * sawtoothShape(0.5), 12);
  });

  it("CS-03 takes the delay of the second component from the table", () => {
    expect(FLUTTER_COMPONENTS.map((component) => component.delay)).toEqual([0, 0.17]);
  });

  it("draws the waves between the QRS complexes of a flutter strip", () => {
    const samples = Array.from(sampleWindow(rhythm, 0, 4000));

    expect(peakToPeak(samples.slice(150, 250))).toBeGreaterThan(0.1);
  });
});

describe("fibrillatory waves of atrial fibrillation", () => {
  const AF = fixtureNamed("atrial fibrillation");

  function wavesOf(seed: number): readonly ScaledSignal[] {
    return waveComponentsOf(rhythmOf(AF, seed));
  }

  function inLead(
    components: readonly ScaledSignal[],
    lead: EcgLead,
    durationMs: number,
  ): readonly number[] {
    return waveSamples(components, lead, durationMs);
  }

  /** The f-waves drawn so far in this file, see {@link fibrillatoryWavesIn}. */
  const DRAWN_WAVES = new Map<string, readonly number[]>();

  /**
   * The f-waves of a seed in one lead over a length of time from time 0. They are a pure function
   * of the three arguments and the tests only read them, so the rules that look at the same window
   * draw it once per file instead of once per rule (TE-05: nothing changes between tests).
   */
  function fibrillatoryWavesIn(seed: number, lead: EcgLead, durationMs: number): readonly number[] {
    const key = `${String(seed)}/${lead}/${String(durationMs)}`;
    const known = DRAWN_WAVES.get(key);
    if (known !== undefined) {
      return known;
    }
    const drawn = inLead(wavesOf(seed), lead, durationMs);
    DRAWN_WAVES.set(key, drawn);
    return drawn;
  }

  it("adds low irregular waves between the QRS complexes", () => {
    const model = createRhythmModel(rhythmOf(AF, 6));

    expect(continuousSignalsOf(model)).toHaveLength(3);
    expect(peakToPeak(inLead(wavesOf(6), "II", 20_000))).toBeGreaterThan(0.05);
  });

  it("gives the f-waves 0.05 to 0.15 mV peak to peak in lead II in any window of 1 to 4 s", () => {
    for (const seed of SEEDS) {
      const samples = fibrillatoryWavesIn(seed, "II", 40_000);
      for (const seconds of [1, 2, 4]) {
        const length = seconds * RATE_HZ;
        for (let start = 0; start + length <= samples.length; start += RATE_HZ / 2) {
          const measured = peakToPeak(samples.slice(start, start + length));

          expect(measured).toBeGreaterThanOrEqual(0.05);
          expect(measured).toBeLessThanOrEqual(0.15);
        }
      }
    }
  });

  it("makes the f-waves larger in V1 than in lead II", () => {
    for (const seed of SEEDS) {
      expect(peakToPeak(fibrillatoryWavesIn(seed, "V1", 10_000))).toBeGreaterThan(
        peakToPeak(fibrillatoryWavesIn(seed, "II", 10_000)) * 1.3,
      );
    }
  });

  it("has no regular atrial period: no spectral peak above 3 times the median in 4 to 10 Hz", () => {
    for (const seed of SEEDS) {
      expect(spectralPeakOverMedian(fibrillatoryWavesIn(seed, "II", 60_000))).toBeLessThan(3);
    }
  });

  it("would notice a regular atrial rhythm (flutter waves have a peak above 3 times the median)", () => {
    const flutter = waveComponentsOf(rhythmOf(FLUTTER, 6));

    expect(spectralPeakOverMedian(inLead(flutter, "II", 60_000))).toBeGreaterThan(3);
  });

  it("draws no P wave in atrial fibrillation", () => {
    const events = createRhythmModel(rhythmOf(AF, 6)).schedule.beatsBetween(0, 60_000);

    expect(events.length).toBeGreaterThan(30);
    expect(events.every((event) => event.pWaveAt === undefined)).toBe(true);
  });

  it("spreads the f-waves over 350 to 600 per minute: nothing slower than 4 Hz", () => {
    for (const seed of SEEDS) {
      const samples = fibrillatoryWavesIn(seed, "II", 60_000);

      expect(bandShare(samples, 5.5, 10.5)).toBeGreaterThan(0.85);
    }
  });
});

describe("continuous signals of the other rhythms", () => {
  it("gives a beat rhythm only the baseline wander", () => {
    const model = createRhythmModel(rhythmOf(fixtureNamed("sinus")));

    expect(continuousSignalsOf(model)).toHaveLength(1);
  });
});
