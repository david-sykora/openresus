import { describe, expect, it } from "vitest";

import { createFakeClock } from "./fake-clock.js";
import { createFakeWallClock } from "./fake-wall-clock.js";
import { KernelError } from "./kernel-error.js";

const START_MS = Date.UTC(2026, 9, 11, 16, 14, 0);

describe("createFakeWallClock", () => {
  it("starts at the given time whatever the origin of the fake clock is", () => {
    const wall = createFakeWallClock(createFakeClock(123_456), START_MS);
    expect(wall.nowEpochMs()).toBe(START_MS);
    expect(wall.nowIso()).toBe("2026-10-11T16:14:00.000Z");
  });

  it("moves exactly as far as the fake clock, to the millisecond", () => {
    const clock = createFakeClock(5000);
    const wall = createFakeWallClock(clock, START_MS);
    clock.advanceBy(1);
    expect(wall.nowEpochMs()).toBe(START_MS + 1);
    expect(wall.nowIso()).toBe("2026-10-11T16:14:00.001Z");
    clock.advanceBy(3_600_000);
    expect(wall.nowIso()).toBe("2026-10-11T17:14:00.001Z");
  });

  it("does not move while the fake clock stands still", () => {
    const wall = createFakeWallClock(createFakeClock(), START_MS);
    expect(wall.nowEpochMs()).toBe(wall.nowEpochMs());
    expect(wall.nowIso()).toBe(wall.nowIso());
  });

  it("counts only the time since creation, not the time before it", () => {
    const clock = createFakeClock();
    clock.advanceBy(10_000);
    const wall = createFakeWallClock(clock, START_MS);
    expect(wall.nowEpochMs()).toBe(START_MS);
  });

  it("two wall clocks on one fake clock are independent", () => {
    const clock = createFakeClock();
    const early = createFakeWallClock(clock, 0);
    clock.advanceBy(1000);
    const late = createFakeWallClock(clock, 0);
    clock.advanceBy(1000);
    expect(early.nowEpochMs()).toBe(2000);
    expect(late.nowEpochMs()).toBe(1000);
  });

  it("accepts the first and the last time a date can hold", () => {
    const clock = createFakeClock();
    expect(createFakeWallClock(clock, -8.64e15).nowIso()).toBe("-271821-04-20T00:00:00.000Z");
    expect(createFakeWallClock(clock, 8.64e15).nowIso()).toBe("+275760-09-13T00:00:00.000Z");
  });

  it("rejects a start that is not a date with KernelError INVALID_TIME", () => {
    const clock = createFakeClock();
    for (const start of [Number.NaN, Number.POSITIVE_INFINITY, 8.64e15 + 2000, -8.64e15 - 2000]) {
      try {
        createFakeWallClock(clock, start);
        expect.unreachable("createFakeWallClock must reject the start");
      } catch (error: unknown) {
        expect(error).toBeInstanceOf(KernelError);
        if (error instanceof KernelError) {
          expect(error.code).toBe("INVALID_TIME");
        }
      }
    }
  });
});
