import { afterEach, describe, expect, it, vi } from "vitest";

import { createFakeClock, createFakeWallClock } from "@openresus/kernel";

import { createLocalTime } from "./local-time.js";
import { timeOfDay } from "./screen/time-of-day.js";
import { clockTextOf, dateTextOf } from "./twelve-lead/clock-text.js";

/** 1 July 2026, 22:15:30 UTC: a summer evening, which is the next day east of it. */
const SUMMER_EVENING = Date.UTC(2026, 6, 1, 22, 15, 30);

/** 29 March 2026, 01:00 UTC: central Europe moves from UTC+1 to UTC+2. */
const SUMMER_TIME_START = Date.UTC(2026, 2, 29, 1, 0, 0);

describe("MonitorB8 local time", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    { offsetMinutes: 0, hours: "22", clock: "22:15:30", date: "2026-07-01" },
    { offsetMinutes: -120, hours: "0", clock: "00:15:30", date: "2026-07-02" },
    { offsetMinutes: 300, hours: "17", clock: "17:15:30", date: "2026-07-01" },
  ])(
    "B8-SCR-023 B8-SET-034 gives the date and the time of day $clock at a zone offset of $offsetMinutes min, whatever the session clock reads",
    ({ offsetMinutes, hours, clock: clockText, date }) => {
      vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(offsetMinutes);
      const clock = createFakeClock(95_000);
      const localTime = createLocalTime(clock, createFakeWallClock(clock, SUMMER_EVENING));
      const localMs = localTime(clock.now());
      expect(timeOfDay(localMs)).toEqual({ hours, minutes: "15" });
      expect(clockTextOf(localMs)).toBe(clockText);
      expect(dateTextOf(localMs)).toBe(date);
    },
  );

  it("B8-SCR-023 follows the change to summer time while the monitor runs", () => {
    vi.spyOn(Date.prototype, "getTimezoneOffset").mockImplementation(function (this: Date): number {
      return this.getTime() < SUMMER_TIME_START ? -60 : -120;
    });
    const clock = createFakeClock(0);
    const localTime = createLocalTime(
      clock,
      createFakeWallClock(clock, SUMMER_TIME_START - 30_000),
    );
    expect(clockTextOf(localTime(0))).toBe("01:59:30");
    expect(clockTextOf(localTime(60_000))).toBe("03:00:30");
  });

  it("B8-SCR-023 runs with the session clock from the start on: a correction of the wall clock does not move it", () => {
    const clock = createFakeClock(0);
    let epochMs = SUMMER_EVENING;
    const localTime = createLocalTime(clock, {
      nowEpochMs: () => epochMs,
      nowIso: () => new Date(epochMs).toISOString(),
    });
    const start = localTime(0);
    epochMs -= 3_600_000;
    clock.advanceBy(60_000);
    expect(localTime(clock.now()) - start).toBe(60_000);
  });

  it("B8-NBP-041 is a whole number of milliseconds for a whole clock time, also when the session clock started between two", () => {
    const clock = createFakeClock(0);
    const localTime = createLocalTime(clock, {
      nowEpochMs: () => SUMMER_EVENING + 0.4,
      nowIso: () => new Date(SUMMER_EVENING).toISOString(),
    });
    expect(Number.isInteger(localTime(300_000))).toBe(true);
  });
});
