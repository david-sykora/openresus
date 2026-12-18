import { ECG_LEADS } from "@openresus/waveforms";
import type { EcgLead } from "@openresus/waveforms";

import type { LeadOffInterval } from "./twelve-lead-types.js";

/** From this time on, exactly these leads are unusable. */
export interface LeadOffChange {
  /** Session time of the change in milliseconds. */
  readonly atMs: number;
  /** The unusable leads, in the order of `ECG_LEADS`, without repeats. */
  readonly leads: readonly EcgLead[];
}

/**
 * The leads in the order of `ECG_LEADS` without repeats.
 *
 * @param leads - Any list of leads.
 * @returns The distinct leads in display order.
 */
export function orderedLeads(leads: readonly EcgLead[]): readonly EcgLead[] {
  return ECG_LEADS.filter((lead) => leads.includes(lead));
}

/**
 * Whether two lists of leads hold the same leads.
 *
 * @param left - Leads in display order.
 * @param right - Leads in display order.
 * @returns `true` when equal.
 */
export function sameLeads(left: readonly EcgLead[], right: readonly EcgLead[]): boolean {
  return left.length === right.length && left.every((lead, index) => lead === right.at(index));
}

/** An interval whose end grows while the lead stays off over consecutive changes. */
interface GrowingInterval {
  readonly lead: EcgLead;
  readonly fromMs: number;
  toMs: number;
}

function appendInterval(
  intervals: GrowingInterval[],
  lead: EcgLead,
  fromMs: number,
  toMs: number,
): void {
  const previous = intervals.findLast((interval) => interval.lead === lead);
  if (previous?.toMs === fromMs) {
    previous.toMs = toMs;
    return;
  }
  intervals.push({ lead, fromMs, toMs });
}

/**
 * The lead-off intervals inside a window: each change is in force until the next one, and an
 * interval that continues over several changes is one interval.
 *
 * @param changes - The changes, oldest first.
 * @param windowStartMs - Start of the window in milliseconds.
 * @param windowEndMs - End of the window in milliseconds, exclusive.
 * @returns The intervals clipped to the window, by lead in display order and then by time.
 */
export function leadOffIntervals(
  changes: readonly LeadOffChange[],
  windowStartMs: number,
  windowEndMs: number,
): readonly LeadOffInterval[] {
  const intervals: GrowingInterval[] = [];
  changes.forEach((change, index) => {
    const fromMs = Math.max(change.atMs, windowStartMs);
    const toMs = Math.min(changes[index + 1]?.atMs ?? windowEndMs, windowEndMs);
    if (fromMs < toMs) {
      change.leads.forEach((lead) => {
        appendInterval(intervals, lead, fromMs, toMs);
      });
    }
  });
  return ECG_LEADS.flatMap((lead) => intervals.filter((interval) => interval.lead === lead));
}

/**
 * Drops the changes that ended before a cut, keeping the one in force at it.
 *
 * @param changes - The changes, oldest first.
 * @param cutMs - Session time in milliseconds.
 * @returns The changes from the one in force at `cutMs` on.
 */
export function pruneLeadOff(
  changes: readonly LeadOffChange[],
  cutMs: number,
): readonly LeadOffChange[] {
  const inForce = changes.findLastIndex((change) => change.atMs <= cutMs);
  return inForce <= 0 ? changes : changes.slice(inForce);
}
