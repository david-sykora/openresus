import { describe, expect, it } from "vitest";

import { PhaseIdSchema } from "@openresus/protocol";

import { applyEntry } from "./apply-entry.js";
import { compileChecklist } from "./compile-checklist.js";
import {
  command,
  goTo,
  happen,
  mark,
  phaseOf,
  selected,
  shock,
  start,
  tick,
} from "./drive.test-support.js";
import { initialState } from "./initial-state.js";
import { phase, rigOf, scenarioOf, task, transition } from "./test-fixtures.test-support.js";

import type { Run } from "./drive.test-support.js";

const HOLD_MS = 5_000;

function started(overrides: Readonly<Record<string, unknown>> = {}): Run {
  return start(selected(rigOf(overrides)));
}

describe("initialState", () => {
  it("selects the first phase with the default mode and nothing pending", () => {
    expect(initialState(scenarioOf())).toEqual({
      scenarioId: "test-scenario",
      version: 3,
      status: "selected",
      mode: "auto",
      phaseId: "start",
      phaseIndex: 0,
      phaseEnteredAtMs: 0,
      startedAtMs: null,
      pending: null,
      proposal: null,
      suppressed: [],
      vitalBreaches: {},
      overridden: false,
      endCause: null,
    });
  });

  it("takes the default mode of the scenario", () => {
    expect(initialState(scenarioOf({ transitionMode: "ask" })).mode).toBe("ask");
  });

  it("the state survives a round trip through JSON", () => {
    let run = started();
    run = shock(run, 200, 10_000);
    run = tick(run, 12_000, { spo2: 70 });

    expect(JSON.parse(JSON.stringify(run.state)) as unknown).toEqual(run.state);
  });
});

describe("step: started", () => {
  it("enters the first phase with the cause start and the effects of the phase in order", () => {
    const run = started();

    expect(run.produced).toEqual([
      {
        type: "scenarioPhaseEntered",
        payload: { fromPhaseId: null, toPhaseId: "start", cause: "start", scenarioMs: 0 },
      },
    ]);
    expect(run.effects).toEqual([
      { type: "setRhythm", rhythmId: "vf-coarse", rateBpm: 300 },
      { type: "setHemodynamics", value: "unstable", transitionMs: 0 },
      { type: "setVitals", vitals: { spo2: 70 }, transitionMs: 0 },
    ]);
    expect(run.state).toMatchObject({ status: "running", phaseId: "start", startedAtMs: 0 });
  });

  it("ends the effects of a phase with its paced vitals, as setPacingResponse", () => {
    const paced = { systolic: 104, diastolic: 62, spo2: 95 };
    const run = start(
      selected(
        rigOf({
          phases: [
            {
              id: "paced",
              title: { en: "Paced" },
              description: { en: "Paced" },
              patient: { rhythmId: "sinus", vitals: { systolic: 70 }, pacedVitals: paced },
              tasks: [],
              transitions: [],
            },
          ],
          extraTasks: [],
          keyTasks: [],
        }),
      ),
    );

    expect(run.effects).toEqual([
      { type: "setRhythm", rhythmId: "sinus" },
      { type: "setVitals", vitals: { systolic: 70 }, transitionMs: 0 },
      { type: "setPacingResponse", pacedVitals: paced },
    ]);
  });

  it("gives only the fields the phase sets", () => {
    const run = goTo(started(), "second", 1_000);

    expect(run.effects.slice(3)).toEqual([{ type: "setRhythm", rhythmId: "sinus" }]);
  });

  it("counts scenario time from the time of the start", () => {
    const run = start(selected(rigOf()), 40_000);
    const later = tick(run, 100_000);

    expect(run.state).toMatchObject({ startedAtMs: 40_000, phaseEnteredAtMs: 40_000 });
    expect(later.state.phaseEnteredAtMs).toBe(40_000);
    expect(run.produced[0]?.payload).toMatchObject({ scenarioMs: 0 });
  });

  it("does nothing when the scenario is already running or ended", () => {
    const again = start(started(), 5_000);

    expect(again.produced).toHaveLength(1);
    expect(again.last).toEqual({ state: again.state, effects: [], entries: [] });
  });

  it("a scenario whose first phase has no transition ends at once with the cause finished", () => {
    const run = start(
      selected(
        rigOf({
          phases: [
            {
              id: "only",
              title: { en: "The only one" },
              description: { en: "Popis" },
              patient: { rhythmId: "sinus" },
              tasks: [],
              transitions: [],
            },
          ],
          keyTasks: [],
          extraTasks: [],
        }),
      ),
    );

    expect(run.produced.map((entry) => entry.type)).toEqual([
      "scenarioPhaseEntered",
      "scenarioEnded",
    ]);
    expect(run.state).toMatchObject({ status: "ended", endCause: "finished" });
  });
});

describe("step: inputs that do not apply", () => {
  it.each([
    ["a tick", (run: Run): Run => tick(run, 5_000, { spo2: 50 })],
    ["a shock", (run: Run): Run => shock(run, 200, 5_000)],
    ["a mark", (run: Run): Run => mark(run, "by-hand", 5_000)],
  ])("%s changes nothing while the scenario is only selected", (_label, feed) => {
    const run = selected(rigOf());
    const after = feed(run);

    expect(after.state).toEqual(run.state);
    expect(after.produced).toEqual([]);
    expect(after.effects).toEqual([]);
  });

  it.each([
    ["a tick", (run: Run): Run => tick(run, 500_000, { spo2: 50 })],
    ["a shock", (run: Run): Run => shock(run, 200, 500_000)],
  ])("%s changes nothing once the scenario has ended", (_label, feed) => {
    const ended = command(started(), { type: "endScenario" }, 1_000);
    const after = feed(ended);

    expect(after.state).toEqual(ended.state);
    expect(after.produced).toEqual(ended.produced);
  });
});

describe("transitions: monitor", () => {
  it("a shock at the bound proposes the transition, pending for 5 s in auto mode", () => {
    const run = shock(started(), 150, 10_000);

    expect(run.produced.at(-1)).toEqual({
      type: "scenarioTransitionProposed",
      payload: {
        transitionIndex: 0,
        source: "monitor",
        reason: {
          en: "Shock 150 J, condition ≥ 150 J",
          cs: "Výboj 150 J, podmínka ≥ 150 J",
          uk: "Розряд 150 Дж, умова ≥ 150 Дж",
        },
        mode: "auto",
        scenarioMs: 10_000,
      },
    });
    expect(run.state.pending).toEqual({
      transitionIndex: 0,
      dueAtMs: 10_000 + HOLD_MS,
      reason: {
        en: "Shock 150 J, condition ≥ 150 J",
        cs: "Výboj 150 J, podmínka ≥ 150 J",
        uk: "Розряд 150 Дж, умова ≥ 150 Дж",
      },
      source: "monitor",
    });
    expect(run.state.proposal).toBeNull();
    expect(phaseOf(run)).toBe("start");
  });

  it("a shock below the bound does not hold", () => {
    const run = shock(started(), 149, 10_000);

    expect(run.state.pending).toBeNull();
    expect(run.produced).toHaveLength(1);
  });

  it("the pending transition fires at its time and not a millisecond before", () => {
    const pending = shock(started(), 200, 10_000);
    const early = tick(pending, 10_000 + HOLD_MS - 1);
    const due = tick(pending, 10_000 + HOLD_MS);

    expect(phaseOf(early)).toBe("start");
    expect(phaseOf(due)).toBe("second");
    expect(due.produced.at(-1)).toEqual({
      type: "scenarioPhaseEntered",
      payload: {
        fromPhaseId: "start",
        toPhaseId: "second",
        cause: "auto",
        scenarioMs: 10_000 + HOLD_MS,
      },
    });
    expect(due.state.pending).toBeNull();
  });

  it("entering the next phase applies its patient", () => {
    const due = tick(shock(started(), 200, 10_000), 15_000);

    expect(due.effects.at(-1)).toEqual({ type: "setRhythm", rhythmId: "sinus" });
  });

  it("in ask mode the transition is a proposal and never fires by itself", () => {
    const proposed = shock(started({ transitionMode: "ask" }), 200, 10_000);
    const later = tick(proposed, 3_600_000);

    expect(proposed.state.proposal).toMatchObject({ transitionIndex: 0, source: "monitor" });
    expect(proposed.state.pending).toBeNull();
    expect(proposed.produced.at(-1)).toMatchObject({ payload: { mode: "ask" } });
    expect(phaseOf(later)).toBe("start");
    expect(later.state.proposal).not.toBeNull();
  });

  it("a monitor condition is an edge: a later input does not hold again", () => {
    const run = tick(shock(started(), 200, 10_000), 15_000);
    const next = tick(run, 16_000);

    expect(phaseOf(next)).toBe("second");
    expect(next.produced.filter((e) => e.type === "scenarioTransitionProposed")).toHaveLength(1);
  });

  it("a shock that comes while another transition is pending does nothing", () => {
    const pending = shock(started(), 200, 10_000);
    const second = shock(pending, 300, 11_000);

    expect(second.produced).toEqual(pending.produced);
    expect(second.state.pending).toEqual(pending.state.pending);
  });

  it("the reason names the energy of the shock and the bound", () => {
    expect(shock(started(), 300, 1_000).state.pending?.reason).toEqual({
      en: "Shock 300 J, condition ≥ 150 J",
      cs: "Výboj 300 J, podmínka ≥ 150 J",
      uk: "Розряд 300 Дж, умова ≥ 150 Дж",
    });
  });
});

describe("transitions: time", () => {
  it("a time transition holds when the phase is afterMs old", () => {
    const before = tick(started(), 119_999);
    const at = tick(started(), 120_000);

    expect(before.state.pending).toBeNull();
    expect(at.state.pending).toEqual({
      transitionIndex: 1,
      dueAtMs: 125_000,
      reason: {
        en: "2:00 elapsed in the phase",
        cs: "ve fázi uplynulo 2:00",
        uk: "у фазі минуло 2:00",
      },
      source: "time",
    });
  });

  it("it fires after the hold into the phase it leads to", () => {
    const run = tick(tick(started(), 120_000), 125_000);

    expect(phaseOf(run)).toBe("worse");
    expect(run.state).toMatchObject({ status: "ended", endCause: "finished" });
    expect(run.produced.slice(-2).map((entry) => entry.type)).toEqual([
      "scenarioPhaseEntered",
      "scenarioEnded",
    ]);
  });

  it("measures the time from the entry of the phase, not from the start", () => {
    const second = tick(shock(started(), 200, 50_000), 55_000);

    expect(phaseOf(second)).toBe("second");
    expect(second.state.phaseEnteredAtMs).toBe(55_000);
    expect(tick(second, 175_000).state.pending).toBeNull();
  });
});

describe("transitions: task", () => {
  function inSecond(overrides: Readonly<Record<string, unknown>> = {}): Run {
    return goTo(started(overrides), "second", 1_000);
  }

  it("holds when all tasks of the phase are met, with the number of tasks in the reason", () => {
    const one = mark(inSecond(), "second-a", 2_000);
    const both = mark(one, "second-b", 3_000);

    expect(one.state.pending).toBeNull();
    expect(both.state.pending).toMatchObject({
      transitionIndex: 0,
      source: "task",
      reason: {
        en: "phase tasks completed (2/2)",
        cs: "úkoly fáze splněny (2/2)",
        uk: "завдання фази виконано (2/2)",
      },
      dueAtMs: 3_000 + HOLD_MS,
    });
  });

  it("ticking a task in ask mode only proposes and never moves the scenario", () => {
    const run = mark(
      mark(inSecond({ transitionMode: "ask" }), "second-a", 2_000),
      "second-b",
      3_000,
    );
    const later = tick(run, 9_000_000);

    expect(run.state.proposal).toMatchObject({ transitionIndex: 0, source: "task" });
    expect(phaseOf(later)).toBe("second");
  });

  it("a tick with an incomplete evaluation proposes no task transition", () => {
    const run = tick(mark(inSecond(), "second-a", 2_000), 3_000);

    expect(run.state.pending).toBeNull();
  });

  it("a task done in an earlier phase makes the task transition of the next phase hold on the next tick", () => {
    const rig = rigOf({
      phases: [
        phase("a", [task("x")], [transition("time", "b", { afterMs: 10_000 })]),
        phase("b", [], [transition("task", "c", { tasks: ["x"] })]),
        phase("c", [], []),
      ],
      keyTasks: [],
      extraTasks: [],
    });
    let run = mark(start(selected(rig)), "x", 1_000);
    run = tick(tick(run, 10_000), 15_000);

    expect(phaseOf(run)).toBe("b");
    expect(run.state.pending).toBeNull();

    run = tick(run, 16_000);

    expect(run.state.pending).toMatchObject({
      transitionIndex: 0,
      source: "task",
      reason: { en: "completed: Task x", cs: "splněno: Úkol x", uk: "виконано: Task x" },
      dueAtMs: 16_000 + HOLD_MS,
    });
    expect(phaseOf(tick(run, 21_000))).toBe("c");
  });

  it("an unmet needs task blocks the transition, a met one lets it hold", () => {
    const inThird = goTo(started(), "third", 1_000);
    const blocked = mark(inThird, "third-a", 2_000);
    const met = mark(shock(inThird, 200, 1_500), "third-a", 2_000);

    expect(blocked.state.pending).toBeNull();
    expect(met.state.pending).toMatchObject({
      transitionIndex: 0,
      reason: {
        en: "completed: Task third-a · requires: Task shock-task",
        cs: "splněno: Úkol third-a · vyžaduje: Úkol shock-task",
        uk: "виконано: Task third-a · потребує: Task shock-task",
      },
    });
  });

  it("a mark that takes a task back stops the condition from holding", () => {
    const both = mark(mark(inSecond(), "second-a", 2_000), "second-b", 3_000);
    const cancelled = command(both, { type: "rejectTransition" }, 3_500);
    const retracted = mark(mark(cancelled, "second-b", 4_000, "clear"), "second-b", 4_500);

    expect(retracted.state.suppressed).toEqual([0]);
    expect(retracted.state.pending).toBeNull();
  });

  it("a phase without tasks never holds an all-tasks condition", () => {
    const quiet = scenarioOf({
      phases: [
        {
          id: "a",
          title: { en: "A" },
          description: { en: "A" },
          patient: { rhythmId: "sinus" },
          tasks: [],
          transitions: [
            { source: "task", to: "b", label: { en: "B" }, condition: { tasks: "all" } },
          ],
        },
        {
          id: "b",
          title: { en: "B" },
          description: { en: "B" },
          patient: { rhythmId: "sinus" },
          tasks: [],
          transitions: [],
        },
      ],
      keyTasks: [],
      extraTasks: [
        { id: "team", title: { en: "Team" }, tasks: [{ id: "roles", label: { en: "R" } }] },
      ],
    });
    const run = mark(
      start(selected({ definition: quiet, checklist: compileChecklist(quiet) })),
      "roles",
      1_000,
    );

    expect(run.state.pending).toBeNull();
  });
});

describe("transitions: patient", () => {
  function inSecond(): Run {
    return goTo(started(), "second", 0);
  }

  it("holds when the vital has been below the bound for forMs", () => {
    const first = tick(inSecond(), 1_000, { spo2: 75 });
    const nearly = tick(first, 10_999, { spo2: 75 });
    const held = tick(nearly, 11_000, { spo2: 75 });

    expect(first.state.vitalBreaches).toEqual({ "1": 1_000 });
    expect(nearly.state.pending).toBeNull();
    expect(held.state.pending).toMatchObject({
      transitionIndex: 1,
      source: "patient",
      reason: {
        en: "SpO2 below 80% for 0:10",
        cs: "SpO2 pod 80 % po dobu 0:10",
        uk: "SpO2 нижче 80 % протягом 0:10",
      },
    });
  });

  it("a vital back inside its bound ends the stretch", () => {
    const run = tick(tick(tick(inSecond(), 1_000, { spo2: 75 }), 6_000, { spo2: 85 }), 12_000, {
      spo2: 75,
    });

    expect(run.state.vitalBreaches).toEqual({ "1": 12_000 });
    expect(run.state.pending).toBeNull();
  });

  it("a vital exactly at the bound or without a value is not beyond it", () => {
    const run = tick(tick(inSecond(), 1_000, { spo2: 80 }), 2_000, { spo2: null });

    expect(run.state.vitalBreaches).toEqual({});
    expect(tick(run, 3_000, {}).state.vitalBreaches).toEqual({});
  });

  it("an above bound is beyond for a higher value only", () => {
    const rig = rigOf({
      phases: [
        {
          id: "a",
          title: { en: "A" },
          description: { en: "A" },
          patient: { rhythmId: "sinus" },
          tasks: [],
          transitions: [
            {
              source: "patient",
              to: "b",
              label: { en: "B" },
              condition: { vital: "systolic", above: 180, forMs: 0 },
            },
          ],
        },
        {
          id: "b",
          title: { en: "B" },
          description: { en: "B" },
          patient: { rhythmId: "sinus" },
          tasks: [],
          transitions: [],
        },
      ],
      keyTasks: [],
      extraTasks: [],
    });
    const run = start(selected(rig));

    expect(tick(run, 1_000, { systolic: 180 }).state.pending).toBeNull();
    expect(tick(run, 1_000, { systolic: 181 }).state.pending).toMatchObject({
      reason: {
        en: "systolic pressure above 180 mmHg for 0:00",
        cs: "systolický tlak nad 180 mmHg po dobu 0:00",
        uk: "систолічний тиск вище 180 мм рт. ст. протягом 0:00",
      },
    });
  });

  it("the stretches are cleared when a phase is entered", () => {
    const run = tick(inSecond(), 1_000, { spo2: 75 });
    const next = goTo(run, "third", 2_000);

    expect(run.state.vitalBreaches).toEqual({ "1": 1_000 });
    expect(next.state.vitalBreaches).toEqual({});
  });
});

describe("transitions: instructor and order", () => {
  it("an instructor transition never holds by itself", () => {
    const run = tick(tick(started(), 119_000), 100_000_000, { spo2: 10 });

    expect(run.state.pending?.source).toBe("time");
    expect(run.produced.filter((e) => e.type === "scenarioTransitionProposed")).toHaveLength(1);
  });

  it("the transitions are checked in file order, the first that holds wins", () => {
    const run = tick(started(), 120_000);

    expect(run.state.pending?.transitionIndex).toBe(1);
    const shocked = shock(started(), 150, 120_000);
    expect(shocked.state.pending?.transitionIndex).toBe(0);
  });

  it("a pending transition fires before anything else is looked at", () => {
    const pending = tick(started(), 120_000);
    const later = tick(pending, 125_000);

    expect(phaseOf(later)).toBe("worse");
    expect(later.produced.filter((e) => e.type === "scenarioTransitionProposed")).toHaveLength(1);
  });

  it("a transition that holds while another is proposed stays listed and does nothing", () => {
    const proposed = shock(started({ transitionMode: "ask" }), 200, 10_000);
    const later = tick(proposed, 130_000);

    expect(later.state.proposal).toEqual(proposed.state.proposal);
    expect(later.produced).toEqual(proposed.produced);
  });
});

describe("the patient changed by hand", () => {
  it.each([
    ["setRhythm", { rhythmId: "sinus" }, "setRhythm"],
    ["setVitals", { vitals: { hr: 50 }, transitionMs: 0 }, "setVitals"],
    ["applyPreset", { presetId: "rosc", transitionMs: 0 }, "applyPreset"],
    ["hemodynamicsChanged", { value: "stable" }, "setHemodynamics"],
  ])("%s by the instructor marks the phase as overridden once", (type, payload, command_) => {
    const run = happen(started(), type, payload, 5_000);

    expect(run.state.overridden).toBe(true);
    expect(run.produced.at(-1)).toEqual({
      type: "scenarioPatientOverridden",
      payload: { command: command_, scenarioMs: 5_000 },
    });
    const again = happen(run, "setVitals", { vitals: { hr: 60 }, transitionMs: 0 }, 6_000);
    expect(again.produced.filter((e) => e.type === "scenarioPatientOverridden")).toHaveLength(1);
  });

  it("a change that is not by the instructor, or not a patient command, is no override", () => {
    const serverSet = happen(started(), "setRhythm", { rhythmId: "sinus" }, 5_000, "server");
    const flags = happen(started(), "setFlags", { flags: { motion: true } }, 5_000);
    const note = happen(started(), "recordEvent", { text: "pozn." }, 5_000);

    for (const run of [serverSet, flags, note]) {
      expect(run.state.overridden).toBe(false);
      expect(run.produced).toHaveLength(1);
    }
  });

  it("entering the next phase clears the override, so the next phase can be marked again", () => {
    const marked = happen(started(), "setRhythm", { rhythmId: "sinus" }, 5_000);
    const next = goTo(marked, "second", 6_000);
    const again = happen(next, "setRhythm", { rhythmId: "vf" }, 7_000);

    expect(next.state.overridden).toBe(false);
    expect(again.produced.filter((e) => e.type === "scenarioPatientOverridden")).toHaveLength(2);
  });
});

describe("applying the entries of the engine", () => {
  it("an entry about an unknown phase is ignored", () => {
    const definition = scenarioOf();
    const state = initialState(definition);

    expect(
      applyEntry(definition, state, {
        type: "scenarioPhaseEntered",
        payload: {
          fromPhaseId: null,
          toPhaseId: PhaseIdSchema.parse("missing"),
          cause: "start",
          scenarioMs: 0,
        },
      }),
    ).toEqual(state);
  });
});
