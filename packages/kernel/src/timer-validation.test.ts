import { describe, expect, it } from "vitest";

import { KernelError } from "./kernel-error.js";
import { assertValidDelay, assertValidPeriod } from "./timer-validation.js";

function codeOf(action: () => void): string | undefined {
  try {
    action();
  } catch (error: unknown) {
    // The test inspects the thrown error; anything but a KernelError is a test failure.
    return error instanceof KernelError ? error.code : String(error);
  }
  return undefined;
}

describe("assertValidDelay", () => {
  it.each([0, 1, 0.5, 1e9])("accepts delay %s", (delay) => {
    expect(
      codeOf(() => {
        assertValidDelay(delay);
      }),
    ).toBeUndefined();
  });

  it.each([-1, -0.001, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "rejects delay %s with INVALID_DELAY",
    (delay) => {
      expect(
        codeOf(() => {
          assertValidDelay(delay);
        }),
      ).toBe("INVALID_DELAY");
    },
  );
});

describe("assertValidPeriod", () => {
  it.each([0.001, 1, 1000])("accepts period %s", (period) => {
    expect(
      codeOf(() => {
        assertValidPeriod(period);
      }),
    ).toBeUndefined();
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects period %s with INVALID_DELAY",
    (period) => {
      expect(
        codeOf(() => {
          assertValidPeriod(period);
        }),
      ).toBe("INVALID_DELAY");
    },
  );
});
