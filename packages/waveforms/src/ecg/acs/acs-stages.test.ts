import { describe, expect, it } from "vitest";

import { ECG_PATHOLOGY_PRESETS, EcgPathologyStageSchema, STEMI_PRESETS } from "@openresus/protocol";
import type { EcgPathologyPresetId, EcgPathologyStage } from "@openresus/protocol";

import { ECG_LEADS } from "../ecg-lead.js";
import { leadValue } from "../measure/beat-fixtures.test-support.js";
import { stemiPairs } from "../measure/criteria.test-support.js";
import { ACS_MODEL_DATA } from "./acs-layer-data.js";
import { contextOf } from "./preset-context.test-support.js";
import { valuesOf } from "./preset-readings.test-support.js";
import { PRESET_TARGETS } from "./preset-targets.js";
import { contiguousPairs } from "./stage-q-rules.test-support.js";
import { stageRules } from "./stage-rules.test-support.js";
import { stageTRule } from "./stage-t-rules.test-support.js";
import { oneLobeOutcome } from "./terminal-t-rules.test-support.js";

import type { EcgLead } from "../ecg-lead.js";
import type { PresetContext } from "./preset-context.test-support.js";
import type { LeadReading } from "./preset-readings.test-support.js";

/**
 * Every rule of twelve-lead.md section 6 holds for every STEMI preset in every stage at
 * the default ST value: the ST factor and shape, the T wave, and Q and R, with the territory
 * leads of the preset data; the posterior preset has its `stageOverrides` instead of the general
 * T and Q rules.
 */

const STAGES = EcgPathologyStageSchema.options;

describe("stages", () => {
  it("covers the eight STEMI presets in the five stages of the preset data", () => {
    expect(STEMI_PRESETS).toHaveLength(8);
    expect(Object.keys(PRESET_TARGETS.stages)).toEqual([...STAGES]);
    expect(PRESET_TARGETS.presets.stemiPosterior.group).toBe("stemi");
  });

  it.each(STEMI_PRESETS)("%s has the territory leads of the preset data", (id) => {
    const { [id]: target } = PRESET_TARGETS.presets;

    expect(target.group === "stemi" ? target.territoryLeads.length : 0).toBeGreaterThanOrEqual(3);
  });

  for (const id of STEMI_PRESETS) {
    for (const stage of STAGES) {
      for (const rule of stageRules(id, stage)) {
        it(`${id} ${stage}: ${rule.name}`, () => {
          const verdict = rule.check(contextOf(id, { stage }));

          expect(verdict.ok, verdict.detail).toBe(true);
        });
      }
    }
  }
});

/**
 * The T wave of the stages other than acute does not depend on the ST value: it keeps its height
 * at the T peak, so the T rule of the stage also holds at the ends of the ST range. The stage old
 * is left out (at high values its residual ST in a territory lead is above the normal T), and so is
 * the posterior preset in the stage hyperacute (its rule has an ST criterion that a low ST value
 * cannot meet).
 */
describe("the T wave of a stage over the whole ST range", () => {
  const cases = STEMI_PRESETS.flatMap((id) =>
    (["hyperacute", "evolved", "reperfused"] as const)
      .filter((stage) => !(id === "stemiPosterior" && stage === "hyperacute"))
      .flatMap((stage) => {
        const { [id]: info } = ECG_PATHOLOGY_PRESETS;
        return [info.st.minMm, info.st.maxMm].map((stMm) => [id, stage, stMm] as const);
      }),
  );

  it.each(cases)("%s %s: the T wave rule of the stage holds at %s mm", (id, stage, stMm) => {
    const verdict = stageTRule(contextOf(id, { stage, stMm }));

    expect(verdict.ok, verdict.detail).toBe(true);
  });

  it.each(STEMI_PRESETS)(
    "%s evolved: the T peak at J + 198 ms of every lead is the one of the default ST value at the maximum",
    (id) => {
      const { [id]: info } = ECG_PATHOLOGY_PRESETS;
      const atDefault = contextOf(id, { stage: "evolved" });
      const atMaximum = contextOf(id, { stage: "evolved", stMm: info.st.maxMm });

      for (const lead of ECG_LEADS) {
        expect(leadValue(atMaximum.reading, lead).tAtTpMm, `${id} ${lead}`).toBeCloseTo(
          leadValue(atDefault.reading, lead).tAtTpMm,
          1,
        );
      }
    },
  );
});

/** The reading of a lead of a preset in a stage and of the normal template. */
interface StageReadings {
  readonly now: LeadReading;
  readonly normal: LeadReading;
  readonly context: PresetContext;
}

/** The reading of a lead of a preset in a stage at the default ST value, with the reading of the normal template. */
function readingsOf(
  id: EcgPathologyPresetId,
  stage: EcgPathologyStage,
  lead: EcgLead,
): StageReadings {
  const context = contextOf(id, { stage });
  return {
    now: leadValue(context.reading, lead),
    normal: leadValue(context.normal, lead),
    context,
  };
}

describe("anterior T data", () => {
  it("stemiProximalLad evolved: the T peak of aVL is at most -1.0 mm (reciprocal to the anterior inversion)", () => {
    const { now } = readingsOf("stemiProximalLad", "evolved", "aVL");

    expect(now.tPeakMm).toBeLessThanOrEqual(-1);
  });

  it("stemiAnterolateral hyperacute: II at most 1.4 x, aVF at most 1.2 x the normal T, III not above 0", () => {
    const ii = readingsOf("stemiAnterolateral", "hyperacute", "II");
    const avf = readingsOf("stemiAnterolateral", "hyperacute", "aVF");
    const iii = readingsOf("stemiAnterolateral", "hyperacute", "III");

    expect(ii.now.tPeakMm).toBeLessThanOrEqual(1.4 * ii.normal.tPeakMm);
    expect(avf.now.tPeakMm).toBeLessThanOrEqual(1.2 * avf.normal.tPeakMm);
    expect(iii.now.tPeakMm).toBeLessThanOrEqual(0);
  });

  it("stemiAnterolateral evolved: the T peak of I and aVL is at most -1.0 mm", () => {
    expect(readingsOf("stemiAnterolateral", "evolved", "I").now.tPeakMm).toBeLessThanOrEqual(-1);
    expect(readingsOf("stemiAnterolateral", "evolved", "aVL").now.tPeakMm).toBeLessThanOrEqual(-1);
  });

  it("stemiAnterolateral reperfused: the terminal T of II and aVF is not below -0.5 mm and the terminal part of aVL is at most -1.0 mm", () => {
    expect(
      readingsOf("stemiAnterolateral", "reperfused", "II").now.tNegativeMm,
    ).toBeGreaterThanOrEqual(-0.5);
    expect(
      readingsOf("stemiAnterolateral", "reperfused", "aVF").now.tNegativeMm,
    ).toBeGreaterThanOrEqual(-0.5);
    expect(
      readingsOf("stemiAnterolateral", "reperfused", "aVL").now.tNegativeMm,
    ).toBeLessThanOrEqual(-1);
  });

  it("stemiHighLateral hyperacute: the T peak of V2 is between 1.6 x and 1.8 x the normal V2 T; V2 stays a territory lead", () => {
    const { now, normal } = readingsOf("stemiHighLateral", "hyperacute", "V2");
    const target = PRESET_TARGETS.presets.stemiHighLateral;

    expect(now.tPeakMm).toBeGreaterThanOrEqual(1.6 * normal.tPeakMm);
    expect(now.tPeakMm).toBeLessThanOrEqual(1.8 * normal.tPeakMm);
    expect(target.group === "stemi" ? target.territoryLeads : []).toContain("V2");
  });
});

describe("inferior and posterior T data", () => {
  it.each(["stemiInferiorRca", "stemiInferiorRcaRv"] as const)(
    "%s hyperacute: the T peak of aVL is at most -1.0 mm and the T peak of I is not above the normal I",
    (id) => {
      const avl = readingsOf(id, "hyperacute", "aVL");
      const lead1 = readingsOf(id, "hyperacute", "I");

      expect(avl.now.tPeakMm).toBeLessThanOrEqual(-1);
      expect(lead1.now.tPeakMm).toBeLessThanOrEqual(lead1.normal.tPeakMm);
    },
  );

  it.each(["stemiInferiorRca", "stemiInferolateralLcx"] as const)(
    "%s reperfused: V1 to V3 have one positive T lobe (no rise of more than 0.1 mm after the first maximum)",
    (id) => {
      const verdict = oneLobeOutcome(contextOf(id, { stage: "reperfused" }), ["V1", "V2", "V3"]);

      expect(verdict.ok, verdict.detail).toBe(true);
    },
  );

  it.each(["stemiInferiorRca", "stemiInferolateralLcx"] as const)(
    "%s reperfused: the negative inferior and lateral part stays at +70 ms, the early positive part at +20 to +30 ms",
    (id) => {
      const { [id]: model } = ACS_MODEL_DATA;
      const pulses = model.stages?.reperfused?.t ?? [];
      const late = pulses.filter((pulse) => pulse.offsetMs === 70);
      const early = pulses.filter((pulse) => pulse.offsetMs >= 20 && pulse.offsetMs <= 30);

      expect(late).toHaveLength(1);
      expect(early.length).toBeLessThanOrEqual(1);
      expect(late.length + early.length).toBe(pulses.length);
      for (const pulse of late) {
        expect([pulse.peaksMm.V1, pulse.peaksMm.V2, pulse.peaksMm.V3]).toEqual([0, 0, 0]);
      }
    },
  );

  it("stemiPosterior reperfused: T upright in V1 to V3 with one hump and V1 and V2 at least 1.3 x the normal T", () => {
    const verdict = oneLobeOutcome(contextOf("stemiPosterior", { stage: "reperfused" }), [
      "V1",
      "V2",
      "V3",
    ]);

    expect(verdict.ok, verdict.detail).toBe(true);
    for (const lead of ["V1", "V2"] as const) {
      const { now, normal } = readingsOf("stemiPosterior", "reperfused", lead);

      expect(now.tPeakMm, lead).toBeGreaterThanOrEqual(1.3 * normal.tPeakMm);
    }
  });

  it("stemiPosterior evolved: the T peak of V2 is at least the normal V2 T", () => {
    const { now, normal } = readingsOf("stemiPosterior", "evolved", "V2");

    expect(now.tPeakMm).toBeGreaterThanOrEqual(normal.tPeakMm);
  });
});

describe("stage texts", () => {
  it.each(STEMI_PRESETS)(
    "%s reperfused at the default ST value has no lead pair that meets the STEMI criteria on the total signal",
    (id) => {
      const { reading } = contextOf(id, { stage: "reperfused" });

      expect(stemiPairs(valuesOf(reading, (lead) => lead.stJMm))).toEqual([]);
    },
  );

  it("stemiProximalLad reperfused draws about 0.99 / 1.60 / 1.69 / 0.92 mm in V1 to V4 with the factor 0.2", () => {
    const { reading } = contextOf("stemiProximalLad", { stage: "reperfused" });
    const stJ = (lead: EcgLead): number => leadValue(reading, lead).stJMm;

    expect(stJ("V1")).toBeGreaterThan(0.8);
    expect(stJ("V2")).toBeLessThan(1.9);
    expect(stJ("V3")).toBeLessThan(1.9);
    expect(stJ("V4")).toBeLessThan(1);
  });

  it("stemiPosterior hyperacute: T upright in V1 to V3, V2 and V3 at most 0.8 x the normal T, ST change at J in V2 at most -0.5 mm", () => {
    for (const lead of ["V1", "V2", "V3"] as const) {
      expect(readingsOf("stemiPosterior", "hyperacute", lead).now.tPeakMm, lead).toBeGreaterThan(0);
    }
    for (const lead of ["V2", "V3"] as const) {
      const { now, normal } = readingsOf("stemiPosterior", "hyperacute", lead);

      expect(now.tPeakMm, lead).toBeLessThanOrEqual(0.8 * normal.tPeakMm);
    }
    expect(
      leadValue(contextOf("stemiPosterior", { stage: "hyperacute" }).change, "V2"),
    ).toBeLessThanOrEqual(-0.5);
  });

  it("gives the reperfused stage the ST rule and no other stage", () => {
    expect(stageRules("stemiProximalLad", "reperfused").map((rule) => rule.name)).toContain(
      "no lead pair meets the STEMI criteria (total ST)",
    );
    for (const stage of STAGES.filter((candidate) => candidate !== "reperfused")) {
      expect(
        stageRules("stemiProximalLad", stage).map((rule) => rule.name),
        stage,
      ).not.toContain("no lead pair meets the STEMI criteria (total ST)");
    }
  });
});

const Q_STAGES = ["evolved", "old"] as const;

/** The R of a lead as a share of the normal template's R, in percent. */
function rPercent(id: EcgPathologyPresetId, stage: EcgPathologyStage, lead: EcgLead): number {
  const { now, normal } = readingsOf(id, stage, lead);
  return (100 * now.rMm) / normal.rMm;
}

/**
 * The pairs of contiguous territory leads with a pathological Q or QS that each preset has in the
 * stages evolved and old.
 */
const Q_PAIRS: Readonly<Partial<Record<EcgPathologyPresetId, readonly string[]>>> = {
  stemiProximalLad: ["V1+V2"],
  stemiAnteroseptal: ["V1+V2"],
  stemiAnterolateral: ["V2+V3"],
  stemiHighLateral: ["aVL+I"],
  stemiInferiorRca: ["aVF+III"],
  stemiInferiorRcaRv: ["aVF+III"],
  stemiInferolateralLcx: ["aVF+III"],
};

describe("AM-01 the Q waves of the stages evolved and old", () => {
  it.each(STEMI_PRESETS.filter((id) => id !== "stemiPosterior"))(
    "%s: pathological Q or QS in two contiguous territory leads in evolved and old",
    (id) => {
      const { [id]: target } = PRESET_TARGETS.presets;
      const territory = target.group === "stemi" ? target.territoryLeads : [];

      for (const stage of Q_STAGES) {
        const context = contextOf(id, { stage });
        const leads = territory.filter((lead) => leadValue(context.reading, lead).pathologicalQ);

        const { [id]: expected } = Q_PAIRS;
        expect(contiguousPairs(leads), `${id} ${stage}`).toEqual(expected);
      }
    },
  );

  it.each(STEMI_PRESETS)(
    "AM-01 %s: a QS of a territory lead stays at or below -0.5 mm from the first -0.5 mm crossing until the QRS minimum (the minimum comes first)",
    (id) => {
      const { [id]: target } = PRESET_TARGETS.presets;
      const territory = target.group === "stemi" ? target.territoryLeads : [];

      for (const stage of Q_STAGES) {
        const context = contextOf(id, { stage });
        for (const lead of territory.filter(
          (candidate) => leadValue(context.reading, candidate).isQs,
        )) {
          expect(
            leadValue(context.reading, lead).qrsDipHighMm,
            `${id} ${stage} ${lead}`,
          ).toBeLessThanOrEqual(-0.5);
        }
      }
    },
  );

  it("AM-01 the territory QS leads of the presets: V1 V2 (anterior), V3 (anterolateral), I aVL, III aVF", () => {
    const qsLeads = (id: EcgPathologyPresetId): readonly EcgLead[] => {
      const { [id]: target } = PRESET_TARGETS.presets;
      const context = contextOf(id, { stage: "evolved" });
      return (target.group === "stemi" ? target.territoryLeads : []).filter(
        (lead) => leadValue(context.reading, lead).isQs,
      );
    };

    expect(qsLeads("stemiProximalLad")).toEqual(["V1", "V2"]);
    expect(qsLeads("stemiAnteroseptal")).toEqual(["V1", "V2"]);
    expect(qsLeads("stemiAnterolateral")).toEqual(["V2", "V3"]);
    expect(qsLeads("stemiHighLateral")).toEqual(["I", "aVL"]);
    expect(qsLeads("stemiInferiorRca")).toEqual(["III", "aVF"]);
    expect(qsLeads("stemiInferolateralLcx")).toEqual(["III", "aVF"]);
  });
});

describe("AM-02 the R of the lateral and anterolateral infarcts", () => {
  it.each(Q_STAGES)(
    "AM-02 stemiHighLateral %s: R in V3 V4 V5 and V6 is at least 80 %% of the normal R (the chest restore)",
    (stage) => {
      for (const lead of ["V3", "V4", "V5", "V6"] as const) {
        expect(rPercent("stemiHighLateral", stage, lead), lead).toBeGreaterThanOrEqual(80);
      }
    },
  );

  it.each(Q_STAGES)(
    "AM-02 stemiHighLateral %s: I and aVL are QS complexes, the two contiguous Q leads of the preset",
    (stage) => {
      for (const lead of ["I", "aVL"] as const) {
        expect(readingsOf("stemiHighLateral", stage, lead).now.isQs, lead).toBe(true);
      }
    },
  );

  it.each(Q_STAGES)(
    "AM-02 stemiAnterolateral %s: R in II is at least 85 %% of the normal R and II has no q of 20 ms or more",
    (stage) => {
      const { now } = readingsOf("stemiAnterolateral", stage, "II");

      expect(rPercent("stemiAnterolateral", stage, "II")).toBeGreaterThanOrEqual(85);
      expect(now.qDurationMs).toBeLessThan(20);
    },
  );

  it.each(Q_STAGES)(
    "AM-02 stemiAnterolateral %s: QS in V1 V2 and V3 (the deeper loss of V3), so that the Q pair V2 + V3 holds",
    (stage) => {
      for (const lead of ["V1", "V2", "V3"] as const) {
        expect(readingsOf("stemiAnterolateral", stage, lead).now.isQs, lead).toBe(true);
      }
    },
  );
});

describe("AM-03 R gain: the posterior and inferolateral LCx infarcts", () => {
  it.each(Q_STAGES)(
    "AM-03 stemiPosterior %s: V1 has R/S of at least 1, an R of 40 ms or more and at most two lobes in the QRS",
    (stage) => {
      const { now } = readingsOf("stemiPosterior", stage, "V1");

      expect(now.rMm).toBeGreaterThanOrEqual(Math.abs(now.sMm));
      expect(now.rDurationMs).toBeGreaterThanOrEqual(40);
      expect(now.qrsLobes).toBeLessThanOrEqual(2);
    },
  );

  it.each(Q_STAGES)(
    "AM-03 stemiPosterior %s: the R of every limb lead is within 10 %% of the normal R (the pulse and the loss lie along z)",
    (stage) => {
      for (const lead of ["I", "II", "III", "aVR", "aVL", "aVF"] as const) {
        const { now, normal } = readingsOf("stemiPosterior", stage, lead);

        expect(Math.abs(now.rMm - normal.rMm), lead).toBeLessThanOrEqual(0.1 * normal.rMm);
      }
    },
  );

  it.each(Q_STAGES)(
    "AM-03 stemiInferolateralLcx %s: V1 R is at least 1.5 x the normal R",
    (stage) => {
      const { now, normal } = readingsOf("stemiInferolateralLcx", stage, "V1");

      expect(now.rMm).toBeGreaterThanOrEqual(1.5 * normal.rMm);
    },
  );
});

describe("the inferior presets", () => {
  it.each(Q_STAGES)("stemiInferiorRcaRv %s: QS in III and aVF", (stage) => {
    for (const lead of ["III", "aVF"] as const) {
      expect(readingsOf("stemiInferiorRcaRv", stage, lead).now.isQs, lead).toBe(true);
    }
  });

  it.each(["stemiInferiorRca", "stemiInferolateralLcx"] as const)(
    "%s: the r of V1 is at least 80 %% of the normal r in evolved and old (the loss direction has z at most 0)",
    (id) => {
      for (const stage of Q_STAGES) {
        expect(rPercent(id, stage, "V1"), stage).toBeGreaterThanOrEqual(80);
      }
    },
  );

  it.each(["stemiInferiorRca", "stemiInferiorRcaRv", "stemiInferolateralLcx"] as const)(
    "%s: the loss directions have z at most 0",
    (id) => {
      const { [id]: model } = ACS_MODEL_DATA;

      for (const stage of Q_STAGES) {
        const { [stage]: stageModel } = model.stages ?? {};
        expect(stageModel?.qr?.lossDirectionMm?.z, stage).toBeLessThanOrEqual(0);
      }
    },
  );
});
