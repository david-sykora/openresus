import type { PhaseEntryCause, LocalizedText, ScenarioEndCause } from "@openresus/protocol";

import type { TimelineItem } from "./timeline-types.js";

/** A phase of a scenario as the run entered it; a phase entered twice is two instances. */
export interface PhaseInstance {
  readonly phaseId: string;
  /** The title the server wrote into the entry, in every language; `null` for an entry without one. */
  readonly title: LocalizedText | null;
  /** The effective session time the phase was entered at. */
  readonly enteredAtMs: number;
  /** The session time the phase was left at (the next phase, or the end of the scenario); `null` while it goes on. */
  readonly leftAtMs: number | null;
  readonly cause: PhaseEntryCause;
}

/** How and when the scenario ended. */
export interface ScenarioEnd {
  readonly atMs: number;
  readonly cause: ScenarioEndCause;
}

/** What the log says about the course of a scenario (DB-01). */
export interface ScenarioTimes {
  /** The session time of the first phase (`scenarioPhaseEntered` with the cause `start`); `null` without a scenario. */
  readonly scenarioStartMs: number | null;
  /** The phases in the order they were entered. */
  readonly phases: readonly PhaseInstance[];
  /** The end of the scenario; `null` while it goes on and without a scenario. */
  readonly scenarioEnd: ScenarioEnd | null;
  /** The session times the patient was changed by hand during the scenario. */
  readonly overrides: readonly number[];
}

function byTimeThenSeq(left: TimelineItem, right: TimelineItem): number {
  const byTime = left.timeMs - right.timeMs;
  return byTime === 0 ? left.seq - right.seq : byTime;
}

function endOf(ordered: readonly TimelineItem[]): ScenarioEnd | null {
  const last = ordered.filter((item) => item.entry.type === "scenarioEnded").at(-1);
  return last?.entry.type === "scenarioEnded"
    ? { atMs: last.timeMs, cause: last.entry.payload.cause }
    : null;
}

function phasesOf(
  ordered: readonly TimelineItem[],
  end: ScenarioEnd | null,
): readonly PhaseInstance[] {
  const entered = ordered.flatMap((item) =>
    item.entry.type === "scenarioPhaseEntered" ? [{ item, payload: item.entry.payload }] : [],
  );
  return entered.map(({ item, payload }, index) => ({
    phaseId: payload.toPhaseId,
    title: payload.toTitle ?? null,
    enteredAtMs: item.timeMs,
    leftAtMs: entered.at(index + 1)?.item.timeMs ?? end?.atMs ?? null,
    cause: payload.cause,
  }));
}

/**
 * The course of a scenario from the log (DB-01): when it started, the phases that were entered with
 * their times and titles, how it ended and when the patient was changed by hand. A log without
 * scenario entries gives no start, no phases and no end.
 *
 * @param items - The timeline, from `foldTimeline`, in any order.
 * @returns The times.
 */
export function scenarioTimes(items: readonly TimelineItem[]): ScenarioTimes {
  const ordered = [...items].sort(byTimeThenSeq);
  const end = endOf(ordered);
  const phases = phasesOf(ordered, end);
  return {
    scenarioStartMs: phases.find((phase) => phase.cause === "start")?.enteredAtMs ?? null,
    phases,
    scenarioEnd: end,
    overrides: ordered
      .filter((item) => item.entry.type === "scenarioPatientOverridden")
      .map((item) => item.timeMs),
  };
}
