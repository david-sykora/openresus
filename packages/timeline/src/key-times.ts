import type { RunState } from "@openresus/protocol";

import { pauseIntervals, pausedBetween } from "./pauses.js";
import { scenarioTimes } from "./scenario-times.js";

import type { PauseInterval } from "./pauses.js";
import type { ScenarioTimes } from "./scenario-times.js";
import type { TimelineItem } from "./timeline-types.js";

/** A moment of the run that the debriefing shows as a key time. */
export interface KeyTime {
  /** The effective session time of the event. */
  readonly atMs: number;
  /** The time from the start of the run; 0 for an event from preparation. */
  readonly durationMs: number;
  /** `true` when the event happened before the run started; the panel shows "preparation". */
  readonly preparation: boolean;
}

/** The first shock: when, and with how much energy. */
export interface FirstShockKeyTime extends KeyTime {
  /** The delivered energy in joules, from the payload of the shock. */
  readonly energyJ: number;
}

/** The first adrenaline: when, and how many doses were given in all. */
export interface AdrenalineKeyTime extends KeyTime {
  /** The number of adrenaline entries that were not retracted. */
  readonly doses: number;
}

/** How many shocks were delivered, and with which energies in the order they were given. */
export interface ShockSummary {
  readonly count: number;
  readonly energiesJ: readonly number[];
}

/** The length of the run: not started, going on (up to now) or ended. */
export interface RunLength {
  /** `none` before the run started. */
  readonly kind: "none" | "running" | "ended";
  /** The length in milliseconds; 0 for `none`. */
  readonly durationMs: number;
}

/** The key times of a run (DB-01). */
export interface KeyTimes extends ScenarioTimes {
  /** The first `setFlags` that put CPR on; `null` when there is none. */
  readonly cpr: KeyTime | null;
  /** The first shock; `null` when there is none. */
  readonly firstShock: FirstShockKeyTime | null;
  /** The first adrenaline that was not retracted; `null` when there is none. */
  readonly adrenaline: AdrenalineKeyTime | null;
  /** The shocks of the run. */
  readonly shocks: ShockSummary;
  /** The first `rosc` entry that was not retracted; `null` when there is none. */
  readonly rosc: KeyTime | null;
  /** The length of the run. */
  readonly runLength: RunLength;
}

/** What the durations are measured from, and the pauses that do not count. */
interface RunClock {
  readonly startedAtMs: number | null;
  readonly pauses: readonly PauseInterval[];
}

function keyTimeOf(item: TimelineItem, clock: RunClock): KeyTime {
  const { startedAtMs, pauses } = clock;
  if (startedAtMs === null || item.timeMs < startedAtMs) {
    return { atMs: item.timeMs, durationMs: 0, preparation: true };
  }
  return {
    atMs: item.timeMs,
    durationMs: item.timeMs - startedAtMs - pausedBetween(pauses, startedAtMs, item.timeMs),
    preparation: false,
  };
}

function byTimeThenSeq(left: TimelineItem, right: TimelineItem): number {
  const byTime = left.timeMs - right.timeMs;
  return byTime === 0 ? left.seq - right.seq : byTime;
}

function isCprStart(item: TimelineItem): boolean {
  const { entry } = item;
  return entry.type === "setFlags" && entry.payload.flags.cprInProgress === true;
}

function isRecordOf(item: TimelineItem, catalogueItemId: string): boolean {
  return !item.retracted && item.record?.catalogueItemId === catalogueItemId;
}

/** The length of the run without its pauses: a pause that goes on stands at the time it began. */
function runLengthOf(run: RunState, nowMs: number): RunLength {
  if (run.startedAtMs === null) {
    return { kind: "none", durationMs: 0 };
  }
  if (run.endedAtMs !== null) {
    return {
      kind: "ended",
      durationMs: Math.max(0, run.endedAtMs - run.startedAtMs - run.pausedTotalMs),
    };
  }
  const untilMs = run.pauseStartedAtMs ?? nowMs;
  return {
    kind: "running",
    durationMs: Math.max(0, untilMs - run.startedAtMs - run.pausedTotalMs),
  };
}

function energyOf(item: TimelineItem): readonly number[] {
  return item.entry.type === "defibrillate" ? [item.entry.payload.energyJ] : [];
}

function firstShockOf(shocks: readonly TimelineItem[], clock: RunClock): FirstShockKeyTime | null {
  const first = shocks.at(0);
  const energyJ = first === undefined ? undefined : energyOf(first).at(0);
  if (first === undefined || energyJ === undefined) {
    return null;
  }
  return { ...keyTimeOf(first, clock), energyJ };
}

/**
 * The key times of a run for the debriefing (DB-01): the time to CPR, to the first shock, to the
 * first adrenaline and to ROSC, the shocks and the length of the run. Times are measured from
 * `run.startedAtMs`; an event from before the run started (or while it has not started) counts
 * with the duration 0 and is `preparation`. Retracted entries do not count, and an amended time
 * is the effective time. The paused time of the run (the `runPaused` and `runResumed` items) does
 * not count in any duration, nor in the length of the run (RP-03); `items` must therefore hold
 * those items (`foldTimeline` without a filter does). A pure function of its arguments: `nowMs`
 * is the current session time, read by the caller, and only gives the length of a run that is
 * still going on.
 *
 * @param items - The timeline, from `foldTimeline`, in any order.
 * @param run - The run of the session.
 * @param nowMs - The current session time in milliseconds.
 * @returns The key times.
 */
export function keyTimes(items: readonly TimelineItem[], run: RunState, nowMs: number): KeyTimes {
  const ordered = [...items].sort(byTimeThenSeq);
  const clock: RunClock = {
    startedAtMs: run.startedAtMs,
    pauses: pauseIntervals(items, run.endedAtMs),
  };
  const cpr = ordered.find(isCprStart);
  const shocks = ordered.filter((item) => item.entry.type === "defibrillate");
  const adrenaline = ordered.filter((item) => isRecordOf(item, "adrenaline"));
  const rosc = ordered.find((item) => isRecordOf(item, "rosc"));
  const firstAdrenaline = adrenaline[0];
  return {
    ...scenarioTimes(items),
    cpr: cpr === undefined ? null : keyTimeOf(cpr, clock),
    firstShock: firstShockOf(shocks, clock),
    adrenaline:
      firstAdrenaline === undefined
        ? null
        : { ...keyTimeOf(firstAdrenaline, clock), doses: adrenaline.length },
    shocks: { count: shocks.length, energiesJ: shocks.flatMap(energyOf) },
    rosc: rosc === undefined ? null : keyTimeOf(rosc, clock),
    runLength: runLengthOf(run, nowMs),
  };
}
