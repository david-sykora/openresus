import { describe, expect, it } from "vitest";

import { RunStateSchema } from "@openresus/protocol";
import type { EventLogEntry, RunState } from "@openresus/protocol";

import { entry, shockEntry } from "./entry-fixtures.test-support.js";
import { foldTimeline } from "./fold-timeline.js";
import { keyTimes } from "./key-times.js";

import type { KeyTimes } from "./key-times.js";

const STARTED_MS = 10_000;

function running(startedAtMs: number | null = STARTED_MS): RunState {
  return RunStateSchema.parse({
    phase: startedAtMs === null ? "preparation" : "running",
    startedAtMs,
    endedAtMs: null,
    cycleStartedAtMs: startedAtMs,
  });
}

function ended(endedAtMs: number): RunState {
  return RunStateSchema.parse({
    phase: "ended",
    startedAtMs: STARTED_MS,
    endedAtMs,
    cycleStartedAtMs: STARTED_MS,
  });
}

function times(
  entries: readonly EventLogEntry[],
  run: RunState = running(),
  nowMs = 100_000,
): KeyTimes {
  return keyTimes(foldTimeline(entries), run, nowMs);
}

function cpr(seq: number, on: boolean, sessionTimeMs: number): EventLogEntry {
  return entry(seq, "setFlags", { flags: { cprInProgress: on } }, { sessionTimeMs });
}

function shock(seq: number, sessionTimeMs: number, energyJ: number): EventLogEntry {
  return entry(
    seq,
    "defibrillate",
    { energyJ, synchronized: false, shockNumber: seq, at: sessionTimeMs },
    { source: "device", sessionTimeMs },
  );
}

function recorded(
  seq: number,
  catalogueItemId: string,
  sessionTimeMs: number,
  extra: Readonly<Record<string, unknown>> = {},
): EventLogEntry {
  return entry(seq, "recordEvent", { catalogueItemId, ...extra }, { sessionTimeMs });
}

describe("keyTimes", () => {
  it("DB-01 returns no key time for a run without entries", () => {
    expect(times([])).toEqual({
      scenarioStartMs: null,
      phases: [],
      scenarioEnd: null,
      overrides: [],
      cpr: null,
      firstShock: null,
      adrenaline: null,
      shocks: { count: 0, energiesJ: [] },
      rosc: null,
      runLength: { kind: "running", durationMs: 90_000 },
    });
  });

  it("DB-01 gives the time to CPR from the first setFlags that switches CPR on", () => {
    const result = times([cpr(1, false, 11_000), cpr(2, true, 25_000), cpr(3, true, 40_000)]);
    expect(result.cpr).toEqual({ atMs: 25_000, durationMs: 15_000, preparation: false });
  });

  it("DB-01 ignores a setFlags that does not carry cprInProgress", () => {
    const flags = entry(1, "setFlags", { flags: { motion: true } }, { sessionTimeMs: 20_000 });
    expect(times([flags]).cpr).toBeNull();
  });

  it("DB-01 counts CPR from preparation with the duration 0 and marks it as preparation", () => {
    const result = times([cpr(1, true, 4_000)]);
    expect(result.cpr).toEqual({ atMs: 4_000, durationMs: 0, preparation: true });
  });

  it("DB-01 counts every entry as preparation while the run has not started", () => {
    const result = times([cpr(1, true, 4_000), shock(2, 9_000, 200)], running(null), 20_000);
    expect(result.cpr).toEqual({ atMs: 4_000, durationMs: 0, preparation: true });
    expect(result.firstShock?.preparation).toBe(true);
    expect(result.runLength).toEqual({ kind: "none", durationMs: 0 });
  });

  it("DB-01 treats an entry at the very start of the run as the run, not as preparation", () => {
    expect(times([cpr(1, true, STARTED_MS)]).cpr).toEqual({
      atMs: STARTED_MS,
      durationMs: 0,
      preparation: false,
    });
  });

  it("DB-01 gives the first shock with its energy and the energies of all shocks in order", () => {
    const result = times([shock(1, 30_000, 200), shock(2, 90_000, 300), shock(3, 150_000, 360)]);
    expect(result.firstShock).toEqual({
      atMs: 30_000,
      durationMs: 20_000,
      preparation: false,
      energyJ: 200,
    });
    expect(result.shocks).toEqual({ count: 3, energiesJ: [200, 300, 360] });
  });

  it("DB-01 orders the shocks by effective time, not by arrival", () => {
    const result = times([shock(2, 90_000, 300), shock(1, 30_000, 200)]);
    expect(result.shocks.energiesJ).toEqual([200, 300]);
    expect(result.firstShock?.energyJ).toBe(200);
  });

  it("DB-01 takes a run without shocks as no first shock and a count of 0", () => {
    const result = times([cpr(1, true, 20_000), recorded(2, "adrenaline", 30_000)]);
    expect(result.firstShock).toBeNull();
    expect(result.shocks).toEqual({ count: 0, energiesJ: [] });
  });

  it("DB-01 counts the doses of adrenaline and times the first one", () => {
    const result = times([
      recorded(1, "adrenaline", 70_000, { doseText: "1 mg" }),
      recorded(2, "adrenaline", 40_000),
      recorded(3, "amiodarone", 20_000),
    ]);
    expect(result.adrenaline).toEqual({
      atMs: 40_000,
      durationMs: 30_000,
      preparation: false,
      doses: 2,
    });
  });

  it("DB-01 leaves a retracted adrenaline out of the time and of the doses", () => {
    const result = times([
      recorded(1, "adrenaline", 40_000),
      recorded(2, "adrenaline", 70_000),
      entry(3, "retractEvent", { targetSeq: 1 }, { sessionTimeMs: 71_000 }),
    ]);
    expect(result.adrenaline).toEqual({
      atMs: 70_000,
      durationMs: 60_000,
      preparation: false,
      doses: 1,
    });
  });

  it("DB-01 has no adrenaline time when every dose was retracted", () => {
    const result = times([
      recorded(1, "adrenaline", 40_000),
      entry(2, "retractEvent", { targetSeq: 1 }, { sessionTimeMs: 41_000 }),
    ]);
    expect(result.adrenaline).toBeNull();
  });

  it("DB-01 uses the amended time of an adrenaline entry", () => {
    const result = times([
      recorded(1, "adrenaline", 40_000),
      recorded(2, "adrenaline", 50_000),
      entry(3, "amendEvent", { targetSeq: 2, occurredAtMs: 25_000 }, { sessionTimeMs: 60_000 }),
    ]);
    expect(result.adrenaline).toEqual({
      atMs: 25_000,
      durationMs: 15_000,
      preparation: false,
      doses: 2,
    });
  });

  it("DB-01 counts an adrenaline from preparation with the duration 0", () => {
    const result = times([recorded(1, "adrenaline", 5_000), recorded(2, "adrenaline", 30_000)]);
    expect(result.adrenaline).toEqual({
      atMs: 5_000,
      durationMs: 0,
      preparation: true,
      doses: 2,
    });
  });

  it("DB-01 gives the time to ROSC from the first rosc entry that was not retracted", () => {
    const result = times([
      recorded(1, "rosc", 60_000),
      recorded(2, "rosc", 80_000),
      entry(3, "retractEvent", { targetSeq: 1 }, { sessionTimeMs: 61_000 }),
    ]);
    expect(result.rosc).toEqual({ atMs: 80_000, durationMs: 70_000, preparation: false });
  });

  it("DB-01 has no ROSC time without a rosc entry", () => {
    expect(times([recorded(1, "adrenaline", 40_000)]).rosc).toBeNull();
  });

  it("DB-01 gives the length of a running run up to now", () => {
    expect(times([], running(), 75_000).runLength).toEqual({ kind: "running", durationMs: 65_000 });
  });

  it("DB-01 gives the length of an ended run up to its end, whatever now is", () => {
    expect(times([], ended(190_000), 500_000).runLength).toEqual({
      kind: "ended",
      durationMs: 180_000,
    });
  });

  it("DB-01 never gives a negative length when now is before the start", () => {
    expect(times([], running(), 5_000).runLength).toEqual({ kind: "running", durationMs: 0 });
  });

  it("DB-01 does not depend on the order of the items", () => {
    const entries = [cpr(1, true, 20_000), shock(2, 30_000, 200), recorded(3, "rosc", 90_000)];
    const items = foldTimeline(entries);
    expect(keyTimes([...items].reverse(), running(), 100_000)).toEqual(
      keyTimes(items, running(), 100_000),
    );
  });

  it("DB-01 reads the energy of a shock from the payload of the device action", () => {
    const result = times([shockEntry(20)], running(5_000));
    expect(result.firstShock).toEqual({
      atMs: 20_000,
      durationMs: 15_000,
      preparation: false,
      energyJ: 150,
    });
  });

  describe("scenario course", () => {
    function phaseEntered(
      seq: number,
      sessionTimeMs: number,
      toPhaseId: string,
      cause: string,
      extra: Readonly<Record<string, unknown>> = {},
    ): EventLogEntry {
      return entry(
        seq,
        "scenarioPhaseEntered",
        { fromPhaseId: null, toPhaseId, cause, scenarioMs: 0, ...extra },
        { source: "server", sessionTimeMs },
      );
    }

    const COURSE: readonly EventLogEntry[] = [
      phaseEntered(1, 10_000, "vf-first", "start", { toTitle: { en: "VF – cycle 1" } }),
      phaseEntered(2, 70_000, "vf-second", "auto", { toTitle: { en: "VF – cycle 2" } }),
      entry(
        3,
        "scenarioPatientOverridden",
        { command: "setRhythm", scenarioMs: 70_000 },
        { source: "instructor", sessionTimeMs: 80_000 },
      ),
      phaseEntered(4, 130_000, "asystole", "jump"),
      entry(
        5,
        "scenarioEnded",
        { cause: "stopped", scenarioMs: 150_000 },
        { source: "instructor", sessionTimeMs: 160_000 },
      ),
    ];

    it("DB-01 gives the start of the scenario from the first phase with the cause start", () => {
      expect(times(COURSE).scenarioStartMs).toBe(10_000);
    });

    it("DB-01 lists the phase instances with their titles and the time each was left", () => {
      expect(times(COURSE).phases).toEqual([
        {
          phaseId: "vf-first",
          title: { en: "VF – cycle 1" },
          enteredAtMs: 10_000,
          leftAtMs: 70_000,
          cause: "start",
        },
        {
          phaseId: "vf-second",
          title: { en: "VF – cycle 2" },
          enteredAtMs: 70_000,
          leftAtMs: 130_000,
          cause: "auto",
        },
        {
          phaseId: "asystole",
          title: null,
          enteredAtMs: 130_000,
          leftAtMs: 160_000,
          cause: "jump",
        },
      ]);
    });

    it("DB-01 gives the end of the scenario and the manual changes of the patient", () => {
      const result = times(COURSE);
      expect(result.scenarioEnd).toEqual({ atMs: 160_000, cause: "stopped" });
      expect(result.overrides).toEqual([80_000]);
    });

    it("DB-01 leaves the last phase open while the scenario goes on", () => {
      const result = times(COURSE.slice(0, 2));
      expect(result.scenarioEnd).toBeNull();
      expect(result.phases.at(-1)?.leftAtMs).toBeNull();
    });

    it("DB-01 counts a phase that was entered again as another instance", () => {
      const again = [
        phaseEntered(1, 10_000, "a", "start"),
        phaseEntered(2, 20_000, "b", "auto"),
        phaseEntered(3, 30_000, "a", "jump"),
      ];
      expect(times(again).phases.map((phase) => phase.phaseId)).toEqual(["a", "b", "a"]);
    });

    it("DB-01 has no start without a phase with the cause start", () => {
      expect(times([phaseEntered(1, 10_000, "a", "jump")]).scenarioStartMs).toBeNull();
    });

    it("DB-01 does not depend on the order of the items of a scenario", () => {
      const items = foldTimeline(COURSE);
      expect(keyTimes([...items].reverse(), running(), 200_000)).toEqual(
        keyTimes(items, running(), 200_000),
      );
    });
  });
});
