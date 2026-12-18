import type { EventLogEntry } from "@openresus/protocol";
import { pausedBetween } from "@openresus/timeline";
import type { PauseInterval } from "@openresus/timeline";

import { cprStartMs } from "./analysis-model.js";

/**
 * How long CPR has been going, without paused time; `undefined` when the log shows CPR off.
 *
 * @param entries - The event log.
 * @param pauses - The pauses of the run.
 * @param nowMs - The session time now.
 */
export function cprDurationMs(
  entries: readonly EventLogEntry[],
  pauses: readonly PauseInterval[],
  nowMs: number,
): number | undefined {
  const start = cprStartMs(entries);
  return start === undefined
    ? undefined
    : Math.max(0, nowMs - start - pausedBetween(pauses, start, nowMs));
}
