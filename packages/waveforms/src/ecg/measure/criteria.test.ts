import { describe, expect, it } from "vitest";

import { leadRecord } from "./beat-fixtures.test-support.js";
import {
  CHEST_SEQUENCE,
  FRONTAL_SEQUENCE,
  isPathologicalQ,
  stDepressionPairs,
  stemiPairs,
  tInversionPairs,
} from "./criteria.test-support.js";

import type { EcgLead } from "../ecg-lead.js";
import type { QWave } from "./beat-measures.test-support.js";
import type { LeadPair, LeadValues, TInversionInput } from "./criteria.test-support.js";

/**
 * The clinical criteria of twelve-lead.md section 1: contiguous leads, STEMI, ST
 * depression, T inversion and the pathological Q wave, at their boundaries.
 */

function values(overrides: Partial<Record<EcgLead, number>>): LeadValues {
  return leadRecord((lead) => {
    const { [lead]: value } = overrides;
    return value ?? 0;
  });
}

function pairNames(pairs: readonly LeadPair[]): string[] {
  return pairs.map(({ first, second }) => `${first}-${second}`);
}

describe("contiguous leads", () => {
  it("orders the frontal plane aVL I -aVR II aVF III and the chest leads V1 to V6", () => {
    expect(FRONTAL_SEQUENCE.map(({ lead, sign }) => `${sign < 0 ? "-" : ""}${lead}`)).toEqual([
      "aVL",
      "I",
      "-aVR",
      "II",
      "aVF",
      "III",
    ]);
    expect(CHEST_SEQUENCE.map(({ lead }) => lead)).toEqual(["V1", "V2", "V3", "V4", "V5", "V6"]);
  });
});

describe("STEMI criteria", () => {
  it("needs 1 mm in two contiguous leads, and 2 mm in V2 and V3", () => {
    expect(pairNames(stemiPairs(values({ aVL: 1, I: 1 })))).toEqual(["aVL-I"]);
    expect(pairNames(stemiPairs(values({ V4: 1, V5: 1 })))).toEqual(["V4-V5"]);
    expect(pairNames(stemiPairs(values({ V2: 2, V3: 2 })))).toEqual(["V2-V3"]);
    expect(stemiPairs(values({ aVL: 0.99, I: 1 }))).toEqual([]);
    expect(stemiPairs(values({ V2: 1.99, V3: 2 }))).toEqual([]);
    expect(stemiPairs(values({ V2: 1.5, V3: 1.5 }))).toEqual([]);
  });

  it("needs the two leads to be contiguous: aVL and II are not, and neither is one lead alone", () => {
    expect(stemiPairs(values({ aVL: 3, II: 3 }))).toEqual([]);
    expect(stemiPairs(values({ V3: 5 }))).toEqual([]);
    expect(stemiPairs(values({ V1: 3, V3: 3 }))).toEqual([]);
  });

  it("counts aVR inverted: an ST depression in aVR is an elevation in -aVR next to II", () => {
    expect(pairNames(stemiPairs(values({ aVR: -1, II: 1 })))).toEqual(["aVR-II"]);
    expect(stemiPairs(values({ aVR: 1, II: 1 }))).toEqual([]);
  });

  it("reads V1 with 1 mm next to V2 with 2 mm", () => {
    expect(pairNames(stemiPairs(values({ V1: 1, V2: 2 })))).toEqual(["V1-V2"]);
    expect(stemiPairs(values({ V1: 1, V2: 1.9 }))).toEqual([]);
  });
});

describe("ST depression criterion", () => {
  it("needs a depression of 0.5 mm in two contiguous leads with ST80 not above ST at J", () => {
    const horizontal = {
      stJ: values({ V5: -0.5, V6: -0.5 }),
      st80: values({ V5: -0.5, V6: -0.7 }),
    };
    const upsloping = { stJ: values({ V5: -0.5, V6: -0.5 }), st80: values({ V5: -0.2, V6: -0.2 }) };
    const shallow = { stJ: values({ V5: -0.4, V6: -0.5 }), st80: values({ V5: -0.4, V6: -0.5 }) };

    expect(pairNames(stDepressionPairs(horizontal))).toEqual(["V5-V6"]);
    expect(stDepressionPairs(upsloping)).toEqual([]);
    expect(stDepressionPairs(shallow)).toEqual([]);
  });

  it("counts an elevation of aVR as a depression of -aVR", () => {
    const levels = { stJ: values({ I: -1, aVR: 1 }), st80: values({ I: -1, aVR: 1 }) };

    expect(pairNames(stDepressionPairs(levels))).toEqual(["I-aVR"]);
  });
});

describe("T inversion criterion", () => {
  function inputs(
    overrides: Partial<Record<EcgLead, Partial<TInversionInput>>>,
  ): Readonly<Record<EcgLead, TInversionInput>> {
    return leadRecord((lead) => {
      const { [lead]: change } = overrides;
      return { tPeakMm: 2, rMm: 8, sMm: -2, ...change };
    });
  }

  it("needs a T peak of at most -1 mm with a dominant R wave in two contiguous leads", () => {
    expect(
      pairNames(tInversionPairs(inputs({ V5: { tPeakMm: -1 }, V6: { tPeakMm: -2 } }))),
    ).toEqual(["V5-V6"]);
    expect(tInversionPairs(inputs({ V5: { tPeakMm: -0.9 }, V6: { tPeakMm: -2 } }))).toEqual([]);
    expect(tInversionPairs(inputs({ V1: { tPeakMm: -2 }, V3: { tPeakMm: -2 } }))).toEqual([]);
  });

  it("does not count a lead whose S wave is as large as its R wave", () => {
    expect(
      tInversionPairs(inputs({ V5: { tPeakMm: -2, rMm: 3, sMm: -3 }, V6: { tPeakMm: -2 } })),
    ).toEqual([]);
  });

  it("reads -aVR with R and S exchanged", () => {
    const found = tInversionPairs(
      inputs({
        aVR: { tPeakMm: 2, rMm: 1, sMm: -9 },
        II: { tPeakMm: -2 },
      }),
    );

    expect(pairNames(found)).toEqual(["aVR-II"]);
  });
});

describe("pathological Q wave", () => {
  const q = (durationMs: number, depthMv: number): QWave => ({
    durationMs,
    depthMv,
  });

  it("is 40 ms long and 25 % of R deep, or a QS complex", () => {
    expect(isPathologicalQ({ q: q(40, 0.2), isQs: false, rMv: 0.8 })).toBe(true);
    expect(isPathologicalQ({ q: q(39, 0.2), isQs: false, rMv: 0.8 })).toBe(false);
    expect(isPathologicalQ({ q: q(40, 0.19), isQs: false, rMv: 0.8 })).toBe(false);
    expect(isPathologicalQ({ q: q(10, 0.05), isQs: true, rMv: 0 })).toBe(true);
    expect(isPathologicalQ({ q: undefined, isQs: false, rMv: 0.8 })).toBe(false);
  });
});
