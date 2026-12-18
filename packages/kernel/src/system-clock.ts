// This is the only file in the project allowed to touch real time and real
// timers, including the wall clock (see the TS-40 override in eslint.config.js).
import { createTimerHandle } from "./timer-handle.js";
import { assertValidDelay, assertValidPeriod } from "./timer-validation.js";

import type { Clock, TimerCallback } from "./clock.js";
import type { TimerHandle } from "./timer-handle.js";
import type { WallClock } from "./wall-clock.js";

/**
 * Constant added to `performance.now()` so that `Clock.now()` of the system
 * clock is always greater than 0.
 */
const POSITIVE_OFFSET_MS = 1;

type NativeTimer = ReturnType<typeof setTimeout>;

function createSystemClock(): Clock {
  const natives = new WeakMap<TimerHandle, NativeTimer>();

  const register = (native: NativeTimer): TimerHandle => {
    const handle = createTimerHandle();
    natives.set(handle, native);
    return handle;
  };

  const cancel = (handle: TimerHandle, clear: (native: NativeTimer) => void): void => {
    const native = natives.get(handle);
    if (native !== undefined) {
      natives.delete(handle);
      clear(native);
    }
  };

  return {
    now: (): number => performance.now() + POSITIVE_OFFSET_MS,
    setTimeout: (callback: TimerCallback, delayMs: number): TimerHandle => {
      assertValidDelay(delayMs);
      return register(setTimeout(callback, delayMs));
    },
    clearTimeout: (handle: TimerHandle): void => {
      cancel(handle, clearTimeout);
    },
    setInterval: (callback: TimerCallback, periodMs: number): TimerHandle => {
      assertValidPeriod(periodMs);
      return register(setInterval(callback, periodMs));
    },
    clearInterval: (handle: TimerHandle): void => {
      cancel(handle, clearInterval);
    },
  };
}

/**
 * The real clock: `now()` is `performance.now()` plus a constant offset (so it
 * is always positive and never decreases), timers come from the global timer
 * functions.
 *
 * Use it only at the application edge (server start-up, web app start-up) and
 * pass it down as a `Clock`. Domain code and tests must not import it.
 */
export const systemClock: Clock = createSystemClock();

/**
 * The real wall clock: `nowEpochMs()` is `Date.now()` and `nowIso()` formats
 * the same instant. Unlike {@link systemClock} it follows the calendar, so it
 * can jump when the host suspends or its time is corrected.
 *
 * Use it only at the application edge and pass it down as a `WallClock`.
 * Domain code and tests must not import it.
 */
export const systemWallClock: WallClock = {
  nowEpochMs: (): number => Date.now(),
  nowIso: (): string => new Date(Date.now()).toISOString(),
};
