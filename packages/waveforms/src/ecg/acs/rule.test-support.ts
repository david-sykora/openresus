import { isLimbLead } from "../ecg-lead.js";
import { PRESET_TARGETS, stToleranceMm } from "./preset-targets.js";

import type { EcgLead } from "../ecg-lead.js";
import type { LeadValues } from "../measure/criteria.test-support.js";
import type { PresetContext } from "./preset-context.test-support.js";

/**
 * Support of the rule modules of the preset tests (not exported from the package): a rule is a
 * named check that gives a verdict with the measured and the required value, so that a test, and
 * the report of a failing rule, can say what was measured against what.
 */

/** The verdict of one rule. */
export interface RuleOutcome {
  /** Whether the rule holds. */
  readonly ok: boolean;
  /** What was measured against what was required. */
  readonly detail: string;
}

/** A named rule of the preset data over a measured context. */
export interface Rule {
  /** The rule as the text of the test name, for example `V1 elevated at least 1 mm`. */
  readonly name: string;
  /** Measures the rule in a context. */
  readonly check: (context: PresetContext) => RuleOutcome;
}

/**
 * A named rule.
 *
 * @param name - The text of the rule.
 * @param check - Measures the rule in a context.
 * @returns The rule.
 */
export function rule(name: string, check: (context: PresetContext) => RuleOutcome): Rule {
  return { name, check };
}

/**
 * The depth below the baseline at the T peak time that an inverted chest T needs when the rule
 * gives no number, in millimetres.
 */
export const DEFAULT_TP_DEPTH_MM = 0.5;

/**
 * The depth below the baseline at the T peak time that a chest lead needs for a target or a
 * bound: half its magnitude.
 */
export function tpDepthOf(boundMm: number): number {
  return 0.5 * Math.abs(boundMm);
}

/**
 * Whether the T wave itself is inverted in a chest lead: the signal at the T peak time of the
 * normal template (J + 198 ms) lies below the baseline by a depth, so that the depressed ST segment
 * at the start of the T window alone does not count. A limb lead is exempt.
 *
 * @param lead - The lead.
 * @param tAtTpMm - The signal minus the baseline at the T peak time in millimetres.
 * @param depthMm - The depth required; {@link DEFAULT_TP_DEPTH_MM} when the rule gives no number.
 * @returns `true` for a limb lead and for a chest lead that is inverted at the T peak time.
 */
export function chestInvertedAtTp(
  lead: EcgLead,
  tAtTpMm: number,
  depthMm: number = DEFAULT_TP_DEPTH_MM,
): boolean {
  return isLimbLead(lead) || tAtTpMm <= -depthMm;
}

/** The names of some leads for a verdict, or `none`. */
export function namesOf(leads: readonly string[]): string {
  return leads.length === 0 ? "none" : leads.join(" ");
}

/** Formats a number in millimetres for a verdict. */
export function mm(value: number): string {
  return value.toFixed(2);
}

/** A verdict from a condition and a text. */
export function outcome(ok: boolean, detail: string): RuleOutcome {
  return { ok, detail };
}

/**
 * The verdict of every lead of a list against a condition: it holds when every lead does, and
 * the detail names the leads that fail.
 */
export function everyLead(
  leads: readonly EcgLead[],
  values: LeadValues,
  holds: (valueMm: number) => boolean,
  requirement: string,
): RuleOutcome {
  const failing = leads.filter((lead) => !holds(leadOf(values, lead)));
  return outcome(
    failing.length === 0,
    `${requirement}: ${leads.map((lead) => `${lead} ${mm(leadOf(values, lead))}`).join(", ")}`,
  );
}

/** The value of a lead. */
export function leadOf(values: LeadValues, lead: EcgLead): number {
  // A destructured computed key is a typed lookup of the twelve leads.
  const { [lead]: value } = values;
  return value;
}

/**
 * A bound on an ST value read with the ST tolerance of the preset data: `0.25 mm + 5 %` of the
 * bound, because the tables the bounds come from are stated with that tolerance.
 */
export function stSlackMm(boundMm: number): number {
  return stToleranceMm(PRESET_TARGETS, boundMm);
}

/** Whether an ST change is at least a bound (tolerance of the data). */
export function atLeastMm(valueMm: number, boundMm: number): boolean {
  return valueMm >= boundMm - stSlackMm(boundMm);
}

/** Whether an ST change is at most a bound (tolerance of the data). */
export function atMostMm(valueMm: number, boundMm: number): boolean {
  return valueMm <= boundMm + stSlackMm(boundMm);
}
