import type { PauseInterval } from "@openresus/timeline";

import { runMsAt, sessionMsAtRunMs } from "../shell/run-clock.js";
import { parseRunTime } from "./parse-run-time.js";

/** The choices of the time selector: now, ten seconds, thirty seconds, one minute ago, or a run time typed in. */
export type TimeSelection = "now" | "10s" | "30s" | "1min" | "custom";

/** The selections that are an offset from now, in the order the selector shows them. */
export const PRESET_SELECTIONS = ["now", "10s", "30s", "1min"] as const;

/** How far back each preset reaches, in milliseconds. */
const PRESET_OFFSET_MS: Readonly<Record<Exclude<TimeSelection, "custom">, number>> = {
  now: 0,
  "10s": 10_000,
  "30s": 30_000,
  "1min": 60_000,
};

/** What the instructor chose: a selection and, for `custom`, the text typed into the run-time field. */
export interface TimeChoice {
  readonly selection: TimeSelection;
  readonly customText: string;
}

/** The choice every entry starts from: now. */
export const NOW_CHOICE: TimeChoice = { selection: "now", customText: "" };

/** A time that can be sent. `atMs` is `undefined` for "now": the session stamps the command itself. */
export interface UsableEntryTime {
  readonly kind: "ok";
  /** The session time to send as `occurredAtMs` / `atMs`; none for "now". */
  readonly atMs: number | undefined;
  /** The offset reached back before the start of the run and was set to the start (not in preparation). */
  readonly clamped: boolean;
}

/** Why a typed run time cannot be used. */
export type UnusableReason = "empty" | "format" | "range" | "preparation";

/** A time that cannot be sent, with the reason for the field. */
export interface UnusableEntryTime {
  readonly kind: "invalid";
  readonly reason: UnusableReason;
}

/** The session time of an entry, or why there is none. */
export type EntryTime = UsableEntryTime | UnusableEntryTime;

/**
 * The session time an entry is written with.
 *
 * - "Now" sends no time: the session uses the time of the command, so a client clock that is a few
 *   milliseconds ahead of the session cannot make the command late.
 * - An offset is the current run time minus 10, 30 or 60 seconds, never before the start of the
 *   run (`clamped` says so). In preparation (`startedAtMs` is `null`) it is clamped at the session
 *   time 0.
 * - A typed run time `m:ss` is between 0 and the current run time; there is none in preparation.
 * - Run times leave out the paused time: an offset or a typed time that lies behind a pause is
 *   moved by the length of the pause.
 *
 * A pure function: `nowMs` is the session time read by the caller.
 *
 * @param choice - The selection and the typed text.
 * @param nowMs - The current session time in milliseconds.
 * @param startedAtMs - The session time the run started at; `null` in preparation.
 * @param pauses - The pauses of the run; none by default.
 * @returns The time to send, or why the choice is unusable.
 */
export function resolveEntryTime(
  choice: TimeChoice,
  nowMs: number,
  startedAtMs: number | null,
  pauses: readonly PauseInterval[] = [],
): EntryTime {
  if (choice.selection === "custom") {
    return resolveTypedTime(choice.customText, nowMs, startedAtMs, pauses);
  }
  const offsetMs = PRESET_OFFSET_MS[choice.selection];
  if (offsetMs === 0) {
    return { kind: "ok", atMs: undefined, clamped: false };
  }
  if (startedAtMs === null) {
    return { kind: "ok", atMs: Math.max(0, Math.floor(nowMs) - offsetMs), clamped: false };
  }
  const clock = { startedAtMs, endedAtMs: null, pauses };
  const targetRunMs = runMsAt(clock, Math.floor(nowMs)) - offsetMs;
  return {
    kind: "ok",
    atMs: sessionMsAtRunMs(clock, Math.max(0, targetRunMs)),
    clamped: targetRunMs < 0,
  };
}

function resolveTypedTime(
  text: string,
  nowMs: number,
  startedAtMs: number | null,
  pauses: readonly PauseInterval[],
): EntryTime {
  if (startedAtMs === null) {
    return { kind: "invalid", reason: "preparation" };
  }
  if (text.trim() === "") {
    return { kind: "invalid", reason: "empty" };
  }
  const runMs = parseRunTime(text);
  if (runMs === undefined) {
    return { kind: "invalid", reason: "format" };
  }
  const clock = { startedAtMs, endedAtMs: null, pauses };
  if (runMs > runMsAt(clock, Math.floor(nowMs))) {
    return { kind: "invalid", reason: "range" };
  }
  return { kind: "ok", atMs: sessionMsAtRunMs(clock, runMs), clamped: false };
}
