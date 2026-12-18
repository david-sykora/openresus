import { describe, expect, it } from "vitest";

import { evaluateChecklist, foldTimeline } from "@openresus/timeline";

import { deepFreeze } from "./deep-freeze.js";
import { command, goTo, selected, shock, start, tick } from "./drive.test-support.js";
import { progress } from "./progress.js";
import { REFERENCES, rigOf, scenarioInput } from "./test-fixtures.test-support.js";
import { validateScenario } from "./validate.js";

import type { Run } from "./drive.test-support.js";

function started(overrides: Readonly<Record<string, unknown>> = {}): Run {
  return start(selected(rigOf(overrides)));
}

function view(run: Run, simulationMs: number): ReturnType<typeof progress> {
  return progress(
    run.rig.definition,
    run.rig.checklist,
    run.state,
    evaluateChecklist(run.rig.checklist, foldTimeline(run.log)),
    simulationMs,
    "cs",
  );
}

describe("invariants of the engine", () => {
  it("a pause leaves the countdowns unchanged: simulation time that stands still moves nothing", () => {
    const pending = shock(started(), 200, 10_000);
    let paused = pending;
    for (let index = 0; index < 500; index += 1) {
      paused = tick(paused, 12_000);
    }

    expect(paused.state).toEqual(tick(pending, 12_000).state);
    expect(paused.state.pending?.dueAtMs).toBe(15_000);
    expect(view(paused, 12_000).pending?.remainingMs).toBe(3_000);
    expect(view(pending, 12_000).pending?.remainingMs).toBe(3_000);
    expect(paused.produced).toEqual(pending.produced);
  });

  it("the countdown of a time transition does not move while the time stands still", () => {
    const run = started();
    const at = (ms: number): number | undefined =>
      view(run, ms).current.transitions[1]?.countdownMs;

    expect(at(30_000)).toBe(90_000);
    expect(at(30_000)).toBe(90_000);
    expect(at(31_000)).toBe(89_000);
  });

  it("after the pause the hold goes on from where it stood", () => {
    const pending = shock(started(), 200, 10_000);
    const resumed = tick(tick(pending, 12_000), 14_999);

    expect(resumed.state.phaseId).toBe("start");
    expect(tick(resumed, 15_000).state.phaseId).toBe("second");
  });

  it("the definition is deep-frozen and the engine never mutates it", () => {
    const { definition } = rigOf();
    const before = JSON.stringify(definition);

    expect(Object.isFrozen(definition)).toBe(true);
    expect(Object.isFrozen(definition.phases[0]?.transitions[0])).toBe(true);
    let run = started();
    run = shock(run, 200, 10_000);
    run = tick(run, 15_000);
    run = goTo(run, "third", 16_000);
    view(run, 17_000);

    expect(JSON.stringify(definition)).toBe(before);
  });

  it("a branch that is entered leaves the shared definition as it was", () => {
    const first = rigOf();
    const second = rigOf();
    const worse = goTo(start(selected(first)), "worse", 1_000);

    expect(worse.state.phaseId).toBe("worse");
    expect(JSON.stringify(second.definition)).toBe(JSON.stringify(first.definition));
    expect(start(selected(second)).state.phaseId).toBe("start");
  });

  it("the engine works on a frozen state and does not change it", () => {
    const run = started();
    const frozen = deepFreeze(structuredClone(run.state));

    const after = tick({ ...run, state: frozen }, 120_000);

    expect(after.state.pending).not.toBeNull();
    expect(frozen.pending).toBeNull();
    expect(Object.isFrozen(frozen)).toBe(true);
  });

  it("the validator returns a frozen definition even when the input is not frozen", () => {
    const input = scenarioInput();
    const { definition } = validateScenario(input, REFERENCES);

    expect(Object.isFrozen(input)).toBe(false);
    expect(Object.isFrozen(definition)).toBe(true);
    expect(definition).not.toBe(input);
  });

  it("a time transition fires exactly once at afterMs", () => {
    let run = started();
    for (let timeMs = 0; timeMs <= 600_000; timeMs += 1_000) {
      run = tick(run, timeMs);
    }

    const toWorse = run.produced.filter(
      (entry) => entry.type === "scenarioPhaseEntered" && entry.payload.toPhaseId === "worse",
    );
    const proposals = run.produced.filter((entry) => entry.type === "scenarioTransitionProposed");

    expect(toWorse).toHaveLength(1);
    expect(proposals).toHaveLength(1);
    expect(toWorse[0]?.payload).toMatchObject({ cause: "auto", scenarioMs: 125_000 });
  });

  it("a time transition that was cancelled does not come back", () => {
    let run = tick(started(), 120_000);
    run = command(run, { type: "rejectTransition" }, 121_000);
    for (let timeMs = 122_000; timeMs <= 900_000; timeMs += 2_000) {
      run = tick(run, timeMs);
    }

    expect(run.state.phaseId).toBe("start");
    expect(
      run.produced.filter((entry) => entry.type === "scenarioTransitionProposed"),
    ).toHaveLength(1);
  });

  it("a repeated tick at the same time does not fire a transition twice", () => {
    let run = tick(started(), 120_000);
    run = tick(run, 125_000);
    run = tick(run, 125_000);
    run = tick(run, 125_000);

    expect(run.produced.filter((entry) => entry.type === "scenarioPhaseEntered")).toHaveLength(2);
  });

  it("scenarioPhaseEntered carries the right from and to after a jump", () => {
    let run = started();
    run = goTo(run, "third", 1_000);
    run = goTo(run, "second", 2_000);
    run = goTo(run, "done", 3_000);

    const entered = run.produced.flatMap((entry) =>
      entry.type === "scenarioPhaseEntered"
        ? [[entry.payload.fromPhaseId, entry.payload.toPhaseId, entry.payload.cause]]
        : [],
    );

    expect(entered).toEqual([
      [null, "start", "start"],
      ["start", "third", "jump"],
      ["third", "second", "jump"],
      ["second", "done", "jump"],
    ]);
  });

  it("a phase entered by a transition has the phase it left as from", () => {
    const run = tick(shock(started(), 200, 10_000), 15_000);

    expect(run.produced.at(-1)).toMatchObject({
      payload: { fromPhaseId: "start", toPhaseId: "second", cause: "auto" },
    });
  });
});
