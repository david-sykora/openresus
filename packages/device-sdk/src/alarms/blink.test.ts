import { describe, expect, it } from "vitest";

import { AlarmError } from "./alarm-error.js";
import { blinkPhase } from "./blink.js";

describe("blinkPhase", () => {
  it("is on from the start of the first period up to, not including, the on time", () => {
    expect(blinkPhase(800, 800, 1000, 1000)).toBe(true);
    expect(blinkPhase(800, 800, 1000, 1799)).toBe(true);
    expect(blinkPhase(800, 800, 1000, 1800)).toBe(false);
    expect(blinkPhase(800, 800, 1000, 2599)).toBe(false);
  });

  it("is on again at the start of a later period", () => {
    expect(blinkPhase(800, 800, 1000, 2600)).toBe(true);
    expect(blinkPhase(800, 800, 1000, 3399)).toBe(true);
    expect(blinkPhase(800, 800, 1000, 3400)).toBe(false);
    expect(blinkPhase(250, 250, 0, 500)).toBe(true);
    expect(blinkPhase(250, 250, 0, 749)).toBe(true);
    expect(blinkPhase(250, 250, 0, 750)).toBe(false);
  });

  it("is on before the pattern started, like a flash that has not begun", () => {
    expect(blinkPhase(800, 800, 1000, 999)).toBe(true);
    expect(blinkPhase(800, 800, 1000, -5000)).toBe(true);
  });

  it("an off time of 0 is always on", () => {
    expect(blinkPhase(500, 0, 0, 123_456)).toBe(true);
  });

  it("an on time of 0 or less or an off time below 0 throws an AlarmError", () => {
    expect(() => blinkPhase(0, 800, 0, 0)).toThrow(AlarmError);
    expect(() => blinkPhase(-1, 800, 0, 0)).toThrow(AlarmError);
    expect(() => blinkPhase(800, -1, 0, 0)).toThrow(AlarmError);
    expect(() => blinkPhase(Number.NaN, 800, 0, 0)).toThrow(AlarmError);
    try {
      blinkPhase(0, 800, 0, 0);
    } catch (error) {
      // The test inspects the machine-readable code of the error.
      expect(error).toMatchObject({ code: "INVALID_BLINK" });
    }
  });
});
