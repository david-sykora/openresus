import { describe, expect, it } from "vitest";

import {
  MAX_EXTRA_CATEGORIES,
  MAX_PROGRESS_TASKS,
  PhaseProgressSchema,
  ScenarioProgressSchema,
  TaskProgressSchema,
  TransitionProgressSchema,
} from "./scenario-progress.js";

function task(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "first-shock",
    label: "First shock",
    state: "met",
    late: false,
    auto: true,
    atMs: 41_000,
    ...overrides,
  };
}

function transition(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    index: 0,
    toPhaseId: "rosc",
    toTitle: "ROSC",
    source: "monitor",
    label: "Shock ≥ 150 J",
    deterioration: false,
    holds: false,
    suppressed: false,
    proposed: false,
    ...overrides,
  };
}

function progress(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    scenarioId: "als-adult",
    title: "ALS adult",
    clockName: "od kolapsu",
    scenarioMs: 95_000,
    status: "running",
    mode: "auto",
    overridden: false,
    phases: [
      {
        id: "vf-first-cycle",
        title: "VF 1. cyklus",
        index: 0,
        state: "current",
        deterioration: false,
        taskCount: 2,
        metCount: 1,
      },
      {
        id: "rosc",
        title: "ROSC",
        index: 1,
        state: "future",
        deterioration: false,
        taskCount: 1,
        metCount: 0,
      },
    ],
    current: {
      id: "vf-first-cycle",
      title: "VF 1. cyklus",
      description: "The patient is unconscious, without a pulse.",
      enteredMs: 0,
      inPhaseMs: 95_000,
      isEnd: false,
      deterioration: false,
      tasks: [task(), task({ id: "adrenaline", state: "notDone", auto: false, atMs: null })],
      transitions: [transition()],
    },
    pending: null,
    proposal: null,
    extraCategories: [{ id: "communication", title: "Komunikace", tasks: [task({ id: "roles" })] }],
    summary: { met: 1, total: 4, late: 0 },
    endText: null,
    ...overrides,
  };
}

function ok(value: unknown): boolean {
  return ScenarioProgressSchema.safeParse(value).success;
}

describe("ScenarioProgressSchema", () => {
  it("accepts the view of a running scenario and round-trips it", () => {
    const value = progress();

    expect(ScenarioProgressSchema.parse(value)).toEqual(value);
    expect(ScenarioProgressSchema.parse(JSON.parse(JSON.stringify(value)) as unknown)).toEqual(
      value,
    );
  });

  it("accepts a pending transition, a proposal and an end text", () => {
    expect(
      ok(
        progress({
          pending: {
            transitionIndex: 0,
            toTitle: "ROSC",
            reason: "Shock 200 J, condition ≥ 150 J",
            remainingMs: 3_000,
          },
        }),
      ),
    ).toBe(true);
    expect(
      ok(
        progress({
          proposal: { transitionIndex: 1, toTitle: "ROSC", reason: "started by the instructor" },
        }),
      ),
    ).toBe(true);
    expect(ok(progress({ endText: "finished" }))).toBe(true);
    expect(ok(progress({ endText: "branchEnd" }))).toBe(true);
    expect(ok(progress({ endText: "other" }))).toBe(false);
  });

  it.each(["selected", "running", "ended"])("accepts the status %s", (status) => {
    expect(ok(progress({ status }))).toBe(true);
  });

  it.each([
    ["an unknown status", { status: "paused" }],
    ["an unknown mode", { mode: "manual" }],
    ["a negative scenario time", { scenarioMs: -1 }],
    ["no phases", { phases: [] }],
    ["21 phases", { phases: Array.from({ length: 21 }, () => progress()["phases"]).flat() }],
    ["a missing current phase", { current: undefined }],
    ["a scenario id that is not kebab-case", { scenarioId: "Als" }],
    ["an empty title", { title: "" }],
    ["an extra field", { extra: 1 }],
    ["a summary without late", { summary: { met: 1, total: 4 } }],
  ])("rejects %s", (_label, change) => {
    expect(ok(progress(change))).toBe(false);
  });

  it(`allows at most ${String(MAX_EXTRA_CATEGORIES)} extra categories`, () => {
    const category = (index: number): Record<string, unknown> => ({
      id: `extra-${String(index)}`,
      title: "Komunikace",
      tasks: [],
    });

    expect(
      ok(progress({ extraCategories: Array.from({ length: 4 }, (_v, i) => category(i)) })),
    ).toBe(true);
    expect(
      ok(progress({ extraCategories: Array.from({ length: 5 }, (_v, i) => category(i)) })),
    ).toBe(false);
  });
});

describe("the parts of the progress view", () => {
  it(`a phase lists at most ${String(MAX_PROGRESS_TASKS)} tasks`, () => {
    const current = progress()["current"] as Record<string, unknown>;
    const tasks = (count: number): unknown[] =>
      Array.from({ length: count }, (_v, i) => task({ id: `task-${String(i)}` }));

    expect(ok(progress({ current: { ...current, tasks: tasks(8) } }))).toBe(true);
    expect(ok(progress({ current: { ...current, tasks: tasks(9) } }))).toBe(false);
  });

  it.each(["notDone", "met", "notMet"])("a task accepts the state %s", (state) => {
    expect(TaskProgressSchema.safeParse(task({ state })).success).toBe(true);
  });

  it("a task has an optional note and a nullable time", () => {
    expect(
      TaskProgressSchema.safeParse(task({ note: "raise the blood pressure by hand" })).success,
    ).toBe(true);
    expect(TaskProgressSchema.safeParse(task({ atMs: null })).success).toBe(true);
    expect(TaskProgressSchema.safeParse(task({ atMs: undefined })).success).toBe(false);
    expect(TaskProgressSchema.safeParse(task({ state: "late" })).success).toBe(false);
  });

  it("a transition has optional blockedBy, countdown and progress from 0 to 1", () => {
    for (const change of [
      { blockedBy: "waiting for: adrenaline" },
      { source: "time", countdownMs: 0, progress: 0 },
      { source: "time", countdownMs: 120_000, progress: 1 },
    ]) {
      expect(TransitionProgressSchema.safeParse(transition(change)).success).toBe(true);
    }
    for (const change of [
      { progress: 1.01 },
      { progress: -0.1 },
      { countdownMs: -1 },
      { index: 6 },
      { source: "event" },
    ]) {
      expect(TransitionProgressSchema.safeParse(transition(change)).success).toBe(false);
    }
  });

  it("a phase of the list has a state past, current or future", () => {
    const phase = (state: string): Record<string, unknown> => ({
      id: "rosc",
      title: "ROSC",
      index: 1,
      state,
      deterioration: false,
      taskCount: 0,
      metCount: 0,
    });

    for (const state of ["past", "current", "future"]) {
      expect(PhaseProgressSchema.safeParse(phase(state)).success).toBe(true);
    }
    expect(PhaseProgressSchema.safeParse(phase("skipped")).success).toBe(false);
  });
});
