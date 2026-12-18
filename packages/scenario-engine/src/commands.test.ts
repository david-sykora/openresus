import { describe, expect, it } from "vitest";

import { ScenarioRefusalReasonSchema } from "@openresus/protocol";
import type { ScenarioRefusalReason } from "@openresus/protocol";

import {
  command,
  goTo,
  goToCommand,
  mark,
  selected,
  shock,
  start,
  tick,
} from "./drive.test-support.js";
import { phase, rigOf, task, transition } from "./test-fixtures.test-support.js";

import type { Run } from "./drive.test-support.js";
import type { ScenarioCommand } from "./engine-types.js";

function started(overrides: Readonly<Record<string, unknown>> = {}): Run {
  return start(selected(rigOf(overrides)));
}

/** A scenario with a pending transition (auto mode) at index 0, due at 15 s. */
function withPending(): Run {
  return shock(started(), 200, 10_000);
}

/** A scenario with a proposal (ask mode) at index 0. */
function withProposal(): Run {
  return shock(started({ transitionMode: "ask" }), 200, 10_000);
}

function ended(): Run {
  return tick(tick(started(), 120_000), 125_000);
}

function stopped(): Run {
  return command(started(), { type: "endScenario" }, 1_000);
}

const COMMANDS: readonly ScenarioCommand[] = [
  { type: "confirmTransition" },
  { type: "rejectTransition" },
  { type: "fireTransition", transitionIndex: 0 },
  goToCommand("second"),
  { type: "setPatientFromPhase" },
];

describe("confirmTransition", () => {
  it("fires the proposal with the cause confirmed", () => {
    const run = command(withProposal(), { type: "confirmTransition" }, 20_000);

    expect(run.state).toMatchObject({ phaseId: "second", proposal: null, pending: null });
    expect(run.produced.at(-1)).toEqual({
      type: "scenarioPhaseEntered",
      payload: {
        fromPhaseId: "start",
        toPhaseId: "second",
        cause: "confirmed",
        scenarioMs: 20_000,
      },
    });
    expect(run.last?.refusal).toBeUndefined();
  });

  it("refuses with notPending when only a pending transition exists or nothing does", () => {
    for (const run of [withPending(), started()]) {
      const result = command(run, { type: "confirmTransition" }, 11_000);

      expect(result.last).toEqual({
        state: run.state,
        effects: [],
        entries: [],
        refusal: "notPending",
      });
      expect(result.state).toEqual(run.state);
    }
  });
});

describe("rejectTransition", () => {
  it("drops a proposal as rejected and suppresses it for the phase", () => {
    const run = command(withProposal(), { type: "rejectTransition" }, 12_000);

    expect(run.produced.at(-1)).toEqual({
      type: "scenarioTransitionDismissed",
      payload: { transitionIndex: 0, cause: "rejected", scenarioMs: 12_000 },
    });
    expect(run.state).toMatchObject({ proposal: null, pending: null, suppressed: [0] });
  });

  it("in auto mode it cancels the pending transition", () => {
    const run = command(withPending(), { type: "rejectTransition" }, 12_000);

    expect(run.produced.at(-1)).toMatchObject({
      type: "scenarioTransitionDismissed",
      payload: { transitionIndex: 0, cause: "cancelled" },
    });
    expect(run.state.suppressed).toEqual([0]);
    expect(tick(run, 30_000).state.phaseId).toBe("start");
  });

  it("a suppressed transition does not come back, another one that holds can be proposed", () => {
    const cancelled = command(withPending(), { type: "rejectTransition" }, 12_000);
    const sameShock = shock(cancelled, 300, 13_000);
    const timed = tick(sameShock, 120_000);

    expect(sameShock.state.pending).toBeNull();
    expect(timed.state.pending).toMatchObject({ transitionIndex: 1, source: "time" });
  });

  it("refuses with notPending when nothing is pending or proposed", () => {
    expect(command(started(), { type: "rejectTransition" }, 1_000).last?.refusal).toBe(
      "notPending",
    );
  });
});

describe("fireTransition", () => {
  it("fires a listed transition at once with the cause forced", () => {
    const run = command(started(), { type: "fireTransition", transitionIndex: 2 }, 3_000);

    expect(run.state.phaseId).toBe("third");
    expect(run.produced.at(-1)).toEqual({
      type: "scenarioPhaseEntered",
      payload: { fromPhaseId: "start", toPhaseId: "third", cause: "forced", scenarioMs: 3_000 },
    });
  });

  it("an instructor transition can be fired although it never holds by itself", () => {
    expect(
      command(started(), { type: "fireTransition", transitionIndex: 2 }, 3_000).state.phaseId,
    ).toBe("third");
  });

  it("replaces a pending or proposed transition and dismisses it as replaced", () => {
    for (const run of [withPending(), withProposal()]) {
      const result = command(run, { type: "fireTransition", transitionIndex: 2 }, 12_000);

      expect(result.produced.slice(-2)).toEqual([
        {
          type: "scenarioTransitionDismissed",
          payload: { transitionIndex: 0, cause: "replaced", scenarioMs: 12_000 },
        },
        {
          type: "scenarioPhaseEntered",
          payload: {
            fromPhaseId: "start",
            toPhaseId: "third",
            cause: "forced",
            scenarioMs: 12_000,
          },
        },
      ]);
      expect(result.state).toMatchObject({ phaseId: "third", pending: null, proposal: null });
    }
  });

  it("firing the pending transition itself needs no dismissal", () => {
    const result = command(withPending(), { type: "fireTransition", transitionIndex: 0 }, 12_000);

    expect(result.produced.at(-1)).toMatchObject({
      type: "scenarioPhaseEntered",
      payload: { toPhaseId: "second", cause: "forced" },
    });
    expect(result.produced.filter((e) => e.type === "scenarioTransitionDismissed")).toHaveLength(0);
  });

  it("fires a transition the instructor had suppressed", () => {
    const cancelled = command(withPending(), { type: "rejectTransition" }, 12_000);

    expect(
      command(cancelled, { type: "fireTransition", transitionIndex: 0 }, 13_000).state.phaseId,
    ).toBe("second");
  });

  it.each([3, 5])("refuses the index %d with unknownTransition", (transitionIndex) => {
    const run = command(started(), { type: "fireTransition", transitionIndex }, 1_000);

    expect(run.last?.refusal).toBe("unknownTransition");
    expect(run.state.phaseId).toBe("start");
  });
});

describe("goToPhase", () => {
  it("enters any phase with the cause jump, also an earlier one", () => {
    const ahead = goTo(started(), "third", 2_000);
    const back = goTo(ahead, "start", 3_000);

    expect(ahead.produced.at(-1)).toEqual({
      type: "scenarioPhaseEntered",
      payload: { fromPhaseId: "start", toPhaseId: "third", cause: "jump", scenarioMs: 2_000 },
    });
    expect(back.produced.at(-1)).toEqual({
      type: "scenarioPhaseEntered",
      payload: { fromPhaseId: "third", toPhaseId: "start", cause: "jump", scenarioMs: 3_000 },
    });
    expect(back.state).toMatchObject({ phaseId: "start", phaseIndex: 0, phaseEnteredAtMs: 3_000 });
  });

  it("enters the phase again when it is the current one and resets its timers", () => {
    const again = goTo(withPending(), "start", 12_000);

    expect(again.state).toMatchObject({
      phaseId: "start",
      pending: null,
      phaseEnteredAtMs: 12_000,
    });
  });

  it("clears the suppressed transitions and a pending one when the phase changes", () => {
    const cancelled = command(withPending(), { type: "rejectTransition" }, 12_000);
    const moved = goTo(cancelled, "second", 13_000);

    expect(moved.state).toMatchObject({ suppressed: [], pending: null, proposal: null });
  });

  it("a jump into an end phase ends the scenario", () => {
    const run = goTo(started(), "done", 2_000);

    expect(run.state).toMatchObject({ status: "ended", endCause: "finished" });
  });

  it("refuses a phase the scenario does not have with unknownPhase", () => {
    const run = goTo(started(), "nowhere", 1_000);

    expect(run.last?.refusal).toBe("unknownPhase");
  });
});

describe("setTransitionMode", () => {
  it("changes the mode and records it", () => {
    const run = command(started(), { type: "setTransitionMode", mode: "ask" }, 4_000);

    expect(run.state.mode).toBe("ask");
    expect(run.produced.at(-1)).toEqual({
      type: "scenarioModeChanged",
      payload: { mode: "ask", scenarioMs: 4_000 },
    });
  });

  it("does nothing when the mode is already the one asked for", () => {
    const run = command(started(), { type: "setTransitionMode", mode: "auto" }, 4_000);

    expect(run.last).toEqual({ state: run.state, effects: [], entries: [] });
  });

  it("turns a pending transition into a proposal when the mode becomes ask", () => {
    const run = command(withPending(), { type: "setTransitionMode", mode: "ask" }, 12_000);

    expect(run.state.pending).toBeNull();
    expect(run.state.proposal).toEqual({
      transitionIndex: 0,
      reason: {
        en: "Shock 200 J, condition ≥ 150 J",
        cs: "Výboj 200 J, podmínka ≥ 150 J",
        uk: "Розряд 200 Дж, умова ≥ 150 Дж",
      },
      source: "monitor",
    });
    expect(tick(run, 600_000).state.phaseId).toBe("start");
  });

  it("turns a proposal into a pending transition with a new hold when the mode becomes auto", () => {
    const run = command(withProposal(), { type: "setTransitionMode", mode: "auto" }, 12_000);

    expect(run.state.proposal).toBeNull();
    expect(run.state.pending).toMatchObject({ transitionIndex: 0, dueAtMs: 12_000 + 5_000 });
    expect(tick(run, 16_999).state.phaseId).toBe("start");
    expect(tick(run, 17_000).state.phaseId).toBe("second");
  });

  it("can be set before the scenario starts", () => {
    const run = command(selected(rigOf()), { type: "setTransitionMode", mode: "ask" }, 0);

    expect(run.state.mode).toBe("ask");
    expect(run.last?.refusal).toBeUndefined();
  });

  it("refuses with scenarioEnded once the scenario has ended", () => {
    expect(
      command(ended(), { type: "setTransitionMode", mode: "ask" }, 130_000).last?.refusal,
    ).toBe("scenarioEnded");
  });
});

describe("endScenario", () => {
  it("ends the scenario with the cause stopped and drops what is pending", () => {
    const run = command(withPending(), { type: "endScenario" }, 12_000);

    expect(run.state).toMatchObject({ status: "ended", endCause: "stopped", pending: null });
    expect(run.produced.at(-1)).toEqual({
      type: "scenarioEnded",
      payload: { cause: "stopped", scenarioMs: 12_000 },
    });
    expect(tick(run, 600_000).state.phaseId).toBe("start");
  });

  it("drops a proposal too", () => {
    expect(command(withProposal(), { type: "endScenario" }, 12_000).state.proposal).toBeNull();
  });

  it("hides a scenario that finished: the end after the last phase becomes stopped", () => {
    const run = command(ended(), { type: "endScenario" }, 130_000);

    expect(run.state).toMatchObject({ status: "ended", endCause: "stopped" });
    expect(run.last?.refusal).toBeUndefined();
  });

  it("can end a scenario that has not started", () => {
    const run = command(selected(rigOf()), { type: "endScenario" }, 0);

    expect(run.state).toMatchObject({ status: "ended", endCause: "stopped" });
  });

  it("refuses with scenarioEnded when it was already stopped", () => {
    expect(command(stopped(), { type: "endScenario" }, 2_000).last?.refusal).toBe("scenarioEnded");
  });
});

describe("setPatientFromPhase", () => {
  it("returns the patient commands of the phase again and clears the override", () => {
    const base = started();
    const marked = {
      ...base,
      state: { ...base.state, overridden: true },
    };
    const run = command(marked, { type: "setPatientFromPhase" }, 8_000);

    expect(run.last?.effects).toEqual([
      { type: "setRhythm", rhythmId: "vf-coarse", rateBpm: 300 },
      { type: "setHemodynamics", value: "unstable", transitionMs: 0 },
      { type: "setVitals", vitals: { spo2: 70 }, transitionMs: 0 },
    ]);
    expect(run.produced.at(-1)).toEqual({
      type: "scenarioPatientReapplied",
      payload: { scenarioMs: 8_000 },
    });
    expect(run.state.overridden).toBe(false);
  });
});

describe("refusals", () => {
  it.each(COMMANDS.map((c) => [c.type, c] as const))(
    "%s is refused with wrongPhase before the scenario starts",
    (_type, scenarioCommand) => {
      const run = command(selected(rigOf()), scenarioCommand, 0);

      expect(run.last?.refusal).toBe("wrongPhase");
      expect(run.last?.entries).toEqual([]);
      expect(run.state).toEqual(selected(rigOf()).state);
    },
  );

  it.each(COMMANDS.map((c) => [c.type, c] as const))(
    "%s is refused with scenarioEnded after the scenario was stopped",
    (_type, scenarioCommand) => {
      const run = command(stopped(), scenarioCommand, 2_000);

      expect(run.last).toMatchObject({ refusal: "scenarioEnded", effects: [], entries: [] });
    },
  );

  it.each(COMMANDS.map((c) => [c.type, c] as const))(
    "%s is refused with scenarioEnded after the scenario finished",
    (_type, scenarioCommand) => {
      const run = command(ended(), scenarioCommand, 130_000);

      expect(run.last?.refusal).toBe("scenarioEnded");
    },
  );

  it("NT-12 the engine uses every reason of the table except noScenario and unsupportedMonitor, which are the server's", () => {
    const used = new Set<ScenarioRefusalReason>(
      [
        command(selected(rigOf()), COMMANDS[0] ?? { type: "confirmTransition" }, 0).last?.refusal,
        command(started(), { type: "confirmTransition" }, 1).last?.refusal,
        command(started(), { type: "fireTransition", transitionIndex: 5 }, 1).last?.refusal,
        goTo(started(), "nowhere", 1).last?.refusal,
        command(stopped(), { type: "confirmTransition" }, 1).last?.refusal,
      ].flatMap((reason) => (reason === undefined ? [] : [reason])),
    );

    expect([...used].sort()).toEqual(
      ScenarioRefusalReasonSchema.options
        .filter((reason) => reason !== "noScenario" && reason !== "unsupportedMonitor")
        .sort(),
    );
  });
});

describe("commands look at the task transitions again", () => {
  /** Transition 0 is a shock, transition 1 needs the task; the second phase is a target of both. */
  function racing(): Run {
    return start(
      selected(
        rigOf({
          phases: [
            phase(
              "a",
              [task("t1")],
              [
                transition("monitor", "b", { type: "defibrillate", minEnergyJ: 150 }),
                transition("task", "c", { tasks: "all" }),
              ],
            ),
            phase("b", [], []),
            phase("c", [], []),
          ],
          keyTasks: [],
          extraTasks: [],
        }),
      ),
    );
  }

  it("a cancel proposes the task transition that held while the first one was pending", () => {
    let run = shock(racing(), 200, 10_000);
    run = mark(run, "t1", 11_000);

    expect(run.state.pending?.transitionIndex).toBe(0);

    run = command(run, { type: "rejectTransition" }, 12_000);

    expect(run.state.suppressed).toEqual([0]);
    expect(run.state.pending).toMatchObject({
      transitionIndex: 1,
      source: "task",
      dueAtMs: 12_000 + 5_000,
    });
  });

  it("a jump into a phase whose tasks are already met looks at its task transitions", () => {
    const run = goTo(mark(racing(), "t1", 2_000), "a", 5_000);

    expect(run.state.pending).toMatchObject({ transitionIndex: 1, dueAtMs: 5_000 + 5_000 });
  });

  it("a change of mode keeps working with the evaluation it is given", () => {
    const run = command(
      mark(racing(), "t1", 2_000),
      { type: "setTransitionMode", mode: "ask" },
      3_000,
    );

    expect(run.state.proposal).toMatchObject({ transitionIndex: 1 });
  });
});
