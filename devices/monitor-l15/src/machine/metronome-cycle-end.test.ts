import { describe, expect, it } from "vitest";

import { aedMachine } from "./aed-rig.test-support.js";
import { TOCK_MS } from "./constants.js";
import { send, snapshotOf } from "./harness.test-support.js";
import { nextCompressionCycleEnd } from "./metronome-schedule.js";

import type { MachineContext } from "./context.js";
import type { Harness } from "./harness.test-support.js";

interface RunningMetronome {
  readonly harness: Harness;
  /** Clock time in milliseconds of the first tock. */
  readonly startedAtMs: number;
}

/** A device whose metronome runs at 30:2 from clock time `startedAtMs`. */
function runningFrom(): RunningMetronome {
  const harness = aedMachine();
  send(harness, { type: "metronome.start" });
  const startedAtMs = snapshotOf(harness).context.metronome.cycleStartedAtMs;
  if (startedAtMs === undefined) {
    throw new Error("the metronome did not start a cycle");
  }
  return { harness, startedAtMs };
}

function contextOf(harness: Harness): MachineContext {
  return snapshotOf(harness).context;
}

describe("the end of the compression cycle for the CPR interval (L15-AED-023, OQ-182)", () => {
  it("L15-AED-023 without a running metronome the time stays as it is", () => {
    const harness = aedMachine();
    expect(nextCompressionCycleEnd(contextOf(harness), 123_456)).toBe(123_456);
  });

  it("L15-AED-023 a time inside the compressions ends with the last compression of the cycle", () => {
    const { harness, startedAtMs } = runningFrom();
    const end = startedAtMs + 30 * TOCK_MS;
    expect(nextCompressionCycleEnd(contextOf(harness), startedAtMs)).toBe(end);
    expect(nextCompressionCycleEnd(contextOf(harness), startedAtMs + 5 * TOCK_MS + 1)).toBe(end);
    expect(nextCompressionCycleEnd(contextOf(harness), end - 1)).toBe(end);
  });

  it("L15-AED-023 a time at the end of the compressions stays", () => {
    const { harness, startedAtMs } = runningFrom();
    const end = startedAtMs + 30 * TOCK_MS;
    expect(nextCompressionCycleEnd(contextOf(harness), end)).toBe(end);
  });

  it("L15-AED-023 a time in the pause for the ventilations ends with the next cycle", () => {
    const { harness, startedAtMs } = runningFrom();
    const firstEnd = startedAtMs + 30 * TOCK_MS;
    const inPause = nextCompressionCycleEnd(contextOf(harness), firstEnd + 1);
    expect(inPause).toBeGreaterThan(firstEnd + 1);
    const period = inPause - firstEnd;
    expect(period).toBeGreaterThan(30 * TOCK_MS);
    expect(nextCompressionCycleEnd(contextOf(harness), firstEnd + period - 1)).toBe(inPause);
  });

  it("L15-AED-023 a time many cycles later ends with the last compression of its cycle", () => {
    const { harness, startedAtMs } = runningFrom();
    const firstEnd = startedAtMs + 30 * TOCK_MS;
    const period = nextCompressionCycleEnd(contextOf(harness), firstEnd + 1) - firstEnd;
    const end = nextCompressionCycleEnd(contextOf(harness), startedAtMs + 120_000);
    expect(end).toBeGreaterThanOrEqual(startedAtMs + 120_000);
    expect((end - firstEnd) % period).toBe(0);
    expect(end - (startedAtMs + 120_000)).toBeLessThan(period);
  });
});
