import { describe, expect, it } from "vitest";

import { assertSweepConfig, assertTime } from "./sweep-config.js";
import { SweepError } from "./sweep-error.js";
import { createTestConfig } from "./sweep-fixtures.test-support.js";

import type { SweepConfig } from "./sweep-types.js";

function codeOf(action: () => void): string | undefined {
  try {
    action();
  } catch (error: unknown) {
    // The test only needs the error code; anything that is not a SweepError is a failure.
    return error instanceof SweepError ? error.code : "NOT_A_SWEEP_ERROR";
  }
  return undefined;
}

function invalidConfigCode(overrides: Partial<SweepConfig>): string | undefined {
  return codeOf(() => {
    assertSweepConfig(createTestConfig(overrides));
  });
}

describe("sweep configuration", () => {
  it("accepts the test configuration", () => {
    expect(() => {
      assertSweepConfig(createTestConfig());
    }).not.toThrow();
  });

  it("rejects a rectangle without a positive size or a finite position", () => {
    expect(invalidConfigCode({ rect: { x: 0, y: 0, width: 0, height: 60 } })).toBe(
      "INVALID_CONFIG",
    );
    expect(invalidConfigCode({ rect: { x: 0, y: 0, width: 200, height: -1 } })).toBe(
      "INVALID_CONFIG",
    );
    expect(invalidConfigCode({ rect: { x: Number.NaN, y: 0, width: 200, height: 60 } })).toBe(
      "INVALID_CONFIG",
    );
    expect(invalidConfigCode({ rect: { x: 0, y: Infinity, width: 200, height: 60 } })).toBe(
      "INVALID_CONFIG",
    );
  });

  it("rejects a speed, scale, rate or line width that is not positive", () => {
    expect(invalidConfigCode({ pxPerMm: 0 })).toBe("INVALID_CONFIG");
    expect(invalidConfigCode({ speedMmPerS: -25 })).toBe("INVALID_CONFIG");
    expect(invalidConfigCode({ sampleRateHz: Number.NaN })).toBe("INVALID_CONFIG");
    expect(invalidConfigCode({ lineWidth: 0 })).toBe("INVALID_CONFIG");
  });

  it("rejects an origin that is not finite", () => {
    expect(invalidConfigCode({ originMs: Number.NaN })).toBe("INVALID_CONFIG");
  });

  it("rejects a value mapping with a non-finite number or an empty clamp", () => {
    expect(
      invalidConfigCode({
        mapping: { gainPxPerUnit: Number.NaN, baselineY: 30, minY: 2, maxY: 58 },
      }),
    ).toBe("INVALID_CONFIG");
    expect(
      invalidConfigCode({ mapping: { gainPxPerUnit: 12, baselineY: 30, minY: 59, maxY: 58 } }),
    ).toBe("INVALID_CONFIG");
  });

  it("accepts a clamp range that is a single line", () => {
    expect(
      invalidConfigCode({ mapping: { gainPxPerUnit: 12, baselineY: 30, minY: 30, maxY: 30 } }),
    ).toBe(undefined);
  });

  it("rejects a dash pattern or baseline line width that is not positive", () => {
    const baseline = createTestConfig().baseline;
    expect(invalidConfigCode({ baseline: { ...baseline, dash: { dashPx: 0, gapPx: 13 } } })).toBe(
      "INVALID_CONFIG",
    );
    expect(invalidConfigCode({ baseline: { ...baseline, dash: { dashPx: 13, gapPx: -1 } } })).toBe(
      "INVALID_CONFIG",
    );
    expect(invalidConfigCode({ baseline: { ...baseline, lineWidth: 0 } })).toBe("INVALID_CONFIG");
  });

  it("OQ-210 requires an erase gap wider than twice the line width", () => {
    expect(invalidConfigCode({ lineWidth: 2, eraseGapPx: 4 })).toBe("INVALID_CONFIG");
    expect(invalidConfigCode({ lineWidth: 2, eraseGapPx: 3.99 })).toBe("INVALID_CONFIG");
    expect(invalidConfigCode({ lineWidth: 2, eraseGapPx: 4.01 })).toBe(undefined);
  });

  it("OQ-210 requires an erase gap narrower than the rectangle", () => {
    expect(invalidConfigCode({ eraseGapPx: 200 })).toBe("INVALID_CONFIG");
    expect(invalidConfigCode({ eraseGapPx: 199.9 })).toBe(undefined);
    expect(invalidConfigCode({ eraseGapPx: Number.NaN })).toBe("INVALID_CONFIG");
  });

  it("rejects a time that is not finite", () => {
    expect(
      codeOf(() => {
        assertTime(Number.NaN);
      }),
    ).toBe("INVALID_TIME");
    expect(
      codeOf(() => {
        assertTime(Infinity);
      }),
    ).toBe("INVALID_TIME");
    expect(
      codeOf(() => {
        assertTime(-5);
      }),
    ).toBe(undefined);
  });
});
