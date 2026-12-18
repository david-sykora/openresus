import { describe, expect, it } from "vitest";

import { drawBeat } from "./beat-render.js";
import { templateById } from "./beat-templates.js";
import { CHEST_LEADS, ECG_LEADS } from "./ecg-lead.js";
import { LEAD_VECTORS, projectOnLead, vectorFromAngles } from "./heart-vector.js";
import {
  leadRecord,
  leadValue,
  measureBeat,
  sinusRhythm,
  templateBeat,
} from "./measure/beat-fixtures.test-support.js";
import {
  measureLead,
  pWavePeaksOf,
  qrsPeakToPeakMv,
  qrsSpanOf,
  transitionLead,
} from "./measure/beat-measures.test-support.js";
import {
  NORMAL_TARGETS,
  TARGET_MEASURES,
  measuredValue,
  targetWindow,
} from "./measure/normal-targets.test-support.js";
import { frontalPAxisDeg } from "./measure/p-axis.test-support.js";
import { qrsLobesOf, rPrimeOf } from "./measure/qrs-lobes.test-support.js";
import {
  MAX_QRS_LOBES,
  Q_V2_V3_MV,
  R_PRIME_III_MV,
  R_PRIME_MV,
  hasNoDeepSeptalQ,
  hasNoRPrime,
  hasSimpleQrs,
  isRsComplex,
  isSinusPAxis,
} from "./measure/simple-qrs-rules.test-support.js";
import { createVectorBuffer, projectBuffer } from "./vector-buffer.js";

import type { BeatTemplate, TemplatePulse } from "./beat-template.js";
import type { EcgLead } from "./ecg-lead.js";
import type { LeadMeasures } from "./measure/beat-measures.test-support.js";
import type { TargetWindow } from "./measure/normal-targets.test-support.js";

/** Largest difference of a lead II value from the reference template that still counts as unchanged. */
const LEAD_II_TOLERANCE_MV = 1e-9;

const beat = measureBeat(sinusRhythm({ morphology: "normal", qrsMs: 90 }));
const measures: Readonly<Record<EcgLead, LeadMeasures>> = leadRecord((lead) =>
  measureLead(leadValue(beat.leads, lead), beat.beat, beat.tEndMs),
);

describe("the normal beat against the targets of twelve-lead.md section 3", () => {
  it("takes the 25 % rule from the median and the 5th to 95th percentile as the outer bound", () => {
    // Without a lead the 25 % rule holds for every R; V5 and V6 have a wider range.
    const v5 = targetWindow(NORMAL_TARGETS.V5.R, "R");
    expect(v5.lowMv).toBeCloseTo(1.14, 12);
    expect(v5.highMv).toBeCloseTo(1.9, 12);
    expect(targetWindow(NORMAL_TARGETS.I.R, "R").highMv).toBeCloseTo(0.9625, 12);
    const avr = targetWindow(NORMAL_TARGETS.aVR.T, "T");
    expect(avr.lowMv).toBeCloseTo(-0.3, 12);
    expect(avr.highMv).toBeCloseTo(-0.18, 12);
    // A median below 0.1 mV is held to the percentiles only, and so is every ST value.
    expect(targetWindow(NORMAL_TARGETS.aVL.S, "S")).toEqual({ lowMv: -0.49, highMv: 0 });
    expect(targetWindow(NORMAL_TARGETS.V2["ST at J"], "ST at J")).toEqual({
      lowMv: 0.01,
      highMv: 0.2,
    });
    // The 25 % window may reach beyond the percentile; the percentile then wins.
    expect(targetWindow({ p5Mv: 0.2, medianMv: 0.5, p95Mv: 0.55 }, "R").highMv).toBe(0.55);
  });

  it.each(ECG_LEADS.map((lead) => [lead] as const))(
    "keeps R, S, T, ST at J and ST80 of lead %s inside their targets",
    (lead) => {
      const { [lead]: leadMeasures } = measures;
      const { [lead]: targets } = NORMAL_TARGETS;

      for (const measure of TARGET_MEASURES) {
        const { [measure]: target } = targets;
        const window = targetWindow(target, measure, lead);
        const value = measuredValue(leadMeasures, measure);

        expect(value, `${lead} ${measure}`).toBeGreaterThanOrEqual(window.lowMv);
        expect(value, `${lead} ${measure}`).toBeLessThanOrEqual(window.highMv);
      }
    },
  );

  it("keeps the physiological J level of V2 and the ST segment of lead II", () => {
    expect(measures.V2.stJMv).toBeGreaterThan(0.05);
    expect(measures.V2.stJMv).toBeLessThan(0.13);
    expect(measures.II.stJMv).toBeCloseTo(0, 1);
  });

  it("scales the targets with amplitudeMv", () => {
    const half = measureBeat({
      ...sinusRhythm({ morphology: "normal", qrsMs: 90 }),
      amplitudeMv: 0.5,
    });
    const halfV5 = measureLead(half.leads.V5, half.beat, half.tEndMs);

    expect(halfV5.rMv).toBeCloseTo(measures.V5.rMv / 2, 3);
  });
});

/** Whether a value lies inside a window, both ends included. */
function accepts(window: TargetWindow, valueMv: number): boolean {
  return valueMv >= window.lowMv && valueMv <= window.highMv;
}

describe("R windows of V5 and V6", () => {
  it("accepts R in V5 from 0.988 to 1.90 mV and refuses 0.987 and 1.901 mV", () => {
    const window = targetWindow(NORMAL_TARGETS.V5.R, "R", "V5");

    expect(accepts(window, 0.987)).toBe(false);
    expect(accepts(window, 0.988)).toBe(true);
    expect(accepts(window, 1.9)).toBe(true);
    expect(accepts(window, 1.901)).toBe(false);
  });

  it("accepts R in V6 from 0.7475 to 1.4375 mV and refuses 0.747 and 1.438 mV", () => {
    const window = targetWindow(NORMAL_TARGETS.V6.R, "R", "V6");

    expect(accepts(window, 0.747)).toBe(false);
    expect(accepts(window, 0.7475)).toBe(true);
    expect(accepts(window, 1.4375)).toBe(true);
    expect(accepts(window, 1.438)).toBe(false);
  });

  it("gives every other window 25 % of the median for R, S and T and the percentiles for the rest", () => {
    // V5 and V6 differ from the other chest leads only in R, not in S or T.
    expect(targetWindow(NORMAL_TARGETS.V5.T, "T", "V5")).toEqual(
      targetWindow(NORMAL_TARGETS.V5.T, "T"),
    );
    expect(targetWindow(NORMAL_TARGETS.V6.T, "T", "V6")).toEqual(
      targetWindow(NORMAL_TARGETS.V6.T, "T"),
    );
    expect(targetWindow(NORMAL_TARGETS.V5.S, "S", "V5")).toEqual(
      targetWindow(NORMAL_TARGETS.V5.S, "S"),
    );
    expect(targetWindow(NORMAL_TARGETS.V4.R, "R", "V4").lowMv).toBeCloseTo(1.1925, 12);
    expect(targetWindow(NORMAL_TARGETS.I.R, "R", "I").highMv).toBeCloseTo(0.9625, 12);
    expect(targetWindow(NORMAL_TARGETS.V5["ST at J"], "ST at J", "V5")).toEqual({
      lowMv: -0.04,
      highMv: 0.07,
    });
  });

  it("keeps the R of V5 and V6 of the normal beat inside the widened windows", () => {
    expect(accepts(targetWindow(NORMAL_TARGETS.V5.R, "R", "V5"), measures.V5.rMv)).toBe(true);
    expect(accepts(targetWindow(NORMAL_TARGETS.V6.R, "R", "V6"), measures.V6.rMv)).toBe(true);
  });
});

describe("shape rules of the normal beat", () => {
  const peaksOf = (lead: EcgLead): ReturnType<typeof pWavePeaksOf> =>
    pWavePeaksOf(leadValue(beat.leads, lead), beat.beat, beat.pWaveAtMs ?? Number.NaN);

  it("shows P positive in I, II and aVF and negative in aVR", () => {
    for (const lead of ["I", "II", "aVF"] as const) {
      expect(peaksOf(lead).positiveMv, lead).toBeGreaterThan(0.05);
      expect(peaksOf(lead).negativeMv, lead).toBeGreaterThan(-0.02);
    }
    expect(peaksOf("aVR").negativeMv).toBeLessThan(-0.05);
    expect(peaksOf("aVR").positiveMv).toBeLessThan(0.02);
  });

  it("shows a biphasic P in V1: a positive peak of 0.02 mV or more, then a negative one of -0.02 mV or less", () => {
    const peaks = peaksOf("V1");

    expect(peaks.positiveMv).toBeGreaterThanOrEqual(0.02);
    expect(peaks.negativeMv).toBeLessThanOrEqual(-0.02);
    expect(peaks.positiveAtMs).toBeLessThan(peaks.negativeAtMs);
  });

  it.each([["I"], ["aVL"], ["V5"], ["V6"]] as const)(
    "gives lead %s a septal q of at least 0.02 mV, shorter than 30 ms and shallower than 25 % of R",
    (lead) => {
      const { [lead]: leadMeasures } = measures;

      expect(leadMeasures.q).toBeDefined();
      expect(leadMeasures.q?.depthMv).toBeGreaterThanOrEqual(0.02);
      expect(leadMeasures.q?.durationMs).toBeLessThan(30);
      expect(leadMeasures.q?.depthMv).toBeLessThan(0.25 * leadMeasures.rMv);
    },
  );

  it("has no Q of 20 ms or more in V1 to V3 and none of 30 ms or more outside III, aVR and V1", () => {
    for (const lead of ["V1", "V2", "V3"] as const) {
      const { [lead]: leadMeasures } = measures;
      expect(leadMeasures.q?.durationMs ?? 0, lead).toBeLessThan(20);
    }
    for (const lead of ECG_LEADS) {
      if (lead !== "III" && lead !== "aVR" && lead !== "V1") {
        const { [lead]: leadMeasures } = measures;
        expect(leadMeasures.q?.durationMs ?? 0, lead).toBeLessThan(30);
      }
    }
  });

  it("reads no Q in III, aVR and V1, which start with an r or are QS-like, so S is the deepest point after the first R", () => {
    expect(measures.III.q).toBeUndefined();
    expect(measures.V1.q).toBeUndefined();
    expect(measures.aVR.q).toBeUndefined();
    expect(measures.III.sMv).toBeLessThan(-0.1);
    const longer = measureBeat(sinusRhythm({ morphology: "normal", qrsMs: 100 }));
    expect(measureLead(longer.leads.aVR, longer.beat, longer.tEndMs).q).toBeUndefined();
  });

  it("shows T positive in I, II and V2 to V6 and negative in aVR", () => {
    for (const lead of ["I", "II", "V2", "V3", "V4", "V5", "V6"] as const) {
      expect(leadValue(measures, lead).t.peakMv, lead).toBeGreaterThan(0.05);
    }
    expect(measures.aVR.t.peakMv).toBeLessThan(-0.05);
  });

  it("puts the transition (first chest lead with R at least as large as S) at V3 or V4", () => {
    const transition = transitionLead({
      V1: measures.V1,
      V2: measures.V2,
      V3: measures.V3,
      V4: measures.V4,
      V5: measures.V5,
      V6: measures.V6,
    });

    expect(["V3", "V4"]).toContain(transition);
    expect(CHEST_LEADS).toContain(transition);
  });

  it("shows rS in V1 and V2 and R growing from V1 to V3 to V5", () => {
    expect(measures.V1.rMv).toBeLessThan(0.2 * -measures.V1.sMv);
    expect(measures.V2.rMv).toBeLessThan(0.7 * -measures.V2.sMv);
    expect(measures.V1.rMv).toBeLessThan(measures.V3.rMv);
    expect(measures.V3.rMv).toBeLessThan(0.95 * measures.V5.rMv);
  });
});

/** The reference pulses of lead II of the narrow templates. */
function pulse(
  wave: TemplatePulse["wave"],
  anchor: TemplatePulse["anchor"],
  centre: number,
  rise: number,
  fall: number,
  length: number,
  frontalDeg: number,
  horizontalDeg: number,
): TemplatePulse {
  return {
    wave,
    anchor,
    centre,
    rise,
    fall,
    vector: vectorFromAngles(length, frontalDeg, horizontalDeg),
  };
}

const REFERENCE_SINUS_P = pulse("p", "pOnset", 50, 20, 20, 0.13, 60, 40);
const REFERENCE_RETROGRADE_P = pulse("p", "pOnset", 50, 20, 20, 0.1, -120, -150);
const REFERENCE_QRS: readonly TemplatePulse[] = [
  pulse("q", "qrsOnset", 0.12, 0.07, 0.07, 0.14, 200, 190),
  pulse("r", "qrsOnset", 0.27, 0.09, 0.09, 0.21, 60, 80),
  pulse("r", "qrsOnset", 0.42, 0.11, 0.13, 0.84, 60, -30),
  pulse("s", "qrsOnset", 0.7, 0.09, 0.12, 0.2, -150, -160),
];
const REFERENCE_T = pulse("t", "qrsEnd", 198, 56, 34, 0.3, 45, 0);
const REFERENCE_U: TemplatePulse = {
  ...pulse("u", "qrsEnd", 360, 40, 40, 0.03, 45, 0),
  maxRateBpm: 100,
};

const REFERENCE_TEMPLATES: ReadonlyMap<string, BeatTemplate> = new Map<string, BeatTemplate>([
  [
    "normal",
    { id: "normal", pulses: [REFERENCE_SINUS_P, ...REFERENCE_QRS, REFERENCE_T, REFERENCE_U] },
  ],
  [
    "junctional",
    {
      id: "junctional",
      pulses: [REFERENCE_RETROGRADE_P, ...REFERENCE_QRS, REFERENCE_T, REFERENCE_U],
    },
  ],
  [
    "flutter-conducted",
    {
      id: "flutter-conducted",
      pulses: [...REFERENCE_QRS, pulse("t", "qrsEnd", 198, 56, 34, 0.12, 45, 0)],
    },
  ],
]);

function pulseKey(pulseOf: TemplatePulse): string {
  return [pulseOf.wave, pulseOf.anchor, pulseOf.centre, pulseOf.rise, pulseOf.fall].join("|");
}

function leadII(template: BeatTemplate, qrsMs = 90): Float64Array {
  const count = 1600;
  const buffer = createVectorBuffer(count);
  drawBeat(
    buffer,
    { startMs: 0, stepMs: 1, count },
    {
      atMs: 600,
      pWaveAtMs: 600 - 160,
      qrsMs,
      template,
      intervalMs: 1000,
      scale: 1,
      part: "whole",
    },
  );
  return projectBuffer(buffer, "II");
}

describe("lead II of the narrow templates stays", () => {
  const ids = ["normal", "junctional", "flutter-conducted"] as const;

  it.each(ids.map((id) => [id] as const))(
    "gives every pulse of %s that differs from the reference a zero projection on lead II",
    (id) => {
      const reference = REFERENCE_TEMPLATES.get(id);
      const referencePulses = new Map(
        (reference?.pulses ?? []).map((entry) => [pulseKey(entry), entry]),
      );

      for (const entry of templateById(id).pulses) {
        const before = referencePulses.get(pulseKey(entry));
        // A flutter-conducted T is the normal T at 0.4 of its size: compare with the reference
        // pulse of that size.
        const delta = {
          x: entry.vector.x - (before?.vector.x ?? 0),
          y: entry.vector.y - (before?.vector.y ?? 0),
          z: entry.vector.z - (before?.vector.z ?? 0),
        };

        expect(Math.abs(projectOnLead(delta, "II")), `${id} ${pulseKey(entry)}`).toBeLessThan(
          LEAD_II_TOLERANCE_MV,
        );
      }
    },
  );

  it.each(ids.map((id) => [id] as const))(
    "draws lead II of %s exactly as the reference template did",
    (id) => {
      const reference = REFERENCE_TEMPLATES.get(id);
      expect(reference).toBeDefined();
      if (reference === undefined) {
        return;
      }
      const before = leadII(reference);
      const after = leadII(templateById(id));

      const worst = after.reduce(
        (largest, value, index) =>
          Math.max(largest, Math.abs(value - (before.at(index) ?? Number.NaN))),
        0,
      );

      expect(worst).toBeLessThan(LEAD_II_TOLERANCE_MV);
    },
  );

  it("keeps the lead II vector of the Einthoven idealisation", () => {
    expect(LEAD_VECTORS.II.x).toBe(0.5);
    expect(LEAD_VECTORS.II.y).toBeCloseTo(Math.sqrt(3) / 2, 15);
  });

  it("keeps the QRS of the normal beat at least 0.1 mV peak to peak in every lead", () => {
    for (const lead of ECG_LEADS) {
      expect(qrsPeakToPeakMv(leadValue(beat.leads, lead), beat.beat), lead).toBeGreaterThanOrEqual(
        0.1,
      );
    }
  });
});

/**
 * Reference ST at J of V1 to V4 in millivolts, measured on the fixture (`measureBeat`, 500 Hz):
 * the levels the deepened preset targets are computed on (NF-04).
 */
const J_LEVEL_REFERENCE_MV: Readonly<Record<"V1" | "V2" | "V3" | "V4", number>> = {
  V1: 0.05509865321218967,
  V2: 0.08572737341746688,
  V3: 0.08126600496470929,
  V4: 0.03984255464747548,
};

/** How far the J level of V1 to V4 may move: 0.1 mm (NF-04). */
const J_LEVEL_TOLERANCE_MV = 0.01;

const spans = leadRecord((lead) => qrsSpanOf(leadValue(beat.leads, lead), beat.beat));

describe("NF-02 a simple QRS in every lead of the normal beat", () => {
  it.each(ECG_LEADS.map((lead) => [lead] as const))(
    "NF-02 gives lead %s at most 3 QRS lobes of 0.05 mV or more",
    (lead) => {
      const { [lead]: span } = spans;

      expect(qrsLobesOf(span).length, lead).toBeLessThanOrEqual(MAX_QRS_LOBES);
      expect(hasSimpleQrs(span), lead).toBe(true);
    },
  );

  it("NF-02 draws lead III as rS: an r, then an S, and no r' of 0.04 mV or more", () => {
    const lobes = qrsLobesOf(spans.III);

    expect(lobes.map((lobe) => Math.sign(lobe.extremeMv))).toEqual([1, -1]);
    expect(rPrimeOf(spans.III)).toBeLessThan(R_PRIME_III_MV);
    expect(isRsComplex(spans.III)).toBe(true);
  });

  it.each([["aVL"], ["I"]] as const)("NF-02 gives lead %s no r' of 0.05 mV or more", (lead) => {
    const span = leadValue(spans, lead);

    expect(rPrimeOf(span), lead).toBeLessThan(R_PRIME_MV);
    expect(hasNoRPrime(span), lead).toBe(true);
  });

  it.each([["junctional"], ["flutter-conducted"]] as const)(
    "NF-02 gives the %s beat the same simple QRS as the normal beat",
    (id) => {
      const drawn = templateBeat(templateById(id), 90);

      for (const lead of ECG_LEADS) {
        const span = qrsSpanOf(leadValue(drawn.leads, lead), drawn.beat);
        expect(hasSimpleQrs(span), `${id} ${lead}`).toBe(true);
      }
      expect(isRsComplex(qrsSpanOf(drawn.leads.III, drawn.beat))).toBe(true);
    },
  );
});

describe("NF-03 no deep q in V2 and V3", () => {
  it.each([["V2"], ["V3"]] as const)("NF-03 gives lead %s no q of 0.03 mV or deeper", (lead) => {
    const { [lead]: leadMeasures } = measures;

    expect(leadMeasures.q?.depthMv ?? 0, lead).toBeLessThan(Q_V2_V3_MV);
    expect(hasNoDeepSeptalQ(leadValue(spans, lead)), lead).toBe(true);
  });
});

describe("NF-04 no r' in V1 to V3 and the J level of V1 to V4 at its reference", () => {
  it.each([["V1"], ["V2"], ["V3"]] as const)(
    "NF-04 gives lead %s no r' of 0.05 mV or more",
    (lead) => {
      expect(rPrimeOf(leadValue(spans, lead)), lead).toBeLessThan(R_PRIME_MV);
    },
  );

  it.each([["V1"], ["V2"], ["V3"], ["V4"]] as const)(
    "NF-04 keeps ST at J of lead %s within 0.01 mV of its reference",
    (lead) => {
      const { [lead]: before } = J_LEVEL_REFERENCE_MV;
      const { [lead]: leadMeasures } = measures;

      expect(Math.abs(leadMeasures.stJMv - before), lead).toBeLessThanOrEqual(J_LEVEL_TOLERANCE_MV);
    },
  );

  it("NF-04 keeps ST at J of V2 above 0.05 mV", () => {
    expect(measures.V2.stJMv).toBeGreaterThan(0.05);
  });
});

describe("NF-05 the sinus P wave", () => {
  const peaksOf = (lead: EcgLead): ReturnType<typeof pWavePeaksOf> =>
    pWavePeaksOf(leadValue(beat.leads, lead), beat.beat, beat.pWaveAtMs ?? Number.NaN);

  it("NF-05 makes the P wave in I at most 0.7 times the P wave in II", () => {
    expect(peaksOf("I").positiveMv).toBeLessThanOrEqual(0.7 * peaksOf("II").positiveMv);
  });

  it.each([["V3"], ["V4"], ["V5"], ["V6"]] as const)(
    "NF-05 keeps the positive P peak of %s below the one of lead II",
    (lead) => {
      expect(peaksOf(lead).positiveMv, lead).toBeLessThan(peaksOf("II").positiveMv);
    },
  );

  it("NF-05 keeps V1 biphasic: a positive peak of 0.02 mV or more, then a negative one of -0.02 mV or less", () => {
    const peaks = peaksOf("V1");

    expect(peaks.positiveMv).toBeGreaterThanOrEqual(0.02);
    expect(peaks.negativeMv).toBeLessThanOrEqual(-0.02);
    expect(peaks.positiveAtMs).toBeLessThan(peaks.negativeAtMs);
  });

  it("NF-05 points the frontal P axis between 45 and 65 degrees", () => {
    const axis = frontalPAxisDeg(beat.leads.I, beat.leads.II, beat.beat, beat.pWaveAtMs ?? 0);

    expect(isSinusPAxis(axis), String(axis)).toBe(true);
  });
});

describe("lead II of the narrow templates is the reference", () => {
  const ids = ["normal", "junctional", "flutter-conducted"] as const;
  /** The four pulses that carry lead II: their timing identifies them and does not move. */
  const REFERENCE_QRS_KEYS: readonly string[] = [
    "q|qrsOnset|0.12|0.07|0.07",
    "r|qrsOnset|0.27|0.09|0.09",
    "r|qrsOnset|0.42|0.11|0.13",
    "s|qrsOnset|0.7|0.09|0.12",
  ];

  it.each(ids.map((id) => [id] as const))(
    "keeps centre, rise and fall of the four reference QRS pulses of %s",
    (id) => {
      const keys = templateById(id).pulses.map(pulseKey);

      for (const key of REFERENCE_QRS_KEYS) {
        expect(keys, `${id} ${key}`).toContain(key);
      }
    },
  );

  it.each(ids.map((id) => [id] as const))(
    "draws lead II of %s within 1e-9 mV of the reference at every QRS duration of the catalogue",
    (id) => {
      const reference = REFERENCE_TEMPLATES.get(id);
      expect(reference).toBeDefined();
      if (reference === undefined) {
        return;
      }
      for (const qrsMs of [80, 90, 120]) {
        const before = leadII(reference, qrsMs);
        const after = leadII(templateById(id), qrsMs);
        const worst = after.reduce(
          (largest, value, index) =>
            Math.max(largest, Math.abs(value - (before.at(index) ?? Number.NaN))),
          0,
        );

        expect(worst, `${id} ${String(qrsMs)} ms`).toBeLessThan(LEAD_II_TOLERANCE_MV);
      }
    },
  );
});
