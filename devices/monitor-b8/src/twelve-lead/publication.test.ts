import { createRoot } from "solid-js";
import { describe, expect, it } from "vitest";

import type { TwelveLeadRecord } from "@openresus/device-sdk/twelve-lead";
import { DeviceInstanceIdSchema, ReportIdSchema } from "@openresus/protocol";

import { createLiveTwelveLeadPublication } from "./publication.js";

function record(id: string): TwelveLeadRecord {
  return {
    id: ReportIdSchema.parse(id),
    deviceInstanceId: DeviceInstanceIdSchema.parse("323e4567-e89b-42d3-a456-426614174077"),
    deviceId: "monitor-b8",
    windowStartMs: 0,
    windowMs: 10_000,
    acquiredAtMs: 10_800,
    acquiredClockText: "00:00:10",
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

const FIRST = "00000000-0000-4000-8000-000000000001";
const SECOND = "00000000-0000-4000-8000-000000000002";

describe("MonitorB8 12-lead publication (B8-L12-016, B8-L12-031, TL-02, TL-12)", () => {
  it("B8-L12-031 TL-02 starts with no record and no request, and keeps every record in the order it was added", () => {
    createRoot((dispose) => {
      const live = createLiveTwelveLeadPublication();
      expect(live.publication.records()).toEqual([]);
      expect(live.publication.openRequest()).toBeUndefined();
      live.add(record(FIRST));
      live.add(record(SECOND));
      expect(live.publication.records().map((entry) => entry.id)).toEqual([FIRST, SECOND]);
      dispose();
    });
  });

  it("B8-L12-016 TL-12 requests the opening of a kept record with a counter that starts at 1 and changes with every request", () => {
    createRoot((dispose) => {
      const live = createLiveTwelveLeadPublication();
      live.add(record(FIRST));
      expect(live.requestOpen(ReportIdSchema.parse(FIRST))).toBe(true);
      expect(live.publication.openRequest()).toEqual({ recordId: FIRST, seq: 1 });
      expect(live.requestOpen(ReportIdSchema.parse(FIRST))).toBe(true);
      expect(live.publication.openRequest()).toEqual({ recordId: FIRST, seq: 2 });
      dispose();
    });
  });

  it("B8-L12-016 TL-12 makes no request for a record the device has not kept", () => {
    createRoot((dispose) => {
      const live = createLiveTwelveLeadPublication();
      expect(live.requestOpen(ReportIdSchema.parse(SECOND))).toBe(false);
      expect(live.publication.openRequest()).toBeUndefined();
      dispose();
    });
  });
});
