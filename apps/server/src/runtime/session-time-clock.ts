import type { Clock, TimerCallback, TimerHandle } from "@openresus/kernel";

import type { SessionTime } from "../realtime/session-time.js";

/**
 * The clock the patient model reads: `now()` is the session time in
 * milliseconds, as the model expects, and the timers are those of the
 * injected clock.
 *
 * @param time - The session's time base.
 * @param timers - The injected clock that runs the timers.
 * @returns A clock whose time is the session time.
 */
export function createSessionTimeClock(time: SessionTime, timers: Clock): Clock {
  return {
    now: (): number => time.now(),
    setTimeout: (callback: TimerCallback, delayMs: number): TimerHandle =>
      timers.setTimeout(callback, delayMs),
    clearTimeout: (handle: TimerHandle): void => {
      timers.clearTimeout(handle);
    },
    setInterval: (callback: TimerCallback, periodMs: number): TimerHandle =>
      timers.setInterval(callback, periodMs),
    clearInterval: (handle: TimerHandle): void => {
      timers.clearInterval(handle);
    },
  };
}
