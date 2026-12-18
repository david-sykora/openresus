import { describe, expect, it } from "vitest";

import { FIXTURE_SEED, makeRhythm } from "../schedule/fixtures.test-support.js";
import { createRhythmModel, templateIdFor } from "./rhythm-model.js";
import { sampleEcg } from "./sample-ecg.js";

import type { EcgLead } from "./ecg-lead.js";

/**
 * WC-02: lead II of monomorphic and polymorphic VT measured on the sampled
 * output of `sampleEcg` (1 ms grid) for several rates and QRS widths. The VT
 * complex (VW-03) and the polymorphic VT that turns about the inferior-anterior axis (VW-04) pass
 * them. The 12-lead morphology
 * (WC-01, WC-03 to WC-07) is in `wide-complexes.test.ts`.
 */

const SAMPLE_RATE_HZ = 1000;
const PERIODS = 10;
const START_MS = 4000;
const CASES: readonly (readonly [number, number])[] = [
  [150, 160],
  [150, 180],
  [200, 160],
  [200, 180],
  [250, 160],
  [250, 180],
];

/** Rates up to which the complex keeps 0.8 to 1.2 mV peak to peak (WC-02); faster, neighbouring complexes overlap. */
const FULL_SIZE_UP_TO_BPM = 200;

function vt(rateBpm: number, qrsMs: number): ReturnType<typeof makeRhythm> {
  return makeRhythm({
    generatorId: "ventricular",
    params: { qrsMs, rateVariability: 0 },
    rateBpm,
    seed: FIXTURE_SEED,
  });
}

function trace(
  rhythm: ReturnType<typeof makeRhythm>,
  lead: EcgLead,
  durationMs: number,
): readonly number[] {
  return Array.from(
    sampleEcg({
      rhythm,
      lead,
      t0Ms: START_MS,
      count: Math.round(durationMs),
      sampleRateHz: SAMPLE_RATE_HZ,
    }),
  );
}

function peakToPeak(values: readonly number[]): number {
  return Math.max(...values) - Math.min(...values);
}

/** Turning points of a trace that stand out by more than `prominence` from the one before. */
function turningPoints(values: readonly number[], prominence: number): readonly number[] {
  const points: number[] = [];
  let extreme = 0;
  let rising: boolean | undefined;
  for (const [index, value] of values.entries()) {
    const delta = value - (values.at(extreme) ?? 0);
    if (rising === undefined) {
      if (Math.abs(delta) > prominence) {
        rising = delta > 0;
        extreme = index;
      }
    } else if ((rising ? delta : -delta) > 0) {
      extreme = index;
    } else if ((rising ? -delta : delta) > prominence) {
      points.push(extreme);
      rising = !rising;
      extreme = index;
    }
  }
  return points;
}

/** Share of the energy of a trace with zero mean that lies in the sine of the given period. */
function fundamentalShare(values: readonly number[], periodMs: number): number {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const omega = (2 * Math.PI) / periodMs;
  let cosine = 0;
  let sine = 0;
  let energy = 0;
  for (const [index, value] of values.entries()) {
    cosine += (value - mean) * Math.cos(omega * index);
    sine += (value - mean) * Math.sin(omega * index);
    energy += (value - mean) ** 2;
  }
  return (2 * (cosine ** 2 + sine ** 2)) / values.length / energy;
}

function longestRunNearZero(values: readonly number[], limit: number): number {
  let run = 0;
  let longest = 0;
  for (const value of values) {
    run = Math.abs(value) < limit ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return longest;
}

describe.each(CASES)(
  "WC-02 monomorphic VT in lead II at %d beats per minute, QRS %d ms",
  (rate, qrsMs) => {
    const periodMs = 60_000 / rate;
    const values = trace(vt(rate, qrsMs), "II", PERIODS * periodMs);
    const height = peakToPeak(values);

    it("VW-03 has exactly one maximum and one minimum per complex, so no secondary bump between complexes", () => {
      const points = turningPoints(values, 0.05 * height);

      expect(points.length).toBeGreaterThanOrEqual(2 * PERIODS - 1);
      expect(points.length).toBeLessThanOrEqual(2 * PERIODS + 1);
      for (const [index, point] of points.entries()) {
        const next = points.at(index + 1);
        if (next !== undefined) {
          expect(next - point).toBeGreaterThan(0.25 * periodMs);
          expect(next - point).toBeLessThan(0.75 * periodMs);
        }
      }
    });

    it("VW-03 WC-02 draws a nearly sinusoidal wave: the beat frequency carries at least 85 % of the energy", () => {
      // WC-02 allows 75 % where the width of WC-03 makes 85 % impossible; no rate of the table needs it.
      expect(fundamentalShare(values, periodMs)).toBeGreaterThan(0.85);
    });

    it("VW-03 has no isoelectric segment between the complexes", () => {
      expect(longestRunNearZero(values, 0.05 * height)).toBeLessThan(0.15 * periodMs);
    });

    it("VW-03 is smooth: no jump and no corner", () => {
      const steps = values.slice(1).map((value, index) => value - (values.at(index) ?? 0));
      const bends = steps.slice(1).map((step, index) => Math.abs(step - (steps.at(index) ?? 0)));

      expect(Math.max(...steps.map(Math.abs))).toBeLessThan(0.015);
      expect(Math.max(...bends)).toBeLessThan(0.1 * Math.max(...steps.map(Math.abs)));
    });

    it("VW-03 WC-02 keeps 0.8 to 1.2 mV peak to peak in lead II at 150 to 200 beats per minute", () => {
      if (rate <= FULL_SIZE_UP_TO_BPM) {
        expect(height).toBeGreaterThanOrEqual(0.8);
        expect(height).toBeLessThanOrEqual(1.2);
      } else {
        expect(height).toBeGreaterThan(0.6);
      }
    });
  },
);

describe("WC-02 width of the complex", () => {
  /** Width of the negative QRS lobe at half its depth in milliseconds, at a rate slow enough that the lobes do not touch. */
  function halfDepthWidth(qrsMs: number): number {
    const values = trace(vt(100, qrsMs), "II", 4000);
    const bottom = Math.min(...values);
    const at = values.indexOf(bottom);
    let from = at;
    while ((values.at(from) ?? 0) < bottom / 2) {
      from -= 1;
    }
    let to = at;
    while ((values.at(to) ?? 0) < bottom / 2) {
      to += 1;
    }
    return to - from;
  }

  it.each([140, 160, 180])(
    "WC-02 widens the QRS lobe with the QRS duration of the descriptor (QRS %d ms)",
    (qrsMs) => {
      expect(halfDepthWidth(qrsMs) / qrsMs).toBeGreaterThan(0.3);
      expect(halfDepthWidth(qrsMs) / qrsMs).toBeLessThan(0.6);
    },
  );

  it("WC-02 makes the complex of a wider QRS wider", () => {
    expect(halfDepthWidth(180)).toBeGreaterThan(halfDepthWidth(140) * 1.2);
  });
});

describe("which beats get the complex", () => {
  it("WC-02 gives the ventricular generator the VT complex from 100 beats per minute and keeps the idioventricular beat below", () => {
    const generator = createRhythmModel(vt(150, 160)).generator;

    expect(templateIdFor("ventricular", generator, 100)).toBe("ventricular-tachycardia");
    expect(templateIdFor("ventricular", generator, 250)).toBe("ventricular-tachycardia");
    expect(templateIdFor("ventricular", generator, 99)).toBe("ventricular");
    expect(templateIdFor("ventricular", generator, 40)).toBe("ventricular");
    expect(templateIdFor("ventricular", generator, null)).toBe("ventricular");
  });

  it("builds polymorphic VT from the same complex at every rate", () => {
    const generator = createRhythmModel(
      makeRhythm({
        generatorId: "polymorphic-vt",
        params: { qrsMs: 180, twistCycleBeats: 10 },
        rateBpm: 200,
      }),
    ).generator;

    for (const rate of [150, 220, 300, null]) {
      expect(templateIdFor("ventricular", generator, rate)).toBe("ventricular-tachycardia");
    }
  });

  it("leaves the beats of other origins as they were", () => {
    const generator = createRhythmModel(vt(150, 160)).generator;

    expect(templateIdFor("escape", generator, 180)).toBe("escape");
    expect(templateIdFor("paced", generator, 180)).toBe("paced");
  });

  it("keeps the T wave and the isoelectric segment of the idioventricular beat", () => {
    const rhythm = makeRhythm({
      generatorId: "ventricular",
      params: { qrsMs: 160, rateVariability: 0 },
      rateBpm: 30,
    });
    const values = trace(rhythm, "II", 6000);
    const height = peakToPeak(values);

    // an R wave and the discordant T wave in every one of the three beats
    expect(turningPoints(values, 0.05 * height).length).toBeGreaterThanOrEqual(2 * 3);
    expect(longestRunNearZero(values, 0.05 * height)).toBeGreaterThan(300);
  });
});

describe("polymorphic VT", () => {
  const rhythm = makeRhythm({
    generatorId: "polymorphic-vt",
    params: { qrsMs: 180, twistCycleBeats: 10 },
    rateBpm: 200,
    seed: FIXTURE_SEED,
  });
  const periodMs = 300;

  it("VW-04 keeps the twisting envelope in lead II: the complexes wax, wane and change polarity, the largest beat at least 3 times the smallest", () => {
    const values = trace(rhythm, "II", 3 * 10 * periodMs);
    const model = createRhythmModel(rhythm);
    // the peak of every beat from its QRS onset to the next one
    const onsets = model.schedule
      .beatsBetween(START_MS, START_MS + 3 * 10 * periodMs)
      .filter((event) => event.qrsMs > 0)
      .map((event) => event.at - START_MS);
    const peaks = onsets
      .slice(0, -1)
      .map((onset, index) => Math.max(...values.slice(onset, onsets.at(index + 1)).map(Math.abs)));

    expect(model.generator.id).toBe("polymorphic-vt");
    expect(peaks.length).toBeGreaterThanOrEqual(28);
    expect(Math.max(...peaks)).toBeGreaterThan(3 * Math.min(...peaks));
    expect(Math.max(...values)).toBeGreaterThan(0.4);
    expect(Math.min(...values)).toBeLessThan(-0.4);
  });

  it("VW-04 draws smooth complexes without a secondary bump in the twist", () => {
    const values = trace(rhythm, "II", 30 * periodMs);
    const steps = values.slice(1).map((value, index) => value - (values.at(index) ?? 0));
    const bends = steps.slice(1).map((step, index) => Math.abs(step - (steps.at(index) ?? 0)));
    const turns = turningPoints(values, 0.1 * peakToPeak(values));

    expect(Math.max(...bends)).toBeLessThan(0.1 * Math.max(...steps.map(Math.abs)));
    // one maximum and one minimum per complex at the most, none of them in addition
    expect(turns.length).toBeLessThanOrEqual(2 * 30 + 1);
  });
});
