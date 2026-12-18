import { LIMB_LEADS } from "../ecg-lead.js";
import { leadValue } from "../measure/beat-fixtures.test-support.js";
import { PRESET_TARGETS } from "./preset-targets.js";
import { mm, namesOf, outcome } from "./rule.test-support.js";

import type { EcgLead } from "../ecg-lead.js";
import type { PresetContext } from "./preset-context.test-support.js";
import type { RuleOutcome } from "./rule.test-support.js";

/**
 * The rules of the terminal part of the T wave: no limb lead has a
 * two-phase T wave, and the T wave of V1 to V3 has no terminal dip below the baseline where the ST
 * change of the lead is negative. Both are read from the total signal.
 */

/**
 * The most turns a single hump has between J + 80 ms and the T end (the peak itself); more is a
 * two-phase T.
 */
const MOST_TURNS = 1;

/**
 * The lowest value, in millimetres, that the total signal may reach from J + 198 ms to the T end
 * in V1 to V3.
 */
const TAIL_FLOOR_MM = -0.1;

/** The leads the terminal dip rule looks at. */
const FRONT_CHEST_LEADS: readonly EcgLead[] = ["V1", "V2", "V3"];

/**
 * The limb leads whose T wave turns more than once between J + 80 ms and the T end (hysteresis
 * 0.3 mm): a two-phase T wave, for example a late wave after the main hump.
 *
 * @param context - The measured preset.
 * @returns The verdict: it holds when no limb lead is two-phase.
 */
export function limbTurnsOutcome(context: PresetContext): RuleOutcome {
  const turns = LIMB_LEADS.map((lead) => ({
    lead,
    turns: leadValue(context.reading, lead).tTurns,
  }));
  const failing = turns.filter((entry) => entry.turns > MOST_TURNS).map((entry) => entry.lead);
  return outcome(
    failing.length === 0,
    `two-phase limb T: ${namesOf(failing)}; turns ${turns.map((entry) => `${entry.lead} ${String(entry.turns)}`).join(", ")}`,
  );
}

/**
 * The leads of V1 to V3 whose ST change at J is negative in the preset data (the acute stage for a
 * STEMI preset, the natural state for the others): the leads the terminal dip rule applies to.
 *
 * @param context - The measured preset.
 * @returns The leads.
 */
export function negativeStLeadsOf(context: PresetContext): readonly EcgLead[] {
  const { [context.id]: target } = PRESET_TARGETS.presets;
  return FRONT_CHEST_LEADS.filter((lead) => {
    const { [lead]: stAtJMm } = target.stAtJMm;
    return stAtJMm < 0;
  });
}

/**
 * The terminal artefact of V1 to V3: the lowest total signal from J + 198 ms to the T end in the
 * leads with a negative ST change at J.
 *
 * @param context - The measured preset.
 * @returns The verdict: it holds when none of those leads falls below -0.1 mm after the T peak time.
 */
export function terminalDipOutcome(context: PresetContext): RuleOutcome {
  const leads = negativeStLeadsOf(context);
  const dips = leads.map((lead) => ({ lead, lowMm: leadValue(context.reading, lead).tTailMinMm }));
  const failing = dips.filter((entry) => entry.lowMm < TAIL_FLOOR_MM).map((entry) => entry.lead);
  return outcome(
    failing.length === 0,
    `lowest total signal from J + 198 ms to the T end (at least ${mm(TAIL_FLOOR_MM)} mm) in ${namesOf(leads)}: ${dips.map((entry) => `${entry.lead} ${mm(entry.lowMm)}`).join(", ")}`,
  );
}

/**
 * The most the signal may rise again after the first maximum of the T window in a lead with one
 * positive lobe, in millimetres.
 */
const MOST_RE_RISE_MM = 0.1;

/**
 * Whether the T wave of each lead has one positive lobe: it is upright and, after its first
 * maximum, the signal does not rise again by more than 0.1 mm before the T end.
 *
 * @param context - The measured preset.
 * @param leads - The leads.
 * @returns The verdict: it holds when every lead is upright with one lobe.
 */
export function oneLobeOutcome(context: PresetContext, leads: readonly EcgLead[]): RuleOutcome {
  const parts = leads.map((lead) => ({ lead, ...leadValue(context.reading, lead) }));
  const failing = parts
    .filter((part) => part.tPeakMm <= 0 || part.tReRiseMm > MOST_RE_RISE_MM)
    .map((part) => part.lead);
  return outcome(
    failing.length === 0,
    `one positive T lobe, no rise of more than ${mm(MOST_RE_RISE_MM)} mm after the first maximum, failing: ${namesOf(failing)}; ${parts.map((part) => `${part.lead} T ${mm(part.tPeakMm)} rise ${mm(part.tReRiseMm)}`).join(", ")}`,
  );
}
