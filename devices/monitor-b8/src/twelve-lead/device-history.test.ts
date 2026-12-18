import { describe, expect, it } from "vitest";

import { MIN_HISTORY_RETENTION_MS, TWELVE_LEAD_WINDOW_MS } from "@openresus/device-sdk/twelve-lead";

import { patientWith } from "../monitoring/patient.test-support.js";
import { createDeviceHistory } from "./device-history.js";

describe("MonitorB8 12-lead device history (B8-L12-010, B8-L12-031)", () => {
  it("B8-L12-010 covers nothing before the first patient snapshot and cannot freeze a window", () => {
    const device = createDeviceHistory();
    expect(device.coveredFromMs()).toBeUndefined();
    expect(() => device.history.freeze(0)).toThrow(/covers nothing/);
  });

  it("B8-L12-010 starts covering at the time of the first snapshot, whether the device is on or off, and freezes a window from it", () => {
    const device = createDeviceHistory();
    device.applyPatient(
      2500,
      patientWith({ attachments: { ecgLeads: { set: "twelveLead", off: [] } } }),
    );
    expect(device.coveredFromMs()).toBe(2500);
    const signal = device.history.freeze(2500);
    expect(signal.segments).toHaveLength(1);
    expect(signal.segments[0]).toMatchObject({ fromMs: 2500, toMs: 2500 + TWELVE_LEAD_WINDOW_MS });
    expect(signal.pulses).toEqual([]);
    expect(signal.shockTimesMs).toEqual([]);
    expect(signal.mainsHz).toBe(50);
    expect(signal.cprRateCpm).toBe(110);
    expect(signal.motionIntensity).toBe(0.5);
    expect(signal.mainsAmplitudeMv).toBe(0.05);
  });

  it("B8-L12-010 records a change of the inputs as a new segment and the unusable leads as lead-off intervals", () => {
    const device = createDeviceHistory();
    device.applyPatient(
      0,
      patientWith({ attachments: { ecgLeads: { set: "twelveLead", off: [] } } }),
    );
    device.applyPatient(
      4000,
      patientWith({ attachments: { ecgLeads: { set: "twelveLead", off: ["V3"] } } }),
    );
    device.applyPatient(
      7000,
      patientWith({ attachments: { ecgLeads: { set: "twelveLead", off: [] } } }),
    );
    const signal = device.history.freeze(0);
    expect(signal.segments.map((segment) => [segment.fromMs, segment.toMs])).toEqual([
      [0, 4000],
      [4000, 7000],
      [7000, 10_000],
    ]);
    expect(signal.leadsOff).toEqual([{ lead: "V3", fromMs: 4000, toMs: 7000 }]);
  });

  it("B8-L12-010 keeps the history for the retention of 60 s and moves the start of the coverage with it", () => {
    const device = createDeviceHistory();
    device.applyPatient(0, patientWith());
    device.applyPatient(MIN_HISTORY_RETENTION_MS + 5000, patientWith());
    expect(device.coveredFromMs()).toBe(5000);
    expect(() => device.history.freeze(4000)).toThrow(/covers/);
    expect(device.history.freeze(5000).segments).toHaveLength(1);
  });
});
