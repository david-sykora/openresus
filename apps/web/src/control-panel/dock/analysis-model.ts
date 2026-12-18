import type { EventLogEntry } from "@openresus/protocol";
import { pausedBetween } from "@openresus/timeline";
import type { PauseInterval } from "@openresus/timeline";

/** From this time since the last analysis a new one is due. */
export const ANALYSIS_DUE_MS = 120_000;

/** From this time since the last analysis the row warns. */
export const ANALYSIS_WARN_MS = 105_000;

/** What the analysis row looks like. */
export type AnalysisPhase = "off" | "counting" | "warn" | "due";

/** What the counter counts from: the last analysis, or the start of CPR when there is none yet. */
export type AnalysisSource = "analysis" | "cpr";

/** The analysis row of the dock. */
export interface AnalysisView {
  readonly phase: AnalysisPhase;
  /** Run time since the last analysis or the CPR start, paused time excluded; 0 while `off`. */
  readonly elapsedMs: number;
  readonly source: AnalysisSource;
  /** How much of the 2:00 limit has passed, from 0 to 1. */
  readonly progress: number;
}

/** The inputs of {@link analysisView}. */
export interface AnalysisInput {
  /** The patient flag: CPR is in progress. */
  readonly cprOn: boolean;
  /** The event log. */
  readonly entries: readonly EventLogEntry[];
  /** The pauses of the run, whose time is left out. */
  readonly pauses: readonly PauseInterval[];
  /** The session time now (the frozen run time while an open pause is in `pauses`). */
  readonly nowMs: number;
}

/**
 * The session time CPR was started at: the last `setFlags` that put CPR on, with no `setFlags`
 * that put it off after it. `undefined` when the log shows CPR off.
 *
 * @param entries - The event log.
 */
export function cprStartMs(entries: readonly EventLogEntry[]): number | undefined {
  let start: number | undefined;
  for (const entry of [...entries].sort((left, right) => left.seq - right.seq)) {
    if (entry.type !== "setFlags") {
      continue;
    }
    const wanted = entry.payload.flags.cprInProgress;
    if (wanted === true && start === undefined) {
      start = entry.sessionTimeMs;
    } else if (wanted === false) {
      start = undefined;
    }
  }
  return start;
}

function lastAnalysisMs(
  entries: readonly EventLogEntry[],
  notBeforeMs: number,
): number | undefined {
  const times = entries
    .filter((entry) => entry.type === "rhythmAnalysed" && entry.sessionTimeMs >= notBeforeMs)
    .map((entry) => entry.sessionTimeMs);
  return times.length === 0 ? undefined : Math.max(...times);
}

function phaseOf(elapsedMs: number): AnalysisPhase {
  if (elapsedMs >= ANALYSIS_DUE_MS) {
    return "due";
  }
  return elapsedMs >= ANALYSIS_WARN_MS ? "warn" : "counting";
}

/**
 * The analysis row: off while CPR is off; while CPR is on it counts from the last
 * `rhythmAnalysed` at or after the CPR start (RP-04), or from the CPR start when there is none.
 * The time leaves out paused time; it turns to a warning from 1:45 and to "due" from 2:00.
 *
 * @param input - The flag, the log, the pauses and the time now.
 */
export function analysisView(input: AnalysisInput): AnalysisView {
  const start = input.cprOn ? cprStartMs(input.entries) : undefined;
  if (start === undefined) {
    return { phase: "off", elapsedMs: 0, source: "cpr", progress: 0 };
  }
  const analysed = lastAnalysisMs(input.entries, start);
  const from = analysed ?? start;
  const elapsedMs = Math.max(
    0,
    input.nowMs - from - pausedBetween(input.pauses, from, input.nowMs),
  );
  return {
    phase: phaseOf(elapsedMs),
    elapsedMs,
    source: analysed === undefined ? "cpr" : "analysis",
    progress: Math.min(1, elapsedMs / ANALYSIS_DUE_MS),
  };
}
