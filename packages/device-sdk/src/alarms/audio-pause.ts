import { AlarmError } from "./alarm-error.js";

/** No audio pause runs. */
export interface NoAudioPause {
  readonly status: "none";
}

/** A running audio pause of a device-defined kind. */
export interface RunningAudioPause<TKind extends string = string> {
  readonly status: "running";
  /** The device's name of the pause (for example a first pause and an extended one). */
  readonly kind: TKind;
  readonly startedAtMs: number;
  readonly durationMs: number;
  /** A device may let some alarms break through this pause. */
  readonly allowsBreakthrough: boolean;
}

/** The state of the audio pause: none, or a running pause. */
export type AudioPauseState<TKind extends string = string> =
  NoAudioPause | RunningAudioPause<TKind>;

/** The state without a pause. */
export const NO_AUDIO_PAUSE: NoAudioPause = { status: "none" };

/**
 * Starts an audio pause.
 *
 * @param kind - The device's name of the pause.
 * @param startedAtMs - The clock time of the start.
 * @param durationMs - The length of the pause in milliseconds.
 * @param allowsBreakthrough - Whether some alarms may break through it.
 * @returns The running pause.
 * @throws {AlarmError} `INVALID_PAUSE` when the duration is 0 or less.
 */
export function startAudioPause<TKind extends string>(
  kind: TKind,
  startedAtMs: number,
  durationMs: number,
  allowsBreakthrough: boolean,
): RunningAudioPause<TKind> {
  if (!(durationMs > 0)) {
    throw new AlarmError(
      "INVALID_PAUSE",
      `an audio pause lasts ${String(durationMs)} ms, it must last more than 0 ms`,
    );
  }
  return { status: "running", kind, startedAtMs, durationMs, allowsBreakthrough };
}

/**
 * Cancels the audio pause.
 *
 * @returns The state without a pause.
 */
export function cancelAudioPause(): NoAudioPause {
  return NO_AUDIO_PAUSE;
}

/**
 * Whether the pause is running at a time: from its start up to, not including,
 * `startedAtMs + durationMs`.
 *
 * @param state - The pause.
 * @param nowMs - The clock time.
 * @returns `true` while the pause runs.
 */
export function isAudioPaused(state: AudioPauseState, nowMs: number): boolean {
  return state.status === "running" && nowMs < state.startedAtMs + state.durationMs;
}

/**
 * The time left of the pause.
 *
 * @param state - The pause.
 * @param nowMs - The clock time.
 * @returns The remaining milliseconds, never below 0 and never above the duration; 0 without a pause.
 */
export function remainingMs(state: AudioPauseState, nowMs: number): number {
  if (state.status === "none") {
    return 0;
  }
  return Math.min(state.durationMs, Math.max(0, state.startedAtMs + state.durationMs - nowMs));
}

/**
 * The time left of the pause in whole seconds, rounded up, for a countdown: 120 at the
 * start of a 2 min pause, 118 two seconds later, 0 at the end.
 *
 * @param state - The pause.
 * @param nowMs - The clock time.
 * @returns The remaining whole seconds.
 */
export function remainingWholeSeconds(state: AudioPauseState, nowMs: number): number {
  return Math.ceil(remainingMs(state, nowMs) / 1000);
}
