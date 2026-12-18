import { describe, expect, it } from "vitest";

import { templateById } from "./beat-templates.js";
import { ECG_LEADS } from "./ecg-lead.js";
import {
  leadRecord,
  leadValue,
  measureBeat,
  sinusRhythm,
} from "./measure/beat-fixtures.test-support.js";
import {
  localExtrema,
  measureLead,
  pWavePeaksOf,
  qrsSpanOf,
  stLevelMv,
  visibleQrs,
} from "./measure/beat-measures.test-support.js";
import { qrsLobesOf } from "./measure/qrs-lobes.test-support.js";
import { createRhythmModel, templateIdFor } from "./rhythm-model.js";

import type { EcgLead } from "./ecg-lead.js";
import type { LeadMeasures, LocalExtreme, QrsSpan } from "./measure/beat-measures.test-support.js";

/** QRS duration of the left bundle-branch block of the catalogue in milliseconds. */
const LBBB_QRS_MS = 140;

/** QRS duration of the right bundle-branch block of the catalogue in milliseconds. */
const RBBB_QRS_MS = 130;

/** Step between the samples of the measured beats in milliseconds (500 Hz). */
const STEP_MS = 2;

interface Block {
  readonly measures: Readonly<Record<EcgLead, LeadMeasures>>;
  readonly spans: Readonly<Record<EcgLead, readonly number[]>>;
  /** The QRS of every lead with its times. */
  readonly qrs: Readonly<Record<EcgLead, QrsSpan>>;
  /** ST level in millivolts at a number of milliseconds after the J point. */
  readonly stAfterJ: (lead: EcgLead, offsetMs: number) => number;
}

function blockOf(morphology: string, qrsMs: number): Block {
  const measured = measureBeat(sinusRhythm({ morphology, qrsMs }));
  return {
    measures: leadRecord((lead) =>
      measureLead(leadValue(measured.leads, lead), measured.beat, measured.tEndMs),
    ),
    spans: leadRecord((lead) => qrsSpanOf(leadValue(measured.leads, lead), measured.beat).values),
    qrs: leadRecord((lead) => qrsSpanOf(leadValue(measured.leads, lead), measured.beat)),
    stAfterJ: (lead, offsetMs) =>
      stLevelMv(leadValue(measured.leads, lead), measured.beat, offsetMs),
  };
}

/** Time in milliseconds for which a deflection stays at or above half of its peak. */
function halfMaximumWidthMs(values: readonly number[]): number {
  const peak = Math.max(...values);
  return values.filter((value) => value >= peak / 2).length * STEP_MS;
}

/** The two highest maxima of a list with the lowest minimum between them: how deep the notch is. */
function notchDepthMv(values: readonly number[]): number {
  const peak = Math.max(...values);
  const extrema = localExtrema(values);
  const maxima = extrema.filter((entry) => entry.kind === "max" && entry.value > 0.4 * peak);
  let deepest = 0;
  for (const [index, first] of maxima.entries()) {
    for (const second of maxima.slice(index + 1)) {
      for (const valley of extrema) {
        if (valley.kind === "min" && valley.index > first.index && valley.index < second.index) {
          deepest = Math.max(deepest, Math.min(first.value, second.value) - valley.value);
        }
      }
    }
  }
  return deepest;
}

/** Index of the highest sample as a share of the list. */
function peakShare(values: readonly number[]): number {
  return values.indexOf(Math.max(...values)) / (values.length - 1);
}

describe("left bundle-branch block", () => {
  const block = blockOf("bundle-branch-block", LBBB_QRS_MS);
  const leftLeads = ["I", "aVL", "V5", "V6"] as const;
  const rightLeads = ["V1", "V2", "V3"] as const;

  it("keeps the ids and shows a visible QRS width within 10 % of qrsMs (140)", () => {
    const template = templateById("bundle-branch-block");
    const visible = visibleQrs(template, LBBB_QRS_MS);

    expect(template.id).toBe("bundle-branch-block");
    expect(visible.widthMs).toBeGreaterThanOrEqual(0.9 * LBBB_QRS_MS);
    expect(visible.widthMs).toBeLessThanOrEqual(1.1 * LBBB_QRS_MS);
  });

  it.each(leftLeads.map((lead) => [lead] as const))(
    "draws a broad R without q in lead %s, notched or slurred",
    (lead) => {
      const { [lead]: measures } = block.measures;
      const { [lead]: values } = block.spans;

      expect(measures.q).toBeUndefined();
      expect(measures.rMv).toBeGreaterThan(0.3);
      expect(halfMaximumWidthMs(values)).toBeGreaterThanOrEqual(50);
      // Slurred: the R peaks in the second half of the QRS; notched: a dip of 0.02 mV or more between two humps.
      expect(peakShare(values) >= 0.5 || notchDepthMv(values) >= 0.02).toBe(true);
    },
  );

  it("notches the R wave in I and V6", () => {
    expect(notchDepthMv(block.spans.I)).toBeGreaterThanOrEqual(0.04);
    expect(notchDepthMv(block.spans.V6)).toBeGreaterThanOrEqual(0.04);
  });

  it("gives V1 and V2 a QS or rS complex with r below 0.1 mV", () => {
    for (const lead of ["V1", "V2"] as const) {
      const { [lead]: measures } = block.measures;
      const { [lead]: values } = block.spans;

      expect(measures.rMv, lead).toBeLessThan(0.1);
      expect(Math.min(...values), lead).toBeLessThan(-0.5);
    }
  });

  it.each(leftLeads.map((lead) => [lead] as const))(
    "puts ST at J of lead %s against the R wave with 10 % to 15 % of its size and the T wave too",
    (lead) => {
      const { [lead]: measures } = block.measures;

      expect(measures.stJMv).toBeLessThan(0);
      expect(-measures.stJMv / measures.rMv).toBeGreaterThanOrEqual(0.1);
      expect(-measures.stJMv / measures.rMv).toBeLessThanOrEqual(0.15);
      expect(measures.t.peakMv).toBeLessThan(-0.1);
    },
  );

  it.each(rightLeads.map((lead) => [lead] as const))(
    "puts ST at J of lead %s against the S wave with 10 % to 15 % of its size and the T wave too",
    (lead) => {
      const { [lead]: measures } = block.measures;
      const { [lead]: values } = block.spans;
      const deflection = -Math.min(...values);

      expect(measures.stJMv).toBeGreaterThan(0);
      expect(measures.stJMv / deflection).toBeGreaterThanOrEqual(0.1);
      expect(measures.stJMv / deflection).toBeLessThanOrEqual(0.15);
      expect(measures.t.peakMv).toBeGreaterThan(0.1);
    },
  );

  it("keeps ST in the 10 % to 15 % band at J, J + 10 ms and J + 20 ms, and below 25 % up to J + 60 ms (no step after J)", () => {
    for (const lead of [...leftLeads, ...rightLeads]) {
      const { [lead]: values } = block.spans;
      const deflection = Math.max(Math.max(...values), -Math.min(...values));

      for (const offset of [0, 10, 20]) {
        const share = Math.abs(block.stAfterJ(lead, offset)) / deflection;
        expect(share, `${lead} J + ${String(offset)}`).toBeGreaterThanOrEqual(0.1);
        expect(share, `${lead} J + ${String(offset)}`).toBeLessThanOrEqual(0.15);
      }
      for (let offset = 0; offset <= 60; offset += 4) {
        expect(
          Math.abs(block.stAfterJ(lead, offset)) / deflection,
          `${lead} J + ${String(offset)}`,
        ).toBeLessThan(0.25);
      }
    }
  });

  it("keeps lead II at about 1 mV peak to peak with the T wave against the QRS", () => {
    const { II: values } = block.spans;

    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.9);
    expect(Math.max(...values) - Math.min(...values)).toBeLessThan(1.1);
    expect(block.measures.II.t.peakMv).toBeLessThan(-0.15);
  });
});

describe("NF-08 shape of the left bundle-branch block", () => {
  const block = blockOf("bundle-branch-block", LBBB_QRS_MS);

  it("NF-08 draws V4 as RS: R of at least 0.3 mV and S of at most -0.3 mV", () => {
    expect(block.measures.V4.rMv).toBeGreaterThanOrEqual(0.3);
    expect(block.measures.V4.sMv).toBeLessThanOrEqual(-0.3);
  });

  it("NF-08 gives every QRS lobe of lead III a width at half its extreme of at least 0.25 x qrsMs (35 ms)", () => {
    const lobes = qrsLobesOf(block.qrs.III);

    expect(lobes.length).toBeGreaterThan(0);
    for (const lobe of lobes) {
      expect(lobe.widthAtHalfMs, `lobe of ${String(lobe.extremeMv)} mV`).toBeGreaterThanOrEqual(
        0.25 * LBBB_QRS_MS,
      );
    }
  });

  it("NF-08 makes R in aVL at least 0.6 times R in I", () => {
    expect(block.measures.aVL.rMv).toBeGreaterThanOrEqual(0.6 * block.measures.I.rMv);
  });

  it("NF-08 keeps the QRS of every lead at least 0.1 mV peak to peak", () => {
    for (const lead of ECG_LEADS) {
      const { [lead]: values } = block.spans;
      expect(Math.max(...values) - Math.min(...values), lead).toBeGreaterThanOrEqual(0.1);
    }
  });
});

/** The r, s and R' of an rsR' complex: a maximum, a minimum after it and a higher maximum after that. */
function findRsr(values: readonly number[]): readonly LocalExtreme[] | undefined {
  const extrema = localExtrema(values);
  for (const [index, first] of extrema.entries()) {
    const low = extrema.at(index + 1);
    const last = extrema.at(index + 2);
    if (
      first.kind === "max" &&
      low?.kind === "min" &&
      last?.kind === "max" &&
      last.value > first.value
    ) {
      return [first, low, last];
    }
  }
  return undefined;
}

describe("right bundle-branch block", () => {
  const block = blockOf("right-bundle-branch-block", RBBB_QRS_MS);

  it("shows a visible QRS width of 120 to 140 ms", () => {
    const visible = visibleQrs(templateById("right-bundle-branch-block"), RBBB_QRS_MS);

    expect(visible.widthMs).toBeGreaterThanOrEqual(120);
    expect(visible.widthMs).toBeLessThanOrEqual(140);
  });

  it("draws rsR' in V1 with R' taller than r", () => {
    const pattern = findRsr(block.spans.V1);

    expect(pattern).toBeDefined();
    const [r, s, rPrime] = pattern ?? [];
    expect(r?.value).toBeGreaterThan(0.1);
    expect(s?.value).toBeLessThan(0);
    expect(rPrime?.value).toBeGreaterThan(1.3 * (r?.value ?? Infinity));
    expect(rPrime?.value).toBeGreaterThan(0.6);
  });

  it("reads no Q in V1 (it starts with the r of rsR') and the s of rsR' as S", () => {
    expect(block.measures.V1.q).toBeUndefined();
    expect(block.measures.V1.sMv).toBeLessThan(-0.3);
  });

  it("draws a wide S of at least 40 ms in I and V6 and keeps the septal q there", () => {
    for (const lead of ["I", "V6"] as const) {
      const { [lead]: measures } = block.measures;

      expect(measures.sDurationMs, lead).toBeGreaterThanOrEqual(40);
      expect(measures.sMv, lead).toBeLessThan(-0.15);
      expect(measures.q?.depthMv ?? 0, lead).toBeGreaterThanOrEqual(0.02);
      expect(measures.q?.durationMs ?? Infinity, lead).toBeLessThan(30);
      expect(measures.q?.depthMv ?? Infinity, lead).toBeLessThan(0.25 * measures.rMv);
    }
  });

  it("has no step of the ST segment after J: the level moves by less than 0.03 mV from J to J + 8 ms in every lead", () => {
    for (const lead of ECG_LEADS) {
      expect(Math.abs(block.stAfterJ(lead, 8) - block.stAfterJ(lead, 0)), lead).toBeLessThan(0.03);
    }
  });

  it("shows T negative in V1 and V2 and upright in I and V4 to V6", () => {
    expect(block.measures.V1.t.peakMv).toBeLessThan(-0.1);
    expect(block.measures.V2.t.peakMv).toBeLessThan(-0.1);
    for (const lead of ["I", "V4", "V5", "V6"] as const) {
      const { [lead]: measures } = block.measures;
      expect(measures.t.peakMv, lead).toBeGreaterThan(0.1);
    }
  });

  it("keeps the P wave of the normal beat and lead II at about 1 mV peak to peak", () => {
    const measured = measureBeat(
      sinusRhythm({ morphology: "right-bundle-branch-block", qrsMs: RBBB_QRS_MS }),
    );
    const p = pWavePeaksOf(measured.leads.II, measured.beat, measured.pWaveAtMs ?? Number.NaN);
    const { II: values } = block.spans;

    expect(p.positiveMv).toBeGreaterThan(0.1);
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.9);
    expect(Math.max(...values) - Math.min(...values)).toBeLessThan(1.1);
  });

  it("draws the new template for a sinus rhythm with the morphology right-bundle-branch-block", () => {
    const rhythm = sinusRhythm({ morphology: "right-bundle-branch-block", qrsMs: RBBB_QRS_MS });
    const { generator, rhythm: model } = createRhythmModel(rhythm);

    expect(templateIdFor("sinus", generator, model.rateBpm)).toBe("right-bundle-branch-block");
    expect(
      templateIdFor(
        "sinus",
        createRhythmModel(sinusRhythm({ morphology: "bundle-branch-block", qrsMs: 140 })).generator,
        60,
      ),
    ).toBe("bundle-branch-block");
    expect(
      templateIdFor(
        "sinus",
        createRhythmModel(sinusRhythm({ morphology: "normal", qrsMs: 90 })).generator,
        60,
      ),
    ).toBe("normal");
  });
});
