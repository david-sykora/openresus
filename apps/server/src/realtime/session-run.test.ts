import { describe, expect, it } from "vitest";

import { DeviceInstanceIdSchema, SessionTimeMsSchema } from "@openresus/protocol";
import type { EventLogEntry, InstructorCommand, SessionTimeMs } from "@openresus/protocol";

import {
  PREPARATION_RUN,
  SessionRun,
  advanceRun,
  isRunCommand,
  rebuildRun,
} from "./session-run.js";

const testInstance = DeviceInstanceIdSchema.parse("00000001-0000-4000-8000-0000000000aa");

function at(value: number): SessionTimeMs {
  return SessionTimeMsSchema.parse(value);
}

/** The entry a run command leaves in the log. */
type RunEntryType = "startRun" | "restartCycle" | "endRun" | "runPaused" | "runResumed";

function entry(seq: number, type: RunEntryType, time: number): EventLogEntry {
  return { seq, sessionTimeMs: at(time), source: "instructor", type, payload: {} };
}

const NO_PAUSE = { paused: false, pausedTotalMs: 0, pauseStartedAtMs: null };

describe("SessionRun", () => {
  it("starts in preparation without any time", () => {
    expect(new SessionRun().state()).toEqual({
      phase: "preparation",
      startedAtMs: null,
      endedAtMs: null,
      cycleStartedAtMs: null,
      ...NO_PAUSE,
    });
  });

  it("startRun sets the start and the cycle start to the command's time", () => {
    const run = new SessionRun();
    expect(run.apply("startRun", at(1500))).toEqual({
      phase: "running",
      startedAtMs: 1500,
      endedAtMs: null,
      cycleStartedAtMs: 1500,
      ...NO_PAUSE,
    });
    expect(run.state().phase).toBe("running");
  });

  it("restartCycle sets only the cycle start", () => {
    const run = new SessionRun();
    run.apply("startRun", at(1000));
    expect(run.apply("restartCycle", at(121_000))).toEqual({
      phase: "running",
      startedAtMs: 1000,
      endedAtMs: null,
      cycleStartedAtMs: 121_000,
      ...NO_PAUSE,
    });
  });

  it("endRun sets the end and keeps the other times", () => {
    const run = new SessionRun();
    run.apply("startRun", at(1000));
    run.apply("restartCycle", at(5000));
    expect(run.apply("endRun", at(9000))).toEqual({
      phase: "ended",
      startedAtMs: 1000,
      endedAtMs: 9000,
      cycleStartedAtMs: 5000,
      ...NO_PAUSE,
    });
  });

  it("accepts startRun only in preparation", () => {
    const run = new SessionRun();
    expect(run.refusalFor("startRun")).toBeUndefined();
    run.apply("startRun", at(1));
    expect(run.refusalFor("startRun")).toMatchObject({ ok: false, error: "conflict" });
    run.apply("endRun", at(2));
    expect(run.refusalFor("startRun")).toMatchObject({ ok: false, error: "conflict" });
  });

  it.each(["restartCycle", "endRun", "pauseRun"] as const)(
    "accepts %s only while running",
    (type) => {
      const run = new SessionRun();
      expect(run.refusalFor(type)).toMatchObject({ ok: false, error: "conflict" });
      run.apply("startRun", at(1));
      expect(run.refusalFor(type)).toBeUndefined();
      run.apply("endRun", at(2));
      expect(run.refusalFor(type)).toMatchObject({ ok: false, error: "conflict" });
    },
  );

  it("starts from the run it is given", () => {
    const given = { ...PREPARATION_RUN, phase: "running", startedAtMs: at(7) } as const;
    expect(new SessionRun(given).state()).toBe(given);
  });
});

describe("rebuildRun", () => {
  it("gives preparation for a log without run commands", () => {
    expect(rebuildRun([])).toEqual(PREPARATION_RUN);
  });

  it("rebuilds a running run from startRun", () => {
    expect(rebuildRun([entry(2, "startRun", 1000)])).toEqual({
      phase: "running",
      startedAtMs: 1000,
      endedAtMs: null,
      cycleStartedAtMs: 1000,
      ...NO_PAUSE,
    });
  });

  it("takes the cycle start from the newest restartCycle", () => {
    const run = rebuildRun([entry(2, "startRun", 1000), entry(5, "restartCycle", 4000)]);
    expect(run).toMatchObject({ phase: "running", cycleStartedAtMs: 4000 });
  });

  it("rebuilds an ended run from endRun", () => {
    const run = rebuildRun([
      entry(2, "startRun", 1000),
      entry(5, "restartCycle", 4000),
      entry(6, "endRun", 9000),
    ]);
    expect(run).toEqual({
      phase: "ended",
      startedAtMs: 1000,
      endedAtMs: 9000,
      cycleStartedAtMs: 4000,
      ...NO_PAUSE,
    });
  });

  it("gives the state the same commands give", () => {
    const run = new SessionRun();
    run.apply("startRun", at(100));
    run.apply("restartCycle", at(200));
    run.apply("endRun", at(300));
    const rebuilt = rebuildRun([
      entry(1, "startRun", 100),
      entry(2, "restartCycle", 200),
      entry(3, "endRun", 300),
    ]);
    expect(rebuilt).toEqual(run.state());
  });

  it("ignores an entry that is not a run command", () => {
    const other: EventLogEntry = {
      seq: 1,
      sessionTimeMs: at(5),
      source: "server",
      type: "sessionStarted",
      payload: {},
    };
    expect(rebuildRun([other])).toEqual(PREPARATION_RUN);
  });
});

describe("isRunCommand", () => {
  it.each(["startRun", "restartCycle", "endRun", "pauseRun", "resumeRun"] as const)(
    "is true for %s",
    (type) => {
      const command: InstructorCommand = { type };
      expect(isRunCommand(command)).toBe(true);
    },
  );

  it("is false for other commands", () => {
    expect(isRunCommand({ type: "endSession" })).toBe(false);
    expect(isRunCommand({ type: "removeDevice", deviceInstanceId: testInstance })).toBe(false);
  });
});

describe("RP-01 pause and resume of the run", () => {
  function runningAt(startedAt: number): SessionRun {
    const run = new SessionRun();
    run.apply("startRun", at(startedAt));
    return run;
  }

  it("RP-01 pauseRun marks the run paused from the command's time and keeps the other times", () => {
    const run = runningAt(1000);

    expect(run.apply("pauseRun", at(31_000))).toEqual({
      phase: "running",
      startedAtMs: 1000,
      endedAtMs: null,
      cycleStartedAtMs: 1000,
      paused: true,
      pausedTotalMs: 0,
      pauseStartedAtMs: 31_000,
    });
  });

  it("RP-01 resumeRun adds the pause to the paused time and moves the cycle start by it", () => {
    const run = runningAt(1000);
    run.apply("pauseRun", at(31_000));

    expect(run.apply("resumeRun", at(41_000))).toEqual({
      phase: "running",
      startedAtMs: 1000,
      endedAtMs: null,
      cycleStartedAtMs: 11_000,
      paused: false,
      pausedTotalMs: 10_000,
      pauseStartedAtMs: null,
    });
  });

  it("RP-01 adds up several pauses", () => {
    const run = runningAt(0);
    run.apply("pauseRun", at(10_000));
    run.apply("resumeRun", at(15_000));
    run.apply("pauseRun", at(20_000));

    expect(run.apply("resumeRun", at(23_000))).toMatchObject({
      pausedTotalMs: 8_000,
      cycleStartedAtMs: 8_000,
    });
  });

  it("RP-01 refuses a repeated pauseRun, a resumeRun without a pause and both outside the running phase", () => {
    const run = new SessionRun();
    expect(run.refusalFor("pauseRun")).toMatchObject({ ok: false, error: "conflict" });
    expect(run.refusalFor("resumeRun")).toMatchObject({ ok: false, error: "conflict" });
    run.apply("startRun", at(1));
    expect(run.refusalFor("pauseRun")).toBeUndefined();
    expect(run.refusalFor("resumeRun")).toMatchObject({ ok: false, error: "conflict" });
    run.apply("pauseRun", at(2));
    expect(run.refusalFor("pauseRun")).toMatchObject({ ok: false, error: "conflict" });
    expect(run.refusalFor("resumeRun")).toBeUndefined();
    run.apply("endRun", at(3));
    expect(run.refusalFor("pauseRun")).toMatchObject({ ok: false, error: "conflict" });
    expect(run.refusalFor("resumeRun")).toMatchObject({ ok: false, error: "conflict" });
  });

  it("RP-01 restartCycle during a pause starts the cycle at the time the pause stands at", () => {
    const run = runningAt(0);
    run.apply("pauseRun", at(10_000));

    expect(run.apply("restartCycle", at(14_000))).toMatchObject({ cycleStartedAtMs: 10_000 });
    expect(run.apply("resumeRun", at(20_000))).toMatchObject({
      cycleStartedAtMs: 20_000,
      pausedTotalMs: 10_000,
    });
  });

  it("RP-01 endRun during a pause ends the pause with the run", () => {
    const run = runningAt(0);
    run.apply("pauseRun", at(10_000));

    expect(run.apply("endRun", at(16_000))).toEqual({
      phase: "ended",
      startedAtMs: 0,
      endedAtMs: 16_000,
      cycleStartedAtMs: 6_000,
      paused: false,
      pausedTotalMs: 6_000,
      pauseStartedAtMs: null,
    });
  });

  it("RP-01 a resume without a pause changes nothing", () => {
    expect(advanceRun(PREPARATION_RUN, "resumeRun", at(5))).toEqual(PREPARATION_RUN);
  });

  it("RP-08 rebuilds the paused time and the pause that goes on from the entries", () => {
    const entries = [
      entry(1, "startRun", 1000),
      entry(2, "runPaused", 11_000),
      entry(3, "runResumed", 14_000),
      entry(4, "runPaused", 20_000),
    ];

    expect(rebuildRun(entries)).toEqual({
      phase: "running",
      startedAtMs: 1000,
      endedAtMs: null,
      cycleStartedAtMs: 4_000,
      paused: true,
      pausedTotalMs: 3_000,
      pauseStartedAtMs: 20_000,
    });
  });

  it("RP-08 gives the state the same commands give, whatever the order of the entries", () => {
    const run = new SessionRun();
    run.apply("startRun", at(100));
    run.apply("pauseRun", at(200));
    run.apply("restartCycle", at(250));
    run.apply("resumeRun", at(300));
    run.apply("pauseRun", at(400));
    run.apply("resumeRun", at(450));
    run.apply("endRun", at(500));
    const entries = [
      entry(1, "startRun", 100),
      entry(2, "runPaused", 200),
      entry(3, "restartCycle", 250),
      entry(4, "runResumed", 300),
      entry(5, "runPaused", 400),
      entry(6, "runResumed", 450),
      entry(7, "endRun", 500),
    ];

    expect(rebuildRun(entries)).toEqual(run.state());
    expect(rebuildRun([...entries].reverse())).toEqual(run.state());
  });
});
