import type { EcgPathologyPresetId, EcgPathologyStage } from "@openresus/protocol";

import { ECG_LEADS } from "../ecg-lead.js";
import { noStemi } from "./anchor-builders.test-support.js";
import { ACS_LAYER_TABLE } from "./layer-table.js";
import { beatDifference } from "./layer-window.test-support.js";
import { READING_LEADS } from "./preset-readings.test-support.js";
import { PRESET_TARGETS, stToleranceMm } from "./preset-targets.js";
import { qrDataRules } from "./qr-rules.test-support.js";
import { leadOf, mm, namesOf, outcome, rule } from "./rule.test-support.js";
import { noWShapedQs, stageQRule } from "./stage-q-rules.test-support.js";
import { stageTRule } from "./stage-t-rules.test-support.js";

import type { EcgLead } from "../ecg-lead.js";
import type { LayerSet, LayerTable, PresetLayerData } from "./layer-data.js";
import type { PresetContext } from "./preset-context.test-support.js";
import type { StageTarget } from "./preset-targets.js";
import type { Rule } from "./rule.test-support.js";

/**
 * The rules of `docs/architecture/twelve-lead.md` section 6 for a STEMI preset in a stage:
 * the ST factor and shape, the T wave, and Q and R, with the territory leads of
 * the preset data; the posterior preset has the rules of its `stageOverrides` instead of the
 * general T and Q rules. The T rules are in `stage-t-rules.test-support.ts`, the Q and R rules in `stage-q-rules.test-support.ts`.
 */

/** Position of the middle of J..Tp and of J + 40 ms, in milliseconds after J (`Tp` is 198 ms after J at one second). */
const TP_MS = 198;
const STRAIGHT_PROBE_MS = 40;

/** The shares of the ST change at J that tell the shapes apart. */
const STRAIGHT_BAND = 0.05;
const CONVEX_MIN = 1.1;
const CONCAVE_MAX = 0.8;

/** Smallest ST change at J, in millimetres, of a lead whose segment shape is measured. */
const SHAPE_LEAD_MM = 0.05;

/**
 * The stage of a context.
 *
 * @param context - A measured STEMI preset.
 * @returns The stage.
 * @throws {Error} When the context is of a preset without stages.
 */
export function stageOf(context: PresetContext): NonNullable<PresetContext["stage"]> {
  if (context.stage === null) {
    throw new Error("the stage rules need a STEMI preset with a stage");
  }
  return context.stage;
}

/**
 * The target of the stage of a context.
 *
 * @param context - A measured STEMI preset.
 * @returns The stage factor, shape and texts of the preset data.
 */
function stageTargetOf(context: PresetContext): StageTarget {
  const { [stageOf(context)]: stage } = PRESET_TARGETS.stages;
  return stage;
}

/** The layer table with only the ST layer of every set: the segment as the rule of its shape measures it. */
function stLayerOnly(table: LayerTable): LayerTable {
  const strip = (set: LayerSet): LayerSet => ({
    stFactor: set.stFactor,
    ...(set.st === undefined ? {} : { st: set.st }),
  });
  const stripData = (data: PresetLayerData): PresetLayerData => ({
    ...(data.natural === undefined ? {} : { natural: strip(data.natural) }),
    ...(data.stages === undefined
      ? {}
      : {
          stages: Object.fromEntries(
            Object.entries(data.stages).map(([stage, set]) => [stage, strip(set)]),
          ),
        }),
  });
  return {
    stemiProximalLad: stripData(table.stemiProximalLad),
    stemiAnteroseptal: stripData(table.stemiAnteroseptal),
    stemiAnterolateral: stripData(table.stemiAnterolateral),
    stemiHighLateral: stripData(table.stemiHighLateral),
    stemiInferiorRca: stripData(table.stemiInferiorRca),
    stemiInferiorRcaRv: stripData(table.stemiInferiorRcaRv),
    stemiInferolateralLcx: stripData(table.stemiInferolateralLcx),
    stemiPosterior: stripData(table.stemiPosterior),
    deWinter: table.deWinter,
    hyperacuteT: table.hyperacuteT,
    wellensA: table.wellensA,
    wellensB: table.wellensB,
    nsteLateral: table.nsteLateral,
    nsteInferior: table.nsteInferior,
    diffuseSubendocardial: table.diffuseSubendocardial,
  };
}

const stFactorRule = rule(
  "ST factor: the ST change at J is the acute value times the stage factor in every lead",
  (context) => {
    const { [context.id]: target } = PRESET_TARGETS.presets;
    const { stFactor } = stageTargetOf(context);
    const worst = READING_LEADS.map((lead) => {
      const { [lead]: acuteMm } = target.stAtJMm;
      const expectedMm = acuteMm * stFactor;
      const error = Math.abs(leadOf(context.change, lead) - expectedMm);
      return { lead, over: error - stToleranceMm(PRESET_TARGETS, expectedMm) };
    }).reduce((best, entry) => (entry.over > best.over ? entry : best));
    return outcome(
      worst.over <= 0,
      `factor ${mm(stFactor)}, worst lead ${worst.lead} by ${mm(worst.over)} mm over the tolerance`,
    );
  },
);

const stShapeRule = rule("ST shape of the stage, measured on the ST layer", (context) => {
  const { stShape } = stageTargetOf(context);
  const beat = beatDifference(stLayerOnly(ACS_LAYER_TABLE), { pathology: context.pathology });
  const leads = ECG_LEADS.filter((lead) => Math.abs(beat.at(lead, beat.jMs)) >= SHAPE_LEAD_MM / 10);
  const ratio = (lead: EcgLead, offsetMs: number): number =>
    Math.abs(beat.at(lead, beat.jMs + offsetMs)) / Math.abs(beat.at(lead, beat.jMs));
  const straight = (lead: EcgLead): boolean =>
    Math.abs(ratio(lead, STRAIGHT_PROBE_MS) - 1) <= STRAIGHT_BAND;
  const convex = (lead: EcgLead): boolean => ratio(lead, TP_MS / 2) >= CONVEX_MIN;
  const holds = (lead: EcgLead): boolean => {
    switch (stShape) {
      case "straight":
        return straight(lead);
      case "straightOrConvex":
        return straight(lead) || convex(lead);
      case "convex":
        return convex(lead);
      case "concave":
        return ratio(lead, TP_MS / 2) <= CONCAVE_MAX;
      case "upsloping":
      case "horizontalOrDownsloping":
        return false;
    }
  };
  const failing = leads.filter((lead) => !holds(lead));
  return outcome(
    failing.length === 0,
    `${stShape} in ${String(leads.length)} leads, failing: ${namesOf(failing)}`,
  );
});

/**
 * The rules of section 6 for a STEMI preset in a stage.
 *
 * @param id - The preset.
 * @param stage - The stage.
 * @returns The ST factor and shape rules, the ST rule of the stage where the preset data has one
 *   (`reperfused`: no lead pair meets the STEMI criteria on the total signal), the
 *   rules of the T wave and of Q and R and, in the stages `evolved` and `old`, the rule that a QS
 *   complex is not W-shaped (AM-01) and the rules of the Q/R data of the preset (`qr-rules.test-support.ts`).
 */
export function stageRules(id: EcgPathologyPresetId, stage: EcgPathologyStage): readonly Rule[] {
  return [
    stFactorRule,
    stShapeRule,
    ...(stage === "reperfused" ? [noStemi()] : []),
    rule(
      id === "stemiPosterior" ? "stage override of the T wave and of R" : "T wave of the stage",
      stageTRule,
    ),
    ...(id === "stemiPosterior" ? [] : [rule("Q and R of the stage", stageQRule)]),
    ...(stage === "evolved" || stage === "old"
      ? [rule("no W-shaped QS in a territory lead", noWShapedQs)]
      : []),
    ...qrDataRules(id, stage),
  ];
}
