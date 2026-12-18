import { describe, expect, it } from "vitest";

import { endPressure, meanOf, searchTarget, stepHoldMs } from "./nibp-target.js";

describe("MonitorD3 NIBP pressures and times", () => {
  it.each([
    [39, 3000],
    [40, 3000],
    [41, 2927],
    [60, 2000],
    [120, 1000],
    [121, 1000],
    [300, 1000],
  ])(
    "D3-NBP-023 OQ-2170 a step is held two beats at HR %i: %i ms within 1.0 s and 3.0 s",
    (hr, ms) => {
      expect(stepHoldMs(hr)).toBe(ms);
    },
  );

  it.each([undefined, 0, -5])(
    "D3-NBP-023 a step is held 2.0 s while the heart rate is %s",
    (hr) => {
      expect(stepHoldMs(hr)).toBe(2000);
    },
  );

  it("D3-NBP-022 OQ-2170 the search starts at the systolic at or above the initial pressure minus 10, not below", () => {
    expect(searchTarget(149, 160, "adult")).toBeUndefined();
    expect(searchTarget(150, 160, "adult")).toBe(180);
    expect(searchTarget(undefined, 160, "adult")).toBeUndefined();
  });

  it("D3-NBP-022 the re-inflation goes to the systolic + 30 rounded up to 10", () => {
    expect(searchTarget(160, 160, "adult")).toBe(190);
    expect(searchTarget(161, 160, "adult")).toBe(200);
    expect(searchTarget(170, 160, "adult")).toBe(200);
  });

  it("D3-NBP-022 the re-inflation is at most 280 mmHg (Adu) and 210 mmHg (Ped)", () => {
    expect(searchTarget(260, 160, "adult")).toBe(280);
    expect(searchTarget(280, 160, "adult")).toBe(280);
    expect(searchTarget(190, 140, "pediatric")).toBe(210);
    expect(searchTarget(130, 140, "pediatric")).toBe(160);
  });

  it("D3-NBP-024 the deflation ends at the diastolic minus 10, at 40 while the diastolic is null, never below 0", () => {
    expect(endPressure(80)).toBe(70);
    expect(endPressure(undefined)).toBe(40);
    expect(endPressure(5)).toBe(0);
  });

  it("D3-NBP-026 the mean is the server mean, or round((systolic + 2 x diastolic) / 3) while it is null", () => {
    expect(meanOf(120, 80, 93.4)).toBe(93);
    expect(meanOf(120, 80, undefined)).toBe(93);
    expect(meanOf(121, 80, undefined)).toBe(94);
  });
});
