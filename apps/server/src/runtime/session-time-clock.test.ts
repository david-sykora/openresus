import { describe, expect, it } from "vitest";

import { createFakeClock, createFakeWallClock } from "@openresus/kernel";

import { createSessionTime } from "../realtime/session-time.js";
import { createSessionTimeClock } from "./session-time-clock.js";

describe("createSessionTimeClock", () => {
  function createClocks(): ReturnType<typeof createFakeClock> {
    return createFakeClock(1000);
  }

  it("reads the session time and runs the timers of the injected clock", () => {
    const timers = createClocks();
    const time = createSessionTime({
      clock: timers,
      wallClock: createFakeWallClock(timers, 5000),
      createdAtEpochMs: 0,
      loggedUntilMs: 0,
    });
    const clock = createSessionTimeClock(time, timers);
    const calls: string[] = [];

    const interval = clock.setInterval(() => calls.push("interval"), 100);
    const timeout = clock.setTimeout(() => calls.push("timeout"), 150);
    const cleared = clock.setTimeout(() => calls.push("cleared"), 150);
    clock.clearTimeout(cleared);
    timers.advanceBy(200);
    clock.clearInterval(interval);
    timers.advanceBy(1000);

    expect(clock.now()).toBe(time.now());
    expect(clock.now()).toBe(6200);
    expect(calls).toEqual(["interval", "timeout", "interval"]);
    expect(timers.pendingTimerCount()).toBe(0);
    expect(timeout).toBeDefined();
  });
});
