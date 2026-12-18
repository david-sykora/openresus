import type { EcgPathologyPresetId, EcgPathologyStage } from "@openresus/protocol";

import { leadValue } from "../measure/beat-fixtures.test-support.js";
import { mm, namesOf, outcome, rule } from "./rule.test-support.js";

import type { EcgLead } from "../ecg-lead.js";
import type { PresetContext } from "./preset-context.test-support.js";
import type { Rule, RuleOutcome } from "./rule.test-support.js";

/**
 * The rules of the Q/R data that go beyond the Q rule of twelve-lead.md section 6 (AM-02
 * and AM-03): the R that the chest restore keeps in the high lateral infarct, the R of lead II that the
 * anterolateral infarct spares, the V1 r of the inferior presets, the taller V1 R of the inferolateral
 * LCx infarct and the QS complexes of the RV infarct in III and aVF. They apply to the stages
 * `evolved` and `old`, in which the Q/R layer exists.
 */

/** Smallest share of the normal R in V3 to V6 that the high lateral infarct keeps. */
const HIGH_LATERAL_R_SHARE = 0.8;

/** Smallest share of the normal R in lead II that the anterolateral infarct keeps, and the shortest q wave of lead II that is too long. */
const ANTEROLATERAL_II_R_SHARE = 0.85;
const II_Q_LIMIT_MS = 20;

/** Smallest share of the normal V1 r that the inferior RCA and inferolateral LCx presets keep, and the share of the normal V1 R that the LCx preset reaches. */
const INFERIOR_V1_R_SHARE = 0.8;
const LCX_V1_R_SHARE = 1.5;

/** The R of a lead as a share of the normal template's R. */
function rShare(context: PresetContext, lead: EcgLead): number {
  return leadValue(context.reading, lead).rMm / leadValue(context.normal, lead).rMm;
}

function shares(context: PresetContext, leads: readonly EcgLead[]): string {
  return leads.map((lead) => `${lead} ${mm(100 * rShare(context, lead))} %`).join(", ");
}

function highLateralChestR(context: PresetContext): RuleOutcome {
  const leads: readonly EcgLead[] = ["V3", "V4", "V5", "V6"];
  const low = leads.filter((lead) => rShare(context, lead) < HIGH_LATERAL_R_SHARE);
  return outcome(
    low.length === 0,
    `R below 80 % of normal: ${namesOf(low)} (${shares(context, leads)})`,
  );
}

function anterolateralLeadII(context: PresetContext): RuleOutcome {
  const { qDurationMs } = leadValue(context.reading, "II");
  return outcome(
    rShare(context, "II") >= ANTEROLATERAL_II_R_SHARE && qDurationMs < II_Q_LIMIT_MS,
    `${shares(context, ["II"])}, q ${String(qDurationMs)} ms`,
  );
}

function inferiorV1R(context: PresetContext): RuleOutcome {
  return outcome(rShare(context, "V1") >= INFERIOR_V1_R_SHARE, shares(context, ["V1"]));
}

function lcxV1R(context: PresetContext): RuleOutcome {
  return outcome(rShare(context, "V1") >= LCX_V1_R_SHARE, shares(context, ["V1"]));
}

function rightVentricularQs(context: PresetContext): RuleOutcome {
  const leads: readonly EcgLead[] = ["III", "aVF"];
  const missing = leads.filter((lead) => !leadValue(context.reading, lead).isQs);
  return outcome(missing.length === 0, `no QS in: ${namesOf(missing)}`);
}

/** The rules of the Q/R data by preset; the presets that are not listed have none. */
const RULES_OF_PRESET: Readonly<Partial<Record<EcgPathologyPresetId, readonly Rule[]>>> = {
  stemiHighLateral: [rule("R in V3 V4 V5 V6 at least 80 % of the normal R", highLateralChestR)],
  stemiAnterolateral: [
    rule("R in II at least 85 % of the normal R with no q of 20 ms or more", anterolateralLeadII),
  ],
  stemiInferiorRca: [rule("V1 r at least 80 % of the normal r", inferiorV1R)],
  stemiInferolateralLcx: [
    rule("V1 r at least 80 % of the normal r", inferiorV1R),
    rule("V1 R at least 1.5 x the normal R", lcxV1R),
  ],
  stemiInferiorRcaRv: [rule("QS in III and aVF", rightVentricularQs)],
};

/**
 * The extra rules of the Q/R data of a preset in a stage.
 *
 * @param id - The preset.
 * @param stage - The stage.
 * @returns The rules; none outside the stages `evolved` and `old` and for the presets without any.
 */
export function qrDataRules(id: EcgPathologyPresetId, stage: EcgPathologyStage): readonly Rule[] {
  const { [id]: rules } = RULES_OF_PRESET;
  return stage === "evolved" || stage === "old" ? (rules ?? []) : [];
}
