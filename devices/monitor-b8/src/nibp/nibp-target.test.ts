import { describe, expect, it } from "vitest";

import {
  endPressure,
  initialPressure,
  meanOf,
  searchTarget,
  stepHoldMs,
  targetPressure,
} from "./nibp-target.js";
import { FACTORY_NIBP } from "./nibp.test-support.js";

describe("MonitorB8 NIBP: the target pressure", () => {
  it("B8-NBP-022 B8-NBP-075 the initial pressure is 135 mmHg while Auto Initial Inflate is on and the value of Init. Pressure when it is off", () => {
    expect(initialPressure(FACTORY_NIBP)).toBe(135);
    expect(initialPressure({ ...FACTORY_NIBP, initPressureMmHg: 200 })).toBe(135);
    expect(
      initialPressure({ ...FACTORY_NIBP, autoInitialInflate: false, initPressureMmHg: 100 }),
    ).toBe(100);
    expect(
      initialPressure({ ...FACTORY_NIBP, autoInitialInflate: false, initPressureMmHg: 250 }),
    ).toBe(250);
  });

  it("B8-NBP-022 without a previous result the measurement inflates to the initial pressure; after a result to the systolic + 30 rounded to 5", () => {
    expect(targetPressure(FACTORY_NIBP, undefined)).toBe(135);
    expect(targetPressure(FACTORY_NIBP, 126)).toBe(155);
    expect(targetPressure(FACTORY_NIBP, 128)).toBe(160);
    expect(targetPressure(FACTORY_NIBP, 127)).toBe(155);
    expect(targetPressure(FACTORY_NIBP, 130)).toBe(160);
  });

  it("B8-NBP-022 the target after a result is held to 100 and to 250 mmHg", () => {
    expect(targetPressure(FACTORY_NIBP, 69)).toBe(100);
    expect(targetPressure(FACTORY_NIBP, 70)).toBe(100);
    expect(targetPressure(FACTORY_NIBP, 71)).toBe(100);
    expect(targetPressure(FACTORY_NIBP, 72)).toBe(100);
    expect(targetPressure(FACTORY_NIBP, 73)).toBe(105);
    expect(targetPressure(FACTORY_NIBP, 220)).toBe(250);
    expect(targetPressure(FACTORY_NIBP, 221)).toBe(250);
    expect(targetPressure(FACTORY_NIBP, 250)).toBe(250);
  });

  it("B8-NBP-022 the target after a result does not depend on the initial pressure settings", () => {
    const off = { ...FACTORY_NIBP, autoInitialInflate: false, initPressureMmHg: 200 };
    expect(targetPressure(off, 126)).toBe(155);
  });
});

describe("MonitorB8 NIBP: the step hold", () => {
  it.each([
    [undefined, 2000],
    [0, 2000],
    [39, 3000],
    [40, 3000],
    [41, 2927],
    [60, 2000],
    [120, 1000],
    [121, 1000],
    [300, 1000],
  ])(
    "B8-NBP-023 at the heart rate %s a step is held for %s ms (2 beats, 1.0 to 3.0 s, 2.0 s without a rate)",
    (hr, expected) => {
      expect(stepHoldMs(hr)).toBe(expected);
    },
  );
});

describe("MonitorB8 NIBP: the systolic search and the end of the steps", () => {
  it("B8-NBP-024 a systolic above the target - 5 gives the systolic + 30 rounded to 5; equal to the target - 5 gives none", () => {
    expect(searchTarget(131, 135)).toBe(160);
    expect(searchTarget(133, 135)).toBe(165);
    expect(searchTarget(130, 135)).toBeUndefined();
    expect(searchTarget(129, 135)).toBeUndefined();
    expect(searchTarget(undefined, 135)).toBeUndefined();
  });

  it("B8-NBP-024 the searched pressure is at most 280 mmHg", () => {
    expect(searchTarget(250, 135)).toBe(280);
    expect(searchTarget(245, 135)).toBe(275);
    expect(searchTarget(249, 135)).toBe(280);
  });

  it("B8-NBP-025 the steps end at the diastolic - 10, at 40 mmHg without a diastolic and never below 0 (OQ-1448)", () => {
    expect(endPressure(81)).toBe(71);
    expect(endPressure(undefined)).toBe(40);
    expect(endPressure(10)).toBe(0);
    expect(endPressure(5)).toBe(0);
    expect(endPressure(0)).toBe(0);
  });

  it("B8-NBP-027 the mean is the server mean, or round((systolic + 2 x diastolic) / 3) while it is null", () => {
    expect(meanOf(126, 81, 96)).toBe(96);
    expect(meanOf(126, 81, undefined)).toBe(96);
    expect(meanOf(120, 80, undefined)).toBe(93);
    expect(meanOf(121, 80, undefined)).toBe(94);
    expect(meanOf(126, 81, 95.6)).toBe(96);
  });
});
