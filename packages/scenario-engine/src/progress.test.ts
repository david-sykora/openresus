import { describe, expect, it } from "vitest";

import { CriterionIdSchema, ScenarioProgressSchema } from "@openresus/protocol";
import type { ScenarioProgress } from "@openresus/protocol";
import { evaluateChecklist, foldTimeline } from "@openresus/timeline";

import { command, goTo, happen, mark, selected, shock, start, tick } from "./drive.test-support.js";
import { progress } from "./progress.js";
import { phase, rigOf, task, transition } from "./test-fixtures.test-support.js";

import type { Run } from "./drive.test-support.js";

function started(overrides: Readonly<Record<string, unknown>> = {}): Run {
  return start(selected(rigOf(overrides)));
}

function view(run: Run, simulationMs: number, locale: "cs" | "en" = "cs"): ScenarioProgress {
  const evaluations = evaluateChecklist(run.rig.checklist, foldTimeline(run.log));
  const result = progress(
    run.rig.definition,
    run.rig.checklist,
    run.state,
    evaluations,
    simulationMs,
    locale,
  );
  return ScenarioProgressSchema.parse(result);
}

describe("progress: the scenario and its phases", () => {
  it("shows a selected scenario at its first phase with nothing done", () => {
    const result = view(selected(rigOf()), 50_000);

    expect(result).toMatchObject({
      scenarioId: "test-scenario",
      title: "Zkušební scénář",
      clockName: "od kolapsu",
      scenarioMs: 0,
      status: "selected",
      mode: "auto",
      overridden: false,
      pending: null,
      proposal: null,
      endText: null,
      summary: { met: 0, total: 8, late: 0 },
    });
    expect(result.current).toMatchObject({ id: "start", enteredMs: 0, inPhaseMs: 0, isEnd: false });
    expect(result.phases.map((phase) => phase.state)).toEqual([
      "current",
      "future",
      "future",
      "future",
      "future",
    ]);
  });

  it("lists the phases with their position, deterioration and counts of tasks", () => {
    const run = mark(goTo(started(), "second", 1_000), "second-a", 2_000);
    const result = view(run, 3_000);

    expect(result.phases).toEqual([
      {
        id: "start",
        title: "Fáze start",
        index: 0,
        state: "past",
        deterioration: false,
        taskCount: 3,
        metCount: 0,
      },
      {
        id: "second",
        title: "Fáze second",
        index: 1,
        state: "current",
        deterioration: false,
        taskCount: 2,
        metCount: 1,
      },
      {
        id: "third",
        title: "Fáze third",
        index: 2,
        state: "future",
        deterioration: false,
        taskCount: 1,
        metCount: 0,
      },
      {
        id: "worse",
        title: "Fáze worse",
        index: 3,
        state: "future",
        deterioration: true,
        taskCount: 1,
        metCount: 0,
      },
      {
        id: "done",
        title: "Fáze done",
        index: 4,
        state: "future",
        deterioration: false,
        taskCount: 0,
        metCount: 0,
      },
    ]);
  });

  it("counts the scenario time and the time in the phase from the start", () => {
    const run = start(selected(rigOf()), 40_000);
    const second = goTo(run, "second", 70_000);
    const result = view(second, 100_000);

    expect(result.scenarioMs).toBe(60_000);
    expect(result.current).toMatchObject({ enteredMs: 30_000, inPhaseMs: 30_000 });
  });

  it("gives the texts in the language asked for and falls back to English", () => {
    const run = started({ title: { en: "Test scenario" } });

    expect(view(run, 0, "en").title).toBe("Test scenario");
    expect(view(run, 0, "en").clockName).toBe("since the collapse");
    expect(view(run, 0, "cs").title).toBe("Test scenario");
    expect(view(run, 0, "cs").clockName).toBe("od kolapsu");
  });

  it("shows the mode and the manual change of the patient", () => {
    const run = happen(
      command(started(), { type: "setTransitionMode", mode: "ask" }, 1_000),
      "setRhythm",
      { rhythmId: "sinus" },
      2_000,
    );
    const result = view(run, 3_000);

    expect(result).toMatchObject({ mode: "ask", overridden: true });
  });
});

describe("progress: tasks", () => {
  it("shows each task with its label, note, state, automatic flag and time", () => {
    const run = mark(shock(started(), 200, 5_000), "by-hand", 6_000);
    const { tasks } = view(run, 7_000).current;

    expect(tasks).toEqual([
      {
        id: "shock-task",
        label: "Úkol shock-task",
        state: "met",
        late: false,
        auto: true,
        atMs: 5_000,
      },
      {
        id: "kg-shock",
        label: "Úkol kg-shock",
        state: "met",
        late: false,
        auto: true,
        atMs: 5_000,
      },
      {
        id: "by-hand",
        label: "Úkol by-hand",
        note: "Poznámka",
        state: "met",
        late: false,
        auto: false,
        atMs: 6_000,
      },
    ]);
  });

  it("a task that was marked as not met shows notMet", () => {
    const run = mark(started(), "by-hand", 5_000, "notMet");

    expect(view(run, 6_000).current.tasks[2]).toMatchObject({ state: "notMet", atMs: 5_000 });
  });

  it("marks a task met after its deadline as late and counts it", () => {
    const run = shock(started(), 200, 70_000);
    const result = view(run, 71_000);

    expect(result.current.tasks[0]).toMatchObject({ id: "shock-task", state: "met", late: true });
    expect(result.summary).toEqual({ met: 2, total: 8, late: 1 });
  });

  it("a task met within its deadline is not late", () => {
    expect(view(shock(started(), 200, 60_000), 61_000).summary.late).toBe(0);
  });

  it("shows the extra tasks apart from the phases and counts them in the summary", () => {
    const run = mark(started(), "roles", 3_000);
    const result = view(run, 4_000);

    expect(result.extraCategories).toEqual([
      {
        id: "team",
        title: "Tým",
        tasks: [
          { id: "roles", label: "Úkol roles", state: "met", late: false, auto: false, atMs: 3_000 },
        ],
      },
    ]);
    expect(result.summary.met).toBe(1);
  });

  it("ignores an evaluation of a criterion the checklist does not have", () => {
    const run = started();
    const evaluations = evaluateChecklist(run.rig.checklist, foldTimeline(run.log));
    const [first] = evaluations;
    if (first === undefined) {
      throw new Error("the checklist has no criterion");
    }
    const stranger = {
      ...first,
      criterionId: CriterionIdSchema.parse("other"),
      state: "met" as const,
    };
    const result = progress(
      run.rig.definition,
      run.rig.checklist,
      run.state,
      [...evaluations, stranger],
      0,
      "cs",
    );

    expect(result.summary.met).toBe(0);
  });
});

describe("progress: transitions", () => {
  it("lists the transitions of the phase with their target, source, label and flags", () => {
    const { transitions } = view(started(), 30_000).current;

    expect(transitions).toEqual([
      {
        index: 0,
        toPhaseId: "second",
        toTitle: "Fáze second",
        source: "monitor",
        label: "Na second",
        deterioration: false,
        holds: false,
        suppressed: false,
        proposed: false,
      },
      {
        index: 1,
        toPhaseId: "worse",
        toTitle: "Fáze worse",
        source: "time",
        label: "Na worse",
        deterioration: true,
        holds: false,
        countdownMs: 90_000,
        progress: 0.25,
        suppressed: false,
        proposed: false,
      },
      {
        index: 2,
        toPhaseId: "third",
        toTitle: "Fáze third",
        source: "instructor",
        label: "Na third",
        deterioration: false,
        holds: false,
        suppressed: false,
        proposed: false,
      },
    ]);
  });

  it("shows the countdown of a time transition at its ends", () => {
    const time = (ms: number): ScenarioProgress["current"]["transitions"][number] | undefined =>
      view(started(), ms).current.transitions[1];

    expect(time(0)).toMatchObject({ countdownMs: 120_000, progress: 0 });
    expect(time(120_000)).toMatchObject({ countdownMs: 0, progress: 1, holds: true });
    expect(time(500_000)).toMatchObject({ countdownMs: 0, progress: 1 });
  });

  it("shows a pending transition with the reason and the time left, and marks it proposed", () => {
    const run = shock(started(), 200, 10_000);
    const result = view(run, 12_000);

    expect(result.pending).toEqual({
      transitionIndex: 0,
      toTitle: "Fáze second",
      reason: "Výboj 200 J, podmínka ≥ 150 J",
      remainingMs: 3_000,
    });
    expect(result.proposal).toBeNull();
    expect(result.current.transitions[0]?.proposed).toBe(true);
    expect(view(run, 99_000).pending?.remainingMs).toBe(0);
  });

  it("shows the reason of a pending transition in the language asked for", () => {
    const run = shock(started(), 200, 10_000);

    expect(view(run, 12_000, "en").pending?.reason).toBe("Shock 200 J, condition ≥ 150 J");
    expect(view(run, 12_000, "cs").pending?.reason).toBe("Výboj 200 J, podmínka ≥ 150 J");
    expect(view(run, 12_000, "en").pending?.toTitle).toBe("Phase second");
    expect(view(run, 12_000, "cs").pending?.toTitle).toBe("Fáze second");
  });

  it("gives the same structure in every language, so a switch changes the texts only", () => {
    const run = mark(goTo(started(), "second", 1_000), "second-a", 2_000);
    const structure = (locale: "cs" | "en"): string =>
      JSON.stringify(view(run, 3_000, locale), (key, value: unknown) =>
        [
          "title",
          "description",
          "label",
          "note",
          "toTitle",
          "blockedBy",
          "clockName",
          "reason",
        ].includes(key)
          ? ""
          : value,
      );

    expect(structure("en")).toBe(structure("cs"));
  });

  it("shows a proposal in ask mode", () => {
    const run = shock(started({ transitionMode: "ask" }), 200, 10_000);
    const result = view(run, 12_000);

    expect(result.proposal).toEqual({
      transitionIndex: 0,
      toTitle: "Fáze second",
      reason: "Výboj 200 J, podmínka ≥ 150 J",
    });
    expect(result.pending).toBeNull();
  });

  it("marks a cancelled transition as suppressed", () => {
    const run = command(shock(started(), 200, 10_000), { type: "rejectTransition" }, 11_000);

    expect(view(run, 12_000).current.transitions[0]).toMatchObject({
      suppressed: true,
      proposed: false,
    });
  });

  it("says what a task transition still waits for, in the language asked for", () => {
    const run = mark(goTo(started(), "second", 1_000), "second-a", 2_000);
    const first = view(run, 3_000, "cs").current.transitions[0];
    const english = view(run, 3_000, "en").current.transitions[0];

    expect(first).toMatchObject({
      source: "task",
      holds: false,
      blockedBy: "čeká na: Úkol second-b",
    });
    expect(english?.blockedBy).toBe("waiting for: Task second-b");
  });

  it("a task transition that holds is not blocked", () => {
    const run = mark(mark(goTo(started(), "second", 1_000), "second-a", 2_000), "second-b", 3_000);
    const transition = view(run, 3_500).current.transitions[0];

    expect(transition?.holds).toBe(true);
    expect(transition?.blockedBy).toBeUndefined();
  });

  it("names the needs tasks a transition waits for", () => {
    const run = mark(goTo(started(), "third", 1_000), "third-a", 2_000);

    expect(view(run, 3_000).current.transitions[0]?.blockedBy).toBe("čeká na: Úkol shock-task");
  });

  it("shows that a patient condition holds once the vital was beyond its bound long enough", () => {
    const run = tick(tick(goTo(started(), "second", 0), 1_000, { spo2: 70 }), 11_000, { spo2: 70 });

    expect(view(run, 11_000).current.transitions[1]).toMatchObject({
      source: "patient",
      holds: true,
    });
  });
});

describe("progress: the end", () => {
  it("shows the green end of a scenario that finished", () => {
    const run = goTo(started(), "done", 5_000);
    const result = view(run, 6_000);

    expect(result.status).toBe("ended");
    expect(result.endText).toBe("finished");
    expect(result.current).toMatchObject({ id: "done", isEnd: true, tasks: [], transitions: [] });
  });

  it("shows the red end of a deteriorating branch", () => {
    const run = goTo(started(), "worse", 5_000);
    const result = view(run, 6_000);

    expect(result.endText).toBe("branchEnd");
    expect(result.current.deterioration).toBe(true);
  });

  it("shows no end text for a scenario the instructor stopped", () => {
    const run = command(started(), { type: "endScenario" }, 5_000);
    const result = view(run, 6_000);

    expect(result).toMatchObject({ status: "ended", endText: null });
  });

  it("shows no end text while the scenario runs", () => {
    expect(view(started(), 1_000).endText).toBeNull();
  });
});

describe("progress: long texts", () => {
  it("cuts the list of open tasks of a transition to the limit of the view", () => {
    const label = "x".repeat(60);
    const rig = rigOf({
      phases: [
        phase(
          "a",
          Array.from({ length: 8 }, (_v, index) =>
            task(`t-${String(index)}`, { label: { en: `${label}${String(index)}` } }),
          ),
          [transition("task", "b", { tasks: "all" })],
        ),
        phase("b", [], []),
      ],
      keyTasks: [],
      extraTasks: [],
    });
    const result = view(start(selected(rig)), 1_000);
    const blocked = result.current.transitions[0]?.blockedBy ?? "";

    expect(blocked).toHaveLength(400);
    expect(blocked.endsWith("…")).toBe(true);
    expect(blocked.startsWith("čeká na: ")).toBe(true);
  });
});
