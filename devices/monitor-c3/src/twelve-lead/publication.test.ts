import { describe, expect, it } from "vitest";

import type { TwelveLeadRecord } from "@openresus/device-sdk/twelve-lead";
import { DeviceInstanceIdSchema, ReportIdSchema } from "@openresus/protocol";

import { createLiveTwelveLeadPublication } from "./publication.js";

function recordWith(id: string): TwelveLeadRecord {
  return {
    id: ReportIdSchema.parse(id),
    deviceInstanceId: DeviceInstanceIdSchema.parse("323e4567-e89b-42d3-a456-426614174077"),
    deviceId: "monitor-c3",
    windowStartMs: 1000,
    windowMs: 10_000,
    acquiredAtMs: 15_000,
    acquiredClockText: "00:00:15",
    ageYears: 50,
    ageDefaulted: true,
    sex: "male",
    sexDefaulted: true,
    signal: {
      segments: [],
      pulses: [],
      shockTimesMs: [],
      leadsOff: [],
      mainsHz: 50,
      cprRateCpm: 110,
      motionIntensity: 0.5,
      mainsAmplitudeMv: 0.05,
    },
  };
}

const FIRST = "0f8fad5b-d9cb-469f-a165-70867728950e";
const SECOND = "1f8fad5b-d9cb-469f-a165-70867728950e";

describe("C3-L12-034 C3-L12-040 C3-L12-052 TL-02 TL-12 the publication", () => {
  it("C3-L12-034 starts with no record and no request", () => {
    const live = createLiveTwelveLeadPublication();

    expect(live.publication.records()).toEqual([]);
    expect(live.publication.openRequest()).toBeUndefined();
  });

  it("C3-L12-034 TL-02 keeps the records oldest first, a new array per append", () => {
    const live = createLiveTwelveLeadPublication();
    const first = recordWith(FIRST);
    const second = recordWith(SECOND);

    live.add(first);
    const afterFirst = live.publication.records();
    live.add(second);

    expect(afterFirst).toEqual([first]);
    expect(live.publication.records()).toEqual([first, second]);
    expect(live.publication.records()).not.toBe(afterFirst);
  });

  it("C3-L12-040 TL-12 a request counts from 1 and changes with every press, also for the same record", () => {
    const live = createLiveTwelveLeadPublication();
    const first = recordWith(FIRST);
    live.add(first);

    expect(live.requestOpen(first.id)).toBe(true);
    expect(live.publication.openRequest()).toEqual({ recordId: first.id, seq: 1 });
    expect(live.requestOpen(first.id)).toBe(true);
    expect(live.publication.openRequest()).toEqual({ recordId: first.id, seq: 2 });
  });

  it("C3-L12-040 a request for a record that does not exist is dropped and does not count", () => {
    const live = createLiveTwelveLeadPublication();
    live.add(recordWith(FIRST));

    expect(live.requestOpen(ReportIdSchema.parse(SECOND))).toBe(false);
    expect(live.publication.openRequest()).toBeUndefined();
    expect(live.requestOpen(ReportIdSchema.parse(FIRST))).toBe(true);
    expect(live.publication.openRequest()?.seq).toBe(1);
  });
});
