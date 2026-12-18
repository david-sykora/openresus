import { describe, expect, it } from "vitest";

import { createFakeClock, createSeededRng } from "@openresus/kernel";

import { sessionTimeNow, toSessionTime } from "./context.js";
import { PhysiologyError } from "./physiology-error.js";

import type { PatientContext } from "./context.js";

function contextAt(nowMs: number): PatientContext {
  return {
    catalogue: { rhythm: () => undefined, preset: () => undefined },
    clock: createFakeClock(nowMs),
    rng: createSeededRng(1),
  };
}

function errorCodeOf(action: () => unknown): string | undefined {
  try {
    action();
  } catch (error: unknown) {
    // The test only needs the code of the project error; anything else is a failure.
    return error instanceof PhysiologyError ? error.code : String(error);
  }
  return undefined;
}

describe("toSessionTime", () => {
  it("accepts 0 and large integers", () => {
    expect(toSessionTime(0)).toBe(0);
    expect(toSessionTime(3_600_000)).toBe(3_600_000);
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])("rejects %s with INVALID_TIME", (ms) => {
    expect(errorCodeOf(() => toSessionTime(ms))).toBe("INVALID_TIME");
  });
});

describe("sessionTimeNow", () => {
  it("reads the clock and rounds down", () => {
    expect(sessionTimeNow(contextAt(1_234.9))).toBe(1_234);
    expect(sessionTimeNow(contextAt(0))).toBe(0);
  });

  it("rejects a clock that is before session time 0", () => {
    expect(errorCodeOf(() => sessionTimeNow(contextAt(-0.5)))).toBe("INVALID_TIME");
  });
});
