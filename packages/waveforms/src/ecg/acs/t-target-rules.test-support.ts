import { isLimbLead } from "../ecg-lead.js";
import { leadValue } from "../measure/beat-fixtures.test-support.js";
import { READING_LEADS } from "./preset-readings.test-support.js";
import { PRESET_TARGETS, tToleranceMm } from "./preset-targets.js";
import { chestInvertedAtTp, mm, outcome, tpDepthOf } from "./rule.test-support.js";

import type { EcgLead } from "../ecg-lead.js";
import type { PresetContext } from "./preset-context.test-support.js";
import type { RuleOutcome } from "./rule.test-support.js";

/**
 * The T peak rules of the presets without stages (`docs/architecture/twelve-lead.md`
 * section 5.3): the T peak of a lead with a target is within 1.0 mm + 15 % of it, every other lead
 * within 1 mm of the T peak of the normal template. The T peak is the signed extreme of the T window
 * with the larger magnitude; for the NSTE presets the targets are read at J + 198 ms instead, the
 * T-peak time of the normal template, so that the limb leads, whose T peak a
 * two-phase wave would move, are read like the chest leads.
 */

/** How far a lead without a target may lie from the normal template's T peak, in millimetres. */
const UNLISTED_LEAD_MM = 1;

/** The T peak target of a lead of a preset in millimetres, or `undefined` when the lead has none. */
function targetOf(context: PresetContext, lead: EcgLead): number | undefined {
  const { [context.id]: target } = PRESET_TARGETS.presets;
  if (target.group === "stemi") {
    return undefined;
  }
  const { [lead]: targetMm } = target.tPeakMm;
  return targetMm;
}

/** Whether the targets of a preset are read at J + 198 ms (the NSTE presets) rather than at the T peak. */
function readAtTp(context: PresetContext): boolean {
  const { [context.id]: target } = PRESET_TARGETS.presets;
  return target.group === "nste";
}

/** The leads with a T peak target, in the order of the file. */
export function targetLeadsOf(context: PresetContext): readonly EcgLead[] {
  return READING_LEADS.filter((lead) => targetOf(context, lead) !== undefined);
}

/**
 * The verdict for one lead with a target.
 *
 * @param context - The measured preset.
 * @param lead - A lead with a target.
 * @returns The T peak against the target and its tolerance.
 */
export function targetLeadOutcome(context: PresetContext, lead: EcgLead): RuleOutcome {
  const targetMm = targetOf(context, lead);
  if (targetMm === undefined) {
    return outcome(false, `${lead} has no T peak target`);
  }
  const { tPeakMm, tAtTpMm } = leadValue(context.reading, lead);
  const measured = readAtTp(context) ? tAtTpMm : tPeakMm;
  const tolerance = tToleranceMm(PRESET_TARGETS, targetMm);
  const inverted = targetMm >= 0 || chestInvertedAtTp(lead, tAtTpMm, tpDepthOf(targetMm));
  return outcome(
    Math.abs(measured - targetMm) <= tolerance && inverted,
    `${lead} ${readAtTp(context) ? "T at J + 198 ms" : "T peak"} ${mm(measured)} mm, target ${mm(targetMm)} mm, tolerance ${mm(tolerance)} mm` +
      (!isLimbLead(lead) && targetMm < 0
        ? `; signal at the T peak time ${mm(tAtTpMm)} mm, at most ${mm(-tpDepthOf(targetMm))} mm`
        : ""),
  );
}

/**
 * The verdict for the leads without a target.
 *
 * @param context - The measured preset.
 * @returns Whether every other lead is within 1 mm of the normal template's T peak.
 */
export function unlistedLeadsOutcome(context: PresetContext): RuleOutcome {
  const listed = targetLeadsOf(context);
  const others = READING_LEADS.filter((lead) => !listed.includes(lead));
  const worst = others.map((lead) => ({
    lead,
    shift: Math.abs(
      leadValue(context.reading, lead).tPeakMm - leadValue(context.normal, lead).tPeakMm,
    ),
  }));
  const farthest = worst.reduce((best, entry) => (entry.shift > best.shift ? entry : best));
  return outcome(
    farthest.shift <= UNLISTED_LEAD_MM,
    `farthest lead ${farthest.lead} by ${mm(farthest.shift)} mm of ${String(others.length)} leads`,
  );
}

/**
 * The smallest rise of the positive part of a biphasic T above the total ST at J that Wellens A
 * needs, in millimetres.
 */
const WELLENS_RISE_MM = 1;

/**
 * The verdict for the rise of the positive part of a biphasic T wave above the total ST at J of the
 * same lead, before the negative part: a shelf at the level of the ST segment does
 * not count as a positive wave.
 *
 * @param context - The measured preset.
 * @param lead - The lead.
 * @returns The rise against the smallest rise, and whether the positive part comes first.
 */
export function riseAboveStOutcome(context: PresetContext, lead: EcgLead): RuleOutcome {
  const { tPositiveMm, stJMm, positiveFirst } = leadValue(context.reading, lead);
  const riseMm = tPositiveMm - stJMm;
  return outcome(
    positiveFirst && riseMm >= WELLENS_RISE_MM,
    `${lead} positive part ${mm(tPositiveMm)} mm over the total ST at J ${mm(stJMm)} mm: rise ${mm(riseMm)} mm, at least ${mm(WELLENS_RISE_MM)} mm, positive part first: ${String(positiveFirst)}`,
  );
}
