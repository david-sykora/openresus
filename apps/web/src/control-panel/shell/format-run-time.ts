import { pausedBetween } from "@openresus/timeline";
import type { PauseInterval } from "@openresus/timeline";

/** Milliseconds in one second. */
const MS_PER_SECOND = 1000;

/** Seconds in one minute. */
const SECONDS_PER_MINUTE = 60;

/** Seconds in one hour. From here the clock shows hours. */
const SECONDS_PER_HOUR = 3600;

/** Pads a count below 100 to two digits. */
function twoDigits(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Run time since the run started: `m:ss`, or `h:mm:ss` from one hour. A negative elapsed time is
 * `0:00`. The session clock is never formatted here.
 */
export function formatRunTime(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / MS_PER_SECOND));
  const hours = Math.floor(totalSeconds / SECONDS_PER_HOUR);
  const minutes = Math.floor((totalSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const seconds = totalSeconds % SECONDS_PER_MINUTE;
  const clock = `${twoDigits(minutes)}:${twoDigits(seconds)}`;
  return hours > 0 ? `${String(hours)}:${clock}` : `${String(minutes)}:${twoDigits(seconds)}`;
}

/** A run time that can be shown as a clock. */
export interface RunClockText {
  readonly kind: "run";
  readonly text: string;
}

/** An instant before the run started. The panel shows the preparation word. */
export interface BeforeRunText {
  readonly kind: "before";
}

/** A time on the run clock, or the word for a moment before the run started. */
export type ShownRunTime = RunClockText | BeforeRunText;

/**
 * The run time of a session instant, without paused time. An instant before `startedAtMs`, or a run
 * that has not started, is before the run.
 *
 * @param timeMs - The session time of the instant.
 * @param startedAtMs - The session time the run started at; `null` in preparation.
 * @param pauses - The pauses of the run; none by default.
 */
export function shownRunTime(
  timeMs: number,
  startedAtMs: number | null,
  pauses: readonly PauseInterval[] = [],
): ShownRunTime {
  if (startedAtMs === null || timeMs < startedAtMs) {
    return { kind: "before" };
  }
  return {
    kind: "run",
    text: formatRunTime(timeMs - startedAtMs - pausedBetween(pauses, startedAtMs, timeMs)),
  };
}
