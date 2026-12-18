import { LIMB_LEADS } from "../ecg-lead.js";
import { leadValue } from "../measure/beat-fixtures.test-support.js";
import { PRESET_TARGETS } from "./preset-targets.js";
import { chestInvertedAtTp, mm, namesOf, outcome } from "./rule.test-support.js";

import type { EcgLead } from "../ecg-lead.js";
import type { PresetContext } from "./preset-context.test-support.js";
import type { LeadReading } from "./preset-readings.test-support.js";
import type { RuleOutcome } from "./rule.test-support.js";

/**
 * The T wave rules of the stages of the STEMI presets (twelve-lead.md section 6) and
 * the rules of the posterior preset's `stageOverrides`. T peaks are read from the total signal: a
 * T wave is inverted by its negative peak and upright by its signed extreme with the larger
 * magnitude.
 */

/** Smallest positive part of a biphasic T wave in millimetres (a deflection of 0.1 mm). */
const BIPHASIC_POSITIVE_MM = 0.1;

/** Share of the normal T wave that a hyperacute T wave reaches, and the smallest T / QRS ratio in the reference lead. */
const HYPERACUTE_T_SHARE = 1.6;
const HYPERACUTE_T_RATIO = 0.36;

/** Depth of an inverted T wave, and the upright T wave the old and evolved posterior stages need, in millimetres. */
const INVERTED_MM = -1;
const POSTERIOR_UPRIGHT_T_MM = 2;

/**
 * Shortest R wave of the posterior stages `evolved` and `old` in milliseconds, most lobes of its
 * QRS in V1, and the share of the normal R that a limb lead may differ by (AM-03).
 */
const POSTERIOR_R_MS = 40;
const POSTERIOR_V1_LOBES = 2;
const POSTERIOR_LIMB_R_SHARE = 0.1;

/**
 * The posterior stage `hyperacute`: T peak in V2 and V3 at most this share of the normal
 * template's, and the ST change at J in V2 at most this many millimetres.
 */
const POSTERIOR_HYPERACUTE_SHARE = 0.8;
const POSTERIOR_HYPERACUTE_ST_MM = -0.5;

/** The posterior stage `reperfused`: T peak in V1 and V2 at least this share of the normal template's. */
const POSTERIOR_REPERFUSED_SHARE = 1.3;

function reading(context: PresetContext, lead: EcgLead): LeadReading {
  return leadValue(context.reading, lead);
}

function normalReading(context: PresetContext, lead: EcgLead): LeadReading {
  return leadValue(context.normal, lead);
}

/**
 * The territory leads of the preset of a context.
 *
 * @param context - A measured STEMI preset.
 * @returns The leads, empty for a preset without territory leads.
 */
export function territoryLeads(context: PresetContext): readonly EcgLead[] {
  const { [context.id]: target } = PRESET_TARGETS.presets;
  return target.group === "stemi" ? target.territoryLeads : [];
}

function atLeastTwo(context: PresetContext, holds: (lead: EcgLead) => boolean): RuleOutcome {
  const found = territoryLeads(context).filter(holds);
  return outcome(
    found.length >= 2,
    `${String(found.length)} of ${territoryLeads(context).join(" ")}: ${namesOf(found)}`,
  );
}

function hyperacute(context: PresetContext): RuleOutcome {
  const flat = territoryLeads(context).filter(
    (lead) =>
      reading(context, lead).tPeakMm < HYPERACUTE_T_SHARE * normalReading(context, lead).tPeakMm,
  );
  const { [context.id]: target } = PRESET_TARGETS.presets;
  const referenceLead = reading(context, target.referenceLead);
  const ratio = referenceLead.tPeakMm / referenceLead.qrsMm;
  return outcome(
    flat.length === 0 && ratio >= HYPERACUTE_T_RATIO,
    `leads below 1.6 x normal: ${namesOf(flat)}; T/QRS in the reference lead ${ratio.toFixed(2)}`,
  );
}

function acute(context: PresetContext): RuleOutcome {
  const low = territoryLeads(context).filter((lead) => {
    const { tPeakMm } = reading(context, lead);
    return !(tPeakMm > 0 && tPeakMm >= normalReading(context, lead).tPeakMm);
  });
  return outcome(low.length === 0, `leads not upright or below the normal T: ${namesOf(low)}`);
}

/**
 * The stage `old` reads "T between -1 mm and the normal T" over the whole T window: no sample
 * below -1 mm and none above the normal T peak of the lead.
 */
function old(context: PresetContext): RuleOutcome {
  const outside = territoryLeads(context).filter((lead) => {
    const { tNegativeMm, tPositiveMm } = reading(context, lead);
    return tNegativeMm < INVERTED_MM || tPositiveMm > normalReading(context, lead).tPeakMm;
  });
  return outcome(
    outside.length === 0,
    `leads with a value of the T window below -1 mm or above the normal T: ${namesOf(outside)}`,
  );
}

function reperfused(context: PresetContext): RuleOutcome {
  return atLeastTwo(context, (lead) => {
    const { positiveFirst, tPositiveMm, tNegativeMm } = reading(context, lead);
    return positiveFirst && tPositiveMm >= BIPHASIC_POSITIVE_MM && tNegativeMm <= INVERTED_MM;
  });
}

/** The limb leads whose R differs from the normal template's by more than 10 % of it. */
function limbRDeviations(context: PresetContext): readonly EcgLead[] {
  return LIMB_LEADS.filter((lead) => {
    const { rMm: normalMm } = normalReading(context, lead);
    return Math.abs(reading(context, lead).rMm - normalMm) > POSTERIOR_LIMB_R_SHARE * normalMm;
  });
}

/**
 * The posterior stages `evolved` and `old`: R, R/S and an upright T in V1 and V2, at most two
 * lobes in the QRS of V1, and the R of every limb lead within 10 % of the normal template's
 * (AM-03).
 */
function posteriorR(context: PresetContext): RuleOutcome {
  const leads: readonly EcgLead[] = ["V1", "V2"];
  const failing = leads.filter((lead) => {
    const { rDurationMs, rMm, sMm, tPositiveMm } = reading(context, lead);
    return !(
      rDurationMs >= POSTERIOR_R_MS &&
      rMm >= Math.abs(sMm) &&
      tPositiveMm >= POSTERIOR_UPRIGHT_T_MM
    );
  });
  const parts = leads.map((lead) => {
    const { rDurationMs, rMm, sMm, tPositiveMm } = reading(context, lead);
    return `${lead} R ${mm(rMm)} mm ${String(rDurationMs)} ms, S ${mm(sMm)}, T+ ${mm(tPositiveMm)}`;
  });
  const { qrsLobes } = reading(context, "V1");
  const deviating = limbRDeviations(context);
  return outcome(
    failing.length === 0 && qrsLobes <= POSTERIOR_V1_LOBES && deviating.length === 0,
    `${parts.join("; ")}; V1 QRS lobes ${String(qrsLobes)}; limb leads with R more than 10 % off: ${namesOf(deviating)}`,
  );
}

function posteriorUpright(context: PresetContext): RuleOutcome {
  const leads: readonly EcgLead[] = ["V1", "V2", "V3"];
  const failing = leads.filter((lead) => reading(context, lead).tPeakMm <= 0);
  const parts = leads.map((lead) => `${lead} ${mm(reading(context, lead).tPeakMm)}`);
  return outcome(failing.length === 0, `T peak > 0: ${parts.join(", ")}`);
}

/** The posterior stage `hyperacute`: T upright in V1 to V3, T peak in V2 and V3 at most 0.8 x the normal template's, ST change at J in V2 at most -0.5 mm. */
function posteriorHyperacute(context: PresetContext): RuleOutcome {
  const upright = posteriorUpright(context);
  const leads: readonly EcgLead[] = ["V2", "V3"];
  const tall = leads.filter(
    (lead) =>
      reading(context, lead).tPeakMm >
      POSTERIOR_HYPERACUTE_SHARE * normalReading(context, lead).tPeakMm,
  );
  const stMm = leadValue(context.change, "V2");
  const parts = leads.map(
    (lead) =>
      `${lead} ${mm(reading(context, lead).tPeakMm)} of ${mm(normalReading(context, lead).tPeakMm)}`,
  );
  return outcome(
    upright.ok && tall.length === 0 && stMm <= POSTERIOR_HYPERACUTE_ST_MM,
    `${upright.detail}; T peak at most 0.8 x normal: ${parts.join(", ")}; ST change at J in V2 ${mm(stMm)}`,
  );
}

/** The posterior stage `reperfused`: T upright in V1 to V3 and T peak in V1 and V2 at least 1.3 x the normal template's. */
function posteriorReperfused(context: PresetContext): RuleOutcome {
  const upright = posteriorUpright(context);
  const leads: readonly EcgLead[] = ["V1", "V2"];
  const low = leads.filter(
    (lead) =>
      reading(context, lead).tPeakMm <
      POSTERIOR_REPERFUSED_SHARE * normalReading(context, lead).tPeakMm,
  );
  const parts = leads.map(
    (lead) =>
      `${lead} ${mm(reading(context, lead).tPeakMm)} of ${mm(normalReading(context, lead).tPeakMm)}`,
  );
  return outcome(
    upright.ok && low.length === 0,
    `${upright.detail}; T peak at least 1.3 x normal: ${parts.join(", ")}`,
  );
}

/**
 * The stage `acute` of the posterior preset: a positive terminal T: a positive peak and no value
 * below the baseline by 0.1 mm between the peak and the T end, which includes the T end.
 */
function posteriorTerminal(context: PresetContext): RuleOutcome {
  const leads: readonly EcgLead[] = ["V1", "V2", "V3"];
  const failing = leads.filter((lead) => {
    const { tPeakMm, tTerminalMinMm } = reading(context, lead);
    return !(tPeakMm > 0 && tTerminalMinMm >= -BIPHASIC_POSITIVE_MM);
  });
  const parts = leads.map((lead) => {
    const { tPositiveMm, tTerminalMinMm } = reading(context, lead);
    return `${lead} +${mm(tPositiveMm)}, lowest after the peak ${mm(tTerminalMinMm)}`;
  });
  return outcome(failing.length === 0, `positive terminal T: ${parts.join("; ")}`);
}

function generalRule(context: PresetContext): RuleOutcome {
  switch (context.stage) {
    case "hyperacute":
      return hyperacute(context);
    case "acute":
      return acute(context);
    case "evolved":
      return atLeastTwo(
        context,
        (lead) =>
          reading(context, lead).tNegativeMm <= INVERTED_MM &&
          chestInvertedAtTp(lead, reading(context, lead).tAtTpMm),
      );
    case "old":
      return old(context);
    case "reperfused":
      return reperfused(context);
    case null:
      return outcome(false, "the preset has no stage");
  }
}

function posteriorRule(context: PresetContext): RuleOutcome {
  switch (context.stage) {
    case "evolved":
    case "old":
      return posteriorR(context);
    case "acute":
      return posteriorTerminal(context);
    case "hyperacute":
      return posteriorHyperacute(context);
    case "reperfused":
      return posteriorReperfused(context);
    case null:
      return outcome(false, "the preset has no stage");
  }
}

/**
 * The T wave rule of the stage of a context: section 6 for a general STEMI preset, the stage
 * override for the posterior preset.
 *
 * @param context - A measured STEMI preset in a stage.
 * @returns The verdict.
 */
export function stageTRule(context: PresetContext): RuleOutcome {
  return context.id === "stemiPosterior" ? posteriorRule(context) : generalRule(context);
}
