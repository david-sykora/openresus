import { describe, expect, it } from "vitest";

import { MAX_PULSES_PER_CALL, deliverDue, pacerDeadline } from "./pacer-pulses.js";
import { inputAt, runningPacer, stoppedPacer } from "./pacer.test-support.js";

describe("MonitorD3 pulse delivery", () => {
  it("D3-PAC-031 OQ-2470 pulses are recorded at their due times, so a late wake-up does not move the rate", () => {
    const state = runningPacer(0, { mode: "fixed", rate: 60 });
    const late = deliverDue(state, inputAt(2300), "due");
    expect(late.pulses.map((pulse) => pulse.atMs)).toEqual([0, 1000, 2000]);
  });

  it("D3-PAC-032 OQ-2470 a pulse that a change made due in the past is recorded at the clock time, at once", () => {
    const state = { ...runningPacer(0, { mode: "fixed", rate: 30 }), rate: 210 };
    const now = deliverDue(state, inputAt(1500), "now");
    expect(now.pulses.map((pulse) => pulse.atMs)).toEqual([0, 1500]);
    expect(now.lastPulseAtMs).toBe(1500);
  });

  it("D3-PAC-031 nothing is delivered before the due time and the same state comes back", () => {
    const state = runningPacer(0, { mode: "fixed", rate: 60 });
    expect(deliverDue(state, inputAt(999), "due")).toBe(state);
    expect(deliverDue(stoppedPacer(), inputAt(999), "due").pulses).toEqual([]);
  });

  it("D3-PAC-031 OQ-2470 a clock that jumped far ahead replays only the pulses the sweeps can still draw", () => {
    const state = runningPacer(0, { mode: "fixed", rate: 210 });
    const jumped = deliverDue(state, inputAt(3_600_000), "due");
    expect(jumped.pulses.length).toBeLessThanOrEqual(110);
    expect(jumped.pulses.at(-1)?.atMs).toBeGreaterThan(3_600_000 - 400);
    expect(jumped.pulses.at(0)?.atMs).toBeGreaterThanOrEqual(3_600_000 - 30_000);
  });

  it("D3-PAC-031 the loop makes progress with each pulse: a corrupted state with a negative escape interval ends at the bound with one pulse at the clock time", () => {
    const corrupted = { ...runningPacer(0, { mode: "fixed" }), rate: -60 };
    const result = deliverDue(corrupted, inputAt(5000), "due");
    expect(result.pulses.at(-1)?.atMs).toBe(5000);
    expect(result.lastPulseAtMs).toBe(5000);
    expect(MAX_PULSES_PER_CALL).toBeGreaterThan(110);
  });

  it("D3-PAC-031 the next wake-up is the next pulse and never at or before the clock time", () => {
    const state = runningPacer(0, { mode: "fixed", rate: 60 });
    expect(pacerDeadline(state, 0)).toBe(1000);
    expect(pacerDeadline(state, 1000)).toBe(1001);
    expect(pacerDeadline(stoppedPacer(), 0)).toBeUndefined();
  });
});
