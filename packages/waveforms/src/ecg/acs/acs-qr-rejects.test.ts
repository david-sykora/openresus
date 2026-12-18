import { describe, expect, it } from "vitest";

import { STEMI_PRESETS } from "@openresus/protocol";
import type { EcgPathologyPresetId } from "@openresus/protocol";

import { leadValue } from "../measure/beat-fixtures.test-support.js";
import { ACS_MODEL_DATA } from "./acs-layer-data.js";
import { ACS_QR } from "./acs-qr-data.js";
import { buildLayerTable } from "./layer-build.js";
import { contextOf } from "./preset-context.test-support.js";
import { PRESET_TARGETS } from "./preset-targets.js";
import { contiguousPairs } from "./stage-q-rules.test-support.js";
import { stageRules } from "./stage-rules.test-support.js";

import type { EcgLead } from "../ecg-lead.js";
import type { LayerTable } from "./layer-data.js";
import type { QrSpec } from "./model-data.js";
import type { PresetContext } from "./preset-context.test-support.js";
import type { LeadReading } from "./preset-readings.test-support.js";
import type { Rule } from "./rule.test-support.js";

/**
 * Failing cases of the Q/R rules: each rule rejects the wrong Q/R data it was
 * written for, so a passing production case is not a rule that accepts anything. The wrong data is
 * the production model data with the Q/R data of one preset changed to a
 * wrong shape (its values are in the names), or one reading of a measured context changed.
 */

function tableWithQr(id: EcgPathologyPresetId, qr: QrSpec): LayerTable {
  const { [id]: model } = ACS_MODEL_DATA;
  const stages = {
    ...model.stages,
    evolved: { ...model.stages?.evolved, qr },
    old: { ...model.stages?.old, qr },
  };
  return buildLayerTable(PRESET_TARGETS, { ...ACS_MODEL_DATA, [id]: { stages } });
}

function ruleNamed(id: EcgPathologyPresetId, text: string): Rule {
  const found = stageRules(id, "evolved").find((rule) => rule.name.includes(text));
  if (found === undefined) {
    throw new Error(`no rule of ${id} contains '${text}'`);
  }
  return found;
}

/** The names of the rules of a preset in a stage that fail in a context. */
function failing(id: EcgPathologyPresetId, context: PresetContext): readonly string[] {
  return stageRules(id, "evolved")
    .filter((rule) => !rule.check(context).ok)
    .map((rule) => rule.name);
}

/** A context whose reading of one lead has some values replaced. */
function withReading(
  context: PresetContext,
  lead: EcgLead,
  patch: Partial<LeadReading>,
): PresetContext {
  return {
    ...context,
    reading: { ...context.reading, [lead]: { ...leadValue(context.reading, lead), ...patch } },
  };
}

describe("AM-01 the W-shaped QS", () => {
  /** A fifth of the early pulse of the proximal LAD preset: V2 dips below -0.5 mm, returns above it and falls to the S wave. */
  const wrong = tableWithQr("stemiProximalLad", {
    ...ACS_QR.stemiProximalLad,
    vectorMm: { x: -0.13, y: 0.15, z: -0.38 },
  });

  it("AM-01 rejects a QS in V2 that dips, returns above -0.5 mm and dips again", () => {
    const context = contextOf("stemiProximalLad", { stage: "evolved" }, wrong);
    const { isQs, qrsDipHighMm } = leadValue(context.reading, "V2");

    const verdict = ruleNamed("stemiProximalLad", "W-shaped").check(context);

    expect(isQs).toBe(true);
    expect(qrsDipHighMm).toBeGreaterThan(-0.5);
    expect(verdict.ok, verdict.detail).toBe(false);
    expect(verdict.detail).toContain("V2");
    expect(failing("stemiProximalLad", context)).toEqual(["no W-shaped QS in a territory lead"]);
  });

  it("AM-01 accepts the production data: in every QS of a territory lead the QRS minimum comes first after the -0.5 mm crossing", () => {
    for (const id of STEMI_PRESETS) {
      for (const stage of ["evolved", "old"] as const) {
        const context = contextOf(id, { stage });
        const rule = stageRules(id, stage).find((candidate) => candidate.name.includes("W-shaped"));

        expect(rule?.check(context).ok, `${id} ${stage}`).toBe(true);
      }
    }
  });

  it("AM-01 gives no W verdict for a lead that never reaches -0.5 mm", () => {
    const context = withReading(contextOf("stemiProximalLad", { stage: "evolved" }), "V2", {
      qrsDipHighMm: null,
    });

    expect(ruleNamed("stemiProximalLad", "W-shaped").check(context).ok).toBe(true);
  });
});

describe("contiguous Q waves", () => {
  /** Wrong Q/R data of stemiInferiorRcaRv: QS in III and V1, which are not contiguous. */
  const wrong = tableWithQr("stemiInferiorRcaRv", {
    vectorMm: { x: 1.4, y: -2.5, z: -0.8 },
    lossFraction: 1,
    lossDirectionMm: { x: -0.45, y: 0.65, z: 0.6 },
  });

  it("rejects a QS pair that is not contiguous: III and V1", () => {
    const context = contextOf("stemiInferiorRcaRv", { stage: "evolved" }, wrong);

    const verdict = ruleNamed("stemiInferiorRcaRv", "Q and R of the stage").check(context);

    expect(leadValue(context.reading, "III").isQs).toBe(true);
    expect(leadValue(context.reading, "V1").isQs).toBe(true);
    expect(verdict.ok, verdict.detail).toBe(false);
    expect(verdict.detail).toContain("III V1");
    expect(verdict.detail).toContain("contiguous: none");
  });

  it("rejects the RCA with RV preset without a QS in aVF", () => {
    const context = contextOf("stemiInferiorRcaRv", { stage: "old" }, wrong);

    const verdict = ruleNamed("stemiInferiorRcaRv", "QS in III and aVF").check(context);

    expect(verdict.ok, verdict.detail).toBe(false);
    expect(verdict.detail).toContain("aVF");
  });

  it("accepts II + aVF, aVL + I and V1 + V2 and rejects I + II, III + V1 and V2 + V4", () => {
    expect(contiguousPairs(["II", "aVF", "III"])).toEqual(["II+aVF", "aVF+III"]);
    expect(contiguousPairs(["I", "aVL"])).toEqual(["aVL+I"]);
    expect(contiguousPairs(["V1", "V2"])).toEqual(["V1+V2"]);
    expect(contiguousPairs(["I", "II"])).toEqual([]);
    expect(contiguousPairs(["III", "V1"])).toEqual([]);
    expect(contiguousPairs(["V2", "V4"])).toEqual([]);
    expect(contiguousPairs(["aVR", "II"])).toEqual(["aVR+II"]);
    expect(contiguousPairs([])).toEqual([]);
  });

  it("rejects the RCA preset with a wrong loss direction: V1 r is 41 % of the normal r", () => {
    const wrongRca = tableWithQr("stemiInferiorRca", {
      vectorMm: { x: 0.1, y: -3, z: -0.4 },
      lossFraction: 1,
      lossDirectionMm: { x: -0.05, y: 0.99, z: 0.14 },
    });
    const context = contextOf("stemiInferiorRca", { stage: "evolved" }, wrongRca);

    const verdict = ruleNamed("stemiInferiorRca", "V1 r at least 80 %").check(context);

    expect(verdict.ok, verdict.detail).toBe(false);
    expect(verdict.detail).toContain("41");
  });
});

describe("AM-02 the R that the chest restore keeps", () => {
  it("AM-02 rejects a high lateral V5 R at 79 % of the normal R", () => {
    const { chestShare } = ACS_QR.stemiHighLateral;
    const wrong = tableWithQr("stemiHighLateral", {
      ...ACS_QR.stemiHighLateral,
      chestShare: { ...chestShare, V5: 0.8 },
    });
    const context = contextOf("stemiHighLateral", { stage: "evolved" }, wrong);
    const share = leadValue(context.reading, "V5").rMm / leadValue(context.normal, "V5").rMm;

    const verdict = ruleNamed("stemiHighLateral", "R in V3 V4 V5 V6").check(context);

    expect(share).toBeGreaterThan(0.79);
    expect(share).toBeLessThan(0.8);
    expect(verdict.ok, verdict.detail).toBe(false);
    expect(verdict.detail).toContain("V5");
    expect(failing("stemiHighLateral", context)).toEqual([
      "R in V3 V4 V5 V6 at least 80 % of the normal R",
    ]);
  });

  it("AM-02 rejects wrong anterolateral Q/R data: R in II is 65 % of the normal R", () => {
    const wrong = tableWithQr("stemiAnterolateral", {
      vectorMm: { x: -1.5, y: -0.6, z: -2.5 },
      lossFraction: 1,
      lossDirectionMm: { x: 0.49, y: 0.21, z: 0.84 },
    });
    const context = contextOf("stemiAnterolateral", { stage: "old" }, wrong);

    const verdict = ruleNamed("stemiAnterolateral", "R in II").check(context);

    expect(verdict.ok, verdict.detail).toBe(false);
    expect(verdict.detail).toContain("II 64");
  });

  it("AM-02 rejects a q of 20 ms in lead II even when R is spared", () => {
    const context = withReading(contextOf("stemiAnterolateral", { stage: "evolved" }), "II", {
      qDurationMs: 20,
    });

    expect(ruleNamed("stemiAnterolateral", "R in II").check(context).ok).toBe(false);
  });
});

describe("AM-03 the R gain of the posterior and inferolateral LCx presets", () => {
  it("AM-03 rejects the inferolateral LCx preset without the gain pulse: V1 R is 100 % of the normal R", () => {
    const { vectorMm, lossFraction, lossDirectionMm } = ACS_QR.stemiInferolateralLcx;
    const withoutGain: QrSpec = {
      vectorMm,
      lossFraction,
      ...(lossDirectionMm === undefined ? {} : { lossDirectionMm }),
    };
    const context = contextOf(
      "stemiInferolateralLcx",
      { stage: "evolved" },
      tableWithQr("stemiInferolateralLcx", withoutGain),
    );

    const verdict = ruleNamed("stemiInferolateralLcx", "V1 R at least 1.5 x").check(context);

    expect(verdict.ok, verdict.detail).toBe(false);
    expect(failing("stemiInferolateralLcx", context)).toEqual(["V1 R at least 1.5 x the normal R"]);
  });

  it("AM-03 rejects a posterior V1 with three lobes", () => {
    const context = withReading(contextOf("stemiPosterior", { stage: "evolved" }), "V1", {
      qrsLobes: 3,
    });

    const verdict = ruleNamed("stemiPosterior", "stage override").check(context);

    expect(verdict.ok, verdict.detail).toBe(false);
    expect(verdict.detail).toContain("V1 QRS lobes 3");
  });

  it("AM-03 rejects a limb R at 89 % of the normal R and accepts one at 91 %", () => {
    const base = contextOf("stemiPosterior", { stage: "old" });
    const { rMm: normalMm } = leadValue(base.normal, "aVR");

    const low = ruleNamed("stemiPosterior", "stage override").check(
      withReading(base, "aVR", { rMm: 0.89 * normalMm }),
    );
    const near = ruleNamed("stemiPosterior", "stage override").check(
      withReading(base, "aVR", { rMm: 0.91 * normalMm }),
    );

    expect(low.ok, low.detail).toBe(false);
    expect(low.detail).toContain("aVR");
    expect(near.ok, near.detail).toBe(true);
  });

  it("AM-03 rejects wrong posterior Q/R data in both stages: three lobes and limb leads off by 17 to 23 %", () => {
    const wrong = tableWithQr("stemiPosterior", {
      vectorMm: { x: -0.2, y: -0.1, z: 0.4 },
      lossFraction: 0.9,
      lossDirectionMm: { x: 0.4, y: 0.26, z: -0.88 },
    });

    for (const stage of ["evolved", "old"] as const) {
      const context = contextOf("stemiPosterior", { stage }, wrong);
      const rule = stageRules("stemiPosterior", stage).find((candidate) =>
        candidate.name.includes("stage override"),
      );

      const verdict = rule?.check(context);

      expect(verdict?.ok, `${stage} ${verdict?.detail ?? ""}`).toBe(false);
      expect(verdict?.detail).toContain("V1 QRS lobes 3");
      expect(verdict?.detail).toContain("limb leads with R more than 10 % off: I II aVR aVL aVF");
    }
  });
});
