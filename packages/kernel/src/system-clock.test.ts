import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createFakeClock } from "./fake-clock.js";
import { KernelError } from "./kernel-error.js";
import { systemClock, systemWallClock } from "./system-clock.js";

import type { KernelErrorCode } from "./kernel-error.js";

function codeOf(action: () => unknown): KernelErrorCode | "not a KernelError" | undefined {
  try {
    action();
  } catch (error: unknown) {
    // The test inspects the thrown error; anything but a KernelError is reported as such.
    return error instanceof KernelError ? error.code : "not a KernelError";
  }
  return undefined;
}

describe("systemClock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("now() is positive even when performance.now() is 0", () => {
    expect(systemClock.now()).toBeGreaterThan(0);
  });

  it("now() follows performance.now() and never decreases", () => {
    const before = systemClock.now();

    vi.advanceTimersByTime(250);
    const after = systemClock.now();

    expect(after - before).toBe(250);
    expect(systemClock.now()).toBeGreaterThanOrEqual(after);
  });

  it("setTimeout fires once after the delay using the global timers", () => {
    let count = 0;
    systemClock.setTimeout(() => {
      count += 1;
    }, 100);

    vi.advanceTimersByTime(99);
    expect(count).toBe(0);

    vi.advanceTimersByTime(1);
    vi.advanceTimersByTime(1000);
    expect(count).toBe(1);
  });

  it("clearTimeout cancels a pending timeout", () => {
    let count = 0;
    const handle = systemClock.setTimeout(() => {
      count += 1;
    }, 100);

    systemClock.clearTimeout(handle);
    vi.advanceTimersByTime(1000);

    expect(count).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("setInterval repeats until clearInterval", () => {
    let count = 0;
    const handle = systemClock.setInterval(() => {
      count += 1;
    }, 10);

    vi.advanceTimersByTime(35);
    systemClock.clearInterval(handle);
    vi.advanceTimersByTime(100);

    expect(count).toBe(3);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clearing a fired, cleared or foreign handle does nothing", () => {
    const fired = systemClock.setTimeout(() => undefined, 1);
    vi.advanceTimersByTime(1);
    const cleared = systemClock.setInterval(() => undefined, 5);
    systemClock.clearInterval(cleared);
    const pending = systemClock.setTimeout(() => undefined, 50);

    systemClock.clearTimeout(fired);
    systemClock.clearInterval(cleared);
    systemClock.clearTimeout(createFakeClock().setTimeout(() => undefined, 1));

    expect(vi.getTimerCount()).toBe(1);
    systemClock.clearTimeout(pending);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rejects invalid delays and periods with KernelError INVALID_DELAY", () => {
    const noop = (): void => undefined;

    expect(codeOf(() => systemClock.setTimeout(noop, -1))).toBe("INVALID_DELAY");
    expect(codeOf(() => systemClock.setTimeout(noop, Number.NaN))).toBe("INVALID_DELAY");
    expect(codeOf(() => systemClock.setInterval(noop, 0))).toBe("INVALID_DELAY");
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("systemWallClock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("nowEpochMs() is the current date in milliseconds since the Unix epoch", () => {
    vi.setSystemTime(Date.UTC(2026, 9, 11, 16, 14, 0, 7));
    expect(systemWallClock.nowEpochMs()).toBe(Date.UTC(2026, 9, 11, 16, 14, 0, 7));
  });

  it("nowIso() formats the same instant in UTC with three decimals", () => {
    vi.setSystemTime(Date.UTC(2026, 9, 11, 16, 14, 0, 7));
    expect(systemWallClock.nowIso()).toBe("2026-10-11T16:14:00.007Z");
    vi.setSystemTime(Date.UTC(2026, 0, 1));
    expect(systemWallClock.nowIso()).toBe("2026-01-01T00:00:00.000Z");
  });

  it("follows the calendar, so it moves with elapsed time and may jump back", () => {
    vi.setSystemTime(Date.UTC(2026, 9, 11));
    vi.advanceTimersByTime(1500);
    expect(systemWallClock.nowIso()).toBe("2026-10-11T00:00:01.500Z");
    vi.setSystemTime(Date.UTC(2026, 9, 10));
    expect(systemWallClock.nowIso()).toBe("2026-10-10T00:00:00.000Z");
  });

  it("is independent of the monotonic systemClock", () => {
    vi.setSystemTime(Date.UTC(2026, 9, 11));
    const monotonicBefore = systemClock.now();
    vi.setSystemTime(Date.UTC(2030, 0, 1));
    expect(systemClock.now()).toBe(monotonicBefore);
    expect(systemWallClock.nowIso()).toBe("2030-01-01T00:00:00.000Z");
  });
});
