import { describe, expect, it } from "vitest";

import { holdAt, pressureAt, rampDurationMs, rampTo } from "./nibp-cuff.js";

describe("MonitorD3 NIBP cuff ramps", () => {
  it("D3-NBP-021 D3-NBP-003 the pressure is a function of the clock: 20 mmHg/s from 0 to 160 takes 8 s", () => {
    const ramp = rampTo(0, 160, 20, 1000);
    expect(rampDurationMs(ramp)).toBe(8000);
    expect(pressureAt(ramp, 1000)).toBe(0);
    expect(pressureAt(ramp, 1250)).toBe(5);
    expect(pressureAt(ramp, 5000)).toBe(80);
    expect(pressureAt(ramp, 9000)).toBe(160);
  });

  it("D3-NBP-021 the pressure is held before the start and after the end of a ramp", () => {
    const ramp = rampTo(0, 160, 20, 1000);
    expect(pressureAt(ramp, 0)).toBe(0);
    expect(pressureAt(ramp, 60_000)).toBe(160);
  });

  it("D3-NBP-011 D3-NBP-024 venting from 70 mmHg at 50 mmHg/s takes 1.4 s and falls to 0", () => {
    const ramp = rampTo(70, 0, 50, 27_000);
    expect(rampDurationMs(ramp)).toBe(1400);
    expect(pressureAt(ramp, 27_700)).toBe(35);
    expect(pressureAt(ramp, 28_400)).toBe(0);
    expect(pressureAt(ramp, 29_000)).toBe(0);
  });

  it("D3-NBP-023 a hold has no duration and keeps its pressure", () => {
    const hold = holdAt(120, 5000);
    expect(rampDurationMs(hold)).toBe(0);
    expect(pressureAt(hold, 9000)).toBe(120);
  });

  it("D3-NBP-021 a ramp of no distance takes no time", () => {
    expect(rampDurationMs(rampTo(150, 150, 20, 0))).toBe(0);
  });
});
