import { describe, expect, it } from "vitest";

import { holdAt, pressureAt, rampDurationMs, rampTo } from "./nibp-cuff.js";

describe("MonitorB8 NIBP: the cuff pressure as a function of the clock", () => {
  it("B8-NBP-021 a ramp of 25 mmHg/s from 0 to 135 takes 5400 ms and the pressure at a time is linear and held at both ends", () => {
    const ramp = rampTo(0, 135, 25, 1000);
    expect(rampDurationMs(ramp)).toBe(5400);
    expect(pressureAt(ramp, 0)).toBe(0);
    expect(pressureAt(ramp, 1000)).toBe(0);
    expect(pressureAt(ramp, 3000)).toBe(50);
    expect(pressureAt(ramp, 6400)).toBe(135);
    expect(pressureAt(ramp, 60_000)).toBe(135);
  });

  it("B8-NBP-025 B8-NBP-013 venting at 50 mmHg/s from 65 mmHg takes 1300 ms and ends at 0", () => {
    const ramp = rampTo(65, 0, 50, 20_400);
    expect(rampDurationMs(ramp)).toBe(1300);
    expect(pressureAt(ramp, 20_400)).toBe(65);
    expect(pressureAt(ramp, 21_050)).toBe(32.5);
    expect(pressureAt(ramp, 21_700)).toBe(0);
    expect(pressureAt(ramp, 99_000)).toBe(0);
  });

  it("B8-NBP-023 a hold keeps its pressure and takes no time; a ramp of no distance takes none either", () => {
    const hold = holdAt(125, 6400);
    expect(rampDurationMs(hold)).toBe(0);
    expect(pressureAt(hold, 6400)).toBe(125);
    expect(pressureAt(hold, 30_000)).toBe(125);
    expect(rampDurationMs(rampTo(0, 0, 50, 0))).toBe(0);
  });
});
