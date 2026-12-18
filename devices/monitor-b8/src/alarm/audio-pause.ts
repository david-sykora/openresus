import {
  cancelAudioPause,
  isAudioPaused,
  remainingWholeSeconds,
  startAudioPause,
} from "@openresus/device-sdk/alarms";
import type { AudioPauseState, RunningAudioPause } from "@openresus/device-sdk/alarms";

/**
 * The kinds of the audio pause (05, "Audio pause"): `first` is the 2 min pause of the first press
 * (`pauseFirst`), `extended` the pause of the second press or of a press in advance
 * (`pauseExtended`), `all5` the pause of `Pause All Audio for 5 min` (`pauseAll5`).
 */
export type PauseKind = "first" | "extended" | "all5";

/** The audio pause of MonitorB8: the SDK state with the kinds above. */
export type DevicePause = AudioPauseState<PauseKind>;

/** A running pause of MonitorB8. */
export type RunningPause = RunningAudioPause<PauseKind>;

/** The length of the first pause (B8-ALM-120). */
export const FIRST_PAUSE_MS = 120_000;

/** The length of `Pause All Audio for 5 min` (B8-ALM-132). */
export const PAUSE_ALL_MS = 300_000;

const MS_PER_MINUTE = 60_000;
const SECONDS_PER_MINUTE = 60;

/**
 * Whether a pause runs (state, not time): the pause ends by its own event at `0:00` (B8-ALM-128).
 *
 * @param pause - The pause.
 * @returns `true` for a running pause.
 */
export function isRunning(pause: DevicePause): pause is RunningPause {
  return pause.status === "running";
}

/**
 * The first pause (B8-ALM-120): 2 min from the press, breakthrough allowed (B8-ALM-141).
 *
 * @param nowMs - The time of the press.
 * @returns The pause.
 */
export function firstPause(nowMs: number): RunningPause {
  return startAudioPause("first", nowMs, FIRST_PAUSE_MS, true);
}

/**
 * The pause of the second press or of a press in advance (B8-ALM-125, B8-ALM-126, B8-SET-228):
 * `alarms.pauseExtendedMin` from the press, breakthrough allowed.
 *
 * @param nowMs - The time of the press.
 * @param minutes - `alarms.pauseExtendedMin`.
 * @returns The pause.
 */
export function extendedPause(nowMs: number, minutes: number): RunningPause {
  return startAudioPause("extended", nowMs, minutes * MS_PER_MINUTE, true);
}

/**
 * `Pause All Audio for 5 min` (B8-ALM-132): 5 min from the selection, no breakthrough (B8-ALM-143).
 *
 * @param nowMs - The time of the selection.
 * @returns The pause.
 */
export function allPause(nowMs: number): RunningPause {
  return startAudioPause("all5", nowMs, PAUSE_ALL_MS, false);
}

/**
 * The state without a pause.
 *
 * @returns The state.
 */
export function noPause(): DevicePause {
  return cancelAudioPause();
}

/**
 * Whether a running pause has reached `0:00` at a time (B8-ALM-128).
 *
 * @param pause - The pause.
 * @param nowMs - The time of the clock.
 * @returns `true` for a running pause whose time is up.
 */
export function pauseIsOver(pause: DevicePause, nowMs: number): boolean {
  return isRunning(pause) && !isAudioPaused(pause, nowMs);
}

/**
 * The time at which a running pause ends (B8-ALM-128).
 *
 * @param pause - The pause.
 * @returns The clock time, or `undefined` without a pause.
 */
export function pauseEndsAtMs(pause: DevicePause): number | undefined {
  return isRunning(pause) ? pause.startedAtMs + pause.durationMs : undefined;
}

/**
 * The countdown `m:ss` of a running pause (B8-ALM-131): the remaining whole seconds rounded up,
 * `2:00` at the press and up to 999 ms after it, `1:58` two seconds after it.
 *
 * @param pause - The pause.
 * @param nowMs - The time of the clock.
 * @returns The text, or `undefined` without a pause.
 */
export function countdownText(pause: DevicePause, nowMs: number): string | undefined {
  if (!isRunning(pause)) {
    return undefined;
  }
  const seconds = remainingWholeSeconds(pause, nowMs);
  const rest = String(seconds % SECONDS_PER_MINUTE).padStart(2, "0");
  return `${String(Math.floor(seconds / SECONDS_PER_MINUTE))}:${rest}`;
}

/**
 * The next time the countdown changes: the next whole second after the start of the pause.
 *
 * @param pause - The pause.
 * @param nowMs - The time of the clock.
 * @returns A time after `nowMs`, or `undefined` without a pause.
 */
export function nextCountdownEdgeMs(pause: DevicePause, nowMs: number): number | undefined {
  if (!isRunning(pause)) {
    return undefined;
  }
  const passed = Math.floor((nowMs - pause.startedAtMs) / 1000);
  return pause.startedAtMs + (Math.max(0, passed) + 1) * 1000;
}
