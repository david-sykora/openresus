import type { RunState } from "@openresus/protocol";

import { formatRunTime } from "../shell/format-run-time.js";
import { runElapsedMs } from "../shell/run-clock.js";

/** Milliseconds in one second. */
const MS_PER_SECOND = 1000;

/**
 * The scenario time now. The scenario clock is the simulation time of the run, counted from its
 * start, so it is the run time of the panel: the session time of the injected clock (synchronised
 * with the server) minus the start and the pauses. It stands still while the run is paused and
 * after it ended.
 *
 * @param run - `session:state.run`, or `undefined` before the first state.
 * @param nowMs - The session time now.
 * @returns Milliseconds of scenario time; 0 before the run started.
 */
export function liveScenarioMs(run: RunState | undefined, nowMs: number): number {
  return run === undefined ? 0 : runElapsedMs(run, nowMs);
}

/**
 * What is left of a time the server counted down when it sent the view.
 *
 * @param sentAtMs - `scenarioMs` of the view.
 * @param leftAtSendMs - The time left at that moment (`countdownMs`, `remainingMs`).
 * @param liveMs - The scenario time now.
 * @returns The time left now, never below 0 and never above what the server sent.
 */
export function leftNowMs(sentAtMs: number, leftAtSendMs: number, liveMs: number): number {
  const sinceSend = Math.max(0, liveMs - sentAtMs);
  return Math.max(0, leftAtSendMs - sinceSend);
}

/**
 * The elapsed share of a time transition now, from the share and the time left the server sent.
 *
 * @param shareAtSend - `progress` of the view, 0 to 1.
 * @param leftAtSendMs - `countdownMs` of the view.
 * @param leftNow - The time left now ({@link leftNowMs}).
 * @returns The share from 0 to 1; 1 when nothing is left.
 */
export function elapsedShareNow(
  shareAtSend: number,
  leftAtSendMs: number,
  leftNow: number,
): number {
  if (leftNow <= 0 || shareAtSend >= 1) {
    return 1;
  }
  const totalMs = leftAtSendMs / (1 - shareAtSend);
  return totalMs <= 0 ? 1 : Math.min(1, Math.max(shareAtSend, 1 - leftNow / totalMs));
}

/**
 * A countdown as `m:ss`. A part of a second counts as the whole second, so the countdown shows
 * 0:00 only when nothing is left.
 *
 * @param ms - The time left.
 */
export function countdownText(ms: number): string {
  return formatRunTime(Math.ceil(Math.max(0, ms) / MS_PER_SECOND) * MS_PER_SECOND);
}
