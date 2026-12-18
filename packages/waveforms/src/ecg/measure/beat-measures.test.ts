import { describe, expect, it } from "vitest";

import {
  J_UPSTROKE_MS,
  baselineMv,
  isQsComplex,
  jPointMs,
  localExtrema,
  measureLead,
  pWavePeaksOf,
  qWaveOf,
  qrsPeakToPeakMv,
  qrsSpanOf,
  sWaveOf,
  stLevelMv,
  tPeaksOf,
  transitionLead,
  valueAtMs,
  visibleQrs,
} from "./beat-measures.test-support.js";

import type { BeatTemplate } from "../beat-template.js";
import type { ChestLead } from "../ecg-lead.js";
import type { BeatTiming, LeadSignal } from "./beat-measures.test-support.js";

/** The baseline of the synthetic signals: a binary fraction, so the mean of the PR segment is exact. */
const BASE_MV = 0.25;

/** R and S of one chest lead. */
interface RAndS {
  readonly rMv: number;
  readonly sMv: number;
}

/** The synthetic beat: baseline from 0 ms, QRS onset at 100 ms, QRS of 80 ms (J at 180 ms). */
const BEAT: BeatTiming = { onsetMs: 100, qrsMs: 80 };

/** Points (time in ms, level relative to the baseline) of a normal-like complex with q, R, S, ST and T. */
const COMPLEX_POINTS: readonly (readonly [number, number])[] = [
  [0, 0],
  [100, 0],
  [110, -0.2],
  [120, 0],
  [130, 1],
  [150, -0.4],
  [160, 0],
  [170, 0.05],
  [180, 0.05],
  [260, 0.3],
  [340, 0],
  [500, 0],
];

/** A signal at 1000 Hz from 0 ms that follows the points linearly, on top of the baseline. */
function signalOf(points: readonly (readonly [number, number])[]): LeadSignal {
  const last = points.at(-1)?.[0] ?? 0;
  const samples = Array.from({ length: last + 1 }, (_, time) => {
    const upper = points.findIndex(([pointTime]) => pointTime >= time);
    const [toTime, toLevel] = points.at(upper) ?? [last, 0];
    const [fromTime, fromLevel] = points.at(Math.max(0, upper - 1)) ?? [0, 0];
    const share = toTime === fromTime ? 1 : (time - fromTime) / (toTime - fromTime);
    return BASE_MV + fromLevel + (toLevel - fromLevel) * share;
  });
  return { samples, startMs: 0, sampleRateHz: 1000 };
}

describe("measurement definitions", () => {
  const signal = signalOf(COMPLEX_POINTS);

  it("takes the baseline as the mean of the 20 ms before the QRS onset", () => {
    expect(baselineMv(signal, BEAT)).toBe(BASE_MV);
    expect(baselineMv({ ...signal, samples: [1, 2, 3, 4], startMs: 96 }, BEAT)).toBe(2.5);
  });

  it("refuses a signal that has no sample before the QRS onset", () => {
    expect(() => baselineMv({ ...signal, startMs: 100 }, BEAT)).toThrow(RangeError);
  });

  it("puts the J point at the QRS onset plus the QRS duration", () => {
    expect(jPointMs(BEAT)).toBe(180);
  });

  it("interpolates between samples and refuses times outside them", () => {
    expect(valueAtMs(signal, 125)).toBeCloseTo(BASE_MV + 0.5, 12);
    expect(valueAtMs(signal, 130)).toBeCloseTo(BASE_MV + 1, 12);
    expect(valueAtMs({ ...signal, sampleRateHz: 500 }, 1)).toBeCloseTo(BASE_MV, 12);
    expect(() => valueAtMs(signal, -1)).toThrow(RangeError);
    expect(() => valueAtMs(signal, 501)).toThrow(RangeError);
  });

  it("measures ST at J, ST60 and ST80 against the baseline", () => {
    expect(stLevelMv(signal, BEAT, 0)).toBeCloseTo(0.05, 12);
    expect(stLevelMv(signal, BEAT, 60)).toBeCloseTo(0.2375, 12);
    expect(stLevelMv(signal, BEAT, 80)).toBeCloseTo(0.3, 12);
  });

  it("measures the T peak between J + 80 ms and the T end, and tells the signed extremes apart", () => {
    const upright = tPeaksOf(signal, BEAT, 300);
    expect(upright.positiveMv).toBeCloseTo(0.3, 12);
    expect(upright.negativeMv).toBe(0);
    expect(upright.peakMv).toBeCloseTo(0.3, 12);
    const inverted = signalOf(
      COMPLEX_POINTS.map(([time, level]) => [time, time > 170 ? -level : level]),
    );
    expect(tPeaksOf(inverted, BEAT, 300).peakMv).toBeCloseTo(-0.3, 12);
    const biphasic = signalOf([
      [0, 0],
      [100, 0],
      [180, 0],
      [260, 0.1],
      [290, -0.3],
      [500, 0],
    ]);
    const peaks = tPeaksOf(biphasic, BEAT, 300);
    expect(peaks.positiveMv).toBeCloseTo(0.1, 12);
    expect(peaks.negativeMv).toBeCloseTo(-0.3, 12);
    expect(peaks.peakMv).toBeCloseTo(-0.3, 12);
  });

  it("takes the QRS from the onset to 8 ms before the J point relative to the baseline", () => {
    const span = qrsSpanOf(signal, BEAT);

    expect(span.timesMs.at(0)).toBe(100);
    expect(span.timesMs.at(-1)).toBe(172);
    expect(span.values).toHaveLength(73);
    expect(span.values.at(30)).toBeCloseTo(1, 12);
    expect(qrsPeakToPeakMv(signal, BEAT)).toBeCloseTo(1.4, 12);
  });

  it("measures R, S, Q and the S duration of a complex with q, R and S", () => {
    const measures = measureLead(signal, BEAT, 300);

    expect(measures.rMv).toBeCloseTo(1, 12);
    expect(measures.sMv).toBeCloseTo(-0.4, 12);
    expect(measures.sDurationMs).toBe(16);
    expect(measures.isQs).toBe(false);
    expect(measures.q?.depthMv).toBeCloseTo(0.2, 12);
    expect(measures.q?.durationMs).toBe(20);
    expect(measures.stJMv).toBeCloseTo(0.05, 12);
    expect(measures.st60Mv).toBeCloseTo(0.2375, 12);
    expect(measures.st80Mv).toBeCloseTo(0.3, 12);
    expect(measures.t.peakMv).toBeCloseTo(0.3, 12);
  });

  it("finds no Q wave when the QRS starts upwards and no S wave when it ends upwards", () => {
    const upright = signalOf([
      [0, 0],
      [100, 0],
      [130, 0.8],
      [180, 0],
      [500, 0],
    ]);
    const span = qrsSpanOf(upright, BEAT);

    expect(qWaveOf(span)).toBeUndefined();
    expect(sWaveOf(span)).toEqual({ depthMv: 0, durationMs: 0 });
  });

  it("gives an rSR' complex no Q wave and takes its S as the lowest point after the first R", () => {
    const rsr = signalOf([
      [0, 0],
      [100, 0],
      [110, 0.3],
      [125, -0.5],
      [150, 0.8],
      [172, 0],
      [500, 0],
    ]);
    const span = qrsSpanOf(rsr, BEAT);

    const measures = measureLead(rsr, BEAT, 300);

    expect(qWaveOf(span)).toBeUndefined();
    expect(measures.q).toBeUndefined();
    expect(sWaveOf(span).depthMv).toBeCloseTo(-0.5, 12);
    expect(measures.rMv).toBeCloseTo(0.8, 12);
  });

  it("reads the S of an rSR's' complex as its deepest point after the first R and still gives no Q", () => {
    const rsrs = signalOf([
      [0, 0],
      [100, 0],
      [108, 0.2],
      [118, -0.3],
      [132, 0.6],
      [145, -0.45],
      [172, 0],
      [500, 0],
    ]);
    const span = qrsSpanOf(rsrs, BEAT);

    expect(qWaveOf(span)).toBeUndefined();
    expect(sWaveOf(span).depthMv).toBeCloseTo(-0.45, 12);
    expect(sWaveOf(span).durationMs).toBeGreaterThan(10);
  });

  it("keeps a Q before the first R when later waves follow (qRsR')", () => {
    const qrsr = signalOf([
      [0, 0],
      [100, 0],
      [108, -0.15],
      [116, 0],
      [126, 0.7],
      [138, -0.3],
      [150, 0.4],
      [172, 0],
      [500, 0],
    ]);
    const span = qrsSpanOf(qrsr, BEAT);

    expect(qWaveOf(span)?.depthMv).toBeCloseTo(0.15, 12);
    expect(qWaveOf(span)?.durationMs).toBe(16);
    expect(sWaveOf(span).depthMv).toBeCloseTo(-0.3, 12);
  });

  it("reads a span that starts above the baseline the same whatever its last sample is", () => {
    const span = (values: readonly number[]): ReturnType<typeof qrsSpanOf> => ({
      timesMs: values.map((_, index) => 2 * index),
      values,
    });

    for (const last of [0.2, -0.1, -0.5, 0.8]) {
      // r of 0.05 mV at the first sample, a dip, a tall R: the S is the dip, whatever follows.
      expect(
        sWaveOf(span([0.05, 0.02, -0.3, 1.0, last])).depthMv,
        `last ${String(last)}`,
      ).toBeCloseTo(last < -0.3 ? last : -0.3, 12);
      expect(qWaveOf(span([0.05, 0.02, -0.3, 1.0, last])), `last ${String(last)}`).toBeUndefined();
    }
    // The first sample is the peak: the dip after it is the S, not a Q.
    expect(sWaveOf(span([0.6, 0.3, -0.2, 0.6])).depthMv).toBeCloseTo(-0.2, 12);
    expect(qWaveOf(span([0.6, 0.3, -0.2, 0.6]))).toBeUndefined();
    expect(sWaveOf(span([0.6, 0.3, -0.2, -0.1])).depthMv).toBeCloseTo(-0.2, 12);
  });

  it("takes the highest sample as the R wave of a QRS that is still rising at its end", () => {
    const rising = signalOf([
      [0, 0],
      [100, 0],
      [172, 0.6],
      [180, 0.6],
      [500, 0],
    ]);

    const measures = measureLead(rising, BEAT, 300);

    expect(measures.rMv).toBeCloseTo(0.6, 12);
    expect(measures.q).toBeUndefined();
    expect(measures.sMv).toBe(0);
  });

  it("calls a QRS without a positive deflection a QS complex and measures its whole negative part", () => {
    const qs = signalOf([
      [0, 0],
      [100, 0],
      [140, -0.9],
      [180, -0.2],
      [500, 0],
    ]);
    const span = qrsSpanOf(qs, BEAT);

    expect(isQsComplex(span)).toBe(true);
    expect(measureLead(qs, BEAT, 300).rMv).toBe(0);
    expect(sWaveOf(span).depthMv).toBeCloseTo(-0.9, 12);
    expect(sWaveOf(span).durationMs).toBe(72);
    expect(qWaveOf(span)?.depthMv).toBeCloseTo(0.9, 12);
    expect(isQsComplex(qrsSpanOf(signal, BEAT))).toBe(false);
  });

  it("does not read the rise of the ST segment in the last 8 ms before J as an R wave", () => {
    const stRise = signalOf([
      [0, 0],
      [100, 0],
      [140, -0.9],
      [168, -0.1],
      [172, 0],
      [176, 0.2],
      [180, 0.2],
      [500, 0],
    ]);

    const measures = measureLead(stRise, BEAT, 300);

    expect(measures.rMv).toBe(0);
    expect(measures.isQs).toBe(true);
    expect(measures.sMv).toBeCloseTo(-0.9, 12);
    expect(measures.stJMv).toBeCloseTo(0.2, 12);
    expect(J_UPSTROKE_MS).toBe(8);
  });

  it("ends the S wave at the J point when the signal stays below the baseline", () => {
    const wide = signalOf([
      [0, 0],
      [100, 0],
      [120, 0.5],
      [140, -0.3],
      [180, -0.1],
      [500, 0],
    ]);

    const s = sWaveOf(qrsSpanOf(wide, BEAT));

    expect(s.depthMv).toBeCloseTo(-0.3, 12);
    expect(s.durationMs).toBeGreaterThanOrEqual(36);
  });

  it("gives the first chest lead with R at least as large as S as the transition", () => {
    const chest = (pairs: readonly (readonly [number, number])[]): Record<ChestLead, RAndS> => {
      const [v1, v2, v3, v4, v5, v6] = pairs.map(([rMv, sMv]) => ({ rMv, sMv }));
      return {
        V1: v1 ?? { rMv: 0, sMv: 0 },
        V2: v2 ?? { rMv: 0, sMv: 0 },
        V3: v3 ?? { rMv: 0, sMv: 0 },
        V4: v4 ?? { rMv: 0, sMv: 0 },
        V5: v5 ?? { rMv: 0, sMv: 0 },
        V6: v6 ?? { rMv: 0, sMv: 0 },
      };
    };

    expect(
      transitionLead(
        chest([
          [0.1, -0.8],
          [0.5, -1.1],
          [1, -0.9],
          [1.3, -0.5],
          [1.1, -0.2],
          [0.9, 0],
        ]),
      ),
    ).toBe("V3");
    expect(
      transitionLead(
        chest([
          [0.1, -0.8],
          [0.5, -1.1],
          [0.8, -0.9],
          [1, -1],
          [1.1, -0.2],
          [0.9, 0],
        ]),
      ),
    ).toBe("V4");
    expect(
      transitionLead(
        chest([
          [0.1, -0.8],
          [0.1, -1],
          [0.1, -1],
          [0.1, -1],
          [0.1, -1],
          [0.1, -1],
        ]),
      ),
    ).toBeUndefined();
  });

  it("lists the local maxima and minima of a list", () => {
    expect(localExtrema([0, 1, 0.5, 2, -1, 0])).toEqual([
      { index: 1, value: 1, kind: "max" },
      { index: 2, value: 0.5, kind: "min" },
      { index: 3, value: 2, kind: "max" },
      { index: 4, value: -1, kind: "min" },
    ]);
    expect(localExtrema([1, 1, 1])).toEqual([]);
    expect(localExtrema([0, 1, 1, 0])).toEqual([{ index: 1, value: 1, kind: "max" }]);
    expect(localExtrema([])).toEqual([]);
  });
});

describe("P wave measurement", () => {
  it("finds a positive peak before a negative peak in a biphasic P wave", () => {
    const biphasic = signalOf([
      [0, 0],
      [10, 0],
      [20, 0.1],
      [35, 0],
      [50, -0.08],
      [65, 0],
      [500, 0],
    ]);

    const peaks = pWavePeaksOf(biphasic, BEAT, 10);

    expect(peaks.positiveMv).toBeCloseTo(0.1, 12);
    expect(peaks.positiveAtMs).toBe(20);
    expect(peaks.negativeMv).toBeCloseTo(-0.08, 12);
    expect(peaks.negativeAtMs).toBe(50);
  });

  it("gives 0 for a side that the P wave never reaches", () => {
    const upright = signalOf([
      [0, 0],
      [10, 0],
      [30, 0.1],
      [60, 0],
      [500, 0],
    ]);

    expect(pWavePeaksOf(upright, BEAT, 10).negativeMv).toBeCloseTo(0, 12);
  });
});

describe("visible QRS width", () => {
  const single = (centre: number, rise: number, fall: number): BeatTemplate => ({
    id: "normal",
    pulses: [
      {
        wave: "r",
        anchor: "qrsOnset",
        centre,
        rise,
        fall,
        vector: { x: 1, y: 0, z: 0 },
      },
      {
        wave: "t",
        anchor: "qrsEnd",
        centre: 200,
        rise: 50,
        fall: 50,
        vector: { x: 5, y: 0, z: 0 },
      },
    ],
  });

  it("measures where the summed QRS pulses are at least 2 % of their maximum", () => {
    const visible = visibleQrs(single(0.5, 0.1, 0.1), 100);

    // 2 % of a Gaussian lies 2.797 standard deviations (27.97 ms) from the centre at 50 ms.
    expect(visible.startMs).toBe(23);
    expect(visible.endMs).toBe(77);
    expect(visible.widthMs).toBe(54);
  });

  it("reports a visible start before the onset for a pulse that begins early", () => {
    expect(visibleQrs(single(0.1, 0.1, 0.1), 100).startMs).toBeLessThan(-10);
  });

  it("sums the vectors of the pulses and ignores waves that are not part of the QRS", () => {
    const two: BeatTemplate = {
      id: "normal",
      pulses: [
        {
          wave: "r",
          anchor: "qrsOnset",
          centre: 0.3,
          rise: 0.05,
          fall: 0.05,
          vector: { x: 1, y: 0, z: 0 },
        },
        {
          wave: "s",
          anchor: "qrsOnset",
          centre: 0.7,
          rise: 0.05,
          fall: 0.05,
          vector: { x: 0, y: 1, z: 0 },
        },
      ],
    };

    const visible = visibleQrs(two, 100);

    expect(visible.startMs).toBeGreaterThan(10);
    expect(visible.endMs).toBeLessThan(90);
    expect(visible.widthMs).toBe(visible.endMs - visible.startMs);
  });

  it("refuses a template without a QRS pulse", () => {
    const onlyT: BeatTemplate = {
      id: "normal",
      pulses: [
        {
          wave: "t",
          anchor: "qrsEnd",
          centre: 200,
          rise: 50,
          fall: 50,
          vector: { x: 1, y: 0, z: 0 },
        },
      ],
    };

    expect(() => visibleQrs(onlyT, 100)).toThrow(RangeError);
  });
});
