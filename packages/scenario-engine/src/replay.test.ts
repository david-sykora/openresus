import { describe, expect, it } from "vitest";

import { foldTimeline } from "@openresus/timeline";

import { command, goTo, happen, mark, selected, shock, start, tick } from "./drive.test-support.js";
import { initialState } from "./initial-state.js";
import { replay } from "./replay.js";
import { logEntry, rigOf } from "./test-fixtures.test-support.js";

import type { Run } from "./drive.test-support.js";
import type { EngineState } from "./engine-types.js";

function replayed(run: Run): EngineState {
  return replay(run.rig.definition, run.rig.checklist, foldTimeline(run.log));
}

/** The state without the stretches of the vitals, which the record does not hold. */
function withoutBreaches(state: EngineState): EngineState {
  return { ...state, vitalBreaches: {} };
}

function played(): Run {
  let run = start(selected(rigOf()));
  run = happen(run, "setRhythm", { rhythmId: "sinus" }, 5_000);
  run = shock(run, 200, 10_000);
  run = tick(run, 15_000);
  run = command(run, { type: "setTransitionMode", mode: "ask" }, 16_000);
  run = mark(run, "second-a", 17_000);
  run = mark(run, "second-b", 18_000);
  run = command(run, { type: "rejectTransition" }, 19_000);
  return command(run, { type: "fireTransition", transitionIndex: 2 }, 20_000);
}

describe("replay", () => {
  it("gives the initial state for a record without scenario entries", () => {
    const rig = rigOf();

    expect(replay(rig.definition, rig.checklist, [])).toEqual(initialState(rig.definition));
  });

  it("rebuilds the live state from the entries the engine wrote", () => {
    const run = played();

    expect(run.state.phaseId).toBe("third");
    expect(withoutBreaches(replayed(run))).toEqual(withoutBreaches(run.state));
  });

  it("puts the replayed times on the base of the caller", () => {
    let run = start(selected(rigOf()), 40_000);
    run = shock(run, 200, 50_000);
    const items = foldTimeline(run.log);
    const onBase = replay(run.rig.definition, run.rig.checklist, items, 40_000);

    expect(onBase).toMatchObject({
      startedAtMs: 40_000,
      phaseEnteredAtMs: 40_000,
      pending: { dueAtMs: 55_000 },
    });
    expect(onBase).toEqual(run.state);
    expect(tick({ ...run, state: onBase }, 54_999).state.phaseId).toBe("start");
    expect(tick({ ...run, state: onBase }, 55_000).state.phaseId).toBe("second");
  });

  it("a record that never started has nothing to move", () => {
    const rig = rigOf();

    expect(replay(rig.definition, rig.checklist, [], 40_000)).toEqual(initialState(rig.definition));
  });

  it("replays the reason in every language", () => {
    const run = shock(start(selected(rigOf())), 200, 10_000);

    expect(replayed(run).pending?.reason).toEqual({
      en: "Shock 200 J, condition ≥ 150 J",
      cs: "Výboj 200 J, podmínka ≥ 150 J",
      uk: "Розряд 200 Дж, умова ≥ 150 Дж",
    });
  });

  it("rebuilds the pending transition, the proposal, the suppressed transitions and the mode", () => {
    let run = start(selected(rigOf()));
    run = shock(run, 200, 10_000);
    const pending = replayed(run);
    run = command(run, { type: "setTransitionMode", mode: "ask" }, 11_000);
    const proposal = replayed(run);
    run = command(run, { type: "rejectTransition" }, 12_000);
    const suppressed = replayed(run);

    expect(pending.pending).toEqual({
      transitionIndex: 0,
      dueAtMs: 15_000,
      reason: {
        en: "Shock 200 J, condition ≥ 150 J",
        cs: "Výboj 200 J, podmínka ≥ 150 J",
        uk: "Розряд 200 Дж, умова ≥ 150 Дж",
      },
      source: "monitor",
    });
    expect(proposal).toMatchObject({ pending: null, mode: "ask" });
    expect(proposal.proposal?.transitionIndex).toBe(0);
    expect(suppressed).toMatchObject({ proposal: null, suppressed: [0], mode: "ask" });
  });

  it("rebuilds a proposal that turned back into a pending transition with a new hold", () => {
    let run = start(selected(rigOf({ transitionMode: "ask" })));
    run = shock(run, 200, 10_000);
    run = command(run, { type: "setTransitionMode", mode: "auto" }, 12_000);

    expect(replayed(run).pending).toMatchObject({ transitionIndex: 0, dueAtMs: 17_000 });
  });

  it("rebuilds the override and the end of the scenario", () => {
    let run = start(selected(rigOf()));
    run = happen(run, "setRhythm", { rhythmId: "sinus" }, 2_000);
    const overridden = replayed(run);
    run = command(run, { type: "setPatientFromPhase" }, 3_000);
    const reapplied = replayed(run);
    run = command(run, { type: "endScenario" }, 4_000);

    expect(overridden.overridden).toBe(true);
    expect(reapplied.overridden).toBe(false);
    expect(replayed(run)).toMatchObject({ status: "ended", endCause: "stopped" });
  });

  it("never decides a phase change again: the monitor items alone change nothing", () => {
    const run = shock(start(selected(rigOf())), 200, 10_000);
    const onlyDevice = foldTimeline(run.log.filter((entry) => entry.source === "device"));
    const rig = run.rig;

    expect(replay(rig.definition, rig.checklist, onlyDevice)).toEqual(initialState(rig.definition));
  });

  it("does not fire a pending transition whose time has passed: a record has no ticks", () => {
    const run = shock(start(selected(rigOf())), 200, 10_000);

    expect(replayed(run).pending).not.toBeNull();
  });

  it("the stretches of the vitals are not in the record, so they are empty after a replay", () => {
    const run = tick(goTo(start(selected(rigOf())), "second", 0), 1_000, {
      spo2: 70,
    });

    expect(run.state.vitalBreaches).not.toEqual({});
    expect(replayed(run).vitalBreaches).toEqual({});
  });

  it("puts the items in seq order, whatever order they arrive in", () => {
    const run = played();
    const items = foldTimeline(run.log);

    expect(
      withoutBreaches(replay(run.rig.definition, run.rig.checklist, [...items].reverse())),
    ).toEqual(withoutBreaches(run.state));
  });

  it("a selection of another scenario switches the fold off until this one is selected again", () => {
    const rig = rigOf();
    const entry = (
      seq: number,
      type: string,
      payload: Readonly<Record<string, unknown>>,
    ): ReturnType<typeof logEntry> => logEntry(seq, type, payload, "server");
    const phaseEntered = (
      seq: number,
      to: string,
      cause: string,
      from: string | null = null,
    ): ReturnType<typeof logEntry> =>
      entry(seq, "scenarioPhaseEntered", {
        fromPhaseId: from,
        toPhaseId: to,
        cause,
        scenarioMs: 0,
      });
    const selectedEntry = (seq: number, scenarioId: string): ReturnType<typeof logEntry> =>
      entry(seq, "scenarioSelected", {
        scenarioId,
        checklistId: `scenario:${scenarioId}:v3`,
        scenarioMs: 0,
      });
    const items = foldTimeline([
      selectedEntry(1, "test-scenario"),
      phaseEntered(2, "start", "start"),
      selectedEntry(3, "other-scenario"),
      phaseEntered(4, "second", "forced", "start"),
    ]);

    expect(replay(rig.definition, rig.checklist, items).phaseId).toBe("start");
    expect(
      replay(
        rig.definition,
        rig.checklist,
        foldTimeline([
          selectedEntry(1, "other-scenario"),
          phaseEntered(2, "second", "start"),
          selectedEntry(3, "test-scenario"),
        ]),
      ),
    ).toEqual(initialState(rig.definition));
  });

  it("a selection of this scenario again starts the fold from the beginning", () => {
    const rig = rigOf();
    const items = foldTimeline([
      logEntry(
        1,
        "scenarioPhaseEntered",
        { fromPhaseId: null, toPhaseId: "second", cause: "start", scenarioMs: 0 },
        "server",
      ),
      logEntry(
        2,
        "scenarioSelected",
        { scenarioId: "test-scenario", checklistId: "scenario:test-scenario:v3", scenarioMs: 0 },
        "server",
      ),
    ]);

    expect(replay(rig.definition, rig.checklist, items)).toEqual(initialState(rig.definition));
  });
});
