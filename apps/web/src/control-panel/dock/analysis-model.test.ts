import { describe, expect, it } from "vitest";

import type { EventLogEntry } from "@openresus/protocol";
import { EventLogEntrySchema } from "@openresus/protocol";

import { ANALYSIS_DUE_MS, ANALYSIS_WARN_MS, analysisView, cprStartMs } from "./analysis-model.js";
import { cprDurationMs } from "./cpr-duration.js";

function flags(seq: number, atMs: number, cprInProgress: boolean): EventLogEntry {
  return EventLogEntrySchema.parse({
    seq,
    type: "setFlags",
    payload: { flags: { cprInProgress } },
    sessionTimeMs: atMs,
    source: "instructor",
  });
}

function analysed(seq: number, atMs: number, source: "device" | "instructor"): EventLogEntry {
  return EventLogEntrySchema.parse({
    seq,
    type: "rhythmAnalysed",
    payload: { source },
    sessionTimeMs: atMs,
    source,
  });
}

describe("analysis constants", () => {
  it("warns from 1:45 and is due from 2:00", () => {
    expect(ANALYSIS_WARN_MS).toBe(105_000);
    expect(ANALYSIS_DUE_MS).toBe(120_000);
  });
});

describe("cprStartMs", () => {
  it("is undefined without a setFlags entry and while CPR was put off again", () => {
    expect(cprStartMs([])).toBeUndefined();
    expect(cprStartMs([flags(1, 1_000, true), flags(2, 5_000, false)])).toBeUndefined();
  });

  it("is the time of the first entry that put CPR on, and a new start after an off", () => {
    expect(cprStartMs([flags(1, 1_000, true), flags(2, 3_000, true)])).toBe(1_000);
    expect(cprStartMs([flags(1, 1_000, true), flags(2, 5_000, false), flags(3, 9_000, true)])).toBe(
      9_000,
    );
  });
});

describe("analysisView", () => {
  const start = flags(1, 10_000, true);

  it("is off while CPR is off", () => {
    expect(analysisView({ cprOn: false, entries: [start], pauses: [], nowMs: 50_000 }).phase).toBe(
      "off",
    );
  });

  it("counts from the CPR start when no analysis followed", () => {
    const view = analysisView({ cprOn: true, entries: [start], pauses: [], nowMs: 40_000 });
    expect(view).toEqual({ phase: "counting", elapsedMs: 30_000, source: "cpr", progress: 0.25 });
  });

  it("counts from the last rhythmAnalysed at or after the CPR start", () => {
    const entries = [
      analysed(0, 2_000, "device"),
      start,
      analysed(2, 30_000, "device"),
      analysed(3, 50_000, "instructor"),
    ];
    const view = analysisView({ cprOn: true, entries, pauses: [], nowMs: 80_000 });
    expect(view.source).toBe("analysis");
    expect(view.elapsedMs).toBe(30_000);
  });

  it("switches to warn at 1:45 and to due at 2:00", () => {
    const at = (nowMs: number): string =>
      analysisView({ cprOn: true, entries: [start], pauses: [], nowMs }).phase;
    expect(at(10_000 + 104_999)).toBe("counting");
    expect(at(10_000 + 105_000)).toBe("warn");
    expect(at(10_000 + 119_999)).toBe("warn");
    expect(at(10_000 + 120_000)).toBe("due");
    expect(
      analysisView({ cprOn: true, entries: [start], pauses: [], nowMs: 10_000 + 300_000 }).progress,
    ).toBe(1);
  });

  it("leaves paused time out and stands still during a pause", () => {
    const pauses = [{ startMs: 30_000, endMs: 60_000 }];
    const after = analysisView({ cprOn: true, entries: [start], pauses, nowMs: 100_000 });
    expect(after.elapsedMs).toBe(60_000);
    const during = analysisView({
      cprOn: true,
      entries: [start],
      pauses: [{ startMs: 70_000, endMs: null }],
      nowMs: 500_000,
    });
    expect(during.elapsedMs).toBe(60_000);
  });
});

describe("cprDurationMs", () => {
  it("is the time since the CPR start without paused time, and undefined while CPR is off", () => {
    const entries = [flags(1, 10_000, true)];
    expect(cprDurationMs(entries, [], 25_000)).toBe(15_000);
    expect(cprDurationMs(entries, [{ startMs: 12_000, endMs: 20_000 }], 25_000)).toBe(7_000);
    expect(cprDurationMs([], [], 25_000)).toBeUndefined();
  });
});
