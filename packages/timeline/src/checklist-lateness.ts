import type { ChecklistItem } from "@openresus/protocol";

import { pauseIntervals, pausedBetween } from "./pauses.js";

import type { PauseInterval } from "./pauses.js";
import type { TimelineItem } from "./timeline-types.js";

/** Whether a met criterion came after its deadline, and by how much. */
export interface Lateness {
  /** `true` when the criterion was met after its `phaseEntry` deadline. */
  readonly late: boolean;
  /** Milliseconds of run time past the deadline; `null` unless `late`. */
  readonly lateByMs: number | null;
}

/** What a criterion without a `phaseEntry` deadline, or one that is not met, has. */
export const NOT_LATE: Lateness = { late: false, lateByMs: null };

/** The entries `scenarioPhaseEntered` of the items, as `[phase id, effective time]` in time order. */
function phaseEntries(items: readonly TimelineItem[]): readonly (readonly [string, number])[] {
  return items.flatMap((item): readonly (readonly [string, number])[] => {
    const { entry } = item;
    return entry.type === "scenarioPhaseEntered" ? [[entry.payload.toPhaseId, item.timeMs]] : [];
  });
}

/**
 * The time a phase was entered, as seen from the time something was met: the latest
 * `scenarioPhaseEntered` of that phase at or before it. `undefined` when the phase has no entry
 * or was entered only after that time (a phase can be entered again by a jump).
 */
function phaseEnteredBefore(
  entries: readonly (readonly [string, number])[],
  phaseId: string,
  atMs: number,
): number | undefined {
  return entries
    .filter(([id, timeMs]) => id === phaseId && timeMs <= atMs)
    .reduce<number | undefined>(
      (latest, [, timeMs]) => Math.max(latest ?? timeMs, timeMs),
      undefined,
    );
}

/** Evaluates the `phaseEntry` deadlines of a checklist against the timeline of a run. */
export interface LatenessReader {
  /**
   * @param criterion - A criterion of the checklist.
   * @param metAtMs - The effective time the criterion was met at; `null` when it is not met.
   * @returns Whether it is late.
   */
  readonly of: (criterion: ChecklistItem, metAtMs: number | null) => Lateness;
}

/**
 * Prepares the reading of lateness (SC-05) for one timeline: a `phaseEntry` deadline is measured
 * from the `scenarioPhaseEntered` entry of its phase, in run time (the paused time between the
 * entry and the moment the criterion was met does not count). A criterion without such a deadline,
 * a criterion that is not met, a phase without an entry (the deadline is unresolved) and a
 * criterion met before its phase was entered are never late.
 *
 * @param items - The timeline from `foldTimeline`.
 * @returns A reader with the pauses and phase entries of the run computed once.
 */
export function latenessReader(items: readonly TimelineItem[]): LatenessReader {
  const entries = phaseEntries(items);
  const pauses: readonly PauseInterval[] = pauseIntervals(items, null);
  return {
    of: (criterion, metAtMs): Lateness => {
      const { deadline } = criterion;
      if (metAtMs === null || deadline?.kind !== "withinMs" || deadline.from !== "phaseEntry") {
        return NOT_LATE;
      }
      const enteredMs = phaseEnteredBefore(entries, deadline.phaseId, metAtMs);
      if (enteredMs === undefined) {
        return NOT_LATE;
      }
      const elapsedMs = metAtMs - enteredMs - pausedBetween(pauses, enteredMs, metAtMs);
      return elapsedMs > deadline.ms ? { late: true, lateByMs: elapsedMs - deadline.ms } : NOT_LATE;
    },
  };
}
