import { DEFAULT_RUN_ALL_LIMIT } from "./clock.js";
import { KernelError } from "./kernel-error.js";
import { createTimerHandle } from "./timer-handle.js";
import { assertValidDelay, assertValidPeriod } from "./timer-validation.js";

import type { FakeClock, TimerCallback } from "./clock.js";
import type { TimerHandle } from "./timer-handle.js";

interface FakeTimer {
  readonly callback: TimerCallback;
  /** Repeat period in ms, or `undefined` for a one-shot timer. */
  readonly periodMs: number | undefined;
  /** Absolute due time in ms. */
  dueMs: number;
  /** Scheduling order, used to break ties between equal due times. */
  seq: number;
}

function isEarlier(candidate: FakeTimer, other: FakeTimer): boolean {
  return (
    candidate.dueMs < other.dueMs || (candidate.dueMs === other.dueMs && candidate.seq < other.seq)
  );
}

class FakeClockImpl implements FakeClock {
  private nowMs: number;
  private nextSeq = 0;
  private advancing = false;
  private readonly timers = new Map<TimerHandle, FakeTimer>();

  constructor(startMs: number) {
    if (!Number.isFinite(startMs)) {
      throw new KernelError("INVALID_TIME", `Start time must be finite, got ${String(startMs)}`);
    }
    this.nowMs = startMs;
  }

  now(): number {
    return this.nowMs;
  }

  setTimeout(callback: TimerCallback, delayMs: number): TimerHandle {
    assertValidDelay(delayMs);
    return this.schedule(callback, delayMs, undefined);
  }

  clearTimeout(handle: TimerHandle): void {
    this.timers.delete(handle);
  }

  setInterval(callback: TimerCallback, periodMs: number): TimerHandle {
    assertValidPeriod(periodMs);
    return this.schedule(callback, periodMs, periodMs);
  }

  clearInterval(handle: TimerHandle): void {
    this.timers.delete(handle);
  }

  advanceBy(ms: number): void {
    this.exclusive(() => {
      assertValidDelay(ms);
      this.moveTo(this.nowMs + ms);
    });
  }

  advanceTo(ms: number): void {
    this.exclusive(() => {
      this.moveTo(ms);
    });
  }

  runAll(maxTimers: number = DEFAULT_RUN_ALL_LIMIT): void {
    this.exclusive(() => {
      this.drain(maxTimers);
    });
  }

  pendingTimerCount(): number {
    return this.timers.size;
  }

  /**
   * Runs `action` as the only time-moving operation. A time-moving call made
   * from inside a timer callback would move time past the outer target, so it
   * is rejected. The flag is released even when the action throws, so the
   * clock stays usable after an error thrown out of a callback.
   */
  private exclusive(action: () => void): void {
    if (this.advancing) {
      throw new KernelError(
        "REENTRANT_ADVANCE",
        "advanceBy, advanceTo and runAll cannot be called from inside a timer callback",
      );
    }
    this.advancing = true;
    try {
      action();
    } finally {
      this.advancing = false;
    }
  }

  private moveTo(ms: number): void {
    if (!Number.isFinite(ms)) {
      throw new KernelError("INVALID_TIME", `Target time must be finite, got ${String(ms)}`);
    }
    if (ms < this.nowMs) {
      throw new KernelError(
        "INVALID_TIME",
        `Cannot move time backwards from ${String(this.nowMs)} to ${String(ms)}`,
      );
    }
    for (;;) {
      const next = this.nextDue();
      if (next === undefined || next.timer.dueMs > ms) {
        break;
      }
      this.fire(next.handle, next.timer);
    }
    this.nowMs = ms;
  }

  private drain(maxTimers: number): void {
    let fired = 0;
    for (;;) {
      const next = this.nextDue();
      if (next === undefined) {
        return;
      }
      if (fired >= maxTimers) {
        throw new KernelError(
          "TIMER_LIMIT_EXCEEDED",
          `runAll fired ${String(maxTimers)} timers and timers are still pending (running interval?)`,
        );
      }
      fired += 1;
      this.fire(next.handle, next.timer);
    }
  }

  private schedule(
    callback: TimerCallback,
    delayMs: number,
    periodMs: number | undefined,
  ): TimerHandle {
    const handle = createTimerHandle();
    this.timers.set(handle, {
      callback,
      periodMs,
      dueMs: this.nowMs + delayMs,
      seq: this.takeSeq(),
    });
    return handle;
  }

  private takeSeq(): number {
    const seq = this.nextSeq;
    this.nextSeq += 1;
    return seq;
  }

  /** Finds the pending timer with the earliest (due time, sequence), if any. */
  private nextDue(): NextTimer | undefined {
    let best: NextTimer | undefined;
    for (const [handle, timer] of this.timers) {
      if (best === undefined || isEarlier(timer, best.timer)) {
        best = { handle, timer };
      }
    }
    return best;
  }

  /**
   * Moves time to the due time of `timer` and runs it. An interval is re-armed
   * before its callback runs, so clearing it from inside the callback works.
   */
  private fire(handle: TimerHandle, timer: FakeTimer): void {
    this.nowMs = Math.max(this.nowMs, timer.dueMs);
    if (timer.periodMs === undefined) {
      this.timers.delete(handle);
    } else {
      timer.dueMs += timer.periodMs;
      timer.seq = this.takeSeq();
    }
    timer.callback();
  }
}

interface NextTimer {
  readonly handle: TimerHandle;
  readonly timer: FakeTimer;
}

/**
 * Creates a deterministic clock whose time only changes through `advanceBy`,
 * `advanceTo` and `runAll`.
 *
 * @param startMs - Initial value of `now()`. Defaults to 0.
 * @returns A new, independent fake clock.
 * @throws {KernelError} `INVALID_TIME` when `startMs` is not finite.
 */
export function createFakeClock(startMs = 0): FakeClock {
  return new FakeClockImpl(startMs);
}
