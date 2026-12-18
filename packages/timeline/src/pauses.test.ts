import { describe, expect, it } from "vitest";

import { RunStateSchema } from "@openresus/protocol";
import type { EventLogEntry, RunState } from "@openresus/protocol";

import { entry, shockEntry } from "./entry-fixtures.test-support.js";
import { foldTimeline } from "./fold-timeline.js";
import { keyTimes } from "./key-times.js";
import { pauseIntervals, pausedBetween } from "./pauses.js";

import type { PauseInterval } from "./pauses.js";

const STARTED_MS = 10_000;

function paused(seq: number, sessionTimeMs: number): EventLogEntry {
  return entry(seq, "runPaused", {}, { sessionTimeMs });
}

function resumed(seq: number, sessionTimeMs: number): EventLogEntry {
  return entry(seq, "runResumed", {}, { sessionTimeMs });
}

function runOf(fields: Readonly<Record<string, unknown>>): RunState {
  return RunStateSchema.parse({
    phase: "running",
    startedAtMs: STARTED_MS,
    endedAtMs: null,
    cycleStartedAtMs: STARTED_MS,
    paused: false,
    pausedTotalMs: 0,
    pauseStartedAtMs: null,
    ...fields,
  });
}

function intervalsOf(
  entries: readonly EventLogEntry[],
  endedAtMs: number | null = null,
): readonly PauseInterval[] {
  return pauseIntervals(foldTimeline(entries), endedAtMs);
}

describe("RP-03 pause entries in the timeline", () => {
  it("RP-03 folds runPaused and runResumed as items of the instructor", () => {
    const items = foldTimeline([paused(1, 20_000), resumed(2, 35_000)]);

    expect(items.map((item) => [item.seq, item.entry.type, item.timeMs])).toEqual([
      [1, "runPaused", 20_000],
      [2, "runResumed", 35_000],
    ]);
    expect(items.map((item) => item.source)).toEqual([
      { kind: "instructor" },
      { kind: "instructor" },
    ]);
    expect(items.every((item) => !item.retracted && !item.edited)).toBe(true);
  });

  it("RP-04 RP-05 folds rhythmAnalysed and hemodynamicsChanged as items", () => {
    const device = entry(
      3,
      "rhythmAnalysed",
      { source: "device", deviceInstanceId: "2f0c1c3e-5b7a-4a56-9a39-0e5f0c1d7a11" },
      {
        source: "device",
        deviceInstanceId: "2f0c1c3e-5b7a-4a56-9a39-0e5f0c1d7a11",
        sessionTimeMs: 40_000,
      },
    );
    const instructor = entry(
      4,
      "rhythmAnalysed",
      { source: "instructor" },
      { sessionTimeMs: 50_000 },
    );
    const hemodynamics = entry(
      5,
      "hemodynamicsChanged",
      { value: "unstable" },
      { sessionTimeMs: 55_000 },
    );

    const items = foldTimeline([hemodynamics, instructor, device]);

    expect(items.map((item) => item.entry.type)).toEqual([
      "rhythmAnalysed",
      "rhythmAnalysed",
      "hemodynamicsChanged",
    ]);
    expect(items.map((item) => item.source.kind)).toEqual(["device", "instructor", "instructor"]);
  });

  it("RP-03 folds a record without pause entries", () => {
    const entries = [
      entry(1, "startRun", {}, { sessionTimeMs: STARTED_MS }),
      entry(2, "setFlags", { flags: { cprInProgress: true } }, { sessionTimeMs: 12_000 }),
      shockEntry(3),
      entry(4, "recordEvent", { catalogueItemId: "adrenaline" }, { sessionTimeMs: 20_000 }),
      entry(5, "endRun", {}, { sessionTimeMs: 70_000 }),
    ];

    const items = foldTimeline(entries);

    expect(items.map((item) => [item.seq, item.timeMs, item.entry.type])).toEqual([
      [3, 3_000, "defibrillate"],
      [1, 10_000, "startRun"],
      [2, 12_000, "setFlags"],
      [4, 20_000, "recordEvent"],
      [5, 70_000, "endRun"],
    ]);
    expect(pauseIntervals(items, 70_000)).toEqual([]);
    const times = keyTimes(items, runOf({ phase: "ended", endedAtMs: 70_000 }), 100_000);
    expect(times.adrenaline).toMatchObject({ durationMs: 10_000, doses: 1 });
    expect(times.runLength).toEqual({ kind: "ended", durationMs: 60_000 });
  });
});

describe("RP-03 pauseIntervals and pausedBetween", () => {
  it("RP-03 pairs each runPaused with the next runResumed", () => {
    expect(
      intervalsOf([paused(1, 20_000), resumed(2, 30_000), paused(3, 50_000), resumed(4, 53_000)]),
    ).toEqual([
      { startMs: 20_000, endMs: 30_000 },
      { startMs: 50_000, endMs: 53_000 },
    ]);
  });

  it("RP-03 leaves a pause that goes on open", () => {
    expect(intervalsOf([paused(1, 20_000)])).toEqual([{ startMs: 20_000, endMs: null }]);
  });

  it("RP-03 ends a pause that is open when the run ends at the end of the run", () => {
    expect(intervalsOf([paused(1, 20_000)], 45_000)).toEqual([{ startMs: 20_000, endMs: 45_000 }]);
  });

  it("RP-03 ignores a runResumed without a pause and a second runPaused", () => {
    expect(
      intervalsOf([resumed(1, 15_000), paused(2, 20_000), paused(3, 22_000), resumed(4, 30_000)]),
    ).toEqual([{ startMs: 20_000, endMs: 30_000 }]);
  });

  it("RP-03 reads the pauses in seq order whatever the order of the items", () => {
    const items = foldTimeline([resumed(2, 30_000), paused(1, 20_000)]);

    expect(pauseIntervals([...items].reverse(), null)).toEqual([
      { startMs: 20_000, endMs: 30_000 },
    ]);
  });

  it("RP-03 counts the part of a pause that lies inside a span", () => {
    const pauses = [
      { startMs: 20_000, endMs: 30_000 },
      { startMs: 50_000, endMs: null },
    ];

    expect(pausedBetween(pauses, 10_000, 100_000)).toBe(10_000 + 50_000);
    expect(pausedBetween(pauses, 25_000, 55_000)).toBe(5_000 + 5_000);
    expect(pausedBetween(pauses, 30_000, 50_000)).toBe(0);
    expect(pausedBetween(pauses, 0, 20_000)).toBe(0);
    expect(pausedBetween(pauses, 60_000, 60_000)).toBe(0);
    expect(pausedBetween([], 0, 100)).toBe(0);
  });
});

describe("RP-03 keyTimes without the paused time", () => {
  function cprAt(seq: number, sessionTimeMs: number): EventLogEntry {
    return entry(seq, "setFlags", { flags: { cprInProgress: true } }, { sessionTimeMs });
  }

  it("RP-03 takes the paused time out of the time to an event after the pause", () => {
    const items = foldTimeline([paused(1, 20_000), resumed(2, 50_000), cprAt(3, 60_000)]);
    const run = runOf({ pausedTotalMs: 30_000 });

    const times = keyTimes(items, run, 100_000);

    // 60 s - 10 s since the start - 30 s paused.
    expect(times.cpr).toEqual({ atMs: 60_000, durationMs: 20_000, preparation: false });
  });

  it("RP-03 keeps the time to an event before the pause", () => {
    const items = foldTimeline([cprAt(1, 15_000), paused(2, 20_000), resumed(3, 50_000)]);

    expect(keyTimes(items, runOf({ pausedTotalMs: 30_000 }), 100_000).cpr?.durationMs).toBe(5_000);
  });

  it("RP-03 counts an event during a pause up to the time the pause began", () => {
    const items = foldTimeline([paused(1, 20_000), cprAt(2, 35_000)]);
    const run = runOf({ paused: true, pauseStartedAtMs: 20_000 });

    expect(keyTimes(items, run, 100_000).cpr?.durationMs).toBe(10_000);
  });

  it("RP-03 does not take pauses out of an event from preparation", () => {
    const items = foldTimeline([cprAt(1, 5_000), paused(2, 20_000), resumed(3, 50_000)]);

    expect(keyTimes(items, runOf({ pausedTotalMs: 30_000 }), 100_000).cpr).toEqual({
      atMs: 5_000,
      durationMs: 0,
      preparation: true,
    });
  });

  it("RP-03 takes the paused time out of the length of a running run", () => {
    const items = foldTimeline([paused(1, 20_000), resumed(2, 50_000)]);

    expect(keyTimes(items, runOf({ pausedTotalMs: 30_000 }), 100_000).runLength).toEqual({
      kind: "running",
      durationMs: 60_000,
    });
  });

  it("RP-03 stands the length of a paused run at the time the pause began", () => {
    const items = foldTimeline([paused(1, 20_000)]);
    const run = runOf({ paused: true, pauseStartedAtMs: 20_000 });

    expect(keyTimes(items, run, 100_000).runLength).toEqual({
      kind: "running",
      durationMs: 10_000,
    });
    expect(keyTimes(items, run, 500_000).runLength).toEqual({
      kind: "running",
      durationMs: 10_000,
    });
  });

  it("RP-03 takes the paused time out of the length of an ended run", () => {
    const items = foldTimeline([paused(1, 20_000), resumed(2, 50_000)]);
    const run = runOf({ phase: "ended", endedAtMs: 90_000, pausedTotalMs: 30_000 });

    expect(keyTimes(items, run, 200_000).runLength).toEqual({ kind: "ended", durationMs: 50_000 });
  });

  it("RP-03 never gives a negative length", () => {
    const run = runOf({ paused: true, pauseStartedAtMs: 5_000, pausedTotalMs: 9_000 });

    expect(keyTimes([], run, 1_000).runLength.durationMs).toBe(0);
  });
});
