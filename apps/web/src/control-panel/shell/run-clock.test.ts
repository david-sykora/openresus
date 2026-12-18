import { describe, expect, it } from "vitest";

import { NO_RUN_CLOCK, runMsAt, sessionMsAtRunMs } from "./run-clock.js";

import type { RunClock } from "./run-clock.js";

const PAUSED_ONCE: RunClock = {
  startedAtMs: 10_000,
  endedAtMs: null,
  pauses: [{ startMs: 40_000, endMs: 70_000 }],
};

const PAUSED_NOW: RunClock = {
  startedAtMs: 10_000,
  endedAtMs: null,
  pauses: [{ startMs: 40_000, endMs: null }],
};

describe("run time leaves out paused time", () => {
  it("a run that has not started has run time 0", () => {
    expect(runMsAt(NO_RUN_CLOCK, 50_000)).toBe(0);
  });

  it("run time before the first pause is the session time since the start", () => {
    expect(runMsAt(PAUSED_ONCE, 25_000)).toBe(15_000);
  });

  it("run time after a pause leaves the pause out", () => {
    expect(runMsAt(PAUSED_ONCE, 100_000)).toBe(60_000);
  });

  it("during a pause run time stands still at the start of the pause", () => {
    expect(runMsAt(PAUSED_NOW, 41_000)).toBe(30_000);
    expect(runMsAt(PAUSED_NOW, 90_000)).toBe(30_000);
  });

  it("a time before the start is run time 0", () => {
    expect(runMsAt(PAUSED_ONCE, 5_000)).toBe(0);
  });

  it("the inverse maps run time back to session time around a pause", () => {
    expect(sessionMsAtRunMs(PAUSED_ONCE, 15_000)).toBe(25_000);
    expect(sessionMsAtRunMs(PAUSED_ONCE, 60_000)).toBe(100_000);
    expect(sessionMsAtRunMs(PAUSED_ONCE, 30_000)).toBe(40_000);
  });

  it("a run time beyond an open pause lies at the start of the pause", () => {
    expect(sessionMsAtRunMs(PAUSED_NOW, 90_000)).toBe(40_000);
  });

  it("in preparation the inverse returns the run time itself", () => {
    expect(sessionMsAtRunMs(NO_RUN_CLOCK, 7_000)).toBe(7_000);
  });
});
