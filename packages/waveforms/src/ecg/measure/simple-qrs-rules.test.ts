import { describe, expect, it } from "vitest";

import { frontalPAxisDeg } from "./p-axis.test-support.js";
import { LOBE_THRESHOLD_MV, qrsLobesOf, rPrimeOf } from "./qrs-lobes.test-support.js";
import {
  hasNoDeepSeptalQ,
  hasNoRPrime,
  hasSimpleQrs,
  isRsComplex,
  isSinusPAxis,
} from "./simple-qrs-rules.test-support.js";

import type { QrsSpan } from "./beat-measures.test-support.js";
import type { BeatTiming, LeadSignal } from "./lead-signal.test-support.js";

/** A QRS span at 1000 Hz that follows the points (time in ms, value in mV) linearly. */
function spanOf(points: readonly (readonly [number, number])[]): QrsSpan {
  const last = points.at(-1)?.[0] ?? 0;
  const timesMs = Array.from({ length: last + 1 }, (_, time) => time);
  const values = timesMs.map((time) => {
    const upper = points.findIndex(([pointTime]) => pointTime >= time);
    const [toTime, toValue] = points.at(upper) ?? [last, 0];
    const [fromTime, fromValue] = points.at(Math.max(0, upper - 1)) ?? [0, 0];
    const share = toTime === fromTime ? 1 : (time - fromTime) / (toTime - fromTime);
    return fromValue + (toValue - fromValue) * share;
  });
  return { timesMs, values };
}

/** A lead III that is not simple: r, S, R' and S'. */
const FOUR_LOBES = spanOf([
  [0, 0],
  [9, 0.07],
  [18, 0],
  [27, -0.14],
  [41, 0],
  [55, 0.2],
  [63, 0],
  [71, -0.13],
  [80, 0],
]);

/** An rS complex. */
const RS = spanOf([
  [0, 0],
  [10, 0.16],
  [20, 0],
  [40, -0.16],
  [80, 0],
]);

/** An rS complex followed by an r' of a given height. */
function rsWithRPrime(heightMv: number): QrsSpan {
  return spanOf([
    [0, 0],
    [10, 0.16],
    [20, 0],
    [40, -0.16],
    [60, 0],
    [70, heightMv],
    [80, 0.0],
  ]);
}

describe("NF-02 QRS lobes", () => {
  it("NF-02 counts the four lobes of a lead III that is not simple and fails the simple-QRS rule", () => {
    const lobes = qrsLobesOf(FOUR_LOBES);

    expect(lobes.map((lobe) => lobe.extremeMv)).toEqual([0.07, -0.14, 0.2, -0.13]);
    expect(hasSimpleQrs(FOUR_LOBES)).toBe(false);
  });

  it("NF-02 counts the two lobes of an rS complex and passes the simple-QRS rule", () => {
    expect(qrsLobesOf(RS)).toHaveLength(2);
    expect(hasSimpleQrs(RS)).toBe(true);
  });

  it("NF-02 passes a QRS of exactly three lobes and fails one of four", () => {
    const three = spanOf([
      [0, 0],
      [5, -0.1],
      [10, 0],
      [20, 0.8],
      [30, 0],
      [40, -0.2],
      [50, 0],
    ]);

    expect(qrsLobesOf(three)).toHaveLength(3);
    expect(hasSimpleQrs(three)).toBe(true);
    expect(qrsLobesOf(FOUR_LOBES)).toHaveLength(4);
  });

  it("NF-02 drops parts smaller than 0.05 mV and merges the neighbours of the same sign", () => {
    // R 0.5, a dip of -0.04 (dropped), R 0.3: one lobe with the larger extreme.
    const notched = spanOf([
      [0, 0],
      [10, 0.5],
      [14, 0.02],
      [16, -0.04],
      [20, 0.02],
      [30, 0.3],
      [40, 0],
    ]);
    const lobes = qrsLobesOf(notched);

    expect(lobes.map((lobe) => lobe.extremeMv)).toEqual([0.5]);
    expect(LOBE_THRESHOLD_MV).toBe(0.05);
    // The boundary: a part of exactly 0.05 mV is a lobe, one of 0.049 mV is not.
    expect(
      qrsLobesOf(
        spanOf([
          [0, 0],
          [5, 0.05],
          [10, 0],
          [15, -0.049],
          [20, 0],
        ]),
      ),
    ).toHaveLength(1);
    expect(
      qrsLobesOf(
        spanOf([
          [0, 0],
          [5, 0.0499],
          [10, 0],
        ]),
      ),
    ).toHaveLength(0);
  });

  it("NF-02 measures the width of a lobe at half of its extreme", () => {
    // A triangle of 0.4 mV from 0 to 40 ms: above 0.2 mV from 10 to 30 ms.
    const triangle = spanOf([
      [0, 0],
      [20, 0.4],
      [40, 0],
    ]);

    expect(qrsLobesOf(triangle).map((lobe) => lobe.widthAtHalfMs)).toEqual([20]);
    // Two humps that merge are measured around the higher one.
    const humps = spanOf([
      [0, 0],
      [10, 0.4],
      [15, 0.1],
      [20, 0.6],
      [30, 0],
    ]);
    expect(qrsLobesOf(humps)).toHaveLength(1);
    expect(qrsLobesOf(humps).at(0)?.extremeMv).toBe(0.6);
    expect(qrsLobesOf(humps).at(0)?.widthAtHalfMs).toBeLessThan(15);
  });

  it("NF-02 reads an empty or flat span as no lobe", () => {
    expect(qrsLobesOf({ timesMs: [], values: [] })).toEqual([]);
    expect(
      qrsLobesOf(
        spanOf([
          [0, 0],
          [10, 0],
        ]),
      ),
    ).toEqual([]);
  });

  it("NF-02 calls lead III rS only without an r' of 0.04 mV or more", () => {
    expect(isRsComplex(RS)).toBe(true);
    expect(isRsComplex(rsWithRPrime(0.039))).toBe(true);
    expect(isRsComplex(rsWithRPrime(0.04))).toBe(false);
    expect(isRsComplex(rsWithRPrime(0.2))).toBe(false);
    expect(isRsComplex(FOUR_LOBES)).toBe(false);
    // An S before the r is not rS.
    expect(
      isRsComplex(
        spanOf([
          [0, 0],
          [10, -0.2],
          [20, 0],
          [30, 0.2],
          [40, 0],
        ]),
      ),
    ).toBe(false);
  });

  it("NF-02 reads the r' as the highest value after the S, and 0 when nothing follows it", () => {
    expect(rPrimeOf(rsWithRPrime(0.2))).toBeCloseTo(0.2, 12);
    expect(rPrimeOf(FOUR_LOBES)).toBeCloseTo(0.2, 12);
    expect(
      rPrimeOf(
        spanOf([
          [0, 0],
          [10, 0.5],
          [30, -0.3],
          [40, -0.1],
        ]),
      ),
    ).toBe(0);
    // A QS complex has its S at the lowest point and nothing positive after it.
    expect(
      rPrimeOf(
        spanOf([
          [0, 0],
          [30, -1],
          [40, 0],
        ]),
      ),
    ).toBe(0);
  });

  it("NF-02 NF-04 limits the r' to below 0.05 mV in I, aVL and V1 to V3", () => {
    expect(hasNoRPrime(rsWithRPrime(0.049))).toBe(true);
    expect(hasNoRPrime(rsWithRPrime(0.05))).toBe(false);
    expect(hasNoRPrime(rsWithRPrime(0.04), 0.04)).toBe(false);
  });
});

describe("NF-03 q wave of V2 and V3", () => {
  const qOf = (depthMv: number): QrsSpan =>
    spanOf([
      [0, 0],
      [4, -depthMv],
      [8, 0],
      [20, 1],
      [40, -0.5],
      [60, 0],
    ]);

  it("NF-03 accepts a q of 0.029 mV and refuses one of 0.03 mV", () => {
    expect(hasNoDeepSeptalQ(qOf(0.029))).toBe(true);
    expect(hasNoDeepSeptalQ(qOf(0.03))).toBe(false);
    expect(hasNoDeepSeptalQ(qOf(0.095))).toBe(false);
  });

  it("NF-03 accepts a QRS that starts upwards", () => {
    expect(
      hasNoDeepSeptalQ(
        spanOf([
          [0, 0],
          [20, 1],
          [40, -0.5],
          [60, 0],
        ]),
      ),
    ).toBe(true);
  });
});

describe("NF-05 frontal P axis", () => {
  const BEAT: BeatTiming = { onsetMs: 300, qrsMs: 80 };
  const P_ONSET_MS = 100;

  /** Lead I and II with a flat P wave whose areas give the axis: II = I x (1 + sqrt 3 x tan axis) / 2. */
  function leadsWithAxis(axisDeg: number): readonly [LeadSignal, LeadSignal] {
    const heightI = 0.1;
    const heightII = (heightI * (1 + Math.sqrt(3) * Math.tan((axisDeg * Math.PI) / 180))) / 2;
    const signal = (height: number): LeadSignal => ({
      samples: Array.from({ length: 500 }, (_, time) =>
        time >= P_ONSET_MS && time < P_ONSET_MS + 100 ? height : 0,
      ),
      startMs: 0,
      sampleRateHz: 1000,
    });
    return [signal(heightI), signal(heightII)];
  }

  it.each([44, 45, 55, 65, 66] as const)("NF-05 reads an axis of %i degrees", (axisDeg) => {
    const [leadI, leadII] = leadsWithAxis(axisDeg);

    expect(frontalPAxisDeg(leadI, leadII, BEAT, P_ONSET_MS)).toBeCloseTo(axisDeg, 6);
  });

  it("NF-05 accepts 45 and 65 degrees, refuses 44.99 and 65.01 degrees", () => {
    expect(isSinusPAxis(45)).toBe(true);
    expect(isSinusPAxis(65)).toBe(true);
    expect(isSinusPAxis(44.99)).toBe(false);
    expect(isSinusPAxis(65.01)).toBe(false);
    expect(isSinusPAxis(44)).toBe(false);
    expect(isSinusPAxis(66)).toBe(false);
  });

  it("NF-05 reads negative axes of the junctional P (up and left or right)", () => {
    const [leadI, leadII] = leadsWithAxis(-80);

    expect(frontalPAxisDeg(leadI, leadII, BEAT, P_ONSET_MS)).toBeCloseTo(-80, 6);
  });
});
