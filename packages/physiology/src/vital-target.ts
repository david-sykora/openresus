/** How a vital moves from its start value to its target. */
export type VitalEasing = "linear" | "easeInOut";

/**
 * A vital that moves from `from` to `to` between `startMs` and
 * `startMs + durationMs` (session time, milliseconds). Before `startMs` the
 * value is `from`; from the end on it is `to`. A duration of 0 jumps to `to`
 * at `startMs`.
 */
export interface VitalTarget {
  /** Value at the start of the transition. */
  readonly from: number;
  /** Value at the end of the transition. */
  readonly to: number;
  /** Session time at which the transition starts, in milliseconds. */
  readonly startMs: number;
  /** Length of the transition in milliseconds; 0 changes the value at once. */
  readonly durationMs: number;
  /** Shape of the transition. */
  readonly easing: VitalEasing;
}

/** When and how a new transition runs. */
export interface TransitionSpec {
  /** Session time at which the transition starts, in milliseconds. */
  readonly startMs: number;
  /** Length of the transition in milliseconds; 0 changes the value at once. */
  readonly durationMs: number;
  /** Shape of the transition. */
  readonly easing: VitalEasing;
}

/** Easing of every transition that does not name one. */
export const DEFAULT_EASING: VitalEasing = "linear";

/**
 * Transition specification of a change that happens at once.
 *
 * @param startMs - Session time of the change, in milliseconds.
 * @returns A specification with duration 0.
 */
export function immediateTransition(startMs: number): TransitionSpec {
  return { startMs, durationMs: 0, easing: DEFAULT_EASING };
}

/**
 * A vital that holds `value` from `startMs` on.
 *
 * @param value - The value to hold.
 * @param startMs - Session time the value is set, in milliseconds.
 * @returns A target whose start and end value are `value`.
 */
export function steadyTarget(value: number, startMs: number): VitalTarget {
  return { from: value, to: value, startMs, durationMs: 0, easing: DEFAULT_EASING };
}

/**
 * Shapes a progress between 0 and 1 with an easing.
 *
 * @param easing - The easing; `easeInOut` is the smooth step `3p^2 - 2p^3`.
 * @param progress - Linear progress from 0 to 1.
 * @returns Eased progress from 0 to 1.
 */
export function easeProgress(easing: VitalEasing, progress: number): number {
  switch (easing) {
    case "linear":
      return progress;
    case "easeInOut":
      return progress * progress * (3 - 2 * progress);
  }
}

/**
 * Value of a vital at a session time. The result never leaves the range
 * between `from` and `to`. It is not rounded.
 *
 * @param target - The vital target.
 * @param atMs - Session time to evaluate at, in milliseconds.
 * @returns The interpolated value.
 */
export function evaluateVital(target: VitalTarget, atMs: number): number {
  if (atMs < target.startMs) {
    return target.from;
  }
  const elapsedMs = atMs - target.startMs;
  if (elapsedMs >= target.durationMs) {
    return target.to;
  }
  const value =
    target.from +
    (target.to - target.from) * easeProgress(target.easing, elapsedMs / target.durationMs);
  // Floating-point rounding must not push the value past an end of the range.
  return Math.min(
    Math.max(value, Math.min(target.from, target.to)),
    Math.max(target.from, target.to),
  );
}

/**
 * Starts a new transition from where the vital is now, so a change in the
 * middle of a trend never makes the value jump (unless the duration is 0).
 *
 * @param target - The current target of the vital.
 * @param to - The new end value.
 * @param transition - When and how the transition runs; its start is "now".
 * @returns The new target.
 */
export function retarget(target: VitalTarget, to: number, transition: TransitionSpec): VitalTarget {
  return {
    from: evaluateVital(target, transition.startMs),
    to,
    startMs: transition.startMs,
    durationMs: transition.durationMs,
    easing: transition.easing,
  };
}
