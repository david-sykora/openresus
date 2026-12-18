import { describe, expect, it } from "vitest";

import { COLON_HALF_PERIOD_MS, colonShownAt, timeOfDay } from "./time-of-day.js";

const SECOND = 1000;
const HOUR = 3_600_000;

describe("MonitorB8 time of day", () => {
  it("B8-SCR-023 B8-SET-034 the time is H:MM in 24 h without a leading zero on the hour: 8:42 and 13:49", () => {
    expect(timeOfDay(8 * HOUR + 42 * 60 * SECOND)).toMatchObject({ hours: "8", minutes: "42" });
    expect(timeOfDay(13 * HOUR + 49 * 60 * SECOND)).toMatchObject({ hours: "13", minutes: "49" });
    expect(timeOfDay(0)).toMatchObject({ hours: "0", minutes: "00" });
    expect(timeOfDay(23 * HOUR + 59 * 60 * SECOND + 999)).toMatchObject({
      hours: "23",
      minutes: "59",
    });
  });

  it("B8-SCR-023 B8-SET-034 the minutes change at 59.999 s and 60.000 s of the clock, the hour at 59:59.999 and 60:00.000, and the day wraps at 24 h", () => {
    expect(timeOfDay(59_999)).toMatchObject({ hours: "0", minutes: "00" });
    expect(timeOfDay(60_000)).toMatchObject({ hours: "0", minutes: "01" });
    expect(timeOfDay(HOUR - 1)).toMatchObject({ hours: "0", minutes: "59" });
    expect(timeOfDay(HOUR)).toMatchObject({ hours: "1", minutes: "00" });
    expect(timeOfDay(24 * HOUR - 1)).toMatchObject({ hours: "23", minutes: "59" });
    expect(timeOfDay(24 * HOUR)).toMatchObject({ hours: "0", minutes: "00" });
  });

  it("B8-SCR-023 a time before 0 still gives a time of day", () => {
    expect(timeOfDay(-60_000)).toMatchObject({ hours: "23", minutes: "59" });
  });

  it("B8-SCR-024 the colon shows from :00.0 to :00.5 of every second and hides for the other half: edges at 499, 500, 999 and 1000 ms", () => {
    expect(COLON_HALF_PERIOD_MS).toBe(500);
    expect(colonShownAt(0)).toBe(true);
    expect(colonShownAt(499)).toBe(true);
    expect(colonShownAt(500)).toBe(false);
    expect(colonShownAt(999)).toBe(false);
    expect(colonShownAt(1000)).toBe(true);
    expect(colonShownAt(42 * SECOND + 250)).toBe(true);
    expect(colonShownAt(42 * SECOND + 750)).toBe(false);
  });
});
