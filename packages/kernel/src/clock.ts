import type { TimerHandle } from "./timer-handle.js";

/** Function run when a timer fires. Takes no arguments, result is ignored. */
export type TimerCallback = () => void;

/**
 * Injected time source. All domain code gets time and timers from a `Clock`
 * instead of from `Date`, `performance` or the global timer functions (TS-40).
 *
 * The shape of `setTimeout` and `clearTimeout` is assignable to the `clock`
 * option of XState actors.
 *
 * Delays and periods are in milliseconds. Implementations throw a
 * `KernelError` with code `INVALID_DELAY` for a negative or non-finite delay,
 * and for an interval period that is not greater than zero.
 */
export interface Clock {
  /**
   * Current time in milliseconds. Monotonic within one clock: never decreases.
   * The origin is arbitrary; only differences are meaningful.
   */
  now(): number;

  /**
   * Runs `callback` once after `delayMs`.
   *
   * @param callback - Function to run.
   * @param delayMs - Delay in milliseconds, finite and at least 0.
   * @returns Handle for {@link Clock.clearTimeout}.
   */
  setTimeout(callback: TimerCallback, delayMs: number): TimerHandle;

  /**
   * Cancels a timer created by {@link Clock.setTimeout}. Does nothing when the
   * timer already fired or was cleared.
   *
   * @param handle - Handle returned by `setTimeout`.
   */
  clearTimeout(handle: TimerHandle): void;

  /**
   * Runs `callback` repeatedly, every `periodMs`.
   *
   * @param callback - Function to run.
   * @param periodMs - Period in milliseconds, finite and greater than 0.
   * @returns Handle for {@link Clock.clearInterval}.
   */
  setInterval(callback: TimerCallback, periodMs: number): TimerHandle;

  /**
   * Cancels a timer created by {@link Clock.setInterval}. Does nothing when
   * the timer was already cleared.
   *
   * @param handle - Handle returned by `setInterval`.
   */
  clearInterval(handle: TimerHandle): void;
}

/**
 * Deterministic {@link Clock} for tests: time only moves when the test says so.
 *
 * Timers fire in due-time order, ties in scheduling order. Inside a callback
 * `now()` equals the due time of the timer being run. Callbacks may schedule
 * and clear timers, but must not move time themselves: `advanceBy`,
 * `advanceTo` and `runAll` throw `REENTRANT_ADVANCE` when called from a
 * callback (otherwise `now()` could go backwards).
 */
export interface FakeClock extends Clock {
  /**
   * Moves time forward by `ms`, firing every timer that becomes due, in order.
   * Timers scheduled by callbacks fire within the same call if they are due.
   *
   * @param ms - Amount to advance, finite and at least 0.
   * @throws {KernelError} `REENTRANT_ADVANCE` when called from inside a timer
   *   callback of this clock.
   */
  advanceBy(ms: number): void;

  /**
   * Moves time forward to the absolute time `ms`, firing every timer that
   * becomes due, in order.
   *
   * @param ms - Target time, finite and not before `now()`.
   * @throws {KernelError} `REENTRANT_ADVANCE` when called from inside a timer
   *   callback of this clock.
   */
  advanceTo(ms: number): void;

  /**
   * Fires pending timers (advancing time to each due time) until none are
   * left. Intervals never run out, so a pending interval ends in an error.
   *
   * @param maxTimers - Maximum number of timer firings allowed. Defaults to
   *   {@link DEFAULT_RUN_ALL_LIMIT}. Throws `TIMER_LIMIT_EXCEEDED` when more
   *   timers would fire.
   * @throws {KernelError} `REENTRANT_ADVANCE` when called from inside a timer
   *   callback of this clock.
   */
  runAll(maxTimers?: number): void;

  /** Number of timers that are scheduled and not yet fired or cleared. */
  pendingTimerCount(): number;
}

/** Default value of the `maxTimers` argument of {@link FakeClock.runAll}. */
export const DEFAULT_RUN_ALL_LIMIT = 10_000;
