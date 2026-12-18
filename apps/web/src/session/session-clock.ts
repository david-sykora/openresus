import type { ReadonlySignal } from "@openresus/device-sdk";
import type { Clock, TimerCallback, TimerHandle } from "@openresus/kernel";

/**
 * A {@link Clock} that tells session time: the base clock plus the estimated
 * offset to the server. Timers are the base clock's, because a delay is
 * a duration and does not depend on the offset.
 *
 * `now()` never decreases, as the `Clock` contract demands, even when a new
 * offset estimate is lower than the previous one: it then stands still until
 * the base clock has caught up.
 *
 * @param baseClock - The local clock the offset was measured against.
 * @param offsetMs - Signal of the offset in milliseconds (session time minus base time).
 */
export function createSessionClock(baseClock: Clock, offsetMs: ReadonlySignal<number>): Clock {
  let latest = Number.NEGATIVE_INFINITY;
  return {
    now(): number {
      latest = Math.max(latest, baseClock.now() + offsetMs());
      return latest;
    },
    setTimeout(callback: TimerCallback, delayMs: number): TimerHandle {
      return baseClock.setTimeout(callback, delayMs);
    },
    clearTimeout(handle: TimerHandle): void {
      baseClock.clearTimeout(handle);
    },
    setInterval(callback: TimerCallback, periodMs: number): TimerHandle {
      return baseClock.setInterval(callback, periodMs);
    },
    clearInterval(handle: TimerHandle): void {
      baseClock.clearInterval(handle);
    },
  };
}
