import { describe, expect, it } from "vitest";

import { createFakeClock, createFakeWallClock } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";
import { SessionTimeMsSchema } from "@openresus/protocol";
import type { RunState } from "@openresus/protocol";

import { PREPARATION_RUN, advanceRun } from "./session-run.js";
import { createSessionTime, createSimulationTime } from "./session-time.js";

import type { RunCommandType } from "./session-run.js";
import type { SessionTime, SimulationTime } from "./session-time.js";

const CREATED_AT = 1_800_000_000_000;

interface Fixture {
  readonly clock: FakeClock;
  readonly start: (createdAtEpochMs?: number, loggedUntilMs?: number) => SessionTime;
}

/** A process whose monotonic clock starts at an arbitrary reading and whose wall clock reads `wallNowMs`. */
function processAt(wallNowMs: number, monotonicStartMs = 5_000): Fixture {
  const clock = createFakeClock(monotonicStartMs);
  const wallClock = createFakeWallClock(clock, wallNowMs);
  return {
    clock,
    start: (createdAtEpochMs = CREATED_AT, loggedUntilMs = 0): SessionTime =>
      createSessionTime({ clock, wallClock, createdAtEpochMs, loggedUntilMs }),
  };
}

describe("createSessionTime", () => {
  it("reads 0 when the session has just been created, whatever the monotonic clock reads", () => {
    expect(processAt(CREATED_AT, 0).start().now()).toBe(0);
    expect(processAt(CREATED_AT, 987_654.5).start().now()).toBe(0);
  });

  it("reads the session's age when the time base starts later (a restart)", () => {
    expect(
      processAt(CREATED_AT + 3_600_000)
        .start()
        .now(),
    ).toBe(3_600_000);
  });

  it("advances with the monotonic clock after the start", () => {
    const { clock, start } = processAt(CREATED_AT + 1_000);
    const time = start();
    clock.advanceBy(1);
    expect(time.now()).toBe(1_001);
    clock.advanceBy(12_499);
    expect(time.now()).toBe(13_500);
  });

  it("does not read the wall clock again, so a wall clock jump changes nothing", () => {
    const clock = createFakeClock(0);
    let wallNow = CREATED_AT + 2_000;
    const time = createSessionTime({
      clock,
      wallClock: { nowEpochMs: () => wallNow, nowIso: () => new Date(wallNow).toISOString() },
      createdAtEpochMs: CREATED_AT,
      loggedUntilMs: 0,
    });
    wallNow -= 1_000_000;
    clock.advanceBy(500);
    expect(time.now()).toBe(2_500);
  });

  it("rounds down to whole milliseconds", () => {
    const { clock, start } = processAt(CREATED_AT + 100);
    const time = start();
    clock.advanceBy(10.9);
    expect(time.now()).toBe(110);
    clock.advanceBy(0.1);
    expect(time.now()).toBe(111);
  });

  it("is never lower than the latest session time in the log (the wall clock moved back)", () => {
    const { clock, start } = processAt(CREATED_AT + 1_000);
    const time = start(CREATED_AT, 60_000);
    expect(time.now()).toBe(60_000);
    clock.advanceBy(250);
    expect(time.now()).toBe(60_250);
  });

  it("uses the wall clock when it is ahead of the log", () => {
    expect(
      processAt(CREATED_AT + 90_000)
        .start(CREATED_AT, 60_000)
        .now(),
    ).toBe(90_000);
  });

  it("reads 0 and not a negative time when the wall clock is before the creation time", () => {
    expect(
      processAt(CREATED_AT - 5_000)
        .start()
        .now(),
    ).toBe(0);
  });

  it("gives each session its own time base on the same clock", () => {
    const { clock, start } = processAt(CREATED_AT + 1_000);
    const first = start(CREATED_AT);
    const second = start(CREATED_AT + 400);
    clock.advanceBy(500);
    expect([first.now(), second.now()]).toEqual([1_500, 1_100]);
  });
});

interface SimulationFixture {
  readonly clock: FakeClock;
  readonly command: (type: RunCommandType) => void;
  readonly simulation: SimulationTime;
}

describe("createSimulationTime", () => {
  function simulationAt(): SimulationFixture {
    const clock = createFakeClock(0);
    const time = createSessionTime({
      clock,
      wallClock: createFakeWallClock(clock, CREATED_AT),
      createdAtEpochMs: CREATED_AT,
      loggedUntilMs: 0,
    });
    let run: RunState = PREPARATION_RUN;
    return {
      clock,
      command: (type): void => {
        run = advanceRun(run, type, time.now());
      },
      simulation: createSimulationTime(time, () => run),
    };
  }

  it("RP-02 is the session time before the run starts and in a run that was never paused", () => {
    const { clock, command, simulation } = simulationAt();
    clock.advanceBy(1500);
    expect(simulation.now()).toBe(1500);

    command("startRun");
    clock.advanceBy(2500);

    expect(simulation.now()).toBe(4000);
  });

  it("RP-02 stands still while the run is paused, whatever the session time does", () => {
    const { clock, command, simulation } = simulationAt();
    command("startRun");
    clock.advanceBy(3000);
    command("pauseRun");

    expect(simulation.now()).toBe(3000);
    clock.advanceBy(60_000);

    expect(simulation.now()).toBe(3000);
  });

  it("RP-02 continues from the frozen time after the resume and keeps the paused time out", () => {
    const { clock, command, simulation } = simulationAt();
    command("startRun");
    clock.advanceBy(3000);
    command("pauseRun");
    clock.advanceBy(60_000);
    command("resumeRun");

    expect(simulation.now()).toBe(3000);
    clock.advanceBy(500);
    expect(simulation.now()).toBe(3500);
    command("pauseRun");
    clock.advanceBy(10_000);
    command("resumeRun");
    clock.advanceBy(100);

    expect(simulation.now()).toBe(3600);
  });

  it("RP-02 converts the session time of a moment into simulation time", () => {
    const { clock, command, simulation } = simulationAt();
    command("startRun");
    clock.advanceBy(3000);
    command("pauseRun");
    clock.advanceBy(60_000);
    command("resumeRun");
    clock.advanceBy(1000);

    expect(simulation.fromSessionTime(SessionTimeMsSchema.parse(64_000))).toBe(4000);
    expect(simulation.fromSessionTime(SessionTimeMsSchema.parse(0))).toBe(0);
  });

  it("RP-02 converts a session time during a pause to the time the simulation stands at", () => {
    const { clock, command, simulation } = simulationAt();
    command("startRun");
    clock.advanceBy(3000);
    command("pauseRun");
    clock.advanceBy(5000);

    expect(simulation.fromSessionTime(SessionTimeMsSchema.parse(8000))).toBe(3000);
  });
});

describe("SimulationTime.toSessionTime", () => {
  function simulationOf(run: RunState): ReturnType<typeof createSimulationTime> {
    const clock = createFakeClock(0);
    const time = createSessionTime({
      clock,
      wallClock: createFakeWallClock(clock, CREATED_AT),
      createdAtEpochMs: CREATED_AT,
      loggedUntilMs: 0,
    });
    return createSimulationTime(time, () => run);
  }

  it("adds the whole paused time that is over to every time, whenever it was set", () => {
    const run = advanceRun(
      advanceRun(
        advanceRun(PREPARATION_RUN, "startRun", SessionTimeMsSchema.parse(0)),
        "pauseRun",
        SessionTimeMsSchema.parse(1000),
      ),
      "resumeRun",
      SessionTimeMsSchema.parse(1500),
    );
    const simulation = simulationOf(run);

    expect(simulation.toSessionTime(SessionTimeMsSchema.parse(0))).toBe(500);
    expect(simulation.toSessionTime(SessionTimeMsSchema.parse(999))).toBe(1499);
    expect(simulation.toSessionTime(SessionTimeMsSchema.parse(1000))).toBe(1500);
    expect(simulation.toSessionTime(SessionTimeMsSchema.parse(2999))).toBe(3499);
  });

  it("does not count a pause that goes on, so the values stand still during it", () => {
    const started = advanceRun(PREPARATION_RUN, "startRun", SessionTimeMsSchema.parse(0));
    const paused = advanceRun(started, "pauseRun", SessionTimeMsSchema.parse(1000));

    expect(simulationOf(paused).toSessionTime(SessionTimeMsSchema.parse(1000))).toBe(1000);
  });

  it("converts nothing when there was no pause", () => {
    expect(simulationOf(PREPARATION_RUN).toSessionTime(SessionTimeMsSchema.parse(42))).toBe(42);
  });
});
