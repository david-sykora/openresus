import { describe, expect, it } from "vitest";

import { SessionTimeMsSchema } from "./identifiers.js";
import { TimeSyncAckSchema, TimeSyncRequestSchema, estimateClockOffset } from "./time-sync.js";

import type { ClockSyncSample } from "./time-sync.js";

function sample(
  clientSentAt: number,
  clientReceivedAt: number,
  sessionTimeMs: number,
): ClockSyncSample {
  return {
    clientSentAt,
    clientReceivedAt,
    sessionTimeMs: SessionTimeMsSchema.parse(sessionTimeMs),
  };
}

describe("TimeSyncRequestSchema", () => {
  it("accepts integer and fractional client times", () => {
    expect(TimeSyncRequestSchema.parse({ clientSentAt: 1_700_000_000_000 })).toEqual({
      clientSentAt: 1_700_000_000_000,
    });
    expect(TimeSyncRequestSchema.parse({ clientSentAt: 12.5 }).clientSentAt).toBe(12.5);
    expect(TimeSyncRequestSchema.parse({ clientSentAt: 0 }).clientSentAt).toBe(0);
  });

  it.each([
    ["a missing time", {}],
    ["a string time", { clientSentAt: "1" }],
    ["NaN", { clientSentAt: Number.NaN }],
    ["Infinity", { clientSentAt: Number.POSITIVE_INFINITY }],
    ["an unknown field", { clientSentAt: 1, extra: 1 }],
    ["null", null],
  ])("rejects %s", (_label, value) => {
    expect(TimeSyncRequestSchema.safeParse(value).success).toBe(false);
  });
});

describe("TimeSyncAckSchema", () => {
  it("accepts the echoed time and a session time", () => {
    expect(TimeSyncAckSchema.parse({ clientSentAt: 100, sessionTimeMs: 0 })).toEqual({
      clientSentAt: 100,
      sessionTimeMs: 0,
    });
  });

  it.each([
    ["a negative session time", { clientSentAt: 100, sessionTimeMs: -1 }],
    ["a fractional session time", { clientSentAt: 100, sessionTimeMs: 1.5 }],
    ["a missing session time", { clientSentAt: 100 }],
    ["a missing echoed time", { sessionTimeMs: 5 }],
    ["an unknown field", { clientSentAt: 100, sessionTimeMs: 5, extra: 1 }],
  ])("rejects %s", (_label, value) => {
    expect(TimeSyncAckSchema.safeParse(value).success).toBe(false);
  });
});

describe("estimateClockOffset", () => {
  it("returns undefined without samples", () => {
    expect(estimateClockOffset([])).toBeUndefined();
  });

  it("corrects a single sample by half the round trip", () => {
    // Server stamped 5000 halfway through [1000, 1100]: the client is 3950 ms behind.
    expect(estimateClockOffset([sample(1000, 1100, 5000)])).toBe(3950);
  });

  it("a zero round trip yields the plain difference", () => {
    expect(estimateClockOffset([sample(2000, 2000, 500)])).toBe(-1500);
  });

  it("takes the median of an odd number of samples", () => {
    const samples = [
      sample(1000, 1100, 5000), // 3950
      sample(2000, 2040, 5990), // 3970
      sample(3000, 3400, 6900), // 3700 (slow round trip)
      sample(4000, 4020, 8000), // 3990
      sample(5000, 5060, 9000), // 3970
    ];

    // Sorted offsets: 3700, 3950, 3970, 3970, 3990.
    expect(estimateClockOffset(samples)).toBe(3970);
  });

  it("is not pulled by a single outlier", () => {
    const samples = [
      sample(0, 20, 1010),
      sample(100, 120, 1110),
      sample(200, 220, 1210),
      sample(300, 5300, 1310),
      sample(400, 420, 1410),
    ];

    expect(estimateClockOffset(samples)).toBe(1000);
  });

  it("averages the two middle offsets for an even number of samples", () => {
    const samples = [sample(0, 0, 100), sample(0, 0, 200), sample(0, 0, 400), sample(0, 0, 1000)];

    expect(estimateClockOffset(samples)).toBe(300);
  });

  it("two samples give their mean", () => {
    expect(estimateClockOffset([sample(0, 0, 10), sample(0, 0, 21)])).toBe(15.5);
  });

  it("does not depend on the order of samples and does not change the input", () => {
    const samples = [sample(0, 0, 300), sample(0, 0, 100), sample(0, 0, 200)];
    const copy = [...samples];

    expect(estimateClockOffset(samples)).toBe(200);
    expect(estimateClockOffset([...samples].reverse())).toBe(200);
    expect(samples).toEqual(copy);
  });

  it("supports negative offsets and fractional midpoints", () => {
    expect(estimateClockOffset([sample(1001, 1004, 10)])).toBe(10 - 1002.5);
  });
});
