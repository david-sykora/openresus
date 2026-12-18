import { describe, expect, it } from "vitest";

import { limitViolation } from "./limit-check.js";

import type { AlarmLimits } from "./limit-check.js";

const LIMITS: AlarmLimits = { low: 50, high: 150 };

describe("limitViolation", () => {
  it("a value one step below the high limit is inside", () => {
    expect(limitViolation(149, LIMITS)).toBeUndefined();
  });

  it("a value equal to the high limit is high", () => {
    expect(limitViolation(150, LIMITS)).toBe("high");
  });

  it("a value one step above the high limit is high", () => {
    expect(limitViolation(151, LIMITS)).toBe("high");
  });

  it("a value one step above the low limit is inside", () => {
    expect(limitViolation(51, LIMITS)).toBeUndefined();
  });

  it("a value equal to the low limit is low", () => {
    expect(limitViolation(50, LIMITS)).toBe("low");
  });

  it("a value one step below the low limit is low", () => {
    expect(limitViolation(49, LIMITS)).toBe("low");
  });

  it("a limit that is off never triggers", () => {
    expect(limitViolation(1000, { low: 50, high: "off" })).toBeUndefined();
    expect(limitViolation(-1000, { low: "off", high: 150 })).toBeUndefined();
    expect(limitViolation(0, { low: "off", high: "off" })).toBeUndefined();
  });

  it("the other side of a limit that is off still triggers", () => {
    expect(limitViolation(50, { low: 50, high: "off" })).toBe("low");
    expect(limitViolation(150, { low: "off", high: 150 })).toBe("high");
  });

  it("a value that is not displayed never triggers", () => {
    expect(limitViolation(undefined, LIMITS)).toBeUndefined();
  });

  it("decimal limits are compared exactly", () => {
    expect(limitViolation(39, { low: 36, high: 39 })).toBe("high");
    expect(limitViolation(38.9, { low: 36, high: 39 })).toBeUndefined();
    expect(limitViolation(36.1, { low: 36, high: 39 })).toBeUndefined();
    expect(limitViolation(36, { low: 36, high: 39 })).toBe("low");
  });

  it("crossed limits report the high side", () => {
    expect(limitViolation(100, { low: 120, high: 80 })).toBe("high");
  });
});
