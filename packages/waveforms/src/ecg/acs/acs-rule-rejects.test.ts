import { describe, expect, it } from "vitest";

import type { EcgPathologyPresetId, EcgPathologyStage } from "@openresus/protocol";

import { REFERENCE_QT_MS, leadValue } from "../measure/beat-fixtures.test-support.js";
import { T_WINDOW_START_MS } from "../measure/beat-measures.test-support.js";
import { MAIN_T_CENTRE_MS } from "../template-data-narrow.js";
import { ACS_MODEL_DATA } from "./acs-layer-data.js";
import { ANCHOR_RULES } from "./anchor-rules.test-support.js";
import { createLayerSource } from "./beat-layers.js";
import { buildLayerTable } from "./layer-build.js";
import { pathologyOf } from "./layer-fixtures.test-support.js";
import { ACS_LAYER_TABLE } from "./layer-table.js";
import { pulse } from "./model-data.js";
import { contextOf } from "./preset-context.test-support.js";
import { QRS_MS } from "./preset-readings.test-support.js";
import { PRESET_TARGETS, tToleranceMm } from "./preset-targets.js";
import { stageRules } from "./stage-rules.test-support.js";
import { riseAboveStOutcome, targetLeadOutcome } from "./t-target-rules.test-support.js";
import {
  limbTurnsOutcome,
  oneLobeOutcome,
  terminalDipOutcome,
} from "./terminal-t-rules.test-support.js";

import type { ModelData, PresetModel } from "./layer-build.js";
import type { LayerTable } from "./layer-data.js";
import type { TPulseSpec } from "./model-data.js";
import type { Rule } from "./rule.test-support.js";

/**
 * Failing cases of the layer rules: each rule rejects the wrong
 * layer it was written for, so a passing production case is not a rule that accepts anything.
 * The wrong layers are production model data with one preset changed
 * to a wrong shape.
 */

function tableWith(overrides: Partial<ModelData>): LayerTable {
  return buildLayerTable(PRESET_TARGETS, { ...ACS_MODEL_DATA, ...overrides });
}

function ruleNamed(rules: readonly Rule[], text: string): Rule {
  const found = rules.find((rule) => rule.name.includes(text));
  if (found === undefined) {
    throw new Error(`no rule contains '${text}'`);
  }
  return found;
}

/** The model data of a preset in a stage with its T pulses replaced. */
function withStageT(
  id: EcgPathologyPresetId,
  stage: EcgPathologyStage,
  t: readonly TPulseSpec[] | undefined,
): PresetModel {
  const { [id]: model } = ACS_MODEL_DATA;
  const { [stage]: current } = model.stages ?? {};
  return {
    stages: {
      ...model.stages,
      [stage]: { ...current, ...(t === undefined ? {} : { t }) },
    },
  };
}

describe("the stage old reads the whole T window", () => {
  it("stemiProximalLad old rejects a T that rises and then inverts below -1 mm, whose larger extreme is positive", () => {
    const wrong = tableWith({
      stemiProximalLad: withStageT("stemiProximalLad", "old", [
        pulse(40, 1.3, [-0.4, 0.8, -1.4, -3.4, -4.8, -3.3, -2, -0.1]),
      ]),
    });

    const verdict = ruleNamed(stageRules("stemiProximalLad", "old"), "T wave").check(
      contextOf("stemiProximalLad", { stage: "old" }, wrong),
    );

    expect(verdict.ok, verdict.detail).toBe(false);
    expect(verdict.detail).toContain("below -1 mm or above the normal T");
  });

  it("stemiProximalLad old accepts the production data", () => {
    const verdict = ruleNamed(stageRules("stemiProximalLad", "old"), "T wave").check(
      contextOf("stemiProximalLad", { stage: "old" }),
    );

    expect(verdict.ok, verdict.detail).toBe(true);
  });
});

describe("a chest lead needs an inverted T wave, not only a low T peak", () => {
  /**
   * The T data of nsteLateral with only the peaks fitted: the T peaks of V4 to V6 meet the
   * targets, but the signal at J + 198 ms is above the baseline.
   */
  const peaksOnlyLateral = tableWith({
    nsteLateral: {
      natural: {
        t: [
          pulse(-44.9, 1.22, [-1.39, -2.38, 0, 0, 0, -2.05, -0.4, 0]),
          pulse(87.5, 0.5, [1.13, 2.52, 0, 0, 0, 0, 0, 0]),
        ],
      },
    },
  });

  it("nsteLateral data with only the peaks fitted meets the T peak part of the V4 target and is rejected only for the signal at the T peak time", () => {
    const context = contextOf("nsteLateral", {}, peaksOnlyLateral);
    const { tPeakMm, tAtTpMm } = leadValue(context.reading, "V4");

    const verdict = targetLeadOutcome(context, "V4");

    expect(Math.abs(tPeakMm - -1.5)).toBeLessThanOrEqual(tToleranceMm(PRESET_TARGETS, -1.5));
    expect(tAtTpMm).toBeGreaterThan(-0.75);
    expect(verdict.ok, verdict.detail).toBe(false);
  });

  it("nsteLateral data with only the peaks fitted meets the T peak bound of the anchor T inverted and is rejected for V4 V5 V6 at the T peak time", () => {
    const context = contextOf("nsteLateral", {}, peaksOnlyLateral);

    const verdict = ruleNamed(ANCHOR_RULES.nsteLateral, "inverted T wave").check(context);

    for (const lead of ["V4", "V5", "V6"] as const) {
      expect(leadValue(context.reading, lead).tPeakMm, lead).toBeLessThanOrEqual(-1);
    }
    expect(verdict.ok, verdict.detail).toBe(false);
    expect(verdict.detail).toContain("not inverted at the T peak time: V4 V5 V6");
  });

  it("nsteLateral without a T layer: V6 has a T peak of -1.11 mm, which meets the target, and +0.5 mm at the T peak time, which does not", () => {
    const context = contextOf("nsteLateral", {}, tableWith({ nsteLateral: { natural: {} } }));
    const { tPeakMm, tAtTpMm } = leadValue(context.reading, "V6");

    const verdict = targetLeadOutcome(context, "V6");

    expect(Math.abs(tPeakMm - -1.5)).toBeLessThanOrEqual(tToleranceMm(PRESET_TARGETS, -1.5));
    expect(tAtTpMm).toBeGreaterThan(0);
    expect(verdict.ok, verdict.detail).toBe(false);
  });

  it("nsteLateral accepts the production data: V4 to V6 are below the baseline at the T peak time", () => {
    const context = contextOf("nsteLateral");

    expect(targetLeadOutcome(context, "V4").ok).toBe(true);
    expect(ruleNamed(ANCHOR_RULES.nsteLateral, "inverted T wave").check(context).ok).toBe(true);
    for (const lead of ["V4", "V5", "V6"] as const) {
      expect(leadValue(context.reading, lead).tAtTpMm, lead).toBeLessThan(-0.5);
    }
  });
});

describe("the posterior stage acute needs a positive terminal T", () => {
  it("stemiPosterior acute with a pulse at the T peak time is accepted by a weaker rule but rejected for a negative part after the peak in V1 and V2", () => {
    const wrong = tableWith({
      stemiPosterior: withStageT("stemiPosterior", "acute", [
        pulse(0, 1, [0, 0, 1.6, 2.5, 1.5, 0, 0, 0]),
      ]),
    });
    const context = contextOf("stemiPosterior", { stage: "acute" }, wrong);

    const verdict = ruleNamed(stageRules("stemiPosterior", "acute"), "stage override").check(
      context,
    );

    for (const lead of ["V1", "V2", "V3"] as const) {
      const { tPeakMm, positiveFirst, tNegativeMm } = leadValue(context.reading, lead);
      expect(tPeakMm > 0 && (!positiveFirst || tNegativeMm > -0.1), `weaker rule ${lead}`).toBe(
        true,
      );
    }
    expect(leadValue(context.reading, "V1").tTerminalMinMm).toBeLessThan(-0.1);
    expect(leadValue(context.reading, "V2").tTerminalMinMm).toBeLessThan(-0.1);
    expect(leadValue(context.reading, "V3").tTerminalMinMm).toBeGreaterThanOrEqual(-0.1);
    expect(verdict.ok, verdict.detail).toBe(false);
  });

  it("stemiPosterior acute accepts the production data: no negative part between the peak and the T end", () => {
    const context = contextOf("stemiPosterior", { stage: "acute" });

    const verdict = ruleNamed(stageRules("stemiPosterior", "acute"), "stage override").check(
      context,
    );

    expect(verdict.ok, verdict.detail).toBe(true);
    for (const lead of ["V1", "V2", "V3"] as const) {
      expect(leadValue(context.reading, lead).tTerminalMinMm, lead).toBeGreaterThanOrEqual(-0.1);
    }
  });
});

describe("every T pulse peaks inside the T window", () => {
  /** The window of the measured beat: J + 80 ms to the QRS onset + 396 ms, with the QRS of the measured beat. */
  const FIRST_MS = T_WINDOW_START_MS - MAIN_T_CENTRE_MS;
  const LAST_MS = REFERENCE_QT_MS - QRS_MS - MAIN_T_CENTRE_MS;

  it("puts the peak of every T pulse of every preset and stage between J + 80 ms and the T end (offsets -118 to +108 ms)", () => {
    expect(FIRST_MS).toBe(-118);
    expect(LAST_MS).toBe(108);
    let checked = 0;
    for (const [id, data] of Object.entries(ACS_LAYER_TABLE)) {
      const sets = [data.natural, ...Object.values(data.stages ?? {})];
      for (const set of sets) {
        for (const layer of set?.t?.pulses ?? []) {
          checked += 1;
          expect(layer.offsetMs, id).toBeGreaterThanOrEqual(FIRST_MS);
          expect(layer.offsetMs, id).toBeLessThanOrEqual(LAST_MS);
        }
      }
    }
    // 44 pulses of the model data; the three compensating acute pulses are split in two by the normal J offset.
    expect(checked).toBe(47);
  });
});

describe("failing cases of the T wave readings and rules", () => {
  /**
   * The nsteLateral pulse made uncoupled: it keeps the targets at the default ST value but does
   * not follow the ST value.
   */
  const uncoupledLateral = tableWith({
    nsteLateral: { natural: { t: [pulse(0, 1, [-2.15, -0.45, 0, 0, 0, -4.25, -3.4, -2])] } },
  });

  /** Wrong nsteLateral pulses: a main pulse and a late positive pulse, fitted for the T peak. */
  const wrongLateral = tableWith({
    nsteLateral: {
      natural: {
        t: [
          pulse(-11.4, 1.24, [-2, -3.62, 0, 0, 0, -3.85, -2.7, -1.55]),
          pulse(84.5, 0.5, [1.25, 2.78, 0, 0, 0, 0, 0, 0]),
        ],
      },
    },
  });

  it("rejects a two-phase limb T: the uncoupled pulse of nsteLateral turns twice in aVR at 2 mm, the coupled one does not", () => {
    const wrong = limbTurnsOutcome(contextOf("nsteLateral", { stMm: 2 }, uncoupledLateral));
    const right = limbTurnsOutcome(contextOf("nsteLateral", { stMm: 2 }));

    expect(wrong.ok, wrong.detail).toBe(false);
    expect(wrong.detail).toContain("two-phase limb T: aVR");
    expect(right.ok, right.detail).toBe(true);
  });

  it("rejects a limb target missed at J + 198 ms although its T peak is in the tolerance (wrong nsteLateral pulses: II peak 2.67 mm, +1.5 mm at J + 198)", () => {
    const context = contextOf("nsteLateral", {}, wrongLateral);
    const { tPeakMm, tAtTpMm } = leadValue(context.reading, "II");

    const verdict = targetLeadOutcome(context, "II");

    expect(Math.abs(tPeakMm - 1.5)).toBeLessThanOrEqual(tToleranceMm(PRESET_TARGETS, 1.5));
    expect(tAtTpMm).toBeLessThan(-1);
    expect(verdict.ok, verdict.detail).toBe(false);
    expect(verdict.detail).toContain("T at J + 198 ms");
  });

  it("rejects a terminal dip of more than -0.1 mm: LCx acute without the compensating pulse dips by -1.29 mm in V1 and -0.17 mm in V3", () => {
    const wrong = tableWith({
      stemiInferolateralLcx: withStageT("stemiInferolateralLcx", "acute", []),
    });
    const context = contextOf("stemiInferolateralLcx", {}, wrong);

    const verdict = terminalDipOutcome(context);

    expect(leadValue(context.reading, "V1").tTailMinMm).toBeLessThan(-1);
    expect(leadValue(context.reading, "V3").tTailMinMm).toBeLessThan(-0.1);
    expect(leadValue(context.reading, "V3").tTailMinMm).toBeGreaterThan(-0.3);
    expect(verdict.ok, verdict.detail).toBe(false);
    expect(terminalDipOutcome(contextOf("stemiInferolateralLcx")).ok).toBe(true);
  });

  it("rejects the RCA acute data without the compensating pulse (V1 -0.87 mm, V2 -0.31 mm)", () => {
    const noPulse = tableWith({
      stemiInferiorRca: withStageT("stemiInferiorRca", "acute", []),
    });

    const verdict = terminalDipOutcome(contextOf("stemiInferiorRca", {}, noPulse));

    expect(verdict.ok, verdict.detail).toBe(false);
    expect(verdict.detail).toContain("V1");
  });

  it("shows a pulse that is not coupled as one that does not double at twice the ST value", () => {
    const at = (table: ReturnType<typeof tableWith>, stMm: number): number | undefined =>
      createLayerSource(pathologyOf("nsteLateral", stMm, null), table)?.(0)?.t?.at(0)?.vector.x;

    expect(at(uncoupledLateral, 2)).toBeCloseTo(at(uncoupledLateral, 1) ?? Number.NaN, 12);
    expect(
      (at(ACS_LAYER_TABLE, 2) ?? Number.NaN) / (at(ACS_LAYER_TABLE, 1) ?? Number.NaN),
    ).toBeCloseTo(2, 9);
  });

  it("rejects a second T lobe: a reperfused pulse of RCA that rises again by 0.34 mm in V1", () => {
    const wrong = tableWith({
      stemiInferiorRca: withStageT("stemiInferiorRca", "reperfused", [
        pulse(70, 1, [-0.3, -3.1, 0.9, 1.2, 1.2, 0.4, -0.2, -0.3]),
      ]),
    });
    const context = contextOf("stemiInferiorRca", { stage: "reperfused" }, wrong);

    const verdict = oneLobeOutcome(context, ["V1", "V2", "V3"]);

    expect(leadValue(context.reading, "V1").tReRiseMm).toBeGreaterThan(0.3);
    expect(verdict.ok, verdict.detail).toBe(false);
    expect(verdict.detail).toContain("failing: V1");
  });

  it("rejects a Wellens A shelf without a rise of 1 mm: T data that rises by 0.8 mm in V2", () => {
    const wrong = tableWith({
      wellensA: { natural: { t: [pulse(0, 1, [0, 0, 0, -4.9, -7, -5.7, 0, 0])] } },
    });
    const context = contextOf("wellensA", {}, wrong);

    const v2 = riseAboveStOutcome(context, "V2");
    const v3 = riseAboveStOutcome(context, "V3");

    expect(v2.ok && v3.ok, `${v2.detail}; ${v3.detail}`).toBe(false);
    expect(riseAboveStOutcome(contextOf("wellensA"), "V2").ok).toBe(true);
  });

  it("rejects a reperfused STEMI pair: with the stage factor 0.3 the proximal LAD has one", () => {
    const wrong = buildLayerTable(
      {
        ...PRESET_TARGETS,
        stages: {
          ...PRESET_TARGETS.stages,
          reperfused: { ...PRESET_TARGETS.stages.reperfused, stFactor: 0.3 },
        },
      },
      ACS_MODEL_DATA,
    );
    const rule = ruleNamed(stageRules("stemiProximalLad", "reperfused"), "STEMI criteria");

    const verdict = rule.check(contextOf("stemiProximalLad", { stage: "reperfused" }, wrong));

    expect(verdict.ok, verdict.detail).toBe(false);
    expect(rule.check(contextOf("stemiProximalLad", { stage: "reperfused" })).ok).toBe(true);
  });

  it("rejects a posterior hyperacute T at 0.9 x the normal T in V3 (no hyperacute pulse)", () => {
    const wrong = tableWith({
      stemiPosterior: withStageT("stemiPosterior", "hyperacute", []),
    });
    const context = contextOf("stemiPosterior", { stage: "hyperacute" }, wrong);
    const share =
      leadValue(context.reading, "V3").tPeakMm / leadValue(context.normal, "V3").tPeakMm;

    const verdict = ruleNamed(stageRules("stemiPosterior", "hyperacute"), "stage override").check(
      context,
    );

    expect(share).toBeGreaterThan(0.85);
    expect(share).toBeLessThan(0.95);
    expect(verdict.ok, verdict.detail).toBe(false);
  });
});
