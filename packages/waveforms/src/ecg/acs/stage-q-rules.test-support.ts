import { leadValue } from "../measure/beat-fixtures.test-support.js";
import { CHEST_SEQUENCE, FRONTAL_SEQUENCE } from "../measure/criteria.test-support.js";
import { DIP_MM } from "./qr-readings.test-support.js";
import { namesOf, outcome } from "./rule.test-support.js";
import { territoryLeads } from "./stage-t-rules.test-support.js";

import type { EcgLead } from "../ecg-lead.js";
import type { PresetContext } from "./preset-context.test-support.js";
import type { RuleOutcome } from "./rule.test-support.js";

/**
 * The Q and R rules of the stages of the STEMI presets (twelve-lead.md section 6):
 * no Q wave of 40 ms or pathological Q in the territory leads in the stages `hyperacute`, `acute`
 * and `reperfused`; pathological Q waves in at least two contiguous territory leads in `evolved` and
 * `old` (contiguity of twelve-lead.md section 1), and a QS complex in V1 and V2 for the
 * anterior presets (the three presets of the anterior wall: proximal LAD, anteroseptal and
 * anterolateral). A QS complex of a territory lead is one dip, not two (AM-01).
 */

/** Shortest Q wave that is pathological, in milliseconds. */
const PATHOLOGICAL_Q_MS = 40;

/** The anterior presets: the lead V1 and V2 show a QS complex in the stages `evolved` and `old`. */
const ANTERIOR_PRESETS: ReadonlySet<string> = new Set([
  "stemiProximalLad",
  "stemiAnteroseptal",
  "stemiAnterolateral",
]);

const QS_LEADS: readonly EcgLead[] = ["V1", "V2"];

function noPathologicalQ(context: PresetContext): RuleOutcome {
  const found = territoryLeads(context).filter((lead) => {
    const { pathologicalQ, qDurationMs } = leadValue(context.reading, lead);
    return pathologicalQ || qDurationMs >= PATHOLOGICAL_Q_MS;
  });
  return outcome(
    found.length === 0,
    `territory leads with a Q of 40 ms or a pathological Q: ${namesOf(found)}`,
  );
}

/**
 * The pairs of contiguous leads (frontal plane aVL, I, -aVR, II, aVF, III; chest V1 to V6) that are
 * both in a list, written `first+second`.
 *
 * @param leads - The leads.
 * @returns The pairs, in the order of the sequences.
 */
export function contiguousPairs(leads: readonly EcgLead[]): readonly string[] {
  return [FRONTAL_SEQUENCE, CHEST_SEQUENCE].flatMap((sequence) =>
    sequence.slice(1).flatMap((second, index) => {
      const first = sequence.at(index);
      return first !== undefined && leads.includes(first.lead) && leads.includes(second.lead)
        ? [`${first.lead}+${second.lead}`]
        : [];
    }),
  );
}

function pathologicalQs(context: PresetContext): RuleOutcome {
  const found = territoryLeads(context).filter(
    (lead) => leadValue(context.reading, lead).pathologicalQ,
  );
  const pairs = contiguousPairs(found);
  const anterior = ANTERIOR_PRESETS.has(context.id);
  const qs = QS_LEADS.filter((lead) => leadValue(context.reading, lead).isQs);
  const detail = `${String(found.length)} of ${territoryLeads(context).join(" ")}: ${namesOf(found)}; contiguous: ${namesOf(pairs)}`;
  return anterior
    ? outcome(pairs.length > 0 && qs.length === 2, `${detail}; QS in ${namesOf(qs)}`)
    : outcome(pairs.length > 0, detail);
}

/**
 * The rule of the stages `evolved` and `old` that a QS complex in a territory lead is one dip: from
 * the first time the signal reaches -0.5 mm to the lowest value of the QRS it stays at or below
 * -0.5 mm (AM-01). A signal that dips, returns above -0.5 mm and dips again to a lower value is a W.
 *
 * @param context - A measured STEMI preset in a stage.
 * @returns The verdict.
 */
export function noWShapedQs(context: PresetContext): RuleOutcome {
  const wShaped = territoryLeads(context).filter((lead) => {
    const { isQs, qrsDipHighMm } = leadValue(context.reading, lead);
    return isQs && qrsDipHighMm !== null && qrsDipHighMm > DIP_MM;
  });
  return outcome(wShaped.length === 0, `W-shaped QS in territory leads: ${namesOf(wShaped)}`);
}

/**
 * The Q and R rule of the stage of a context (not for the posterior preset, whose overrides
 * replace it).
 *
 * @param context - A measured STEMI preset in a stage.
 * @returns The verdict.
 */
export function stageQRule(context: PresetContext): RuleOutcome {
  return context.stage === "evolved" || context.stage === "old"
    ? pathologicalQs(context)
    : noPathologicalQ(context);
}
